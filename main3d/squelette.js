// Ajuste un squelette de main rigide sur les 21 points vus dans l'image.
// Les os gardent leur longueur, chaque articulation ses limites : la main ne peut plus se déformer.
// La position dans l'image compte beaucoup, la profondeur devinée par le modèle peu, et ce qu'on voit mal garde la pose d'avant.
import * as THREE from 'three';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), N = 23, clamp = THREE.MathUtils.clamp;
const vlog = (q, o = V()) => { const s = q.w < 0 ? -1 : 1, l = Math.hypot(q.x, q.y, q.z); return l < 1e-7 ? o.set(0, 0, 0) : o.set(q.x, q.y, q.z).multiplyScalar(s * 2 * Math.atan2(l, s * q.w) / l); };
const vexp = (x, y, z, q = Q()) => { const m = Math.hypot(x, y, z); if (m < 1e-9) return q.identity(); const s = Math.sin(m / 2) / m; return q.set(x * s, y * s, z * s, Math.cos(m / 2)); };
// paramètres : 0-2 position, 3-5 orientation, puis par doigt [flexion, écart, flexion du milieu], 18-20 base du pouce, 21-22 flexions du pouce
export const REGL = { s2: .06, s3: .035, va: 9, vr: 9, biais: 1, rob: 2, v0: 3.5, flou: 8 };
// la reconnaissance ne place pas le poignet et les jointures exactement sur les articulations du maillage (m, repère de la main)
const BIAIS = { 0: [-.0016, -.0071, .0038], 1: [.0016, .0063, .002], 5: [-.0013, .0038, -.0056], 9: [-.0002, .0056, -.0025], 13: [.0003, .0035, -.0009], 17: [.0015, .0042, .001] };

