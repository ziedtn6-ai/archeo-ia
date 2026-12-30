// Deux paires de gladiateurs : corps articulé (13 os), appuis au sol calculés, garde, assaut et parade.
import * as THREE from 'three';
import { BODY, SCALE } from './body.js';
import { patch } from './shaders.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer;
const REST = { sh: V(.185, 1.45, -.01), el: V(.371, 1.228, -.015), ha: V(.592, .965, .012), hip: V(.095, .93, 0), kn: V(.12, .50, .012), an: V(.135, .085, -.025) };
const side = (p, s) => V(p.x * s, p.y, p.z), Y = V(0, 1, 0), X = V(1, 0, 0);
const _a = V(), _b = V(), _c = V(), _m = new THREE.Matrix4();
const basis = (dir, pole) => { const y = _a.copy(dir).normalize(), x = _b.crossVectors(y, pole).normalize(), z = _c.crossVectors(x, y); return new THREE.Quaternion().setFromRotationMatrix(_m.makeBasis(x, y, z)); };
const rot = (y, x = 0) => new THREE.Quaternion().setFromAxisAngle(Y, y).multiply(new THREE.Quaternion().setFromAxisAngle(X, x));
const ss = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
// os : 0 bassin, 1 buste, 2 tête, puis gauche/droite : bras 3-4, avant-bras 5-6, cuisses 7-8, jambes 9-10, pieds 11-12
const PIV = [V(0, .93, 0), V(0, 1.08, 0), V(0, 1.55, 0)]; for (const k of ['sh', 'el', 'hip', 'kn', 'an']) for (const s of [1, -1]) PIV.push(side(REST[k], s));
const RB = {}; for (const s of [1, -1]) { const f = (a, b, p) => basis(side(b, s).sub(side(a, s)), p).invert(), k = V(0, 0, 1), e = V(0, 0, -1); RB[s] = { ua: f(REST.sh, REST.el, e), fa: f(REST.el, REST.ha, e), th: f(REST.hip, REST.kn, k), sk: f(REST.kn, REST.an, k) }; }
const LEN = { ua: REST.sh.distanceTo(REST.el), fa: REST.el.distanceTo(REST.ha), th: REST.hip.distanceTo(REST.kn), sk: REST.kn.distanceTo(REST.an) };

function bodyGeometry() {
  const g = new THREE.BufferGeometry(), q = new Int16Array(bytes(BODY.p)), p = new Float32Array(q.length); for (let i = 0; i < q.length; i++) p[i] = q[i] / SCALE;
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); const n8 = new Int8Array(bytes(BODY.n)), n = new Float32Array(n8.length); for (let i = 0; i < n.length; i++) n[i] = n8[i] / 127; g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
  g.setAttribute('aMat', new THREE.BufferAttribute(new Uint8Array(bytes(BODY.a)), 2)); g.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(bytes(BODY.w)), 4, true)); g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(bytes(BODY.i)), 4));
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(bytes(BODY.f)), 1)); return g;
}
// deux segments : place le coude ou le genou du côté voulu
function joint(a, target, l1, l2, pole) {
  const d = target.clone().sub(a), L = Math.min(d.length(), (l1 + l2) * .995); d.normalize(); const end = a.clone().addScaledVector(d, L), x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  const p = pole.clone().addScaledVector(d, -pole.dot(d)).normalize(); return [a.clone().addScaledVector(d, x).addScaledVector(p, h), end, p];
}
// main d'arme, direction de la lame, main de bouclier, torsion, inclinaison, avancée. Repère : z vers l'adversaire, x>0 à gauche.
const P = (h, d, s, tw, le, sh) => [...h, ...d, ...s, tw, le, sh];
const GUARD = P([-.30, 1.10, .22], [.16, .50, .85], [.20, 1.06, .40], -.50, .10, 0), BLOCK = P([-.36, 1.06, .02], [.1, .75, .6], [.06, 1.30, .46], -.72, .02, -.14);
const ACTS = {
  thrust: [[0, GUARD], [.30, P([-.36, 1.12, -.10], [.10, .12, 1], [.24, 1.10, .34], -.72, .05, .04)], [.44, P([-.02, 1.22, .74], [.02, .02, 1], [.32, 1.08, .20], .30, .26, .44)], [.58, P([-.06, 1.20, .66], [.02, .06, 1], [.30, 1.08, .24], .18, .22, .38)], [1, GUARD]],
  slash: [[0, GUARD], [.30, P([-.38, 1.70, -.06], [-.12, .86, -.50], [.22, 1.18, .38], -.78, -.06, .05)], [.45, P([.00, 1.26, .66], [.22, -.12, 1], [.34, 1.02, .22], .34, .28, .42)], [.60, P([.12, 1.02, .52], [.55, -.50, .7], [.34, 1.02, .20], .38, .26, .36)], [1, GUARD]],
  block: [[0, GUARD], [.34, BLOCK], [.50, P([-.36, 1.04, -.02], [.1, .80, .5], [.08, 1.24, .36], -.62, -.08, -.24)], [.66, BLOCK], [1, GUARD]],
};
function sample(act, k) { const K = ACTS[act]; if (!K) return GUARD.slice(); let i = 0; while (i < K.length - 2 && k > K[i + 1][0]) i++; const [a, A] = K[i], [b, B] = K[i + 1], u = ss((k - a) / (b - a)); return A.map((v, j) => v + (B[j] - v) * u); }

