// Géométrie du palais, en mètres. Patio au centre, salon d'apparat vers -z, salle à colonnes vers +z, jardin d'orangers autour.
// Reconstitution libre : colonnes et encadrements en Carrare, faïence, plafond peint d'après les photos de référence.
export const TAU = Math.PI * 2;
export function hash(x, y = 0, z = 0) { let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 2146483648); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
const mix = (a, b, t) => a + (b - a) * t, sm = t => t * t * (3 - 2 * t), clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export function noise(x, y, z = 0) { const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), u = sm(x - X), v = sm(y - Y), w = sm(z - Z), p = k => mix(mix(hash(X, Y, Z + k), hash(X + 1, Y, Z + k), u), mix(hash(X, Y + 1, Z + k), hash(X + 1, Y + 1, Z + k), u), v); return mix(p(0), p(1), w); }
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], nrm = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const M = { PLASTER: 0, FLOOR: 1, MARBLE: 2, STRIPE: 3, TEX: 4, DOOR: 5, VELVET: 6, GOLD: 7, CHROME: 8, POT: 9, BARK: 10, SOIL: 11, GRAVEL: 12, WATER: 13, DARK: 14, ROOF: 15, IRON: 16, PAPER: 17, WOOD: 18, GRASS: 19 };
const L = { SALON: 0, HALL: 1, BAND: 2, CEIL: 3, RUG1: 4, RUG2: 5, LACE: 6, INLAY: 7 };
export const ZONES = ['jardin', 'patio', 'salon', 'salle'];
export const SUN = nrm([0.60, 0.86, 0.34]);
export const ROOMS = [[-7.55, 7.55, -7.55, 7.55], [-.62, .62, -9.4, -7], [-.62, .62, 7, 9.4], [-4.95, 4.95, -19.1, -9.0], [-4.95, 4.95, 9.0, 19.0]];
export const CHANDELIERS = [[0, 4.35, -14.25, 1.15], [0, 4.45, 14.25, .95]];
export const POTS = [[-3.35, -3.35, 1], [3.35, -3.35, 1], [-3.35, 3.35, 1], [3.35, 3.35, 1], [-1.75, -7.2, .62], [1.75, -7.2, .62], [-1.75, 7.2, .62], [1.75, 7.2, .62]];
export const SOLIDS = [[0, 0, 1.75]];
// vantaux mobiles : zone, triangles, gond, direction ouverte (dessinée) et fermée
export const VANTAUX = [];

class Zone {
  constructor() { this.p = []; this.n = []; this.u = []; this.m = []; this.i = []; this.c = 0; }
  v(p, n, u, v, m, a = 0, b = 0) { this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]); this.u.push(u, v); this.m.push(m, a, b); return this.c++; }
  tri(a, b, c) { const P = this.p, g = k => [P[k * 3], P[k * 3 + 1], P[k * 3 + 2]], A = g(a), n = cross(sub(g(b), A), sub(g(c), A)); if (n[0] ** 2 + n[1] ** 2 + n[2] ** 2 < 1e-16) return; const N = this.n, s = [a, b, c].reduce((t, k) => t + n[0] * N[k * 3] + n[1] * N[k * 3 + 1] + n[2] * N[k * 3 + 2], 0); s < 0 ? this.i.push(a, c, b) : this.i.push(a, b, c); }
  quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }
  // surface paramétrée ; f(u,v) -> point, nf(u,v) -> normale (sinon différences finies, orientée par s)
  surf(f, nu, nv, uv, m, a, b, nf, s = 1) {
    const e = 1e-3, id = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv, p = f(u, v); let n; if (nf) n = nf(u, v); else { const u0 = Math.max(0, u - e), u1 = Math.min(1, u + e), v0 = Math.max(0, v - e), v1 = Math.min(1, v + e); let du = sub(f(u1, v), f(u0, v)), dv = sub(f(u, v1), f(u, v0)); if (Math.hypot(...du) < 1e-9) { const w = v < .5 ? v + .02 : v - .02; du = sub(f(u1, w), f(u0, w)); } n = nrm(cross(du, dv)); n = [n[0] * s, n[1] * s, n[2] * s]; } const q = uv(u, v, p); id.push(this.v(p, n, q[0], q[1], m, a, b)); }
    const w = nu + 1; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) this.quad(id[j * w + i], id[j * w + i + 1], id[(j + 1) * w + i + 1], id[(j + 1) * w + i]);
  }
  // panneau plan percé de trous [u0,u1,v0,v1]
  rect(o, U, V, lu, lv, m, { a = 0, b = 0, holes = [], st = .3, uv = (u, v) => [u, v], n } = {}) {
    const N = n || cross(U, V), cut = (l, k) => { const c = [0, l]; for (const h of holes) c.push(clamp(h[k], 0, l), clamp(h[k + 1], 0, l)); c.sort((x, y) => x - y); const r = [0]; for (const x of c) { const p = r[r.length - 1], d = x - p; if (d < 1e-5) continue; const q = Math.max(1, Math.ceil(d / st - .01)); for (let i = 1; i <= q; i++) r.push(p + d * i / q); } return r; };
    const X = cut(lu, 0), Y = cut(lv, 2), id = new Map(), g = (i, j) => { const k = i + j * 4096; if (!id.has(k)) { const q = uv(X[i], Y[j]); id.set(k, this.v(add(add(o, U, X[i]), V, Y[j]), N, q[0], q[1], m, a, b)); } return id.get(k); };
    for (let j = 0; j < Y.length - 1; j++) for (let i = 0; i < X.length - 1; i++) { const x = (X[i] + X[i + 1]) / 2, y = (Y[j] + Y[j + 1]) / 2; if (holes.some(h => x > h[0] && x < h[1] && y > h[2] && y < h[3])) continue; this.quad(g(i, j), g(i + 1, j), g(i + 1, j + 1), g(i, j + 1)); }
  }
  // boîte posée en (x,y,z), axes tournés de r autour de y, arêtes chanfreinées
  box(x, y, z, w, h, d, m, { r = 0, a = 0, b = 0, st = .4, bev = 0, bottom = true } = {}) {
    const c = Math.cos(r), s = Math.sin(r), X = [c, 0, -s], Y = [0, 1, 0], Z = [s, 0, c], neg = v => [-v[0], -v[1], -v[2]], C = [x, y + h / 2, z], o = { a, b, st }, e = bev;
    const face = (N, U, V, n, lu, lv) => this.rect(add(add(add(C, N, n / 2), U, -lu / 2 + e), V, -lv / 2 + e), U, V, lu - 2 * e, lv - 2 * e, m, { ...o, uv: (u, v) => [u + x * .7 + z * .3, v + y] });
    face(Z, X, Y, d, w, h); face(neg(Z), neg(X), Y, d, w, h); face(X, neg(Z), Y, w, d, h); face(neg(X), Z, Y, w, d, h); face(Y, X, neg(Z), h, w, d); if (bottom) face(neg(Y), X, Z, h, w, d);
    if (e) { const H = [w / 2, h / 2, d / 2], A = [X, Y, Z]; for (let k = 0; k < 3; k++) { const i = (k + 1) % 3, j = (k + 2) % 3; for (const si of [-1, 1]) for (const sj of [-1, 1]) { const at = (t, q) => add(add(add(C, A[k], t * (H[k] - e)), A[i], si * (H[i] - (q ? 0 : e))), A[j], sj * (H[j] - (q ? e : 0))); const n0 = A[j].map(v => v * sj), n1 = A[i].map(v => v * si), n = Math.max(1, Math.ceil(2 * H[k] / st)); let p = null; for (let t = 0; t <= n; t++) { const f = -1 + 2 * t / n, q = [this.v(at(f, 0), n0, f * H[k], 0, m, a, b), this.v(at(f, 1), n1, f * H[k], e, m, a, b)]; if (p) this.quad(p[0], q[0], q[1], p[1]); p = q; } } } }
  }
  lathe(x, y, z, pr, seg, m, { a = 0, b = 0, sx = 1, sz = 1, wob = null, crease = .75 } = {}) {
    if (seg === 8) { for (let k = 0; k < 8; k++) { const t = (k + .5) / 8 * TAU, a0 = k / 8 * TAU, a1 = (k + 1) / 8 * TAU, w = Math.cos(TAU / 16); let len = 0; for (let i = 0; i < pr.length - 1; i++) { const [r0, y0] = pr[i], [r1, y1] = pr[i + 1], l = Math.hypot(r1 - r0, y1 - y0) || 1, N = nrm([(y1 - y0) * Math.cos(t), -(r1 - r0) * w, (y1 - y0) * Math.sin(t)]), L0 = len; len += l; this.surf((u, v) => { const r = mix(r0, r1, v); return [x + r * mix(Math.cos(a0), Math.cos(a1), u), y + mix(y0, y1, v), z + r * mix(Math.sin(a0), Math.sin(a1), u)]; }, Math.max(1, Math.round(r0 * 3)), Math.max(1, Math.round(l * 4)), (u, v) => [u * r0 * .77 + k, L0 + v * l], m, a, b, () => N); } } return; }
    const n = pr.length, N = []; for (let i = 0; i < n - 1; i++) { const dr = pr[i + 1][0] - pr[i][0], dy = pr[i + 1][1] - pr[i][1], l = Math.hypot(dr, dy) || 1; N.push([dy / l, -dr / l]); }
    let len = 0; const ring = (i, nn) => { const r = []; for (let k = 0; k <= seg; k++) { const t = k / seg * TAU, c = Math.cos(t), s = Math.sin(t), q = pr[i][0] * (wob ? wob(t, pr[i][1]) : 1); r.push(this.v([x + c * q * sx, y + pr[i][1], z + s * q * sz], nrm([c * nn[0] / sx, nn[1], s * nn[0] / sz]), t / TAU * Math.max(.2, Math.round(pr[i][0] * 12.5) / 2), len, m, a, b)); } return r; };
    let top = null; for (let i = 0; i < n - 1; i++) { const pv = N[i - 1], nx = N[i + 1], j0 = pv && pv[0] * N[i][0] + pv[1] * N[i][1] > crease, j1 = nx && nx[0] * N[i][0] + nx[1] * N[i][1] > crease; const bot = j0 && top ? top : ring(i, j0 ? nrm([pv[0] + N[i][0], pv[1] + N[i][1], 0]) : N[i]); len += Math.hypot(pr[i + 1][0] - pr[i][0], pr[i + 1][1] - pr[i][1]); top = ring(i + 1, j1 ? nrm([nx[0] + N[i][0], nx[1] + N[i][1], 0]) : N[i]); for (let k = 0; k < seg; k++) this.quad(bot[k], bot[k + 1], top[k + 1], top[k]); }
  }
  tube(P, r, seg, m, { a = 0, b = 0, uS = 1, flat = 1 } = {}) {
    let f = [1, .013, .02], len = 0, prev = null; const R = typeof r === 'function' ? r : () => r;
    P.forEach((p, i) => { const d = nrm(sub(P[Math.min(i + 1, P.length - 1)], P[Math.max(i - 1, 0)])); if (Math.abs(f[0] * d[0] + f[1] * d[1] + f[2] * d[2]) > .95) f = [0, .02, 1]; f = nrm(add(f, d, -(f[0] * d[0] + f[1] * d[1] + f[2] * d[2]))); const g = cross(d, f); if (i) len += Math.hypot(...sub(p, P[i - 1])); const q = R(i / (P.length - 1)), row = []; for (let k = 0; k <= seg; k++) { const t = k / seg * TAU, n = [0, 1, 2].map(j => f[j] * Math.cos(t) + g[j] * Math.sin(t) * flat); row.push(this.v(add(p, n, q), nrm(n), k / seg * uS, len, m, a, b)); } if (prev) for (let k = 0; k < seg; k++) this.quad(prev[k], prev[k + 1], row[k + 1], row[k]); prev = row; });
  }
  // moulure : profil [[saillie, hauteur]...] tiré de A vers B ; out = direction de la saillie
  mold(A, B, out, pr, m, { a = 0, b = 0, st = .35, uv } = {}) {
    const D = sub(B, A), l = Math.hypot(...D), d = nrm(D), n = Math.ceil(l / st); let h = 0;
    for (let i = 0; i < pr.length - 1; i++) { const [o0, y0] = pr[i], [o1, y1] = pr[i + 1], q = Math.hypot(o1 - o0, y1 - y0); if (q < 1e-6) continue; const N = nrm(add([0, (o0 - o1), 0], out, (y1 - y0))), g = pr.sg || 1; let p = null; for (let k = 0; k <= n; k++) { const c = add(A, d, l * k / n), e0 = uv ? uv(l * k / n, h) : [l * k / n, h], e1 = uv ? uv(l * k / n, h + q) : [l * k / n, h + q], r = [this.v(add(add(c, out, o0), [0, y0, 0]), N.map(v => v * g), e0[0], e0[1], m, a, b), this.v(add(add(c, out, o1), [0, y1, 0]), N.map(v => v * g), e1[0], e1[1], m, a, b)]; if (p) this.quad(p[0], r[0], r[1], p[1]); p = r; } h += q; }
  }
  sphere(x, y, z, r, m, { a = 0, b = 0, sy = 1, seg = 12 } = {}) { this.surf((u, v) => [x + r * Math.sin(v * Math.PI) * Math.cos(u * TAU), y + r * sy * Math.cos(v * Math.PI), z + r * Math.sin(v * Math.PI) * Math.sin(u * TAU)], seg, seg >> 1, (u, v) => [u, v], m, a, b, (u, v) => nrm([Math.sin(v * Math.PI) * Math.cos(u * TAU), Math.cos(v * Math.PI) / sy, Math.sin(v * Math.PI) * Math.sin(u * TAU)])); }
}

