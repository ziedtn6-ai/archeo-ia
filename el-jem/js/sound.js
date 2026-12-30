import { LINES } from './story.js';
// Musique d'intro et paysage sonore spatialisé. Tous les sons ont été synthétisés pour cette page.
const FILES = ['intro', 'foule', 'vent', 'clameur', 'cor', 'oiseau1', 'oiseau2', 'oiseau3', 'oiseau4', 'pas1', 'pas2', 'pas3', 'fer1', 'fer2', 'fer3', 'bouclier1', 'bouclier2', 'passage', ...LINES.map((_, i) => 'recit' + (i + 1))];
export class Sound {
  constructor() { this.raw = {}; this.buf = {}; this.ctx = null; this.on = true; this.birdT = 3; this.cheerT = 40; this.n = 0; for (const f of FILES) this.raw[f] = fetch(new URL(`../audio/${f}.mp3`, import.meta.url)).then(r => r.ok ? r.arrayBuffer() : Promise.reject(r.status)).catch(e => (console.warn('son', f, e), null)); }
  // à appeler dans un geste : les navigateurs interdisent le son avant
  unlock() {
    if (this.ctx) { this.ctx.resume?.(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return; try { navigator.audioSession && (navigator.audioSession.type = 'playback'); } catch {}
    const c = this.ctx = new C(); c.resume?.(); this.out = c.createGain(); this.out.gain.value = this.on ? 1 : 0; const lim = c.createDynamicsCompressor(); lim.threshold.value = -8; this.out.connect(lim); lim.connect(c.destination);
    this.duck = this.gain(1); this.music = this.gain(0.0001, this.duck); this.amb = this.gain(0.0001, this.duck); this.voice = this.gain(1.25);
    for (const f of FILES) this.buf[f] = this.raw[f].then(b => b && new Promise((ok, no) => c.decodeAudioData(b, ok, no))).then(b => this.buf[f] = b).catch(e => (console.warn('décodage', f, e), this.buf[f] = null));
    this.ready = Promise.all(FILES.map(f => this.buf[f]));
  }
  gain(v, to = this.out) { const g = this.ctx.createGain(); g.gain.value = v; g.connect(to); return g; }
  fade(g, v, s) { const t = this.ctx.currentTime; g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(v, t + s); }
  async play(name, to, { rate = 1, loop = false } = {}) { const b = await this.buf[name]; if (!b) return null; const s = this.ctx.createBufferSource(); s.buffer = b; s.playbackRate.value = rate; if (loop) { s.loop = true; s.loopStart = .5; s.loopEnd = b.duration - .55; } s.connect(to); s.start(0, loop ? .5 : 0); return s; }
  async intro() { if (!this.ctx) return; this.stopIntro(0.01); const id = this.n; this.fade(this.music, .85, .4); const s = await this.play('intro', this.music); if (id !== this.n) s?.stop(); else this.song = s; }
  stopIntro(f = 1) { this.n++; const s = this.song; this.song = null; if (s) { this.fade(this.music, 0, f); s.stop(this.ctx.currentTime + f); } }
  async ambience(on) {
    if (!this.ctx) return; this.fade(this.amb, on ? 1 : 0, on ? 4 : 1.2); if (!on || this.loops) return; this.loops = true;
    this.play('vent', this.gain(.32, this.amb), { loop: true }); this.play('foule', this.gain(.20, this.amb), { loop: true });
    for (const [x, y, z, r] of [[0, 9, -30, .94], [38, 10, 6, 1.05], [-38, 10, 0, .98]]) this.play('foule', this.at(x, y, z, .55, 22, this.amb), { loop: true, rate: r });
  }
  at(x, y, z, vol, ref, to) { const p = this.ctx.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = ref; p.rolloffFactor = 1; if (p.positionX) { p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z; } else p.setPosition(x, y, z); p.connect(this.gain(vol, to)); return p; }
  cheer() { if (!this.ctx) return; this.play('clameur', this.at(8, 9, -26, .85, 26, this.amb)); }
  horn() { if (!this.ctx) return; this.play('cor', this.at(0, 6, -23, .5, 18, this.amb)); }
  passage() { if (this.ctx) this.play('passage', this.gain(.8)); }
  clash(x, y, z, shield) { if (!this.ctx) return; const p = this.at(x, y, z, .9, 4.5, this.amb), rate = .92 + Math.random() * .16; if (shield) this.play('bouclier' + (1 + Math.floor(Math.random() * 2)), p, { rate }); if (!shield || Math.random() < .55) this.play('fer' + (1 + Math.floor(Math.random() * 3)), p, { rate }); }
  // récit : chaque phrase attend la fin de la précédente ; la foule et la musique baissent pendant la voix
  async tell(show, done) {
    if (!this.ctx) return done(); this.hush(); const id = ++this.tale; this.fade(this.duck, .36, 1.2);
    for (let i = 0; i < LINES.length; i++) { const s = await this.play('recit' + (i + 1), this.voice); if (id !== this.tale) return s?.stop(); if (!s) continue; this.line = s; show(LINES[i]); await new Promise(r => s.onended = r); if (id !== this.tale) return; await new Promise(r => setTimeout(r, 550)); if (id !== this.tale) return; }
    this.hush(); done();
  }
  hush() { this.tale = (this.tale || 0) + 1; const s = this.line; this.line = null; try { s?.stop(); } catch {} if (this.ctx) this.fade(this.duck, 1, 1.5); }
  step(k = .3) { if (!this.ctx) return; this.play('pas' + (1 + Math.floor(Math.random() * 3)), this.gain(k * (.8 + Math.random() * .4), this.amb), { rate: .9 + Math.random() * .2 }); }
  toggle() { this.on = !this.on; if (this.ctx) { this.ctx.resume?.(); this.fade(this.out, this.on ? 1 : 0, .25); } return this.on; }
  // oreilles orientées comme le regard, oiseaux tirés au sort autour du visiteur
  update(dt, cam, inside, f, u) {
    const c = this.ctx; if (!c) return; const L = c.listener, p = cam.position; f.set(0, 0, -1).applyQuaternion(cam.quaternion); u.set(0, 1, 0).applyQuaternion(cam.quaternion);
    if (L.positionX) { L.positionX.value = p.x; L.positionY.value = p.y; L.positionZ.value = p.z; L.forwardX.value = f.x; L.forwardY.value = f.y; L.forwardZ.value = f.z; L.upX.value = u.x; L.upY.value = u.y; L.upZ.value = u.z; } else { L.setPosition(p.x, p.y, p.z); L.setOrientation(f.x, f.y, f.z, u.x, u.y, u.z); }
    if (!inside) return null; let ev = null;
    if ((this.birdT -= dt) < 0) { this.birdT = 1.6 + Math.random() * 4; const a = Math.random() * 6.28, r = 7 + Math.random() * 16; this.play('oiseau' + (1 + Math.floor(Math.random() * 4)), this.at(p.x + Math.cos(a) * r, 5 + Math.random() * 11, p.z + Math.sin(a) * r, .55, 7, this.amb), { rate: .92 + Math.random() * .16 }); }
    if ((this.cheerT -= dt) < 0) { this.cheerT = 38 + Math.random() * 30; this.horn(); ev = 'cheer'; }
    return ev;
  }
}
