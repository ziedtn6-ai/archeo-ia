import { LINES } from './story.js';
// Musique d'intro et paysage sonore spatialisé. Tous les sons ont été synthétisés pour cette page.
const FILES = ['intro', 'eau', 'cigales', 'cloches', 'vent', 'goutte', 'oiseau1', 'oiseau2', 'oiseau3', 'oiseau4', 'pas1', 'pas2', 'pas3', 'passage', ...LINES.map((_, i) => 'recit' + (i + 1))];
export class Sound {
  constructor() { this.raw = {}; this.buf = {}; this.ctx = null; this.on = true; this.birdT = 3; this.cheerT = 14; this.n = 0; for (const f of FILES) this.raw[f] = fetch(new URL(`../audio/${f}.mp3`, import.meta.url)).then(r => r.ok ? r.arrayBuffer() : Promise.reject(r.status)).catch(e => (console.warn('son', f, e), null)); }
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
    this.play('vent', this.gain(.09, this.amb), { loop: true }); this.play('cigales', this.at(-15.5, 4, 8, .30, 6, this.amb), { loop: true });
    // l'eau coule dans chaque bassin : mêmes sons, décalés et accordés autrement
    [[-10, 1, 72.5, 1], [10, 1, 72.5, .93], [0, 1, 82, 1.06], [5.6, 1, -19, 1.12], [-14.3, 1, 24.8, 1.18]].forEach(([x, y, z, r]) => this.play('eau', this.at(x, y, z, z > 60 ? .5 : .30, z > 60 ? 3 : 1.6, this.amb), { loop: true, rate: r }));
  }
  at(x, y, z, vol, ref, to) { const p = this.ctx.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = ref; p.rolloffFactor = 1; if (p.positionX) { p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z; } else p.setPosition(x, y, z); p.connect(this.gain(vol, to)); return p; }
  passage() { if (this.ctx) this.play('passage', this.gain(.8)); }
  // récit : chaque phrase attend la fin de la précédente ; l'eau et la musique baissent pendant la voix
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
    if (!inside) return;
    const room = p.z > 64.4 ? 1 : p.x < -24 ? 2 : 0;
    // oiseaux et sonnailles dehors, assourdis depuis les salles ; gouttes sous la voûte de la salle froide
    if ((this.birdT -= dt) < 0) { this.birdT = 4 + Math.random() * 7; const herd = Math.random() < .22, a = Math.random() * 6.283, r = herd ? 60 : 10 + Math.random() * 14; this.play(herd ? 'cloches' : 'oiseau' + (1 + Math.floor(Math.random() * 4)), this.at(p.x + Math.cos(a) * r, herd ? 0 : 5 + Math.random() * 6, p.z + Math.sin(a) * r, (herd ? 1 : .7) * (room ? .3 : 1), herd ? 22 : 9, this.amb), { rate: .92 + Math.random() * .16 }); }
    if ((this.cheerT -= dt) < 0) { this.cheerT = 3 + Math.random() * 6; if (room === 1) this.play('goutte', this.at(p.x + (Math.random() - .5) * 12, 1, p.z + (Math.random() - .5) * 8, .4, 4, this.amb), { rate: .8 + Math.random() * .5 }); }
  }
}
