// Géométrie de l'amphithéâtre d'El Jem, construite bloc par bloc.
// Repères : ellipse extérieure 148 x 122 m, 36 m de haut, 64 travées, trois niveaux d'arcades.
// d = distance au mur de l'arène ; E(theta, d) donne la position au sol.
import * as THREE from 'three';

export const ARENA = { a: 32.5, b: 19.5 };
export const TRENCH = { x: 15, z: 2 };
export const BREACH = -0.72;              // angle de la brèche de 1695
const BAYS = 64, TAU = Math.PI * 2;

// ANT : true = monument neuf, tel qu'imaginé vers 238 ; false = ruine actuelle
let ANT = false;

// ---------- bruit ----------
export function hash(x, y = 0, z = 0) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 2147483647 - 1e6);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const sm = t => t * t * (3 - 2 * t), mix = (a, b, t) => a + (b - a) * t;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const sstep = (a, b, x) => sm(clamp((x - a) / (b - a), 0, 1));
export function noise(x, y, z = 0) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), u = sm(x - X), v = sm(y - Y), w = sm(z - Z);
  const p = k => mix(mix(hash(X, Y, Z + k), hash(X + 1, Y, Z + k), u), mix(hash(X, Y + 1, Z + k), hash(X + 1, Y + 1, Z + k), u), v);
  return mix(p(0), p(1), w);
}
const angDiff = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
const ringNoise = (t, f, s) => noise(Math.cos(t) * f + 20 + s, Math.sin(t) * f + 20, s * 3.1);

// ---------- ellipse ----------
export const E = (t, d) => [(ARENA.a + d) * Math.cos(t), (ARENA.b + d) * Math.sin(t)];
export const N = (t, d) => {
  const x = Math.cos(t) * (ARENA.b + d), z = Math.sin(t) * (ARENA.a + d), l = Math.hypot(x, z);
  return [x / l, z / l];
};
// limites des travées, à longueur d'arc égale sur la façade
const TH = (() => {
  const n = 4096, L = [0];
  let p = E(0, 40);
  for (let i = 1; i <= n; i++) { const q = E(i / n * TAU, 40); L.push(L[i - 1] + Math.hypot(q[0] - p[0], q[1] - p[1])); p = q; }
  const out = []; let j = 0;
  for (let i = 0; i <= BAYS; i++) { const s = L[n] * i / BAYS; while (j < n && L[j + 1] < s) j++; out.push((j + (s - L[j]) / ((L[j + 1] - L[j]) || 1)) / n * TAU); }
  out[BAYS] = TAU; return out;
})();

// ---------- état de ruine ----------
const inGate = t => Math.min(Math.abs(angDiff(t, 0)), Math.abs(angDiff(t, Math.PI))) < 0.085;
export function facadeTop(t) {
  if (ANT) return 99;
  const d = angDiff(t, BREACH), ad = Math.abs(d);
  if (ad < 0.24) return 1.2 + 4.5 * ringNoise(t, 26, 1) * sstep(0.02, 0.24, ad);
  const side = d > 0 ? sstep(0.24, 0.62, ad) : sstep(0.24, 1.5, ad);
  const n = ringNoise(t, 5, 2);
  return Math.min(36.3, mix(18, 34.5, side) + (n - 0.45) * 9 + (ringNoise(t, 19, 3) - 0.5) * 4);
}
const ringCTop = t => ANT ? 99 : Math.min(facadeTop(t) - 4, 6 + 16 * sstep(0.35, 0.9, ringNoise(t, 4.4, 5)));
const ringBTop = t => ANT ? 99 : Math.min(facadeTop(t) - 1, 6.5 + 12 * sstep(0.3, 0.85, ringNoise(t, 4.8, 6)));
const ringATop = t => ANT ? 99 : Math.min(facadeTop(t) + 1, 4.5 + 6.5 * sstep(0.3, 0.75, ringNoise(t, 5, 7)));
const slopeY = d => d < 12 ? 3.2 + (d - 1) * 0.55 : d < 24.5 ? 10.4 + (d - 13) * 0.6 : 18.6 + (d - 25) * 0.62;
function intact(t, d) {            // 1 : gradins en place, 0 : disparus
  const restored = sstep(1.2, 0.95, Math.abs(angDiff(t, 1.95)));     // secteur relevé
  const n = ringNoise(t, 4, 9) * 0.75 + ringNoise(t, 13, 10) * 0.25;
  const base = d < 12 ? 0.26 : d < 24.5 ? -0.02 : -0.24;
  return n + base + restored * (d < 24.5 ? 0.5 : 0.18) - 0.38 - (Math.abs(angDiff(t, BREACH)) < 0.3 ? 1 : 0);
}

// ---------- accumulateur de sommets ----------
class Builder {
  constructor() { this.p = []; this.n = []; this.u = []; this.a = []; this.i = []; this.c = 0; this.erosion = 0.14; }
  // sommet : position, normale, uv en mètres, données d'arc (x, y, rayon), matière
  v(p, n, u, v, ax, ay, ar, m) {
    let [x, y, z] = p; const e = this.erosion;
    if (e) {
      const f = 1.15;
      x += (noise(x * f, y * f, z * f) - 0.5) * e * 2;
      z += (noise(x * f + 31, y * f, z * f) - 0.5) * e * 2;
      if (y > 0.05) y += (noise(x * f, y * f + 57, z * f) - 0.5) * e * 1.4;
    }
    this.p.push(x, y, z); this.n.push(n[0], n[1], n[2]); this.u.push(u, v); this.a.push(ax, ay, ar, m);
    return this.c++;
  }
  q(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  quad(P, n, U, m = 0, A = null) {
    const k = P.map((p, i) => this.v(p, Array.isArray(n[0]) ? n[i] : n, U[i][0], U[i][1], A ? A[i][0] : 0, A ? A[i][1] : 0, A ? A[i][2] : 0, m));
    this.q(...k);
  }
  // quadrilatère dont l'orientation est déduite de la normale voulue
  geometry() {
    const g = new THREE.BufferGeometry(), P = new Float32Array(this.p), Nn = this.n, I = this.i;
    for (let k = 0; k < I.length; k += 3) {           // enroulement cohérent avec la normale
      const a = I[k] * 3, b = I[k + 1] * 3, c = I[k + 2] * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      const s = (uy * vz - uz * vy) * Nn[a] + (uz * vx - ux * vz) * Nn[a + 1] + (ux * vy - uy * vx) * Nn[a + 2];
      if (s < 0) { const t = I[k + 1]; I[k + 1] = I[k + 2]; I[k + 2] = t; }
    }
    const n8 = new Int8Array(this.c * 4);
    for (let i = 0; i < this.c; i++) for (let j = 0; j < 3; j++) n8[i * 4 + j] = Math.round(clamp(Nn[i * 3 + j], -1, 1) * 127);
    g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(n8, 4, true));
    g.setAttribute('aUv', new THREE.BufferAttribute(new Float32Array(this.u), 2));
    g.setAttribute('aArch', new THREE.BufferAttribute(new Float32Array(this.a), 4));
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(I), 1));
    return g;
  }
}