// ---------- travée d'arc à claveaux noirs et blancs ----------
// o : milieu de la travée au sol, U : direction du mur, W : normale
function bay(Z, o, U, W, w, r, spring, top, th, { n = 17, ring = .40, back = true } = {}) {
  const hw = w / 2, H = top - spring, pt = (x, y, k) => add(add([o[0], spring + y, o[2]], U, x), W, k * th / 2), R2 = a => Math.min(r + ring, hw / Math.max(1e-6, Math.abs(Math.cos(a))), H / Math.max(1e-6, Math.sin(a)));
  const box = a => Math.min(hw / Math.max(1e-6, Math.abs(Math.cos(a))), H / Math.max(1e-6, Math.sin(a))), flip = (v, k) => [v[0] * k, v[1] * k, v[2] * k], ac = Math.atan2(H, hw);
  for (const k of back ? [1, -1] : [1]) {
    const Nn = flip(W, k);
    for (let i = 0; i < n; i++) { const a0 = i / n * Math.PI, a1 = (i + 1) / n * Math.PI; Z.surf((u, v) => { const a = mix(a0, a1, u), q = mix(r, R2(a), v); return pt(Math.cos(a) * q, Math.sin(a) * q, k * 1.02); }, 2, 2, (u, v) => [mix(a0, a1, u) * (r + .2), v * ring], M.STRIPE, i % 2, hash(i, o[0] * 7, o[2] * 7 + k), () => Nn); }
    const A = []; for (let i = 0; i <= n * 2; i++) A.push(i / n / 2 * Math.PI); A.push(ac, Math.PI - ac); A.sort((x, y) => x - y);
    let p = null; for (const a of A) { const q0 = R2(a), q1 = box(a), row = []; for (let j = 0; j <= 4; j++) { const q = mix(q0, q1, j / 4), x = Math.cos(a) * q, y = Math.sin(a) * q; row.push(Z.v(pt(x, y, k), Nn, x + hw, y + spring, M.PLASTER)); } if (p) for (let j = 0; j < 4; j++) Z.quad(p[j], row[j], row[j + 1], p[j + 1]); p = row; }
  }
  for (let i = 0; i < n; i++) { const a0 = i / n * Math.PI, a1 = (i + 1) / n * Math.PI; Z.surf((u, v) => { const a = mix(a0, a1, u); return pt(Math.cos(a) * r, Math.sin(a) * r, (v * 2 - 1) * 1.02); }, 2, 2, (u, v) => [mix(a0, a1, u) * r, v * th], M.STRIPE, i % 2, hash(i, 3, o[0] * 5 + o[2]), u => { const a = mix(a0, a1, u); return [-U[0] * Math.cos(a), -Math.sin(a), -U[2] * Math.cos(a)]; }); }
}
// ---------- colonne de Carrare, chapiteau à volutes et feuilles ----------
function column(Z, x, z, h, r = .17) {
  SOLIDS.push([x, z, r + .32]); const s = h * 7 + x * 3 + z; Z.box(x, 0, z, r * 3.1, .10, r * 3.1, M.MARBLE, { bev: .008, st: .3, a: s });
  Z.lathe(x, .10, z, [[r * 1.42, 0], [r * 1.5, .02], [r * 1.52, .045], [r * 1.42, .07], [r * 1.25, .08], [r * 1.18, .10], [r * 1.25, .125], [r * 1.36, .135], [r * 1.38, .155], [r * 1.30, .175], [r * 1.12, .185], [r * 1.05, .22]], 32, M.MARBLE, { a: s });
  const y0 = .30, y1 = h - .52, sh = []; for (let i = 0; i <= 14; i++) { const t = i / 14; sh.push([r * (1.02 - .17 * t * t + .03 * Math.sin(t * Math.PI)), y0 + (y1 - y0) * t]); } Z.lathe(x, 0, z, sh, 32, M.MARBLE, { a: s });
  const c = h - .50; Z.lathe(x, c, z, [[r * .86, -.02], [r * 1.02, 0], [r * 1.04, .02], [r * .95, .04], [r * .86, .05], [r * .9, .15], [r * 1.0, .25], [r * 1.22, .34], [r * 1.35, .37]], 28, M.MARBLE, { a: s });
  for (let k = 0; k < 8; k++) for (const [hh, off, w] of k % 2 ? [[.25, 0, .10]] : [[.17, 0, .095]]) { const t = k / 8 * TAU + TAU / 16, C = Math.cos(t), S = Math.sin(t); Z.surf((u, v) => { const q = (u - .5) * w * Math.sin(Math.PI * (.22 + .70 * v)) * (1 + .22 * Math.sin(v * 22)), o = r * (.90 + .20 * v) + .012 + .055 * v ** 5 + .012 * Math.cos((u - .5) * Math.PI), y = c + .05 + hh * (v - .16 * v ** 6); return [x + C * o - S * q, y, z + S * o + C * q]; }, 4, 7, (u, v) => [u * .1, v * .2], M.MARBLE, s, 0, null, -1); }
  for (let k = 0; k < 4; k++) { const t = k / 4 * TAU + TAU / 8, C = Math.cos(t), S = Math.sin(t), P = []; for (let i = 0; i <= 26; i++) { const q = i / 26, a = q * TAU * 1.6, R = .062 * (1 - q * .82), o = r * 1.36 + .035 - Math.cos(a) * R, y = c + .315 + Math.sin(a) * R; P.push([x + C * o, y, z + S * o]); } Z.tube(P, q => .020 * (1 - q * .4), 6, M.MARBLE, { a: s }); Z.sphere(x + C * (r * 1.36 + .035), c + .315, z + S * (r * 1.36 + .035), .024, M.MARBLE, { a: s, seg: 8 }); }
  Z.box(x, h - .13, z, r * 2.75, .055, r * 2.75, M.MARBLE, { bev: .008, a: s }); Z.box(x, h - .075, z, r * 3.0, .075, r * 3.0, M.MARBLE, { bev: .012, a: s });
}
// ---------- mur habillé : plinthe de marbre, faïence, bordures ----------
// bands : [[y0, y1, matière, couche, taille du motif, v0, v1]]
function wall(Z, o, U, len, bands, holes = [], st = .3) {
  const V = [0, 1, 0]; Z.rect(add(o, V, -1.2), U, V, len, 1.2, bands[0][2], { st: .6, holes: holes.filter(h => h[2] < .01).map(h => [h[0], h[1], 0, 1.2]) }); for (const [y0, y1, m, layer, size, v0 = 0, v1 = 1] of bands) { const hs = holes.map(h => [h[0], h[1], h[2] - y0, h[3] - y0]).filter(h => h[3] > 0 && h[2] < y1 - y0); const full = v1 - v0 < .99; const uv = m === M.TEX ? (u, v) => [u / size, full ? mix(v1, v0, v / (y1 - y0)) : (v + y0) / size] : (u, v) => [u + o[0] + o[2], v + y0]; Z.rect(add(o, V, y0), U, V, len, y1 - y0, m, { a: layer || 0, holes: hs, st, uv }); }
}
// embrasure traversant le mur, cadre de marbre, menuiserie
function opening(Z, o, U, W, h, th, { frame = M.MARBLE, win = true, side = 1 } = {}) {
  const [u0, u1, v0, v1] = h, w = u1 - u0, H = v1 - v0, V = [0, 1, 0], P = (u, v, k) => add(add(add(o, U, u), V, v), W, -k), nU = U.map(v => -v), nW = W.map(v => -v);
  Z.rect(P(u0, v0, 0), nW, V, th, H, M.PLASTER, { n: U }); Z.rect(P(u1, v0, 0), nW, V, th, H, M.PLASTER, { n: nU }); Z.rect(P(u0, v1, 0), U, nW, w, th, M.PLASTER, { n: [0, -1, 0] }); if (v0 > .05) Z.rect(P(u0, v0, 0), U, nW, w, th, M.MARBLE, { n: V });
  const r = Math.atan2(-U[2], U[0]), bx = (uc, v, k, bw, bh, bd, m, e = .012) => { const c = P(uc, v, k); Z.box(c[0], c[1], c[2], bw, bh, bd, m, { r, bev: e, st: .35, a: uc * 3 }); };
  const f = .17; for (const q of [u0 - f / 2, u1 + f / 2]) { bx(q, v0 < .05 ? 0 : v0 - .02, -.045, f, H + .02, .09, frame); bx(q, v0 < .05 ? 0 : v0 - .02, -.075, f * .35, H + .02, .07, frame); } bx((u0 + u1) / 2, v1, -.05, w + 2 * f, f, .10, frame); bx((u0 + u1) / 2, v1 + f, -.08, w + 2 * f + .12, .07, .18, frame, .02);
  if (win) { bx((u0 + u1) / 2, v0 - .09, -.08, w + 2 * f + .1, .07, .18, frame, .02); const k = th * .55, uc = (u0 + u1) / 2, b = .055; for (const q of [u0 + b / 2, u1 - b / 2, uc]) bx(q, v0, k, q === uc ? b * 1.5 : b, H, .06, M.DOOR, .008); for (const y of [0, H * .34, H * .67, H - b]) bx(uc, v0 + y, k, w, b * .8, .05, M.DOOR, .006); }
}
// ---------- fauteuils et canapés dorés, velours rouge ----------
function seat(Z, x, z, rot, w = .62) {
  const c = Math.cos(rot), s = Math.sin(rot), T = (a, y, b) => [x + c * a + s * b, y, z - s * a + c * b], R = v => nrm([c * v[0] + s * v[2], v[1], -s * v[0] + c * v[2]]), d = .56; SOLIDS.push(...Array.from({ length: Math.max(1, Math.round(w / .6)) }, (_, i, n = Math.max(1, Math.round(w / .6))) => { const p = T(((i + .5) / n - .5) * w, 0, 0); return [p[0], p[2], .55]; }));
  const pil = (cx, cy, cz, hx, hy, hz, e, dome = 0) => { const P = (u, v) => { const a = u * TAU, b = (v - .5) * Math.PI, S = (q, k) => Math.sign(q) * Math.abs(q) ** k, X = S(Math.cos(b), .45) * S(Math.cos(a), e), Y = S(Math.sin(b), .7), Zz = S(Math.cos(b), .45) * S(Math.sin(a), e); return T(cx + X * hx, cy + Y * hy + dome * Math.max(0, Y) * (1 - X * X) * (1 - Zz * Zz), cz + Zz * hz); }; Z.surf(P, 28, 10, (u, v) => [u * 2, v * .5], M.VELVET, 0, 0, (u, v) => { const a = u * TAU, b = (v - .5) * Math.PI, S = (q, k) => Math.sign(q) * Math.abs(q) ** k; return R([S(Math.cos(b), 1.55) * S(Math.cos(a), 2 - e) / hx * .1, S(Math.sin(b), 1.3) / hy * .1, S(Math.cos(b), 1.55) * S(Math.sin(a), 2 - e) / hz * .1]); }); };
  pil(0, .435, .02, w / 2 - .02, .055, d / 2 - .02, .35, .035); const rail = (p, r) => Z.tube(p.map(q => T(...q)), r, 8, M.GOLD);
  const e = []; for (let i = 0; i <= 32; i++) { const a = i / 32 * TAU, S = q => Math.sign(q) * Math.abs(q) ** .4; e.push([S(Math.cos(a)) * w / 2, .375 - .02 * Math.cos(a * 4), .02 + S(Math.sin(a)) * d / 2]); } rail(e, .032);
  const legs = w > 1 ? [-.5, 0, .5] : [-.5, .5]; for (const l of legs) for (const q of [1, -1]) { const lx = l * (w - .07), P = []; for (let i = 0; i <= 9; i++) { const t = i / 9; P.push([lx + Math.sign(l) * .035 * Math.sin(t * TAU) * (1 - t * .3), .37 * (1 - t) + .02, .02 + q * (d / 2 - .04) + q * (.05 * Math.sin(t * TAU * .95) + (q < 0 ? .05 * t : 0))]); } rail(P, t => .034 * (1 - .5 * t) + (t > .9 ? .012 : 0)); }
  // dossier en médaillon
  const by = .80, bh = .29, bw = w / 2 - (w > 1 ? .05 : .07), tilt = y => -.25 - (y - .45) * .20, E = w > 1 ? .55 : .92, O = (a, k = 1) => { const S = (q, m) => Math.sign(q) * Math.abs(q) ** m, y = by + S(Math.sin(a), E) * bh * k * (1 + (w > 1 ? .18 * Math.cos(a) ** 2 * -1 : 0)); return [S(Math.cos(a), E) * bw * k, y, tilt(y)]; };
  for (const q of [1, -1]) { const f = (u, v) => { const p = O(u * TAU, v * .97); p[2] += q * (.02 + .04 * Math.cos(v * Math.PI / 2)); return T(...p); }; Z.surf(f, 28, 6, (u, v) => [u, v * .3], M.VELVET, 0, 0, (u, v) => { const o = O(u * TAU, 1); return R([o[0] * v * .9 / bw, (o[1] - by) * v * .9 / bh + .1, q]); }); }
  const fr = []; for (let i = 0; i <= 40; i++) fr.push(O(i / 40 * TAU, 1.02)); rail(fr, .028); rail(fr.map(p => [p[0] * 1.05, by + (p[1] - by) * 1.07, p[2]]), .012); for (let i = -2; i <= 2; i++) { const p = T(i * .045, by + bh * 1.05 + .035 - Math.abs(i) * .012, tilt(by + bh)); Z.sphere(...p, .030 - Math.abs(i) * .005, M.GOLD, { seg: 8 }); }
  for (const q of [1, -1]) { rail([[q * bw * .8, .38, -.25], [q * bw * .8, .50, -.26], [q * bw * .72, by - bh * .9, tilt(by - bh)]], .02); if (w > .58) { rail([[q * (w / 2 - .01), .72, -.29], [q * (w / 2 + .03), .69, -.14], [q * (w / 2 + .04), .65, .06], [q * (w / 2 + .02), .62, .17], [q * (w / 2), .56, .20], [q * (w / 2 - .01), .50, .15], [q * (w / 2 - .02), .38, .13]], .019); pil(q * (w / 2 + .035), .695, -.04, .034, .022, .12, .6); } }
}
function pot(Z, x, z, s, leaves, fruits, seed) {
  SOLIDS.push([x, z, .62 * s + .28]); const y = 0; Z.lathe(x, y, z, [[0, .0], [.46 * s, .0], [.50 * s, .02], [.52 * s, .055], [.49 * s, .06], [.47 * s, .035], [.30 * s, .032]], 48, M.POT, { b: seed });          // soucoupe
  const pr = []; for (let i = 0; i <= 22; i++) { const t = i / 22; pr.push([s * (.31 + .20 * Math.pow(t, .75) + .018 * Math.sin(t * Math.PI)), s * (.04 + .62 * t)]); }
  const w = (t, h) => 1 + .006 * noise(Math.cos(t) * 3 + 9, Math.sin(t) * 3 + 9, h * 8 + seed) + .004 * Math.sin(t * 2 + seed);
  Z.lathe(x, y, z, [...pr.slice(0, 5), [pr[4][0] + .012 * s, pr[4][1] + .012 * s], [pr[4][0] + .014 * s, pr[4][1] + .03 * s], [pr[5][0] + .003, pr[4][1] + .044 * s], ...pr.slice(6)], 64, M.POT, { wob: w, b: seed });
  Z.lathe(x, y, z, [[.515 * s, .66 * s], [.545 * s, .672 * s], [.575 * s, .69 * s], [.590 * s, .72 * s], [.592 * s, .76 * s], [.580 * s, .79 * s], [.555 * s, .805 * s], [.520 * s, .806 * s], [.500 * s, .79 * s], [.490 * s, .74 * s], [.480 * s, .64 * s]], 64, M.POT, { wob: w, b: seed });
  { const P = []; for (let i = 0; i <= 160; i++) { const t = i / 160 * TAU; P.push([x + Math.cos(t) * .598 * s, .740 * s, z + Math.sin(t) * .598 * s]); } Z.tube(P, .011 * s, 5, M.POT, { b: seed }); }     // cordon torsadé
  const rad = h => { const t = clamp((h / s - .04) / .62, 0, 1); return s * (.31 + .20 * Math.pow(t, .75) + .018 * Math.sin(t * Math.PI)); };
  for (let k = 0; k < 5; k++) { const t0 = k / 5 * TAU + seed, P = []; for (let i = 0; i <= 14; i++) { const u = i / 14, t = t0 + u * TAU / 5, h = s * (.56 - .17 * Math.sin(u * Math.PI)), q = rad(h) + .006 * s; P.push([x + Math.cos(t) * q, h, z + Math.sin(t) * q]); if (i % 1 === 0 && i > 1 && i < 13) Z.sphere(x + Math.cos(t) * (q + .010 * s), h + (i % 2 ? .012 : -.012) * s, z + Math.sin(t) * (q + .010 * s), s * (.017 + .010 * Math.sin(u * Math.PI)), M.POT, { b: seed, seg: 7 }); } Z.tube(P, u => s * (.010 + .014 * Math.sin(u * Math.PI)), 6, M.POT, { b: seed }); const h = s * .565, q = rad(h) + .004; for (const [r, o] of [[.042, 0], [.020, .026]]) Z.sphere(x + Math.cos(t0) * (q + o * s), h, z + Math.sin(t0) * (q + o * s), r * s, M.POT, { b: seed, seg: 10 }); }
  Z.surf((u, v) => { const t = u * TAU, r = v * .492 * s, X = Math.cos(t) * r, Y = Math.sin(t) * r; return [x + X, s * (.70 + .045 * (1 - v) + .035 * (noise(X * 14 + 5, Y * 14 + 5, seed) - .5) * (1 - v ** 6)), z + Y]; }, 28, 9, (u, v) => [Math.cos(u * TAU) * v * .5 * s + x, Math.sin(u * TAU) * v * .5 * s + z], M.SOIL, 0, 0, null, 1);
  for (let i = 0; i < 26; i++) { const t = hash(i, seed, 1) * TAU, r = Math.sqrt(hash(i, seed, 2)) * .43 * s; Z.sphere(x + Math.cos(t) * r, .715 * s, z + Math.sin(t) * r, .008 + .014 * hash(i, seed, 3), M.GRAVEL, { seg: 6, sy: .7 }); }
  tree(Z, x, .70 * s, z, s, seed, leaves, fruits, s > .8 ? 1500 : 620);
}
export function tree(Z, x, y, z, s, seed, leaves, fruits, n, big = 1) {
  const R = i => hash(i, seed * 13 + 1, 77), H = 1.02 * s, cr = .80 * s, cy = y + H + cr * .62, P = []; for (let i = 0; i <= 9; i++) { const t = i / 9; P.push([x + .05 * s * Math.sin(t * 3 + seed), y - .04 + (H + .1 * s) * t, z + .04 * s * Math.sin(t * 2.3 + seed * 2)]); }
  Z.tube(P, t => s * (.052 - .016 * t + .03 * Math.exp(-t * 16)), 9, M.BARK, { uS: .3 }); const T = P[9];
  for (let k = 0; k < 7; k++) { const a = k / 7 * TAU + R(k), e = .5 + R(k + 9) * .9, L = cr * (.75 + .25 * R(k + 20)), Q = []; for (let i = 0; i <= 5; i++) { const t = i / 5; Q.push([T[0] + Math.cos(a) * Math.cos(e) * L * t + .04 * Math.sin(t * 7 + k), T[1] - .08 * s + Math.sin(e) * L * t * 1.15, T[2] + Math.sin(a) * Math.cos(e) * L * t]); } Z.tube(Q, t => s * .022 * (1 - .8 * t), 5, M.BARK, { uS: .15 }); }
  for (let i = 0; i < n; i++) { const a = R(i * 5 + 100) * TAU, b = R(i * 5 + 101) * 2 - 1, q = Math.sqrt(1 - b * b), lump = 1 + .16 * (noise(Math.cos(a) * q * 2.3 + 7, b * 2.3 + 7, Math.sin(a) * q * 2.3 + seed) - .5) * 2, r = cr * lump * Math.pow(R(i * 5 + 102), .22), d = [Math.cos(a) * q, b * .92, Math.sin(a) * q]; leaves.push([x + d[0] * r, cy + d[1] * r, z + d[2] * r, (.085 + .05 * R(i * 5 + 103)) * Math.sqrt(s) * big, d[0], d[1], d[2], R(i * 5 + 104), r / cr, y < .2 && s > 1.2 ? 1 : 0]); }
  for (let i = 0; i < 24 * Math.min(1, s); i++) { const a = R(i * 3 + 9000) * TAU, b = R(i * 3 + 9001) * 1.7 - .95, q = Math.sqrt(Math.max(0, 1 - b * b)), r = cr * (.90 + .1 * R(i * 3 + 9002)); fruits.push([x + Math.cos(a) * q * r, cy + b * .92 * r, z + Math.sin(a) * q * r, .034 + .008 * R(i)]); }
}