class Fighter {
  constructor(geo, mat, gear, group, seed) {
    this.gear = gear; this.seed = seed; this.bones = PIV.map(() => new THREE.Bone()); this.bones.forEach(b => b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false);
    const m = this.mesh = new THREE.SkinnedMesh(geo, mat); m.frustumCulled = false; m.bind(new THREE.Skeleton(this.bones, PIV.map(() => new THREE.Matrix4())), new THREE.Matrix4());
    group.add(m); for (const k in gear) if (gear[k].isObject3D) { gear[k].matrixAutoUpdate = false; group.add(gear[k]); }
    if (gear.two) { const g = m.geometry = geo.clone(), a = g.attributes.aMat.array, x = g.index.array; g.setIndex(new THREE.BufferAttribute(x.filter((_, i) => a[x[i - i % 3] * 2] !== 80), 1)); } // le rétiaire combat sans jambière
    this.feet = null; this.act = null; this.k = 0; this.pose = GUARD.slice(); this.kick = 0;
  }
  play(a, d) { this.act = a; this.dur = d; this.k = 0; }
  set(i, pos, q) { this.bones[i].matrixWorld.compose(pos.clone().sub(PIV[i].clone().applyQuaternion(q)), q, V(1, 1, 1)); return this.bones[i].matrixWorld; }
  update(dt, t, pos, yaw, onStep) {
    if (this.act && (this.k += dt / this.dur) >= 1) this.act = null;
    const goal = sample(this.act, this.k), f = 1 - Math.exp(-dt * 24), p = this.pose; for (let i = 0; i < 12; i++) p[i] += (goal[i] - p[i]) * f;
    this.kick *= Math.exp(-dt * 7); const s = this.seed, br = Math.sin(t * 2.3 + s), sway = Math.sin(t * 1.1 + s * 2), H = rot(yaw), loc = (x, y, z) => V(x, y, z).applyQuaternion(H).add(pos);
    // appuis : un pied reste planté tant que le corps ne s'éloigne pas trop
    const want = i => loc(i ? -.19 : .15, 0, (i ? -.30 : .28) + p[11] * (i ? .45 : 1));
    if (!this.feet || this.feet[0].p.distanceTo(pos) > 2) this.feet = [0, 1].map(i => ({ p: want(i), a: want(i), y: yaw, u: 1, h: 0 }));
    this.feet.forEach((o, i) => { const w = want(i), other = this.feet[1 - i]; if (o.u >= 1 && other.u >= 1 && o.p.distanceTo(w) > (p[11] > .2 && !i ? .10 : .17)) { o.u = 0; o.a.copy(o.p); } if (o.u < 1) { o.u = Math.min(1, o.u + dt / .24); const e = ss(o.u); o.p.lerpVectors(o.a, w, e); o.h = Math.sin(Math.PI * o.u) * .085; o.y += (yaw - o.y) * e; if (o.u >= 1) onStep(o.p); } });
    const mid = this.feet[0].p.clone().add(this.feet[1].p).multiplyScalar(.5), hipP = pos.clone().lerp(mid, .55); hipP.y = pos.y + .93 - .105 - .05 * Math.abs(p[11]) + .010 * br;
    const qp = rot(yaw + p[9] * .45, p[10] * .35), qc = rot(yaw + p[9], p[10] + .05 + this.kick * -.12), qh = rot(yaw + p[9] * .15 + sway * .04, .06 + p[10] * .3);
    this.set(0, hipP, qp); const waist = PIV[1].clone().sub(PIV[0]).applyQuaternion(qp).add(hipP); this.set(1, waist, qc); const ch = v => v.clone().sub(PIV[1]).applyQuaternion(qc).add(waist), neck = ch(PIV[2]); const mh = this.set(2, neck, qh);
    const limb = (iu, il, a, target, l1, l2, pole, r1, r2) => { const [j, e, o] = joint(a, target, l1, l2, pole); const q1 = basis(j.clone().sub(a), o).multiply(r1), q2 = basis(e.clone().sub(j), o).multiply(r2); this.set(iu, a, q1); this.set(il, j, q2); return [e, q2]; };
    const dir = v => v.applyQuaternion(H), hr = loc(p[0] + sway * .012, p[1] - .10 + br * .012, p[2]); let hl = loc(p[6] + sway * .010, p[7] - .10 + br * .010, p[8] - this.kick * .12); const blade = dir(V(p[3], p[4], p[5])).normalize();
    if (this.gear.two) { blade.lerp(dir(V(.06, .10, 1)), .7).normalize(); hl = hr.clone().addScaledVector(blade, .52); }
    const [er] = limb(4, 6, ch(side(REST.sh, -1)), hr, LEN.ua, LEN.fa, dir(V(-.55, -.75, -.55)), RB[-1].ua, RB[-1].fa), [elh] = limb(3, 5, ch(REST.sh), hl, LEN.ua, LEN.fa, dir(V(.75, -.70, -.20)), RB[1].ua, RB[1].fa);
    this.feet.forEach((o, i) => { const s1 = i ? -1 : 1, hip = side(REST.hip, s1).sub(PIV[0]).applyQuaternion(qp).add(hipP), yw = o.y + (i ? -.55 : .12), back = i ? .20 + Math.max(0, p[11]) * .9 : 0, tip = o.u < 1 ? Math.sin(o.u * Math.PI) * .45 : back * .8;
      const an = o.p.clone(); an.y += .085 + o.h + Math.sin(tip) * .13; const [e] = limb(7 + i, 9 + i, hip, an, LEN.th, LEN.sk, V(Math.sin(yw), .1, Math.cos(yw)), RB[s1].th, RB[s1].sk); this.set(11 + i, e, rot(yw, tip)); });
    const g = this.gear; if (g.helmet) g.helmet.matrix.copy(mh); if (g.chest) g.chest.matrix.copy(this.bones[3].matrixWorld);
    g.weapon.matrix.compose(er, basis(blade, dir(V(-.2, .9, .3))), V(1, 1, 1)); if (g.shield) g.shield.matrix.compose(elh.clone().add(dir(V(-.03, 0, .085))), rot(yaw + .10 + p[9] * .12, -.06 - this.kick * .10 - (p[7] - 1.06) * .5), V(1, 1, 1));
  }
}