// ---------- mur à arcades ----------
// place(i, f, d) -> {p:[x,z], n:[x,z]} ; f de 0 à 1 dans la travée
function arcade(B, o) {
  const { bays, place, d0, d1, y0 = 0, levels, top, mat = 0, skip = () => false, wrap = true, c = 1.05, nc = 10, np = 3 } = o;
  const dm = (d0 + d1) / 2;
  const width = i => { const a = place(i, 0, dm).p, b = place(i, 1, dm).p; return Math.hypot(b[0] - a[0], b[1] - a[1]); };
  let Y = y0; const L = levels.map(l => { const r = { ...l, Y, rows: Math.max(1, Math.round(l.h / c)) }; Y += l.h; return r; });
  const Yt = Y;
  const topAt = (i, f) => ANT ? 99 : top(i, f) + (hash(i * 9 + Math.floor(f * 4), 3, Math.round(d0)) - 0.5) * 1.3 + (hash(i * 23 + Math.floor(f * 13), 4, Math.round(d0)) - 0.5) * 1.5;
  let run = 0;
  for (let i = 0; i < bays; i++) {
    const W = width(i); run += W;
    if (skip(i)) continue;
    for (let l = 0; l < L.length; l++) {
      const lv = L[l], fr = typeof lv.a === 'function' ? lv.a(i) : lv.a, r = fr * W / 2;
      const s = Math.min(lv.s, lv.h - r - 0.7);
      const X = [];
      if (r > 0) {
        for (let k = 0; k <= np; k++) X.push(mix(-W / 2, -r, k / np));
        for (let k = 1; k <= nc; k++) X.push(-r * Math.cos(Math.PI * k / nc));
        for (let k = 1; k <= np; k++) X.push(mix(r, W / 2, k / np));
      } else for (let k = 0; k <= 6; k++) X.push(mix(-W / 2, W / 2, k / 6));
      const nX = X.length - 1, cen = k => r > 0 && k >= np && k < np + nc;
      const yb = x => lv.Y + s + Math.sqrt(Math.max(0, r * r - x * x));
      const yr = j => lv.Y + lv.h * j / lv.rows;
      const solid = (k, j) => {
        const f = (X[k] + X[k + 1]) / 2 / W + 0.5;
        if (yr(j + 0.5) > topAt(i, f)) return false;
        return !cen(k) || yr(j + 1) > Math.min(yb(X[k]), yb(X[k + 1])) + 0.02;
      };
      const ex = (k, j) => {
        if (j < 0) return l === 0 ? true : topAt(i, (X[k] + X[k + 1]) / 2 / W + 0.5) > lv.Y - 0.3;
        if (j >= lv.rows) return l < L.length - 1 && topAt(i, (X[k] + X[k + 1]) / 2 / W + 0.5) > lv.Y + lv.h + 0.4;
        if (k < 0 || k >= nX) {
          let b = k < 0 ? i - 1 : i + 1;
          if (wrap) b = (b + bays) % bays; else if (b < 0 || b >= bays) return false;
          return !skip(b) && yr(j + 0.5) <= topAt(b, k < 0 ? 0.95 : 0.05);
        }
        return solid(k, j);
      };
      const uo = mat === 7 ? run - W / 2 : i * 6.6;
      for (let k = 0; k < nX; k++) for (let j = 0; j < lv.rows; j++) {
        if (!solid(k, j)) continue;
        const xa = X[k], xb = X[k + 1], ya = yr(j), yt = yr(j + 1);
        const ba = cen(k) ? Math.min(yt, Math.max(ya, yb(xa))) : ya, bb = cen(k) ? Math.min(yt, Math.max(ya, yb(xb))) : ya;
        const F = x => x / W + 0.5;
        const Q = (x, y, d) => { const g = place(i, F(x), d).p; return [g[0], y, g[1]]; };
        const Nr = (x, d, sg) => { const g = place(i, F(x), d).n; return [g[0] * sg, 0, g[1] * sg]; };
        const A = [[xa, ba], [xb, bb], [xb, yt], [xa, yt]];
        const ar = A.map(([x, y]) => [x, y - lv.Y - s, r]), uv = A.map(([x, y]) => [uo + x, y]);
        B.quad(A.map(([x, y]) => Q(x, y, d0)), A.map(([x]) => Nr(x, d0, -1)), uv, mat, ar);
        B.quad(A.map(([x, y]) => Q(x, y, d1)), A.map(([x]) => Nr(x, d1, 1)), uv, mat, ar);
        const side = (x1, y1, x2, y2, n) => {
          const T = d1 - d0, ln = Math.hypot(x2 - x1, y2 - y1);
          const along = Math.abs(y2 - y1) > Math.abs(x2 - x1) ? [[0, y1], [T, y1], [T, y2], [0, y2]] : [[0, uo + x1], [T, uo + x1], [T, uo + x1 + ln], [0, uo + x1 + ln]];
          B.quad([Q(x1, y1, d0), Q(x1, y1, d1), Q(x2, y2, d1), Q(x2, y2, d0)], n, along, mat);
        };
        const tan = sg => { const g = Nr((xa + xb) / 2, dm, 1); return [-g[2] * sg, 0, g[0] * sg]; };
        // sens de la tangente (direction des x croissants)
        const p0 = Q(xa, 0, dm), p1 = Q(xb, 0, dm), tl = Math.hypot(p1[0] - p0[0], p1[2] - p0[2]) || 1, tx = (p1[0] - p0[0]) / tl, tz = (p1[2] - p0[2]) / tl;
        if (!ex(k, j + 1)) side(xa, yt, xb, yt, [0, 1, 0]);
        if (cen(k) && (ba > ya + 1e-3 || bb > ya + 1e-3 || !ex(k, j - 1))) {
          const an = x => { const h = Math.sqrt(Math.max(0, r * r - x * x)) / r; return [-x / r * tx, -h, -x / r * tz]; };
          side(xa, ba, xb, bb, [an(xa), an(xa), an(xb), an(xb)]);
        } else if (!ex(k, j - 1)) side(xa, ya, xb, ya, [0, -1, 0]);
        if (cen(k)) {
          if (!ex(k - 1, j)) side(xa, ba, xa, yt, [-tx, 0, -tz]);
          if (!ex(k + 1, j)) side(xb, bb, xb, yt, [tx, 0, tz]);
        } else {
          for (const sg of [-1, 1]) {
            const x = sg < 0 ? xa : xb, nb = ex(k + sg, j), jamb = cen(k + sg);
            const yy = nb ? (jamb ? Math.min(yt, lv.Y + s) : ya) : yt;
            if (yy > ya + 1e-3) side(x, ya, x, yy, [tx * sg, 0, tz * sg]);
          }
        }
      }
    }
  }
  return { L, Yt };
}
const ringPlace = bays => (i, f, d) => {
  const g = i * BAYS / bays, h = BAYS / bays, j = Math.min(BAYS - 1, Math.floor(g + f * h)), k = clamp(g + f * h - j, 0, 1);
  const t = mix(TH[j], TH[j + 1], k); return { p: E(t, d), n: N(t, d), t };
};
const thAt = (i, f, bays = BAYS) => ringPlace(bays)(i, f, 0).t;