export function buildPalace() {
  SOLIDS.length = 1; const [G, P, S, H] = [new Zone(), new Zone(), new Zone(), new Zone()], leaves = [], fruits = [], X = [1, 0, 0], Z3 = [0, 0, 1], nX = [-1, 0, 0], nZ = [0, 0, -1], Y = [0, 1, 0];
  // =============== PATIO ===============
  P.rect([-8, 0, 8], X, nZ, 16, 16, M.FLOOR, { st: .4, uv: (u, v) => [u - 8, 8 - v] });
  const c3 = 3.4, sides = [[[0, 0, -5.1], X, Z3], [[0, 0, 5.1], nX, nZ], [[-5.1, 0, 0], nZ, X], [[5.1, 0, 0], Z3, nX]], SP = 3.05, TOP = 5.35;
  for (const [o, U, W] of sides) {
    for (const k of [-1, 0, 1]) bay(P, add(o, U, k * c3), U, W, c3, c3 / 2 - .235, SP, TOP, .42);
    const A = add(add(o, U, -5.1), W, .21), B = add(add(o, U, 5.1), W, .21);
    // corniche, frise de carreaux, auvent de tuiles vernissées
    P.mold(add(A, Y, 4.98), add(B, Y, 4.98), W, [[.005, 0], [.012, 0], [.012, .27], [.005, .27]], M.TEX, { a: L.BAND, uv: (u, v) => [u / 1.1, clamp(v, 0, .27) / .27 * .25] });
    P.mold(add(A, Y, 5.25), add(B, Y, 5.25), W, [[0, 0], [.03, .01], [.05, .05], [.05, .09], [.10, .12], [.14, .17], [.15, .22], [.15, .26], [.20, .26], [.20, .31], [0, .31]], M.MARBLE);
    const n = 60; P.surf((u, v) => add(add(add(A, U, u * 10.2), W, .34 * (1 - v) - .21 * v), Y, 5.60 + .34 * v + .022 * Math.abs(Math.sin(u * n * Math.PI))), n * 4, 3, (u, v) => [u * n, v * .6], M.ROOF, 0, 0, null, 1); P.surf((u, v) => add(add(add(A, U, u * 10.2), W, .34), Y, 5.56 + (.04 + .022 * Math.abs(Math.sin(u * n * Math.PI))) * v), n * 4, 1, (u, v) => [u * n, v * .05], M.ROOF, 0, 0, () => W);
    P.rect(add(add(A, W, -.21), Y, 5.94), U, Y, 10.2, .36, M.PLASTER, { n: W }); P.box(...add(add(o, Y, 6.28), W, -.12), Math.abs(U[0]) * 10.7 + Math.abs(U[2]) * .34, .07, Math.abs(U[2]) * 10.7 + Math.abs(U[0]) * .34, M.MARBLE, { bev: .01 });
  }
  for (const a of [-5.1, -1.7, 1.7, 5.1]) for (const b of [-5.1, -1.7, 1.7, 5.1]) if (Math.abs(a) > 5 || Math.abs(b) > 5) column(P, a, b, SP);
  // murs de la galerie
  const dado = [[0, .22, M.MARBLE], [.22, .46, M.TEX, L.BAND, 1, 0, .25], [.46, 2.26, M.TEX, L.HALL, .9], [2.26, 2.5, M.TEX, L.BAND, 1, 0, .25], [2.5, 2.58, M.MARBLE], [2.58, 3.38, M.TEX, L.LACE, .8], [3.38, 5.2, M.PLASTER]];
  const door = [6.95, 9.05, 0, 3.15], gw = [[[-8, 0, -8], X, Z3], [[8, 0, 8], nX, nZ], [[-8, 0, 8], nZ, X], [[8, 0, -8], Z3, nX]];
  gw.forEach(([o, U, W], k) => {
    const hs = k < 2 ? [door] : []; wall(P, o, U, 16, dado, hs); if (k < 2) opening(P, o, U, W, door, .7, { win: false });
    P.mold(add(o, Y, 5.0), add(add(o, U, 16), Y, 5.0), W, [[0, 0], [.04, .02], [.06, .08], [.13, .14], [.15, .2]], M.PLASTER);
    if (k > 1) for (const c of [3.4, 8, 12.6]) {         // portes closes des appartements
      const q = add(add(o, U, c), W, .02), r = Math.atan2(-U[2], U[0]), hh = 2.75; opening(P, add(o, W, .03), U, W, [c - .62, c + .62, 0, hh], .02, { win: false }); for (const e of [-1, 1]) leaf(P, add(q, U, e * .31), U, W, .6, hh - .02);
    }
    // plafond de bois peint à solives
    P.rect(add(add(o, Y, 5.2), W, 0), U, W, 16, 2.9, M.WOOD, { n: [0, -1, 0], a: 1 }); for (let i = 0; i < 24; i++) { const c = add(add(o, U, .35 + i * 15.3 / 23), W, 1.35); P.box(c[0], 5.05, c[2], Math.abs(W[0]) * 2.7 + Math.abs(U[0]) * .14, .15, Math.abs(W[2]) * 2.7 + Math.abs(U[2]) * .14, M.WOOD, { a: 2, bev: .008 }); }
  });
  // lanternes de cuivre
  for (const [x, z] of [[-6.55, 0], [6.55, 0], [0, -6.55], [0, 6.55], [-6.55, -6.55], [6.55, -6.55], [-6.55, 6.55], [6.55, 6.55]]) { P.tube([[x, 5.2, z], [x, 3.95, z]], .008, 5, M.GOLD); P.lathe(x, 3.35, z, [[0, 0], [.03, .01], [.05, .05], [.13, .10], [.15, .13], [.15, .15], [.13, .16]], 8, M.GOLD, { crease: .99 }); P.lathe(x, 3.35, z, [[.16, .44], [.16, .46], [.12, .50], [.07, .58], [.03, .62], [.015, .64]], 8, M.GOLD, { crease: .99 }); for (let k = 0; k < 8; k++) { const t = k / 8 * TAU; P.tube([[x + Math.cos(t) * .14, 3.5, z + Math.sin(t) * .14], [x + Math.cos(t) * .15, 3.8, z + Math.sin(t) * .15]], .007, 5, M.GOLD); } }
  // fontaine de marbre
  P.lathe(0, 0, 0, [[1.55, 0], [1.55, .06], [1.42, .08], [1.42, .14], [1.36, .16], [1.34, .38], [1.40, .42], [1.48, .44], [1.50, .48], [1.48, .52], [1.38, .53], [1.28, .52], [1.26, .48], [1.25, .14]], 8, M.MARBLE, { crease: .8 });
  P.lathe(0, 0, 0, [[1.27, .40], [.6, .40], [0, .40]], 40, M.WATER); P.lathe(0, 0, 0, [[.30, .12], [.30, .30], [.22, .36], [.12, .42], [.09, .55], [.13, .66], [.09, .76], [.12, .84], [.30, .90], [.52, 1.0], [.62, 1.09], [.65, 1.12], [.64, 1.145], [.60, 1.14], [.52, 1.07], [.30, .98], [0, .96]], 48, M.MARBLE, { wob: (t, h) => h > .88 && h < 1.2 ? 1 + .035 * Math.cos(t * 12) * clamp((h - .88) * 6, 0, 1) : 1 });
  P.lathe(0, 0, 0, [[.585, 1.105], [.3, 1.105], [0, 1.105]], 40, M.WATER, { a: 1 }); P.lathe(0, 0, 0, [[.05, 1.0], [.04, 1.12], [.055, 1.18], [.03, 1.24], [.02, 1.30], [0, 1.30]], 16, M.GOLD);
  POTS.forEach(([x, z, s], i) => pot(P, x, z, s, leaves, fruits, i + 1));

  // vantail vert sombre à filets dorés
  function leaf(Z, o, U, W, w, h) { const r = Math.atan2(-U[2], U[0]), bx = (u, v, k, a, b, d, m, e) => { const c = add(add(add(o, U, u), Y, v), W, k); Z.box(c[0], c[1], c[2], a, b, d, m, { r, bev: e, st: .4 }); }; bx(0, .01, 0, w, h, .05, M.DOOR, .006); for (const [y, q] of [[.10, .75], [.95, .28], [1.32, h - 1.45]]) for (const s of [1, -1]) { bx(0, y, s * .030, w * .80, q, .02, M.DOOR, .009); for (const [a, b, c, d] of [[0, 0, w * .72, .014], [0, q - .09, w * .72, .014]]) bx(a, y + .035 + b, s * .042, c, d, .010, M.GOLD, .003); for (const e of [-1, 1]) bx(e * w * .353, y + .035, s * .042, .014, q - .076, .010, M.GOLD, .003); } for (const s of [1, -1]) { const c = add(add(add(o, U, w * .42), Y, 1.12), W, s * .06); Z.sphere(...c, .026, M.GOLD, { seg: 10 }); } }
  // portes ouvertes du salon et de la salle
  for (const [Z, sg] of [[S, -1], [H, 1]]) for (const e of [-1, 1]) { const a = 1.42, U = [e * Math.cos(a), 0, sg * Math.sin(a)], W = [-U[2], 0, U[0]]; const i0 = Z.i.length; leaf(Z, add([e * 1.03, 0, sg * 8.72], U, .52), U, W, 1.02, 3.08); VANTAUX.push({ zone: sg < 0 ? 2 : 3, i0, i1: Z.i.length, x: e * 1.03, z: sg * 8.72, ouvert: Math.atan2(-U[2], U[0]), ferme: Math.atan2(0, -e) }); }

  // =============== SALON D'APPARAT ===============
  const z0 = -19.8, z1 = -8.7, D = z1 - z0; S.rect([-5.5, 0, z1], X, nZ, 11, D, M.FLOOR, { a: 1, st: .35, uv: (u, v) => [u - 5.5, z1 - v] });
  S.rect([-1.05, 0, -8], X, nZ, 2.1, .7, M.MARBLE, { a: 3 }); H.rect([-1.05, 0, 8.7], X, nZ, 2.1, .7, M.MARBLE, { a: 5 });
  const sal = [[0, .24, M.DARK], [.24, .30, M.MARBLE], [.30, 3.50, M.TEX, L.SALON, .72], [3.50, 3.84, M.TEX, L.BAND, 1.36, 0, .25], [3.84, 4.90, M.TEX, L.BAND, 2.1, .25, .75]];
  const wb = [[1.35, 2.75, .45, 3.05], [8.25, 9.65, .45, 3.05]], we = [[2.2, 3.6, .45, 3.05], [7.5, 8.9, .45, 3.05]];
  const SW = [[[-5.5, 0, z0], X, Z3, 11, wb], [[5.5, 0, z1], nX, nZ, 11, [[4.45, 6.55, 0, 3.15]]], [[-5.5, 0, z1], nZ, X, D, []], [[5.5, 0, z0], Z3, nX, D, we]];
  SW.forEach(([o, U, W, len, hs], k) => {
    wall(S, o, U, len, sal, hs, .28); for (const h of hs) opening(S, o, U, W, h, .8, { win: k !== 1, frame: k === 1 ? M.MARBLE : M.DOOR });
    const A = add(o, Y, 4.9), B = add(add(o, U, len), Y, 4.9); S.mold(A, B, W, [[0, 0], [.05, .01], [.08, .06], [.09, .10]], M.GOLD); S.mold(add(A, Y, .10), add(B, Y, .10), W, [[.09, 0], [.13, .08], [.22, .17], [.30, .21]], M.TEX, { a: L.BAND, uv: (u, v) => [u / 1.3, mix(.965, .765, clamp(v / .29, 0, 1))] }); S.mold(add(A, Y, .31), add(B, Y, .31), W, [[.30, 0], [.33, .01], [.34, .04], [.32, .07], [.30, .08]], M.GOLD);
    if (k !== 1) for (const h of hs) { // rideaux de velours et cantonnière
      const uc = (h[0] + h[1]) / 2, P0 = (u, y, k) => add(add([o[0], y, o[2]], U, u), W, k); for (const e of [-1, 1]) S.surf((u, v) => { const y = 3.32 * (1 - v) + .03 * v, tie = Math.exp(-(((y - 1.25) / .55) ** 2)), wd = mix(.42, .17, tie) * (y < 1.2 ? mix(1, .75, (1.2 - y) / 1.2) : 1), f = u * 6.5 * TAU; return P0(uc + e * (.93 - u * wd), y, .13 + .035 * Math.sin(f) * (1 - .55 * tie) + .02 * Math.sin(f * 2.3 + 1)); }, 44, 16, (u, v) => [u * .8, v * 3.3], M.VELVET, 1, 0, null, e);
      S.surf((u, v) => P0(uc + (u - .5) * 1.96, 3.42 - v * (.30 + .13 * Math.abs(Math.sin(u * 3 * Math.PI))), .19 + .022 * Math.sin(u * 22 * Math.PI) * v), 66, 4, (u, v) => [u * 2, v * .4], M.VELVET, 2, 0, null, -1); S.tube([P0(uc - 1.02, 3.42, .19), P0(uc + 1.02, 3.42, .19)], .03, 10, M.GOLD); for (const e of [-1, 1]) { S.sphere(...P0(uc + e * 1.05, 3.42, .19), .055, M.GOLD); const T = []; for (let i = 0; i <= 8; i++) { const t = i / 8 * Math.PI; T.push(P0(uc + e * (.93 - .085 - .11 * Math.cos(t)), 1.24, .13 + .075 * Math.sin(t))); } S.tube(T, .016, 6, M.GOLD); }
    }
  });
  // plafond-parasol octogonal
  const cz = (z0 + z1) / 2, hw = 5.2, yB = 5.28, yT = 7.9, V8 = k => { const t = TAU / 16 + k * TAU / 8, r = hw / Math.cos(TAU / 16); return [Math.cos(t) * r, Math.sin(t) * r]; };
  for (let k = 0; k < 8; k++) { const a = V8(k), b = V8(k + 1), f = (u, v) => { const q = Math.cos(v * Math.PI / 2 * .985), h = Math.sin(v * Math.PI / 2), bil = .10 * Math.sin(u * Math.PI) * Math.sin(v * Math.PI) ** .8; return [mix(a[0], b[0], u) * q, yB + (yT - yB) * h + bil, cz + mix(a[1], b[1], u) * q]; }; S.surf(f, 14, 20, (u, v) => [u, 1 - v], M.TEX, L.CEIL, 0, null, 1); const R = []; for (let i = 0; i <= 24; i++) { const p = f(0, i / 24); p[1] -= .01; R.push(p); } S.tube(R, t => .045 * (1 - .4 * t), 8, M.GOLD); const E = []; for (let i = 0; i <= 6; i++) { const p = f(i / 6, 0); E.push([p[0], p[1] + .0, p[2]]); } S.tube(E, .05, 8, M.GOLD); }
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const t = hw * Math.tan(TAU / 16), p = [[sx * hw, sz * t], [sx * hw, sz * hw], [sx * t, sz * hw]], id = p.map(q => S.v([q[0], yB, cz + q[1]], [0, -1, 0], q[0] / 2.1, .5 + (Math.abs(q[1]) - 3.6) / 6.5, M.TEX, L.BAND)); S.tri(...id); S.lathe(sx * 4.35, yB - .05, cz + sz * 4.35, [[0, 0], [.10, .0], [.16, .02], [.30, .025], [.34, .05]], 24, M.GOLD, { wob: q => 1 + .1 * Math.cos(q * 8) }); }
  for (const s of [-1, 1]) { S.rect([-5.5, 5.28, cz + s * 5.375], X, Z3, 11, .35, M.GOLD, { n: [0, -1, 0] }); S.rect([s * 5.35 - .15, 5.28, z0], X, Z3, .3, D, M.GOLD, { n: [0, -1, 0] }); }
  S.lathe(0, yT - .22, cz, [[0, 0], [.05, .0], [.08, .05], [.20, .07], [.26, .10], [.42, .13], [.50, .20], [.52, .24]], 48, M.GOLD, { wob: (t, y) => 1 + .09 * Math.cos(t * 12) * clamp(y * 8, 0, 1) });
  // cheminée et grand miroir ovale
  S.box(0, 0, z0 + .22, 1.75, 1.02, .44, M.DARK, { bev: .012 }); S.box(0, 1.02, z0 + .26, 2.0, .07, .56, M.DARK, { bev: .02 }); S.box(0, .02, z0 + .452, .86, .72, .012, M.IRON); for (const e of [-1, 1]) { S.lathe(e * .66, 0, z0 + .50, [[.08, 0], [.08, .08], [.055, .11], [.05, .82], [.075, .86], [.08, .94], [.09, 1.02]], 20, M.MARBLE); } S.box(0, 0, z0 + .75, 1.7, .03, .6, M.DARK, { bev: .006 }); S.box(0, .80, z0 + .455, .95, .04, .03, M.GOLD, { bev: .006 }); SOLIDS.push([-.5, z0 + .4, .9], [.5, z0 + .4, .9]);
  mirror(S, 0, 2.18, z0 + .05, .50, .72, Z3); mirror(S, -5.45, 2.35, cz, .62, .85, X);
  function mirror(Z, x, y, z, a, b, W) { const U = [W[2], 0, -W[0]], pt = (t, r, k, w = 0) => add(add(add([x, y, z], U, Math.cos(t) * (a * r + w)), Y, Math.sin(t) * (b * r + w)), W, k); Z.surf((u, v) => pt(u * TAU, v, .03), 40, 4, (u, v) => [u, v], M.CHROME, 1, 0, () => W); for (const [w, r, k] of [[.02, .022, .05], [.075, .034, .055], [.125, .018, .04]]) { const P = []; for (let i = 0; i <= 56; i++) P.push(pt(i / 56 * TAU, 1, k, w)); Z.tube(P, r, 8, M.GOLD); } for (let i = 0; i < 48; i++) Z.sphere(...pt(i / 48 * TAU, 1, .075, .072), .016, M.GOLD, { seg: 6 }); for (let k = -3; k <= 3; k++) { const p = pt(Math.PI / 2 + k * .13, 1, .06, .17 + (3 - Math.abs(k)) * .025); Z.sphere(...p, .045 - Math.abs(k) * .006, M.GOLD, { seg: 8 }); } for (const q of [-1, 1]) { const P = []; for (let i = 0; i <= 14; i++) { const t = i / 14; P.push(pt(Math.PI / 2 + q * (.35 + t * .5), 1, .06, .15 + .07 * Math.sin(t * Math.PI))); } Z.tube(P, t => .02 * (1 - .6 * t), 6, M.GOLD); } }
  // tapis
  const rug = (Z, x, z, w, l, layer, q = 0) => { const c = Math.cos(q), s = Math.sin(q); Z.surf((u, v) => { const a = (u - .5) * w, b = (v - .5) * l, e = Math.min(u, 1 - u, v, 1 - v); return [x + a * c + b * s, .004 + .010 * Math.min(1, e * 40) + .005 * noise(a * 1.7 + 9, b * 1.7 + 9, layer) * Math.min(1, e * 12), z - a * s + b * c]; }, 26, 34, (u, v) => [u, v], M.TEX, layer, 0, null, -1); };
  rug(S, 0, -11.75, 3.3, 4.4, L.RUG1); rug(S, 0, -16.35, 3.3, 4.4, L.RUG2); rug(S, -3.45, -14.1, 2.7, 6.2, L.RUG2, .012); rug(S, 3.45, -14.2, 2.7, 6.2, L.RUG1, -.01);
  // sièges
  seat(S, -1.55, z0 + .75, 0, .7); seat(S, 1.55, z0 + .75, 0, .7); for (const x of [-2.75, -4.0, 2.75, 4.0]) seat(S, x, z0 + .78, 0, .56); for (const z of [-17.2, -11.2]) { seat(S, -4.9, z, Math.PI / 2, 1.7); } for (const z of [-15.6, -12.9]) seat(S, -4.92, z, Math.PI / 2, .7); seat(S, 4.9, -14.25, -Math.PI / 2, 1.75); for (const z of [-17.8, -10.3]) seat(S, 4.92, z, -Math.PI / 2, .7); seat(S, -3.4, -9.4, Math.PI, .7); seat(S, 3.4, -9.4, Math.PI, .7);
  // guéridon de marbre du traité
  const gz = -14.25; SOLIDS.push([0, gz, .85]); S.lathe(0, 0, gz, [[.40, 0], [.42, .03], [.38, .07], [.22, .11], [.12, .16], [.08, .26], [.10, .42], [.13, .50], [.09, .58], [.10, .66], [.22, .72], [.30, .735]], 40, M.GOLD, { wob: (t, y) => y < .1 ? 1 + .16 * Math.cos(t * 3) : 1 + .05 * Math.cos(t * 8) }); S.lathe(0, 0, gz, [[.30, .735], [.52, .74], [.545, .75], [.55, .765], [.545, .78], [.52, .785], [0, .786]], 56, M.MARBLE, { a: 9 });
  S.surf((u, v) => [(u - .5) * .32 + .05, .790 + .010 * (Math.abs(u - .5) * 2) ** 3 + .004 * Math.sin(v * 5), gz + .02 + (v - .5) * .42], 10, 10, (u, v) => [u, v], M.PAPER, 0, 0, null, -1); S.lathe(-.26, .786, gz - .10, [[.05, 0], [.055, .01], [.05, .03], [.035, .05], [.03, .06], [.034, .065]], 24, M.CHROME); S.tube([[-.25, .83, gz - .10], [-.20, .95, gz - .13], [-.12, 1.07, gz - .15]], t => .003 + .010 * Math.sin(t * Math.PI) * t, 6, M.PAPER, { a: 1, flat: .25 });
  // plateau, aiguière et vases chromés
  const ew = (Z, x, y, z, s) => { Z.lathe(x, y, z, [[.055, 0], [.06, .01], [.03, .03], [.022, .05], [.06, .09], [.085, .14], [.08, .19], [.045, .24], [.026, .29], [.024, .34], [.035, .37], [.03, .375], [.018, .36]].map(q => [q[0] * s, q[1] * s]), 36, M.CHROME); Z.tube(Array.from({ length: 13 }, (_, i) => { const t = i / 12; return [x + s * (.03 + .09 * Math.sin(t * Math.PI)), y + s * (.35 - .19 * t), z]; }), .007 * s, 7, M.CHROME); Z.tube([[x - .075 * s, y + .15 * s, z], [x - .12 * s, y + .20 * s, z], [x - .13 * s, y + .29 * s, z], [x - .16 * s, y + .33 * s, z]], t => .014 * s * (1 - .55 * t), 8, M.CHROME); };
  ew(S, -.55, 1.09, z0 + .28, 1); ew(S, .55, 1.09, z0 + .28, -1 + 2);
  for (const [x, z] of [[-3.75, -14.25], [3.65, -14.25], [-3.75, -17.2], [-3.75, -11.2]]) { SOLIDS.push([x, z, .5]); S.lathe(x, .50, z, [[0, 0], [.30, 0], [.31, .012], [.31, .03], [.30, .04], [0, .041]], 36, M.MARBLE, { a: x + z }); S.lathe(x, .46, z, [[.27, 0], [.30, .01], [.30, .04]], 36, M.GOLD); for (let k = 0; k < 3; k++) { const t = k / 3 * TAU + .5; S.tube([[x + Math.cos(t) * .24, .47, z + Math.sin(t) * .24], [x + Math.cos(t) * .16, .30, z + Math.sin(t) * .16], [x + Math.cos(t) * .17, .12, z + Math.sin(t) * .17], [x + Math.cos(t) * .25, .02, z + Math.sin(t) * .25]], q => .020 - .008 * q, 8, M.GOLD); } S.lathe(x, .541, z, [[0, 0], [.19, 0], [.215, .012], [.22, .018], [.21, .018], [.18, .006], [0, .006]], 40, M.CHROME); ew(S, x, .547, z - .05, .62); for (const k of [0, 1, 2]) { const t = k * 1.1 + .6; S.lathe(x + Math.cos(t) * .12, .547, z + Math.sin(t) * .12, [[.014, 0], [.016, .004], [.024, .03], [.027, .045], [.024, .045], [.018, .02], [0, .012]], 18, k % 2 ? M.GOLD : M.CHROME); } }

  // =============== SALLE À COLONNES ===============
  const h0 = 8.7, h1 = 19.8, HD = h1 - h0; H.rect([-5.5, 0, h1], X, nZ, 11, HD, M.FLOOR, { a: 0, st: .35, uv: (u, v) => [u - 5.5, h1 - v] });
  const hal = [[0, .52, M.MARBLE], [.52, .72, M.TEX, L.BAND, .8, 0, .25], [.72, 3.0, M.TEX, L.HALL, .95], [3.0, 3.24, M.TEX, L.BAND, 1, 0, .25], [3.24, 3.32, M.MARBLE], [3.32, 6, M.PLASTER]];
  const ws = [[1.15, 2.45, .95, 2.75], [4.9, 6.2, .95, 2.75], [8.6, 9.9, .95, 2.75]], we2 = [[.75, 1.95, .95, 2.75], [9.05, 10.25, .95, 2.75]];
  [[[-5.5, 0, h1], X.map(v => v), nZ, 11, we2], [[-5.5, 0, h0], X, Z3, 11, [[4.45, 6.55, 0, 3.15]]], [[5.5, 0, h0], Z3, nX, HD, ws], [[-5.5, 0, h1], nZ, X, HD, []]].forEach(([o, U, W, len, hs], k) => {
    const UU = k === 0 ? nX : U, oo = k === 0 ? [5.5, 0, h1] : o; wall(H, oo, UU, len, hal, hs, .28); for (const h of hs) opening(H, oo, UU, W, h, .8, { win: k !== 1 });
    H.mold(add(oo, Y, 5.72), add(add(oo, UU, len), Y, 5.72), W, [[0, 0], [.03, .01], [.05, .05], [.05, .08], [.12, .13], [.18, .20], [.19, .24], [.24, .24], [.24, .28]], M.PLASTER); if (k > 1) { // banquette à arcatures
      const m = add(add(oo, UU, len / 2), W, .24); H.box(m[0], .46, m[2], .52, .07, HD - .1, M.MARBLE, { bev: .015 }); for (let i = 0; i <= 26; i++) { const c = add(add(oo, UU, .15 + i * (HD - .3) / 26), W, .40); H.lathe(c[0], 0, c[2], [[.05, 0], [.05, .04], [.03, .06], [.035, .2], [.05, .28], [.03, .36], [.06, .42], [.06, .46]], 10, M.MARBLE); } }
  });
  for (let i = -5; i <= 5; i++) for (const s of [-1, 1]) SOLIDS.push([s * 5.3, 14.25 + i, .62]);
  const cx = 2.3, bz = 3.7, cl = [12.4, 16.1]; for (const z of cl) for (const s of [-1, 1]) column(H, s * cx, z, 3.2, .16);
  for (const s of [-1, 1]) { for (let i = 0; i < 3; i++) bay(H, [s * cx, 0, h0 + bz * (i + .5)], [0, 0, -s], [s, 0, 0], bz, bz / 2 - .235, 3.2, 6, .40); for (const z of cl) bay(H, [s * 3.9, 0, z], X, Z3, 3.2, 1.36, 3.2, 6, .38, { n: 15 }); for (const z of [h0 + .11, h1 - .11]) { H.box(s * cx, 0, z, .42, 3.2, .22, M.MARBLE, { bev: .012 }); H.box(s * cx, 3.06, z, .56, .14, .32, M.MARBLE, { bev: .02 }); } for (const z of cl) H.box(s * 5.42, 2.75, z, .22, .45, .46, M.MARBLE, { bev: .03 }); }
  for (const z of cl) bay(H, [0, 0, z], X, Z3, cx * 2, cx - .235, 3.2, 6, .40, { n: 21 });
  H.rect([-5.5, 6, h0], X, Z3, 11, HD, M.TEX, { n: [0, -1, 0], a: L.LACE, st: .4, uv: (u, v) => [u / 1.2, v / 1.2] });
  for (let i = 0; i < 3; i++) H.lathe(0, 5.9, h0 + bz * (i + .5), [[0, 0], [.12, 0], [.16, .02], [.3, .03], [.36, .05], [.60, .055], [.66, .08], [.7, .1]], 32, M.PLASTER, { wob: t => 1 + .05 * Math.cos(t * 16) });
  // grande niche de marbres polychromes
  const N0 = h1 - .02; bay(H, [0, 0, h1 - .10], X, nZ, 4.18, 1.68, 3.25, 5.7, .20, { n: 19, back: false, ring: .36 });
  H.surf((u, v) => { const x = (u - .5) * 3.36, top = 3.25 + Math.sqrt(Math.max(0, 1.68 ** 2 - x * x)); return [x, .52 + (top - .52) * v, N0]; }, 24, 16, (u, v) => [(u - .5) * 3.36 / 1.4, v * 3.9 / 1.4], M.TEX, L.INLAY, 0, () => nZ);
  for (const s of [-1, 1]) { H.box(s * 1.86, 0, h1 - .14, .36, 3.12, .28, M.MARBLE, { bev: .012 }); H.box(s * 1.86, 3.10, h1 - .17, .46, .15, .34, M.MARBLE, { bev: .02 }); H.lathe(s * 1.12, .52, h1 - .20, [[.10, 0], [.10, .05], [.075, .08], [.065, 1.55], [.09, 1.60], [.12, 1.72], [.12, 1.78]], 20, M.MARBLE, { a: s }); }
  H.surf((u, v) => { const t = u * Math.PI, r = 1 + .02 * Math.cos(t * 18) * v; return [Math.cos(t) * .92 * Math.cos((1 - v) * Math.PI / 2) * r, 2.32 + Math.sin(t) * .92 * Math.cos((1 - v) * Math.PI / 2) * r, N0 - .16 - .0 * v + .15 * Math.sin((1 - v) * Math.PI / 2) - .02 * Math.abs(Math.cos(t * 9)) * v]; }, 54, 9, (u, v) => [u * 2, v], M.MARBLE, 4, 0, null, 1); { const Q = []; for (let i = 0; i <= 32; i++) { const t = i / 32 * Math.PI; Q.push([Math.cos(t) * 1.02, 2.30 + Math.sin(t) * 1.02, h1 - .18]); } H.tube(Q, .075, 10, M.MARBLE, { a: 2 }); } H.box(0, .52, h1 - .20, 2.6, .06, .36, M.MARBLE, { bev: .015 }); H.rect([.92, .58, h1 - .05], nX, Y, 1.84, 1.76, M.TEX, { a: L.INLAY, n: nZ, uv: (u, v) => [u / .92, v / .88] });
  ew(H, 0, .58, h1 - .22, 1.9); ew(H, -.5, .58, h1 - .22, 1.2); ew(H, .5, .58, h1 - .22, 1.2);
  rug(H, 0, 14.25, 2.6, 5.4, L.RUG1);
  for (const [x, y, z, s] of CHANDELIERS) { const Z = z < 0 ? S : H, top = z < 0 ? 7.72 : 5.95; Z.tube([[x, top, z], [x, y + .75 * s, z]], .012, 6, M.GOLD); }

  // =============== EXTÉRIEUR ===============
  const shell = (x0, x1, a0, a1, h, wins) => { const sd = [[[x0, 0, a1], X, x1 - x0], [[x1, 0, a1], nZ, a1 - a0], [[x1, 0, a0], nX, x1 - x0], [[x0, 0, a0], Z3, a1 - a0]]; sd.forEach(([o, U, l], k) => { const hs = wins[k] || []; G.rect(o, U, Y, l, h, M.PLASTER, { holes: hs, st: .8 }); const W = cross(U, Y); G.mold(add(o, Y, h - .5), add(add(o, U, l), Y, h - .5), W, [[0, 0], [.06, .04], [.08, .14], [.2, .22], [.24, .32], [.24, .42], [0, .5]], M.PLASTER, { st: 1 }); for (const q of hs) if (q[2] > .1) for (const [a, b, c, d] of [[q[0] - .16, q[0], q[2], q[3]], [q[1], q[1] + .16, q[2], q[3]], [q[0] - .16, q[1] + .16, q[3], q[3] + .2]]) { const m = add(add(add(o, U, (a + b) / 2), Y, c), W, .03); G.box(m[0], m[1], m[2], Math.abs(U[0]) * (b - a) + Math.abs(U[2]) * .08, d - c, Math.abs(U[2]) * (b - a) + Math.abs(U[0]) * .08, M.MARBLE, { st: 1 }); } }); };
  const mir = (hs, o, l) => hs.map(h => [l - (h[1] + o), l - (h[0] + o), h[2], h[3]]);
  const dr = [5.25, 7.35, 0, 3.15], dp = [7.55, 9.65, 0, 3.15]; shell(-8.6, 8.6, -8.6, 8.6, 6.35, [[dp], [], [dp], []]); shell(-6.3, 6.3, -20.6, -8.6, 6.0, [[dr], mir(we, .8, 12), mir(wb, .8, 12.6), []]); shell(-6.3, 6.3, 8.6, 20.6, 6.5, [we2.map(h => [12.6 - (h[1] + .8), 12.6 - (h[0] + .8), h[2], h[3]]), mir(ws, .1, 12), [dr], []]);
  for (const [x0, x1, a0, a1, y] of [[-6.3, 6.3, 8.6, 20.6, 6.5], [-8.6, 8.6, -8.6, -5.3, 6.35], [-8.6, 8.6, 5.3, 8.6, 6.35], [-8.6, -5.3, -5.3, 5.3, 6.35], [5.3, 8.6, -5.3, 5.3, 6.35], [-6.3, 6.3, -20.6, cz - 5.2, 6.0], [-6.3, 6.3, cz + 5.2, -8.6, 6.0], [-6.3, -5.2, cz - 5.2, cz + 5.2, 6.0], [5.2, 6.3, cz - 5.2, cz + 5.2, 6.0]]) G.rect([x0, y, a1], X, nZ, x1 - x0, a1 - a0, M.PLASTER, { st: 1, a: 1 });
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const t = 5.2 * Math.tan(TAU / 16) - .1; G.tri(...[[sx * 5.25, sz * t], [sx * 5.25, sz * 5.25], [sx * t, sz * 5.25]].map(q => G.v([q[0], 6.01, cz + q[1]], Y, q[0], q[1], M.PLASTER, 1))); }
  for (let k = 0; k < 8; k++) { const a = V8(k).map(v => v * 1.07), b = V8(k + 1).map(v => v * 1.07); G.surf((u, v) => { const q = Math.cos(v * Math.PI / 2 * .99); return [mix(a[0], b[0], u) * q, 5.75 + 2.75 * Math.sin(v * Math.PI / 2), cz + mix(a[1], b[1], u) * q]; }, 6, 14, (u, v) => [(u - .5) * (1 - v) * 17, v * 6], M.ROOF, 0, 0, null, -1); } G.lathe(0, 8.6, cz, [[.16, 0], [.10, .12], [.18, .26], [.05, .42], [.10, .52], [.02, .66], [.01, .95]], 14, M.GOLD);
  const gx = 9; { const st = 3; for (const [x0, x1, a0, a1] of [[-60, 60, -60, -20.6], [-60, 60, 20.6, 60], [-60, -8.6, -20.6, 20.6], [8.6, 60, -20.6, 20.6], [-8.6, -6.3, -20.6, -8.6], [6.3, 8.6, -20.6, -8.6], [-8.6, -6.3, 8.6, 20.6], [6.3, 8.6, 8.6, 20.6]]) G.rect([x0, 0, a1], X, nZ, x1 - x0, a1 - a0, M.GRASS, { st, uv: (u, v) => [x0 + u, a1 - v] }); }
  // mur du jardin
  for (const [a, U, l] of [[[-31, 0, -36], X, 62], [[31, 0, -36], Z3, 72], [[31, 0, 36], nX, 62], [[-31, 0, 36], nZ, 72]]) for (const k of [1, -1]) { const W = cross(U, Y).map(v => v * k), o = add(a, W, .2); G.rect(o, U, Y, l, 3.3, M.PLASTER, { st: 2, n: W }); G.surf((u, v) => add(add(add(o, U, u * l), W, .18 * (1 - v) - .2 * v), Y, 3.2 + .3 * v), 60, 2, (u, v) => [u * l * 4, v], M.ROOF, 0, 0, () => nrm([W[0] * .6, .8, W[2] * .6])); }
  for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) { const x = i * 6.2 + (hash(i, j, 5) - .5) * .7, z = j * 6.6 + (hash(i, j, 6) - .5) * .7; if (Math.abs(x) < 9.8 && Math.abs(z) < 23) continue; tree(G, x, 0, z, 2.0 + .5 * hash(i, j, 7), 40 + (i + 4) * 9 + j + 4, leaves, fruits, 260, 2.6); }
  return { zones: [G, P, S, H], leaves, fruits };
}