export class Squelette {
  constructor(R, joints) {
    this.R = R; this.J = joints; this.X = R.map(() => V()); this.Y = R.map(() => V()); this.D = new Float64Array(63 * N); this.H = new Float64Array(N * N); this.g = new Float64Array(N); this.ax = V(); this.k = Math.hypot(R[9].x - R[0].x, R[9].y - R[0].y, R[9].z - R[0].z);
    this.seg = []; for (let f = 0; f < 5; f++) for (let k = 0; k < 3; k++) this.seg.push(V().subVectors(R[f * 4 + k + 2], R[f * 4 + k + 1])); this.base = [1, 5, 9, 13, 17].map(i => V().subVectors(R[i], R[0])); this.rot = Array.from({ length: 15 }, Q); this.tw = joints[0].u;
  }
  neuf(t, P) { const a = new Float64Array(N); for (let f = 0; f < 4; f++) { a[6 + f * 3] = .3; a[8 + f * 3] = .4; } a[21] = this.J[0].r1; a[22] = this.J[0].r2 - this.J[0].r1; return { t: t.clone(), P: P.clone(), T: Q(), a }; }
  copie(s) { return { t: s.t.clone(), P: s.P.clone(), T: s.T.clone(), a: s.a.slice() }; }
  // positions des 21 points, orientation de chaque os et, si demandé, dérivées
  poser(s, der = false) {
    const { X, D, J } = this, { t, P, T, a } = s, q = Q(), q0 = Q(), c = V(), h = V(), ax = V(); X[0].copy(t); if (der) D.fill(0);
    const tourne = (p, o, w, i0, i1, k = 1) => { for (let i = i0; i <= i1; i++) { const r = c.subVectors(X[i], o); D[i * 3 * N + p] += k * (w.y * r.z - w.z * r.y); D[(i * 3 + 1) * N + p] += k * (w.z * r.x - w.x * r.z); D[(i * 3 + 2) * N + p] += k * (w.x * r.y - w.y * r.x); } };
    for (let f = 0; f < 5; f++) {
      const j = J[f], b = f * 4 + 1, m = 6 + (f - 1) * 3; let k1, k2;
      if (f) { q0.setFromAxisAngle(j.h, a[m]).multiply(q.setFromAxisAngle(j.v0, -a[m + 1])).multiply(q.setFromAxisAngle(j.h, -j.r0)); k1 = a[m + 2] + j.r0 - j.r1; k2 = a[m + 2] * 1.6 + j.r0 - j.r2; }
      else { q0.copy(T); k1 = a[21] - j.r1; k2 = a[21] + a[22] - j.r2; }
      const r = [this.rot[f * 3].copy(P).multiply(q0), this.rot[f * 3 + 1], this.rot[f * 3 + 2]]; r[1].copy(r[0]).multiply(q.setFromAxisAngle(j.h, k1)); r[2].copy(r[0]).multiply(q.setFromAxisAngle(j.h, k2));
      X[b].copy(this.base[f]).applyQuaternion(P).add(t); for (let k = 0; k < 3; k++) X[b + k + 1].copy(this.seg[f * 3 + k]).applyQuaternion(r[k]).add(X[b + k]);
      if (!der) continue;
      h.copy(j.h).applyQuaternion(r[0]);
      if (f) { tourne(m, X[b], ax.copy(j.h).applyQuaternion(P), b + 1, b + 3); tourne(m + 1, X[b], ax.copy(j.v0).applyAxisAngle(j.h, a[m]).applyQuaternion(P).negate(), b + 1, b + 3); tourne(m + 2, X[b + 1], h, b + 2, b + 3); tourne(m + 2, X[b + 2], h, b + 3, b + 3, .6); }
      else { for (let k = 0; k < 3; k++) tourne(18 + k, X[1], ax.set(+(k === 0), +(k === 1), +(k === 2)).applyQuaternion(P), 2, 4); tourne(21, X[2], h, 3, 4); tourne(22, X[3], h, 4, 4); }
    }
    if (der) for (let k = 0; k < 3; k++) { for (let i = 0; i < 21; i++) D[(i * 3 + k) * N + k] = 1; tourne(3 + k, t, ax.set(+(k === 0), +(k === 1), +(k === 2)), 1, 20); }
    for (let i = 0; i < 21; i++) { this.Y[i].copy(X[i]); const o = BIAIS[i]; if (!o) continue; c.set(...o).multiplyScalar(REGL.biais).applyQuaternion(P); this.Y[i].add(c); if (der) { const a = i * 3 * N; D[a + 4] += c.z; D[a + 5] -= c.y; D[a + N + 3] -= c.z; D[a + N + 5] += c.x; D[a + 2 * N + 3] += c.y; D[a + 2 * N + 4] -= c.x; } }
    return X;
  }
  // u : points de l'image (tangentes) ; z : profondeurs relatives (m) ; avant : pose précédente ou null ; dt en secondes
  ajuster(s, u, z, avant, dt, tours) {
    const { Y: X, D, H, g } = this, n2 = Math.max(.02, Math.hypot(u[9][0] - u[0][0], u[9][1] - u[0][1]), Math.hypot(u[5][0] - u[17][0], u[5][1] - u[17][1]) * 1.3), vit = avant ? this.vit || 0 : 0, sg = REGL.s2 * (1 + vit / REGL.flou), S2 = 1 / (sg * n2) ** 2, S3 = 1 / REGL.s3 ** 2, r1 = new Float64Array(N), r2 = new Float64Array(N), w = V(); let cout = 0;
    const ligne = (r, e, p) => { for (let i = 0; i < N; i++) { const x = r[i]; if (!x) continue; g[i] += p * x * e; for (let j = 0; j <= i; j++) H[i * N + j] += p * x * r[j]; } }, prior = (i, e, sig) => { const p = 1 / (sig * sig); H[i * N + i] += p; g[i] += p * e; cout += p * e * e; };
    const lien = (i, j, e, sig) => { const p = 1 / (sig * sig); H[i * N + i] += p; H[j * N + j] += p; H[Math.max(i, j) * N + Math.min(i, j)] -= p; g[i] -= p * e; g[j] += p * e; cout += p * e * e; };
    const mz = new Float64Array(N); let zm = 0; for (const v of z) zm += v / 21;
    for (let it = 0; it <= tours; it++) {
      this.poser(s, it < tours); H.fill(0); g.fill(0); cout = 0; this.erreur = 0; let xm = 0; mz.fill(0); for (let i = 0; i < 21; i++) { xm += X[i].z / 21; for (let k = 0; k < N; k++) mz[k] += D[(i * 3 + 2) * N + k] / 21; }
      for (let i = 0; i < 21; i++) {
        const p = X[i], iz = -1 / Math.min(-.05, p.z), ex = u[i][0] - p.x * iz, ey = u[i][1] - p.y * iz, e = Math.hypot(ex, ey) / (sg * n2), rob = e < REGL.rob ? 1 : REGL.rob / e, a = i * 3 * N; this.erreur += e / 21;
        for (let k = 0; k < N; k++) { const dz = D[a + 2 * N + k]; r1[k] = (D[a + k] + p.x * iz * dz) * iz; r2[k] = (D[a + N + k] + p.y * iz * dz) * iz; } ligne(r1, ex, S2 * rob); ligne(r2, ey, S2 * rob); cout += e * e * rob;
        const ez = (z[i] - zm) - (p.z - xm); for (let k = 0; k < N; k++) r1[k] = D[a + 2 * N + k] - mz[k]; const rz = Math.min(1, .05 / Math.max(1e-6, Math.abs(ez))); ligne(r1, ez, S3 * rz); cout += S3 * rz * ez * ez;
      }
      const A = s.a; // main naturelle
      for (let f = 0; f < 4; f++) { const m = 6 + f * 3; prior(m, .35 - A[m], 1); prior(m + 1, -A[m + 1], .16 * (1 - .7 * clamp((A[m] - .2) / 1, 0, 1))); prior(m + 2, .5 - A[m + 2], .9); if (f < 3) { lien(m, m + 3, A[m] - A[m + 3], .5); lien(m + 2, m + 5, A[m + 2] - A[m + 5], .55); lien(m + 1, m + 4, A[m + 1] - A[m + 4], .25); } }
      vlog(s.T, w); const tw = w.dot(this.tw); for (let k = 0; k < 3; k++) prior(18 + k, -w.getComponent(k), .45); r1.fill(0); for (let k = 0; k < 3; k++) r1[18 + k] = this.tw.getComponent(k); ligne(r1, -tw, 25); cout += 25 * tw * tw; prior(21, this.J[0].r1 + .1 - A[21], .4); prior(22, .25 - A[22], .45);
      if (avant) { // ce qui se voit bien suit tout de suite, le reste garde la pose précédente
        const va = REGL.va * dt / (1 + (vit / REGL.v0) ** 2) + .02, vr = REGL.vr * dt + .03; for (let i = 6; i < 18; i++) prior(i, avant.a[i] - A[i], (i - 6) % 3 === 1 ? va * .3 : va); prior(21, avant.a[21] - A[21], va * .6); prior(22, avant.a[22] - A[22], va * .6);
        vlog(Q().copy(avant.T).multiply(Q().copy(s.T).invert()), w); for (let k = 0; k < 3; k++) prior(18 + k, w.getComponent(k), va * .5); vlog(Q().copy(avant.P).multiply(Q().copy(s.P).invert()), w); for (let k = 0; k < 3; k++) prior(3 + k, w.getComponent(k), vr);
      }
      if (it === tours) break;
      for (let i = 0; i < N; i++) H[i * N + i] += 1e-3 + (i < 3 ? 1 : .5); if (!this.resoudre()) break;
      s.t.x += g[0]; s.t.y += g[1]; s.t.z = clamp(s.t.z + clamp(g[2], -.15, .15), -1.6, -.12); const m = Math.min(1, .7 / Math.max(1e-6, Math.hypot(g[3], g[4], g[5]))); s.P.premultiply(vexp(g[3] * m, g[4] * m, g[5] * m)).normalize();
      for (let i = 6; i < 18; i++) A[i] += clamp(g[i], -.6, .6); s.T.premultiply(vexp(clamp(g[18], -.4, .4), clamp(g[19], -.4, .4), clamp(g[20], -.4, .4))); vlog(s.T, w); const l = w.length(); if (l > .95) { w.multiplyScalar(.95 / l); vexp(w.x, w.y, w.z, s.T); } s.T.normalize(); A[21] = clamp(A[21] + g[21], -.3, .95); A[22] = clamp(A[22] + g[22], -.3, 1.2);
      for (let f = 0; f < 4; f++) { const q = 6 + f * 3; A[q] = clamp(A[q], -.35, 1.6); A[q + 1] = clamp(A[q + 1], -.33, .33); A[q + 2] = clamp(A[q + 2], -.03, 1.8); }
    }
    return cout;
  }
  resoudre() { // Cholesky, sur place : g devient la solution
    const { H, g } = this; for (let i = 0; i < N; i++) { for (let j = 0; j <= i; j++) { let x = H[i * N + j]; for (let k = 0; k < j; k++) x -= H[i * N + k] * H[j * N + k]; if (i === j) { if (!(x > 0)) return false; H[i * N + i] = Math.sqrt(x); } else H[i * N + j] = x / H[j * N + j]; } }
    for (let i = 0; i < N; i++) { let x = g[i]; for (let k = 0; k < i; k++) x -= H[i * N + k] * g[k]; g[i] = x / H[i * N + i]; } for (let i = N - 1; i >= 0; i--) { let x = g[i]; for (let k = i + 1; k < N; k++) x -= H[k * N + i] * g[k]; g[i] = x / H[i * N + i]; } return true;
  }
  // d'une image à l'autre ; sans pose précédente, plusieurs départs et le meilleur gagne
  suivre(u, z, avant, dt, t0, P0) {
    // vitesse de la main dans l'image, en longueurs de paume par seconde : image floue, les doigts gardent leur pose
    const c = [0, 0]; for (const i of [0, 5, 9, 13, 17]) { c[0] += u[i][0] / 5; c[1] += u[i][1] / 5; } if (avant && this.c0) { const n = Math.max(.02, Math.hypot(u[9][0] - u[0][0], u[9][1] - u[0][1])), v = Math.min(20, Math.hypot(c[0] - this.c0[0], c[1] - this.c0[1]) / n / dt); this.vit = Math.max(v, (this.vit || 0) * Math.exp(-dt * 9)); } else this.vit = 0; this.c0 = c;
    if (avant) { const s = this.copie(avant); s.cout = this.ajuster(s, u, z, avant, dt, 5); s.erreur = this.erreur; return s; }
    let b = null; for (const x of [0, .7, -.7]) for (const y of [0, .6, -.6]) { if (x && y) continue; const s = this.neuf(t0, vexp(x, y, 0).multiply(P0)), k = this.ajuster(s, u, z, null, dt, 14); if (!b || k < b.cout) { b = s; b.cout = k; b.erreur = this.erreur; } } return b;
  }
  // entre la pose affichée et la pose mesurée
  vers(s, but, k, kp = k) { s.t.lerp(but.t, kp); s.P.slerp(but.P, kp); s.T.slerp(but.T, k); for (let i = 6; i < N; i++) s.a[i] += (but.a[i] - s.a[i]) * k; }
}