// ---------- solides de révolution (colonnes, tambours, casque...) ----------
function lathe(B, prof, M, { seg = 12, from = 0, arc = TAU, leaf = null, mat = 0, uref = 0, uo = 0 } = {}) {
  const nm = new THREE.Matrix3().getNormalMatrix(M), v = new THREE.Vector3(), row = [];
  for (let j = 0; j < prof.length; j++) {
    const [r, y] = prof[j], a = prof[Math.max(0, j - 1)], b = prof[Math.min(prof.length - 1, j + 1)];
    let nr = b[1] - a[1], ny = -(b[0] - a[0]); const l = Math.hypot(nr, ny) || 1; nr /= l; ny /= l; row[j] = [];
    for (let k = 0; k <= seg; k++) {
      const t = from + arc * k / seg, R = r * (leaf ? leaf(t, y) : 1);
      v.set(Math.cos(t) * R, y, Math.sin(t) * R).applyMatrix4(M); const p = [v.x, v.y, v.z];
      v.set(Math.cos(t) * nr, ny, Math.sin(t) * nr).applyMatrix3(nm).normalize();
      row[j][k] = B.v(p, [v.x, v.y, v.z], t * (uref || r) + uo, y, 0, 0, 0, mat);
    }
  }
  for (let j = 0; j < prof.length - 1; j++) for (let k = 0; k < seg; k++) B.q(row[j][k], row[j][k + 1], row[j + 1][k + 1], row[j + 1][k]);
}
function box(B, M, sx, sy, sz, mat = 0) {
  const nm = new THREE.Matrix3().getNormalMatrix(M), v = new THREE.Vector3(), s = [sx / 2, sy / 2, sz / 2], o = hash(sx * 1e3, sy * 1e3, sz * 1e3) * 40;
  for (let ax = 0; ax < 3; ax++) for (const sg of [-1, 1]) {
    const u = (ax + 1) % 3, w = (ax + 2) % 3, n = [0, 0, 0]; n[ax] = sg;
    v.set(...n).applyMatrix3(nm).normalize(); const nn = [v.x, v.y, v.z];
    const P = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const q = [0, 0, 0]; q[ax] = s[ax] * sg; q[u] = s[u] * a; q[w] = s[w] * b; v.set(...q).applyMatrix4(M); return [v.x, v.y, v.z]; });
    // uv au centre d'un bloc : pas de joint sur les pierres isolées
    B.quad(P, nn, [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [o + a * s[u], o + b * s[w]]), mat || 5);
  }
}

// moulure tournant le long d'un anneau
function cornice(B, { d, y, prof, sg, cond, ressaut = 0 }) {
  for (let i = 0; i < BAYS; i++) {
    if (!cond(thAt(i, 0.5))) continue;
    const fs = ressaut ? [0, 0.09, 0.12, 0.5, 0.88, 0.91, 1] : [0, 0.33, 0.67, 1];
    for (let k = 0; k < fs.length - 1; k++) for (let j = 0; j < prof.length - 1; j++) {
      const P = [[fs[k], j], [fs[k + 1], j], [fs[k + 1], j + 1], [fs[k], j + 1]];
      const [o0, h0] = prof[j], [o1, h1] = prof[j + 1], l = Math.hypot(o1 - o0, h1 - h0) || 1, no = (h1 - h0) / l, ny = -(o1 - o0) / l;
      const pts = P.map(([f, q]) => { const t = thAt(i, f), out = prof[q][0] + (ressaut && prof[q][0] > 0 && (f < 0.1 || f > 0.9) ? ressaut : 0), g = E(t, d + sg * out); return [g[0], y + prof[q][1], g[1]]; });
      const ns = P.map(([f]) => { const n = N(thAt(i, f), d); return [n[0] * no * sg, ny, n[1] * no * sg]; });
      B.quad(pts, ns, P.map(([f, q]) => [i * 6.6 + f * 6.6, y + q * 0.3]), 5);
    }
  }
}