function merge(list) { // [géométrie, matière] → groupe d'un maillage par matière
  const G = new THREE.Group(), by = new Map(); for (const [g, m] of list) { if (!by.has(m)) by.set(m, []); by.get(m).push(g.index ? g.toNonIndexed() : g); }
  for (const [m, a] of by) { const o = new THREE.BufferGeometry(); for (const [k, n] of [['position', 3], ['normal', 3], ['uv', 2]]) { const L = a.reduce((x, g) => x + g.attributes.position.count * n, 0), f = new Float32Array(L); let c = 0; for (const g of a) { if (g.attributes[k]) f.set(g.attributes[k].array, c); c += g.attributes.position.count * n; } o.setAttribute(k, new THREE.BufferAttribute(f, n)); } const q = new THREE.Mesh(o, m); q.frustumCulled = false; G.add(q); }
  return G;
}
const v2 = (x, y) => new THREE.Vector2(x, y), at = (g, x, y, z) => g.translate(x, y, z), lathe = (pts, n = 36, a = 0, b = Math.PI * 2) => new THREE.LatheGeometry(pts.map(q => v2(...q)), n, a, b);
function crestShape(r0, r1, a0, a1, th, wave) { const s = new THREE.Shape(), n = 26; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n, r = r1 * (.82 + .18 * Math.sin(Math.PI * i / n)) + wave * Math.sin(i * 2.4); s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } for (let i = n; i >= 0; i--) { const a = a0 + (a1 - a0) * i / n; s.lineTo(Math.cos(a) * r0, Math.sin(a) * r0); } const g = new THREE.ExtrudeGeometry(s, { depth: th, bevelEnabled: true, bevelSize: .003, bevelThickness: .003, bevelSegments: 1, curveSegments: 4 }); g.translate(0, 0, -th / 2); g.rotateY(-Math.PI / 2); return g; }
function helmet(kind, metal, trim, dark, plume) {
  const L = [], cy = 1.70, z = .012, sc = g => { g.scale(1, 1, 1.13); return at(g, 0, cy, z); };
  L.push([sc(lathe([[0, .128], [.035, .124], [.068, .106], [.094, .074], [.108, .030], [.112, -.01]])), metal]);
  if (kind === 'secutor') { L.push([sc(lathe([[.112, -.01], [.114, -.06], [.104, -.115], [.092, -.15], [.118, -.185], [.122, -.19]])), metal]); for (const s of [-1, 1]) { const e = new THREE.SphereGeometry(.021, 14, 10); e.scale(1, 1, .5); L.push([at(e, s * .038, cy + .0, z + .118), dark]); const r = new THREE.TorusGeometry(.022, .004, 6, 18); L.push([at(r, s * .038, cy, z + .121), trim]); } L.push([at(crestShape(.10, .165, .35, 2.75, .012, 0), 0, cy + .005, z), metal]); return merge(L); }
  L.push([sc(lathe([[.112, -.01], [.113, -.055], [.103, -.13], [.118, -.165]], 24, .95, Math.PI * 2 - 1.9)), metal]);
  L.push([sc(lathe([[.110, .012], [.165, -.012], [.196, -.030], [.198, -.026], [.165, -.004], [.110, .020]])), trim]);
  L.push([sc(lathe([[.105, -.02], [.106, -.07]], 18, -1.0, 2.0)), dark]); L.push([sc(lathe([[.117, -.068], [.118, -.10], [.106, -.150], [.094, -.168]], 18, -1.0, 2.0)), metal]);
  for (let i = 0; i < 13; i++) { const a = -.92 + 1.84 * i / 12, b = new THREE.CylinderGeometry(.0026, .0026, .058, 5); L.push([sc(at(b, Math.sin(a) * .115, -.044, Math.cos(a) * .115)), trim]); } const h = new THREE.TorusGeometry(.115, .003, 5, 20, 1.9); h.rotateX(Math.PI / 2); h.rotateY(-Math.PI / 2 + .95 + Math.PI / 2 - Math.PI / 2 + 0); 
  L.push([at(crestShape(.10, .185, .45, 2.7, .014, 0), 0, cy + .01, z), trim]); L.push([at(crestShape(.17, .285, .55, 2.75, .030, .006), 0, cy + .01, z), plume]);
  if (kind === 'thraex') { const b = new THREE.ConeGeometry(.016, .07, 8); b.rotateX(1.9); L.push([at(b, 0, cy + .175, z + .13), trim]); L.push([at(new THREE.SphereGeometry(.026, 12, 10), 0, cy + .185, z + .10), trim]); }
  return merge(L);
}
function paint(kind) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 768; const x = c.getContext('2d'), W = 512, H = 768; const col = { red: ['#8f1a12', '#e0a63c'], blue: ['#173a5c', '#e2c98a'], round: ['#d9a441', '#6b1410'] }[kind]; x.fillStyle = col[0]; x.fillRect(0, 0, W, H);
  for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(${Math.random() < .5 ? '0,0,0' : '255,220,170'},${Math.random() * .06})`; x.fillRect(Math.random() * W, Math.random() * H, 2 + Math.random() * 90, 1 + Math.random() * 3); }
  x.strokeStyle = x.fillStyle = col[1]; x.lineWidth = 12; x.strokeRect(34, 34, W - 68, H - 68); x.lineWidth = 4; x.strokeRect(56, 56, W - 112, H - 112);
  for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { x.save(); x.translate(W / 2, H / 2); x.scale(sx, sy); for (let i = 0; i < 6; i++) { x.beginPath(); x.moveTo(26 + i * 6, 70 + i * 6); x.quadraticCurveTo(70 + i * 24, 110 + i * 34, 190 - i * 20, 130 + i * 30); x.quadraticCurveTo(90 + i * 16, 90 + i * 26, 26 + i * 6, 70 + i * 6); x.fill(); } x.beginPath(); x.moveTo(0, 90); x.lineTo(16, 170); x.lineTo(4, 170); x.lineTo(20, 270); x.lineTo(0, 320); x.fill(); x.restore(); }
  for (let i = 0; i < 60; i++) { x.strokeStyle = `rgba(30,18,10,${.15 + Math.random() * .35})`; x.lineWidth = 1 + Math.random() * 2; const a = Math.random() * W, b = Math.random() * H, q = Math.random() * 6.3, l = 10 + Math.random() * 60; x.beginPath(); x.moveTo(a, b); x.lineTo(a + Math.cos(q) * l, b + Math.sin(q) * l); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function scutum(face, trim, wood) {
  const w = .64, h = 1.02, arc = 1.15, R = w / arc / 1.0, L = []; for (const [m, d] of [[face, 0], [wood, -.014]]) { const g = new THREE.CylinderGeometry(R + d, R + d, h, 20, 1, true, -arc / 2, arc); L.push([at(g, 0, 0, -R), m]); }
  for (const s of [-1, 1]) { const e = new THREE.TorusGeometry(R - .007, .011, 6, 20, arc); e.rotateX(Math.PI / 2); e.rotateY(-Math.PI / 2 + arc / 2); L.push([at(e, 0, s * h / 2, -R), trim]); const q = new THREE.CylinderGeometry(.011, .011, h, 6); L.push([at(q, s * Math.sin(arc / 2) * (R - .007), 0, Math.cos(arc / 2) * (R - .007) - R), trim]); }
  const b = new THREE.SphereGeometry(.085, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2); b.rotateX(Math.PI / 2); b.scale(1, 1.25, .8); L.push([b, trim]); const r = new THREE.CylinderGeometry(.022, .022, h * .86, 8); L.push([at(r, 0, 0, .004), trim]); return merge(L);
}
function parma(face, trim, wood) {
  const L = [], g = new THREE.SphereGeometry(.62, 32, 10, 0, Math.PI * 2, 0, .42); const u = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < u.count; i++) u.setXY(i, .5 + p.getX(i) * 1.7, .5 + p.getZ(i) * 1.15); g.rotateX(Math.PI / 2); L.push([at(g, 0, 0, -.60), face]);
  const b = new THREE.CircleGeometry(.25, 32); b.rotateY(Math.PI); L.push([at(b, 0, 0, -.036), wood]); L.push([at(new THREE.TorusGeometry(.254, .013, 8, 40), 0, 0, -.034), trim]); const k = new THREE.SphereGeometry(.062, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2); k.rotateX(Math.PI / 2); L.push([at(k, 0, 0, .008), trim]); return merge(L);
}
function blade(curved, steel, trim, wood) {
  const L = [[new THREE.CylinderGeometry(.014, .014, .115, 10), wood], [at(new THREE.SphereGeometry(.024, 12, 8), 0, -.072, 0), trim]]; const g = new THREE.BoxGeometry(.075, .018, .030); L.push([at(g, 0, .064, 0), trim]);
  const n = 14, len = curved ? .44 : .52, P = [], q = (i, s, e) => { const u = i / n, b = curved ? .16 * u * u : 0, w = (curved ? .021 : .025) * (u > .8 ? (1 - u) / .2 : 1 - .12 * Math.sin(u * 3)); return [s * w * (1 - .0), .072 + u * len, b + e]; };
  for (let i = 0; i < n; i++) for (const e of [-.0055, .0055]) for (const s of [-1, 1]) { const f = (a, m) => { const o = q(a, m ? s : 0, m ? 0 : e); return curved ? [o[2] - (o[0] * 0) - (m ? 0 : 0) + (m ? s * .021 * (a / n > .8 ? (1 - a / n) / .2 : 1) : -e * 0), o[1], m ? 0 : e] : o; }; const a = f(i, 0), b = f(i, 1), c = f(i + 1, 1), d = f(i + 1, 0); P.push(...a, ...b, ...c, ...a, ...c, ...d); }
  const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); m.computeVertexNormals(); if (curved) m.rotateY(-Math.PI / 2); L.push([m, steel]); return merge(L);
}
function trident(steel, trim, wood) {
  const L = [[at(new THREE.CylinderGeometry(.015, .015, 1.75, 10), 0, .42, 0), wood], [at(new THREE.CylinderGeometry(.020, .020, .09, 10), 0, 1.30, 0), trim]]; const a = new THREE.TorusGeometry(.075, .009, 6, 16, Math.PI); a.rotateZ(Math.PI); L.push([at(a, 0, 1.42, 0), steel]);
  for (const x of [-.075, 0, .075]) { L.push([at(new THREE.CylinderGeometry(.007, .009, .20, 8), x, x ? 1.51 : 1.44, 0), steel]); L.push([at(new THREE.ConeGeometry(.017, .085, 4), x, x ? 1.65 : 1.60, 0), steel]); } return merge(L);
}

export function makeGladiators(S, { steel, gold, pairs }) {
  const G = new THREE.Group(), geo = bodyGeometry(), std = o => new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, ...o });
  const dark = patch(std({ color: 0x050403, roughness: .9 }), S), wood = patch(std({ color: 0x4a2c16, roughness: .75 }), S), red = patch(std({ color: 0x8e1410, roughness: .85 }), S), teal = patch(std({ color: 0x143c52, roughness: .85 }), S), hair = patch(std({ color: 0x0d0805, roughness: .7 }), S);
  const face = k => patch(std({ map: paint(k), roughness: .46 }), S);
  const skin = (tone, cloth) => { const s2 = { ...S, uCloth: { value: new THREE.Color(cloth) } }; Object.defineProperty(s2, '__defs', { value: S.__defs }); return patch(new THREE.MeshStandardMaterial({ color: new THREE.Color(...tone), roughness: .5 }), s2, { body: true }); };
  const cap = () => { const g = new THREE.SphereGeometry(.096, 20, 12, 0, Math.PI * 2, 0, 1.75); g.scale(.92, 1.10, 1.08); g.rotateX(-.42); return merge([[at(g, 0, 1.70, -.006), hair]]); };
  const galerus = () => { const g = new THREE.CylinderGeometry(.098, .088, .24, 20, 1, true, .2, 2.7); return merge([[at(g, .215, 1.44, -.01), gold]]); };
  const F = [
    new Fighter(geo, skin([.50, .275, .160], '#b8a07c'), { helmet: helmet('murmillo', steel, gold, dark, red), shield: scutum(face('red'), gold, wood), weapon: blade(false, steel, gold, wood) }, G, 0),
    new Fighter(geo, skin([.30, .150, .080], '#7c1a14'), { helmet: helmet('thraex', gold, steel, dark, teal), shield: parma(face('round'), gold, wood), weapon: blade(true, steel, gold, wood) }, G, 2.1),
    new Fighter(geo, skin([.44, .235, .135], '#3c5a3a'), { helmet: cap(), chest: galerus(), weapon: trident(steel, gold, wood), two: true }, G, 4.2),
    new Fighter(geo, skin([.36, .185, .105], '#c2ad88'), { helmet: helmet('secutor', steel, gold, dark, red), shield: scutum(face('blue'), gold, wood), weapon: blade(false, steel, gold, wood) }, G, 5.5)];
  const duels = pairs.map(([x, z, sep], i) => ({ c: V(x, 0, z), x, z, sep, a: .9 + i * 1.4, w: 0, next: .8 + i * .7, who: 0, hit: -1, f: [F[i * 2], F[i * 2 + 1]] }));
  G.traverse(o => o.layers.enable(1)); const pos = V();
  return { group: G, duels, fighters: F,
    update(dt, t, cb) {
      for (const [n, d] of duels.entries()) {
        // les adversaires tournent l'un autour de l'autre, puis l'un attaque et l'autre pare
        d.w += ((Math.sin(t * .37 + n * 2) * .42 + .16) - d.w) * Math.min(1, dt * 1.5); d.a += d.w * dt; d.c.set(d.x + Math.sin(t * .21 + n) * .45, 0, d.z + Math.cos(t * .17 + n * 3) * .45);
        if ((d.next -= dt) < 0) { const A = d.f[d.who], B = d.f[1 - d.who], len = .82 + Math.random() * .2; A.play(A.gear.two || Math.random() < .45 ? 'thrust' : 'slash', len); B.play('block', len); d.hit = len * .44; d.next = len + (Math.random() < .35 ? .06 : .5 + Math.random() * 1.1); if (Math.random() < .68) d.who = 1 - d.who; }
        if (d.hit > 0 && (d.hit -= dt) <= 0) { d.f.forEach(f => { if (f.act === 'block') f.kick = 1; }); cb.clash(d.c.x, 1.2, d.c.z, d.f.some(f => f.act === 'block' && f.gear.shield)); }
        const sep = d.sep + Math.sin(t * .9 + n) * .10; d.f.forEach((f, i) => { const s = i ? -1 : 1, x = Math.sin(d.a) * s, z = Math.cos(d.a) * s, sh = f.pose[11]; pos.set(d.c.x - x * (sep / 2 - sh), 0, d.c.z - z * (sep / 2 - sh)); f.update(dt, t, pos, Math.atan2(x, z), p => cb.step(p.x, p.z)); });
      }
    } };
}