export function buildMonument(antique = true) {
  ANT = antique;
  const B = new Builder(); B.seats = []; const E0 = ANT ? 0.035 : 0.14; B.erosion = E0;
  const rp = ringPlace(BAYS), m4 = new THREE.Matrix4();
  const eul = new THREE.Euler(), qt = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), ps = new THREE.Vector3();
  const drop = (x, y, z, rx, ry, rz) => m4.compose(ps.set(x, y, z), qt.setFromEuler(eul.set(rx, ry, rz)), one);
  // ----- façade : trois niveaux d'arcades et un attique -----
  const fac = [{ h: 10.4, s: 4.6, a: 0.56 }, { h: 10.6, s: 4.9, a: 0.56 }, { h: 9.8, s: 4.4, a: 0.54 }, { h: 5.4, s: 1.7, a: i => hash(i, 77) < 0.32 ? 0.26 : 0 }];
  const D0 = 39.6, D1 = 41.6;
  arcade(B, { bays: BAYS, place: rp, d0: D0, d1: D1, levels: fac, top: (i, f) => facadeTop(thAt(i, f)) });
  const ytop = [10.4, 21, 30.8];
  for (let l = 0; l < 3; l++) {
    const ok = t => facadeTop(t) > ytop[l] + 0.8;
    cornice(B, { d: D1 - 0.05, y: ytop[l], sg: 1, ressaut: 0.42, cond: ok, prof: [[0, -1.35], [0.16, -1.35], [0.16, -0.95], [0.24, -0.9], [0.24, -0.42], [0.5, -0.24], [0.72, -0.18], [0.72, 0.04], [0, 0.22]] });
    cornice(B, { d: D0 + 0.05, y: ytop[l], sg: -1, cond: ok, prof: [[0, -0.5], [0.22, -0.4], [0.3, -0.1], [0, 0.05]] });
    const y0 = l ? ytop[l - 1] + 0.15 : 0, H = ytop[l] - 1.35 - y0;
    const col = [[0.72, 0], [0.72, 0.3], [0.62, 0.36], [0.64, 0.5], [0.52, 0.62], [0.5, H * 0.4], [0.44, H - 1.25], [0.5, H - 1.2], [0.47, H - 1.1], [0.55, H - 0.7], [0.6, H - 0.45], [0.8, H - 0.14], [0.82, H]];
    for (let i = 0; i < BAYS; i++) {
      const t = TH[i]; if (facadeTop(t) < ytop[l] - 0.4 || !ok(TH[i] + 0.02)) continue;
      const g = E(t, D1), n = N(t, D1), a = Math.atan2(n[1], n[0]);
      m4.makeTranslation(g[0], y0, g[1]);
      B.erosion = ANT ? 0.02 : 0.05;
      lathe(B, col, m4, { seg: 14, from: a - 1.9, arc: 3.8, leaf: (q, y) => y > H - 1.1 && y < H - 0.05 ? 1 + 0.13 * Math.cos((q - a) * 8) : 1, mat: 5 });
      B.erosion = E0;
    }
  }
  // ----- murs intérieurs -----
  arcade(B, { bays: BAYS, place: rp, d0: 33.4, d1: 34.8, nc: 8, np: 2, c: 1.2, levels: ANT ? [{ h: 10.4, s: 5, a: 0.56 }, { h: 10.6, s: 5, a: 0.54 }, { h: 2.9, s: 1, a: 0 }] : [{ h: 10.4, s: 5, a: 0.56 }, { h: 10.6, s: 5, a: 0.54 }, { h: 8.5, s: 3.6, a: 0.5 }], top: (i, f) => ringCTop(thAt(i, f)) });
  arcade(B, { bays: BAYS, place: rp, d0: 24.2, d1: 25.5, nc: 8, np: 2, c: 1.2, levels: [{ h: 10.4, s: 5.4, a: 0.58 }, { h: ANT ? 7.9 : 8.8, s: 3.4, a: 0.5 }], top: (i, f) => ringBTop(thAt(i, f)) });
  arcade(B, { bays: BAYS, place: rp, d0: 12, d1: 13.2, nc: 8, np: 2, c: 1.1, levels: [{ h: 9, s: 4.6, a: 0.56 }, { h: ANT ? 1.1 : 3, s: 1.1, a: i => !ANT && i % 4 === 2 ? 0.36 : 0 }], top: (i, f) => ringATop(thAt(i, f)) });
  // podium de l'arène
  if (ANT) B.erosion = 0;                 // plaques de marbre : arêtes droites
  arcade(B, { bays: BAYS, place: rp, d0: 0, d1: 1.1, nc: 8, np: 2, c: 0.55, mat: ANT ? 7 : 0, skip: i => !ANT && inGate(thAt(i, 0.5)), levels: [{ h: 3.3, s: 1.45, a: i => ANT && (i % 32 === 0 || i % 32 === 31) ? 0.62 : i % 8 === 4 ? 0.46 : 0 }], top: (i, f) => { const t = thAt(i, f); return Math.abs(angDiff(t, BREACH)) < 0.22 ? 1.4 : 3.1 + 1.2 * ringNoise(t, 7, 12); } });
  B.erosion = E0;
  // ----- voûtes de la galerie de façade -----
  for (let l = 0; l < 2; l++) for (let i = 0; i < BAYS; i++) {
    const t = thAt(i, 0.5); if (Math.min(facadeTop(t), ringCTop(t) + 1) < ytop[l] + 1) continue;
    for (let k = 0; k < 3; k++) {
      const ta = thAt(i, k / 3), tb = thAt(i, (k + 1) / 3), a = 34.7, b = 39.7, seg = 6;
      for (let j = 0; j < seg; j++) {
        const q = [j, j + 1].map(z => { const an = Math.PI * z / seg; return { d: (a + b) / 2 - Math.cos(an) * (b - a) / 2, y: ytop[l] - 2.9 + Math.sin(an) * 2.3, nd: Math.cos(an), ny: -Math.sin(an) }; });
        const P = [[ta, q[0]], [tb, q[0]], [tb, q[1]], [ta, q[1]]];
        B.quad(P.map(([t, z]) => { const g = E(t, z.d); return [g[0], z.y, g[1]]; }), P.map(([t, z]) => { const n = N(t, z.d); return [n[0] * z.nd, z.ny, n[1] * z.nd]; }), P.map(([t, z]) => [t * 60, z.d + z.y]));
      }
      const P = [[ta, a], [tb, a], [tb, b], [ta, b]];
      B.quad(P.map(([t, d]) => { const g = E(t, d); return [g[0], ytop[l], g[1]]; }), [0, 1, 0], P.map(([t, d]) => [t * 60, d]));
    }
  }
  // ----- murs rayonnants qui portaient les gradins -----
  const cs = 1.35;
  for (let i = 0; i < BAYS; i++) {
    const t = TH[i]; const n = N(t, 20), ta = [-n[1], n[0]];
    const Hn = d => ANT ? slopeY(d) - 0.9 : Math.min(slopeY(d) - 0.45, facadeTop(t) + 1, slopeY(d) * (0.22 + 1.0 * noise(i * 0.9 + 4, d * 0.16)));
    const keep = (k, j) => { const d = 1.2 + (k + 0.5) * cs; return k >= 0 && d < 33.4 && (j + 0.5) * cs < Hn(d) + (ANT ? 0 : hash(i, k, 8) - 0.5); };
    const at = (d, y, o) => { const g = E(t, d); return [g[0] + ta[0] * o, y, g[1] + ta[1] * o]; };
    for (let k = 0; k < 24; k++) for (let j = 0; j < 20; j++) {
      if (!keep(k, j)) continue;
      const a = 1.2 + k * cs, b = a + cs, y = j * cs, z = y + cs, U = [[a, y], [b, y], [b, z], [a, z]];
      for (const s of [-1, 1]) B.quad(U.map(([d, h]) => at(d, h, s * 0.55)), [ta[0] * s, 0, ta[1] * s], U);
      const cap = (d1, y1, d2, y2, nn) => B.quad([at(d1, y1, -0.55), at(d1, y1, 0.55), at(d2, y2, 0.55), at(d2, y2, -0.55)], nn, [[0, d1 + y1], [1.1, d1 + y1], [1.1, d2 + y2], [0, d2 + y2]]);
      if (!keep(k, j + 1)) cap(a, z, b, z, [0, 1, 0]);
      if (!keep(k - 1, j)) cap(a, y, a, z, [-n[0], 0, -n[1]]);
      if (!keep(k + 1, j)) cap(b, y, b, z, [n[0], 0, n[1]]);
    }
  }
  // ----- gradins : blocs empilés, brisés ou absents -----
  const sect = (dA, dB, seed) => {
    const run = 0.76, R = Math.floor((dB - dA) / run), K = 256, H = new Float32Array(R * K);
    for (let r = 0; r < R; r++) for (let k = 0; k < K; k++) {
      const d = dA + r * run, t = (k + 0.5) / K * TAU, q = intact(t, d) + (hash(r, k >> 1, seed) - 0.5) * 0.16;
      let h = 0;
      if (q > 0 && !inGate(t)) { h = slopeY(d) + 0.1; if (q < 0.22) h -= hash(r, k, seed + 1) * 1.3 * (1 - q / 0.22) + 0.15; else if (hash(r, k, seed + 2) < 0.05) h -= 0.42; }
      if (ANT) {                         // gradins neufs, escaliers et vomitoires
        const st = k % 16 === 8, vo = seed > 100 && r < 3 && k % 32 === 24;
        h = vo ? slopeY(dA) - 0.95 : slopeY(d) + 0.1 - (st ? 0.21 : 0);
        if (!st && !vo && !(seed === 100 && Math.abs(angDiff(t, PULV)) < 0.13)) { const m = seed === 100 ? 1 : 2; for (let q = 0; q < m; q++) B.seats.push([(k + (q + 0.5) / m) / K * TAU, d + 0.42, h, hash(r * 2 + q, k, seed + 5)]); }
      }
      H[r * K + k] = h;
    }
    const h = (r, k) => r < 0 || r >= R ? 0 : H[r * K + ((k + K) % K)];
    for (let r = 0; r < R; r++) for (let k = 0; k < K; k++) {
      const y = h(r, k); if (!y) continue;
      const a = dA + r * run, b = a + run, t0 = k / K * TAU, t1 = (k + 1) / K * TAU;
      const p = (t, d, y) => { const g = E(t, d); return [g[0], y, g[1]]; }, n = N((t0 + t1) / 2, a), u0 = t0 * 40, u1 = t1 * 40;
      B.quad([p(t0, a, y), p(t1, a, y), p(t1, b, y), p(t0, b, y)], [0, 1, 0], [[u0, a], [u1, a], [u1, b], [u0, b]], 5);
      const low = z => Math.max(z, y - 2.6, ANT && seed === 100 && !r ? 2.8 : 0);
      const f = h(r - 1, k); if (f < y - 0.02) { const z = low(f); B.quad([p(t0, a, z), p(t1, a, z), p(t1, a, y), p(t0, a, y)], [-n[0], 0, -n[1]], [[u0, z], [u1, z], [u1, y], [u0, y]], 6, [[u0, z - y, 0], [u1, z - y, 0], [u1, 0, 0], [u0, 0, 0]]); }
      const g = h(r + 1, k); if (g < y - 0.02) { const z = low(g); B.quad([p(t0, b, z), p(t1, b, z), p(t1, b, y), p(t0, b, y)], [n[0], 0, n[1]], [[u0, z], [u1, z], [u1, y], [u0, y]], 5); }
      for (const s of [-1, 1]) { const q = h(r, k + s); if (q < y - 0.02) { const z = low(q), t = s < 0 ? t0 : t1; B.quad([p(t, a, z), p(t, b, z), p(t, b, y), p(t, a, y)], [-n[1] * s, 0, n[0] * s], [[a, z], [b, z], [b, y], [a, y]], 5); } }
      // sous-face visible depuis les galeries
      if (y > 4 && (r + k) % 1 === 0) B.quad([p(t0, a, y - 1.1), p(t1, a, y - 1.1), p(t1, b, y - 1.1), p(t0, b, y - 1.1)], [0, -1, 0], [[u0, a], [u1, a], [u1, b], [u0, b]]);
    }
  };
  sect(1.1, 12, 100); sect(13.2, 24.2, 200); sect(25.5, 33.4, 300);

  if (ANT) antiqueExtras(B, m4);
  else {
  // ----- fosse centrale et galeries souterraines -----
  const TX = TRENCH.x, TZ = TRENCH.z, DP = 4.2;
  for (const s of [-1, 1]) {
    arcade(B, { bays: 8, wrap: false, d0: 0, d1: 0.8, y0: -DP, c: 0.6, nc: 8, np: 2, levels: [{ h: DP, s: 1.75, a: 0.5 }], top: () => 9, place: (i, f, d) => ({ p: [-TX + (i + f) * TX / 4, s * (TZ + d)], n: [0, s] }) });
    const w = (z, n) => B.quad([[-TX, -DP, z], [TX, -DP, z], [TX, -0.2, z], [-TX, -0.2, z]], [0, 0, n], [[0, 0], [2 * TX, 0], [2 * TX, DP], [0, DP]]);
    w(s * (TZ + 3.4), -s);
    for (let i = 0; i <= 8; i++) for (const q of [-1, 1]) { const x = -TX + i * TX / 4 + q * 0.5; B.quad([[x, -DP, s * (TZ + 0.8)], [x, -DP, s * (TZ + 3.4)], [x, -0.2, s * (TZ + 3.4)], [x, -0.2, s * (TZ + 0.8)]], [q, 0, 0], [[0, 0], [2.6, 0], [2.6, DP], [0, DP]]); }
    B.quad([[s * TX, -DP, -TZ], [s * TX, -DP, TZ], [s * TX, 0, TZ], [s * TX, 0, -TZ]], [-s, 0, 0], [[0, 0], [4, 0], [4, DP], [0, DP]]);
    for (let k = 0; k < 20; k++) { m4.makeTranslation(-TX + (k + 0.5) * TX / 10, 0.09, s * (TZ + 0.3)); box(B, m4, 1.46, 0.34, 0.75); }
    for (let k = 0; k < 4; k++) { m4.makeTranslation(s * (TX + 0.3), 0.09, -1.8 + k * 1.2); box(B, m4, 0.75, 0.34, 1.16); }
  }
  for (let i = -15; i < 15; i++) for (let j = -5; j < 5; j++) { const P = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]]; B.quad(P.map(([x, z]) => [x * TX / 15, -DP, z * 1.1]), [0, 1, 0], P, 1); }

  // ----- blocs tombés, tambours de colonnes -----
  for (let i = 0; i < 230; i++) {
    const h = k => hash(i, k, 55), zone = i < 60 ? 0 : i < 130 ? 1 : 2;
    const t = zone === 1 ? BREACH + (h(1) - 0.5) * 0.62 : h(1) * TAU;
    const d = zone === 0 ? -0.8 - h(2) * h(2) * 4 : zone === 1 ? -3 + h(2) * 62 : 44 + h(2) * 14, g = E(t, d);
    if (zone === 0 && inGate(t)) continue;
    const sx = 0.5 + h(3) * 0.9, sy = 0.35 + h(4) * 0.4, sz = 0.45 + h(5) * 0.5;
    drop(g[0], sy * 0.38 + (zone === 1 ? groundY(g[0], g[1]) : 0), g[1], (h(6) - 0.5) * 0.7, h(7) * 6, (h(8) - 0.5) * 0.7); rock(B, m4, sx, sy, sz);
  }
  const drum = (x, z, len, r, ry, stand) => { if (stand) drop(x, 0, z, 0, ry, 0); else drop(x, r * 0.92, z, Math.PI / 2, 0, ry); lathe(B, [[0, 0], [r * 0.98, 0], [r, 0.05], [r, len * 0.5], [r * 0.97, len - 0.05], [r * 0.93, len], [0, len]], m4, { seg: 18, mat: 5 }); };
  drum(-21, -8.5, 2.6, 0.42, 0.5); drum(-18.6, -10.3, 1.3, 0.44, 1.9); drum(-23.5, -5.6, 1.9, 0.45, 0, true); drum(13, 13.2, 3.1, 0.42, 1.2); drum(17.5, 11.4, 1.1, 0.43, 0, true); drum(22, -7, 2.1, 0.42, 2.4);
  }
  // piédestal du casque
  B.erosion = 0.02;
  const PX = PEDESTAL.x, PZ = PEDESTAL.z;
  for (const [y, w, h] of [[0.12, 1.0, 0.24], [0.62, 0.72, 0.78], [1.06, 0.9, 0.12]]) { m4.makeTranslation(PX, y, PZ); box(B, m4, w, h, w); }

  // ----- ville au loin -----
  B.erosion = 0;
  for (let i = 0; i < 130; i++) {
    const h = k => hash(i, k, 91), t = h(1) * TAU, r = 118 + h(2) * 190, w = 8 + h(3) * 10, H = 3.2 + Math.floor(h(4) * 3) * 3, l = 7 + h(5) * 9;
    drop(Math.cos(t) * r * 1.1, H / 2 - 0.1, Math.sin(t) * r, 0, Math.round(h(6) * 3) * 0.5 + t, 0); box(B, m4, w, H, l, 3);
  }
  ground(B);
  return B;
}

export const PEDESTAL = { x: -4.9, z: 4.6, top: 1.12 };

// ---------- sol ----------
export function groundY(x, z) {
  if (ANT) return Math.hypot(x / ARENA.a, z / ARENA.b) < 1 ? (noise(x * 0.3 + 90, z * 0.3 + 90) - 0.5) * 0.10 + (noise(x * 1.3 + 40, z * 1.3 + 40) - 0.5) * 0.04 : 0;
  const ex = Math.hypot(x / ARENA.a, z / ARENA.b), d = (ex - 1) * 26;
  const n = noise(x * 0.35 + 90, z * 0.35 + 90), n2 = noise(x * 1.3 + 40, z * 1.3 + 40);
  if (ex < 1) { const near = Math.max(Math.abs(x) - TRENCH.x, Math.abs(z) - TRENCH.z); return ((n - 0.5) * 0.22 + (n2 - 0.5) * 0.06) * sstep(0.3, 2.5, near) + sstep(0.9, 1, ex) * 0.18 * n2; }
  if (d < 44) { const t = Math.atan2(z / (ARENA.b + d), x / (ARENA.a + d)); const gate = inGate(t) ? 0.05 : 1; return (sstep(0, 3, d) * sstep(44, 36, d) * (0.25 + n * n * 3.4) + (n2 - 0.5) * 0.25) * gate; }
  return (n2 - 0.5) * 0.05;
}
function ground(B) {
  const nrm = (x, z) => { const e = 0.3, a = groundY(x + e, z) - groundY(x - e, z), b = groundY(x, z + e) - groundY(x, z - e), l = Math.hypot(a, 2 * e, b); return [-a / l, 2 * e / l, -b / l]; };
  const put = (P, m) => B.quad(P.map(([x, z]) => [x, groundY(x, z), z]), P.map(([x, z]) => nrm(x, z)), P, m);
  // arène, percée de la fosse
  for (let x = -34; x < 34; x++) for (let z = -21; z < 21; z++) {
    if (!ANT && x >= -TRENCH.x && x < TRENCH.x && z >= -TRENCH.z && z < TRENCH.z) continue;
    if (Math.hypot((x + 0.5) / (ARENA.a + 1.2), (z + 0.5) / (ARENA.b + 1.2)) > 1.02) continue;
    put([[x, z], [x + 1, z], [x + 1, z + 1], [x, z + 1]], 1);
  }
  const ds = []; for (let d = 0.4; d < 44; d += 1.6) ds.push(d); ds.push(44, 47, 51, 56, 62, 72, 90, 130, 220, 420, 900);
  const K = 160;
  for (let i = 0; i < ds.length - 1; i++) for (let k = 0; k < K; k++) {
    const t0 = k / K * TAU, t1 = (k + 1) / K * TAU;
    put([E(t0, ds[i]), E(t1, ds[i]), E(t1, ds[i + 1]), E(t0, ds[i + 1])], ds[i] >= 44 ? 2 : 1);
  }
}

// ---------- olivier ----------
// pierre isolée aux arêtes usées
function rock(B, M, sx, sy, sz) {
  const nm = new THREE.Matrix3().getNormalMatrix(M), v = new THREE.Vector3(), s = [sx / 2, sy / 2, sz / 2], R = Math.min(...s) * 0.42, o = hash(sx * 1e3, sy * 1e3) * 40, G = [-1, -0.82, -0.3, 0.3, 0.82, 1];
  for (let ax = 0; ax < 3; ax++) for (const sg of [-1, 1]) {
    const u = (ax + 1) % 3, w = (ax + 2) % 3, id = [];
    for (const a of G) for (const b of G) {
      const q = [0, 0, 0]; q[ax] = s[ax] * sg; q[u] = s[u] * a; q[w] = s[w] * b;
      const c = q.map((x, i) => clamp(x, -s[i] + R, s[i] - R)), d = q.map((x, i) => x - c[i]), l = Math.hypot(...d) || 1, n = d.map(x => x / l);
      v.set(...c.map((x, i) => x + n[i] * R)).applyMatrix4(M); const p = [v.x, v.y, v.z]; v.set(...n).applyMatrix3(nm).normalize();
      id.push(B.v(p, [v.x, v.y, v.z], o + a * s[u], o + b * s[w], 0, 0, 0, 5));
    }
    for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) B.q(id[i * 6 + j], id[i * 6 + j + 1], id[i * 6 + j + 7], id[i * 6 + j + 6]);
  }
}

export function growOlive(B, x, z, s, seed, leaves, dens = 42, y0 = -0.1) {
  let id = seed * 1000; const R = () => hash(id++, 5, 5), up = new THREE.Vector3(0, 1, 0);
  B.erosion = 0;
  const tube = pts => {                 // branche continue, section noueuse
    const seg = pts[0].r > 0.08 ? 12 : 5, f = new THREE.Vector3(1, 0, 0), g = new THREE.Vector3(), d = new THREE.Vector3(), rows = []; let len = 0;
    pts.forEach((q, i) => {
      d.copy(pts[Math.min(i + 1, pts.length - 1)].p).sub(pts[Math.max(i - 1, 0)].p).normalize(); f.addScaledVector(d, -f.dot(d)).normalize(); g.crossVectors(d, f); if (i) len += q.p.distanceTo(pts[i - 1].p);
      rows.push(Array.from({ length: seg + 1 }, (_, k) => { const t = k / seg * TAU, w = seg > 5 ? 1 + 0.17 * Math.sin(t * 3 + seed + len) + 0.08 * Math.sin(t * 5 - len * 2) + (i === 0 && pts.base ? 0.5 : 0) : 1, c = Math.cos(t) * q.r * w, s = Math.sin(t) * q.r * w, n = [f.x * c + g.x * s, f.y * c + g.y * s, f.z * c + g.z * s], l = Math.hypot(...n); return B.v([q.p.x + n[0], q.p.y + n[1], q.p.z + n[2]], n.map(x => x / l), t * 0.16, len, 0, 0, 0, 4); }));
    });
    for (let i = 0; i < rows.length - 1; i++) for (let k = 0; k < seg; k++) B.q(rows[i][k], rows[i][k + 1], rows[i + 1][k + 1], rows[i + 1][k]);
  };
  const go = (p, dir, len, r, lvl) => {
    let a = p.clone(); const pts = [{ p: a.clone().addScaledVector(dir, lvl ? -r * 0.8 : 0), r }]; pts.base = lvl === 0; const n = lvl === 0 ? 5 : 3;
    for (let i = 0; i < n; i++) {
      dir.x += (R() - 0.5) * 0.55; dir.z += (R() - 0.5) * 0.55; dir.y += (R() - 0.35) * 0.25; dir.normalize();
      const b = a.clone().addScaledVector(dir, len / n), r1 = r * (1 - 0.3 / n * (i + 1) * (lvl ? 1.4 : 1)); pts.push({ p: b.clone(), r: lvl >= 3 ? r * (1 - 0.85 * (i + 1) / n) : r1 }); a = b;
      if (lvl >= 2) for (let k = 0; k < dens; k++) leaves.push([a.x + (R() + R() - 1) * 0.36 * s, a.y + (R() + R() - 0.95) * 0.3 * s, a.z + (R() + R() - 1) * 0.36 * s, (0.085 + R() * 0.055), R(), R(), R(), 0]);
    }
    tube(pts);
    if (lvl >= 3) return;
    const kids = lvl === 0 ? 5 : 4;
    for (let k = 0; k < kids; k++) { const an = (k + R() * 0.7) / kids * TAU, sp = lvl === 0 ? 0.85 : 0.95; go(a, new THREE.Vector3(Math.cos(an) * sp + dir.x * 0.4, 0.55 + R() * 0.45, Math.sin(an) * sp + dir.z * 0.4).normalize(), len * (0.62 + R() * 0.2), r * 0.52, lvl + 1); }
  };
  go(new THREE.Vector3(x, y0, z), new THREE.Vector3(0.12, 1, 0.05), 1.5 * s, 0.2 * s, 0);
  B.erosion = 0.03;
}
// ---------- éléments disparus : portique, loge, portes, trappes, mâts ----------
const PULV = -Math.PI / 2;
function antiqueExtras(B, m4) {
  const V = new THREE.Vector3(1, 1, 1), qy = new THREE.Quaternion(), yy = new THREE.Vector3(0, 1, 0), at = (x, y, z, a = 0) => m4.compose(new THREE.Vector3(x, y, z), qy.setFromAxisAngle(yy, a), V);
  const ring = (d0, y0, d1, y1, n, mat) => { for (let i = 0; i < BAYS; i++) for (let k = 0; k < 2; k++) { const a = thAt(i, k / 2), b = thAt(i, (k + 1) / 2), p = (t, d, y) => { const g = E(t, d); return [g[0], y, g[1]]; }, nn = t => { const q = N(t, d0); return [q[0] * n[0], n[1], q[1] * n[0]]; }; B.quad([p(a, d0, y0), p(b, d0, y0), p(b, d1, y1), p(a, d1, y1)], [nn(a), nn(b), nn(b), nn(a)], [[i * 6.6 + k * 3.3, 0], [i * 6.6 + k * 3.3 + 3.3, 0], [i * 6.6 + k * 3.3 + 3.3, 6], [i * 6.6 + k * 3.3, 6]], mat); } };
  const column = (x, y, z, H, r, mat = 7) => { at(x, y, z); lathe(B, [[r * 1.45, 0], [r * 1.45, 0.14], [r * 1.2, 0.2], [r * 1.25, 0.3], [r, 0.4], [r, H * 0.35], [r * 0.86, H - 0.85], [r, H - 0.82], [r * 0.95, H - 0.76], [r * 1.15, H - 0.45], [r * 1.3, H - 0.28], [r * 1.75, H - 0.06], [r * 1.75, H]], m4, { seg: 14, mat, uref: r, uo: (x * 3.7 + z * 5.3) % 40, leaf: (q, h) => h > H - 0.78 && h < H - 0.05 ? 1 + 0.14 * Math.cos(q * 8) : 1 }); };
  // galerie à colonnes au sommet des gradins
  ring(33.3, 23.9, 39.7, 23.9, [0, 1], 5);
  for (let i = 0; i < BAYS * 2; i++) { const t = thAt(i >> 1, (i % 2) / 2), g = E(t, 34.1); column(g[0], 23.9, g[1], 6.4, 0.33); }
  cornice(B, { d: 34.1, y: 31.4, sg: -1, cond: () => true, prof: [[-0.5, -1.1], [0.38, -1.1], [0.38, -0.7], [0.46, -0.66], [0.46, -0.3], [0.8, -0.1], [0.8, 0.12], [0, 0.2]] });
  ring(33.2, 31.5, 39.8, 34.4, [-0.4, 0.9], 9); ring(34.6, 30.4, 39.7, 30.4, [0, -1], 8);
  // couronnement et mâts
  ring(39.4, 36.2, 41.9, 36.2, [0, 1], 5); cornice(B, { d: 41.55, y: 36.2, sg: 1, cond: () => true, prof: [[0, -0.8], [0.3, -0.6], [0.75, -0.25], [0.75, 0.05], [0, 0.1]] });
  for (let i = 0; i < BAYS; i++) { const g = E(TH[i], 42.0); at(g[0], 33.2, g[1]); lathe(B, [[0, 0], [0.13, 0], [0.12, 4], [0.09, 8.2], [0.14, 8.3], [0, 8.5]], m4, { seg: 7, mat: 8 }); }
  // tablette du podium
  ring(-0.16, 3.42, 1.25, 3.42, [0, 1], 7); ring(-0.16, 3.2, -0.16, 3.42, [-1, 0], 7);
  // les portes de bois sont mobiles : voir portesArene
  for (let i = 0; i < 0; i++) if (i % 32 === 0 || i % 32 === 31 || i % 8 === 4) { const a = E(thAt(i, 0.12), 0.75), b = E(thAt(i, 0.88), 0.75), n = N(thAt(i, 0.5), 0); B.quad([[a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], 3.2, b[1]], [a[0], 3.2, a[1]]], [-n[0], 0, -n[1]], [[0, 0], [0, 2], [3.2, 2], [3.2, 0]], 8); }
  // trappes de l'arène, au-dessus des galeries souterraines
  for (let i = 0; i < 6; i++) { const x = -13 + i * 5.2; B.quad([[x - 1.3, 0, -1.3], [x + 1.3, 0, -1.3], [x + 1.3, 0, 1.3], [x - 1.3, 0, 1.3]].map(p => [p[0], 0.1, p[2]]), [0, 1, 0], [[0, 0], [2.6, 0], [2.6, 2.6], [0, 2.6]], 8); for (const [dx, dz, w, l] of [[0, -1.38, 2.9, 0.18], [0, 1.38, 2.9, 0.18], [-1.38, 0, 0.18, 2.6], [1.38, 0, 0.18, 2.6]]) { at(x + dx, 0.07, dz); box(B, m4, w, 0.16, l); } }
  // loge d'honneur
  const z = -ARENA.b - 3.1; at(0, 2.6, z); box(B, m4, 8.4, 5.2, 5.6, 7);
  for (const x of [-3.6, -1.2, 1.2, 3.6]) column(x, 5.2, z + 2.3, 4.4, 0.24); for (const x of [-3.6, 3.6]) column(x, 5.2, z - 2, 4.4, 0.24);
  at(0, 9.95, z); box(B, m4, 8.8, 0.7, 5.9, 7);
  const F = z + 2.95, Bk = z - 2.95; B.quad([[-4.6, 10.3, F], [4.6, 10.3, F], [0, 12.0, F], [0, 12.0, F]], [0, 0, 1], [[0.5, 0.5], [1, 0.5], [0.8, 0.8], [0.8, 0.8]], 7);
  for (const s of [-1, 1]) B.quad([[s * 4.8, 10.25, F + 0.15], [s * 4.8, 10.25, Bk], [0, 12.1, Bk], [0, 12.1, F + 0.15]], [s * 0.36, 0.93, 0], [[0, 0], [6, 0], [6, 5], [0, 5]], 9);
  // tentures pourpres
  const cloth = (x0, x1, y0, y1, zz) => { const n = 26; for (let i = 0; i < n; i++) { const f = k => { const u = k / n; return [mix(x0, x1, u), zz + 0.12 * Math.sin(u * 34), Math.cos(u * 34)]; }, a = f(i), b = f(i + 1); B.quad([[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]], [[-a[2] * 0.7, 0, 0.7], [-b[2] * 0.7, 0, 0.7], [-b[2] * 0.7, 0, 0.7], [-a[2] * 0.7, 0, 0.7]], [[a[0], 0], [b[0], 0], [b[0], 1], [a[0], 1]], 10); } };
  cloth(-4.1, 4.1, 3.0, 5.35, z + 2.98); cloth(-4, -2.9, 5.3, 9.6, z + 2.0); cloth(2.9, 4, 5.3, 9.6, z + 2.0); cloth(-3.6, 3.6, 5.3, 9.6, z - 2.3);
  for (let i = 0; i < BAYS; i++) if (i % 4 === 2 && Math.abs(angDiff(thAt(i, 0.5), PULV)) > 0.2) { const c = thAt(i, 0.5), n = N(c, 0), tn = [-n[1], n[0]], g = E(c, -0.24), w = 0.62; for (let k = 0; k < 6; k++) { const f = q => { const u = q / 6 * 2 - 1, o = 0.05 * Math.sin(u * 9); return [g[0] + tn[0] * u * w - n[0] * o, g[1] + tn[1] * u * w - n[1] * o]; }, a = f(k), b = f(k + 1); B.quad([[a[0], 1.0, a[1]], [b[0], 1.0, b[1]], [b[0], 3.3, b[1]], [a[0], 3.3, a[1]]], [-n[0], 0, -n[1]], [[k, 0], [k + 1, 0], [k + 1, 1], [k, 1]], 10); } }
  // jarres des oliviers
  // grands vases de terre cuite : pied tourné, godrons, panse, col à bourrelet torsadé, terre à l'intérieur
  const ctrl = [[.37, 0], [.385, .03], [.375, .065], [.325, .085], [.315, .115], [.36, .15], [.45, .25], [.535, .39], [.585, .53], [.595, .56], [.612, .575], [.612, .60], [.597, .615], [.602, .68], [.598, .75], [.612, .765], [.612, .79], [.592, .805], [.565, .87], [.525, .925], [.512, .955], [.535, .975], [.60, .985], [.635, 1.005], [.645, 1.035], [.63, 1.068], [.59, 1.08], [.545, 1.072], [.52, 1.045], [.505, .99], [.50, .93]];
  const prof = []; for (let i = 0; i < ctrl.length - 1; i++) for (let k = 0; k < 3; k++) prof.push([mix(ctrl[i][0], ctrl[i + 1][0], k / 3), mix(ctrl[i][1], ctrl[i + 1][1], k / 3)]); prof.push(ctrl.at(-1));
  POTS.forEach(([x, zz, s], n) => {
    at(x, 0, zz, n * 1.7); const k = (a, b, y) => sstep(a, a + .05, y) * (1 - sstep(b - .07, b, y)), hand = (q, y) => 1 + .010 * Math.sin(q * 2 + n) * y + .006 * Math.sin(q * 3 + 2 * n + y * 4);
    lathe(B, prof.map(q => [q[0] * s, q[1] * s]), m4, { seg: 168, mat: 11, uref: .6, uo: n * 3.6 * Math.PI, leaf: (q, Y) => { const y = Y / s; return hand(q, y) * (1 + .055 * k(.15, .55, y) * (Math.pow(Math.abs(Math.cos(q * 12)), .6) - .6) + .006 * k(.985, 1.09, y) * Math.sin(q * 28 + y * 40)); } });
    const top = []; for (let i = 0; i <= 10; i++) top.push([(1 - i / 10) * .515 * s, (.955 + .045 * Math.sin(i / 10 * 1.57)) * s]); lathe(B, top, m4, { seg: 40, mat: 12, uref: .5, leaf: (q, y) => 1 });
  });
}
// portes de l'arène, une par baie ouverte ; elles s'ouvrent vers l'intérieur du monument
export const portesArene = () => { const L = []; for (let i = 0; i < BAYS; i++) if (i % 32 === 0 || i % 32 === 31 || i % 8 === 4) { const a = E(thAt(i, .12), .62), b = E(thAt(i, .88), .62), n = N(thAt(i, .5), 0), w = Math.hypot(a[0] - b[0], a[1] - b[1]) / 2; L.push({ x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, axe: [n[0], n[1]], w, h: 3.2, bois: true, couloir: [w + .02, 2.78, 6] }); } return L; };
export const POTS = [[-10.6, 11.6, 1.1], [-1.2, 14.6, 1.1], [23.5, 7.6, 1.1]];
// guirlandes de laurier le long du podium
export function garlands(leaves, dens) {
  const n = 96; for (let i = 0; i < n; i++) for (let k = 0; k < dens; k++) { const h = j => hash(i, k, 60 + j), u = h(1), t = (i + u) / n * TAU, g = E(t, -0.24 - h(2) * 0.1); leaves.push([g[0], 3.22 - 0.42 * Math.sin(u * Math.PI) + (h(3) - 0.5) * 0.15, g[1], 0.08 + h(4) * 0.04, h(5), h(6), h(7), 1]); }
}
export function scatterShrubs(leaves) {
  for (let i = ANT ? 44 : 0; i < 74; i++) {
    const h = k => hash(i, k, 12), t = h(1) * TAU; if (inGate(t)) continue;
    const g = E(t, i < 44 ? -0.5 - h(2) * 0.7 : 42.6 + h(2) * 1.2), s = 0.25 + h(3) * 0.5, n = 50 + s * 130;
    for (let k = 0; k < n; k++) { const q = j => hash(i, k, 20 + j), a = q(1) * TAU, r = Math.sqrt(q(2)) * s, y = q(3); leaves.push([g[0] + Math.cos(a) * r, 0.05 + y * s * 1.25 * (1 - r / s * 0.5), g[1] + Math.sin(a) * r, 0.05 + q(4) * 0.07, q(5), q(6), q(7), 1]); }
  }
  if (!ANT) for (let i = 0; i < 260; i++) {        // touffes d'herbe sèche
    const h = k => hash(i, k, 13), t = h(1) * TAU, g = E(t, -0.4 - h(2) ** 3 * 14); if (Math.abs(g[0]) < TRENCH.x + 1 && Math.abs(g[1]) < TRENCH.z + 1) continue;
    for (let k = 0; k < 14; k++) { const q = j => hash(i, k, 40 + j); leaves.push([g[0] + (q(1) - 0.5) * 0.28, groundY(g[0], g[1]), g[1] + (q(2) - 0.5) * 0.28, 0.12 + q(3) * 0.16, q(4), q(5), q(6), 2]); }
  }
}
