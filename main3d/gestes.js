// Agir avec la main : attraper et reposer des objets, toucher l'eau, ouvrir et fermer des portes.
// La main vient de hand.js. Sans main (ordinateur, caméra coupée), un toucher de l'écran fait la même chose.
// Objets, portes et sons sont fabriqués ici, sans fichier à charger.
import * as THREE from 'three';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), M4 = () => new THREE.Matrix4(), TAU = Math.PI * 2, UP = V(0, 1, 0);
const clamp = THREE.MathUtils.clamp, sstep = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
export const RONDS = 8;
// ondes à la surface de l'eau : à ajouter à la pente de chaque matière d'eau
export const ONDES = /* glsl */`
uniform vec4 uRip[${RONDS}];
vec2 ondes(vec3 P,float t){ vec2 g=vec2(0.); for(int i=0;i<${RONDS};i++){ float a=t-uRip[i].w; if(a<0.||a>3.2||abs(P.y-uRip[i].y)>.3) continue; vec2 d=P.xz-uRip[i].xz; float l=length(d)+1e-4, f=l-a*.62; g+=d/l*cos(f*52.)*exp(-f*f*(26./(1.+a*2.)))*exp(-a*1.25)/(1.+l*1.6)*.95; } return g; }`;
export const ondesVides = () => ({ value: Array.from({ length: RONDS }, () => new THREE.Vector4(0, -99, 0, -99)) });

// ---------- géométrie ----------
const K = { TERRE: 0, BRONZE: 1, ARGENT: 2, MARBRE: 3, ORANGE: 4, FAIENCE: 5, BOIS: 6, GRENADE: 7, EAU: 8, FER: 9, COULOIR: 10, CUIR: 11, OR: 12 };
function fusion(L) {
  let n = 0; const G = L.map(([g, k, m]) => { let h = g.index ? g.toNonIndexed() : g; if (m) h = (h === g ? h.clone() : h).applyMatrix4(m); n += h.attributes.position.count; return [h, k]; });
  const p = new Float32Array(n * 3), q = new Float32Array(n * 3), a = new Float32Array(n); let o = 0; for (const [h, k] of G) { p.set(h.attributes.position.array, o * 3); q.set(h.attributes.normal.array, o * 3); a.fill(k, o, o + h.attributes.position.count); o += h.attributes.position.count; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(q, 3)); g.setAttribute('aK', new THREE.BufferAttribute(a, 1)); g.computeBoundingSphere(); return g;
}
const tour = (pts, seg = 48, lisse = 4) => { let P = pts.map(q => new THREE.Vector2(Math.max(1e-4, q[0]), q[1])); if (lisse > 1) P = new THREE.SplineCurve(P).getPoints((P.length - 1) * lisse).map(q => (q.x = Math.max(1e-4, q.x), q)); return new THREE.LatheGeometry(P, seg); };
const tube = (pts, r, n = 24, s = 10) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(q => V(...q))), n, r, s);
const bte = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z), boule = (r, x, y, z) => new THREE.SphereGeometry(r, 9, 6).translate(x, y, z);

// chaque objet : géométrie (posé sur y = 0), rayon, hauteur, point de prise, son
const OBJETS = {
  amphore: () => ({ nom: 'l’amphore', son: 'terre', r: .075, h: .30, prise: .235, g: fusion([[tour([[.0, 0], [.022, .002], [.024, .012], [.018, .024], [.040, .062], [.066, .115], [.074, .160], [.066, .196], [.036, .220], [.026, .236], [.025, .268], [.033, .282], [.034, .294], [.027, .300], [.020, .292], [.018, .250]], 56), K.TERRE], ...[-1, 1].map(s => [tube([[s * .028, .272, 0], [s * .062, .280, 0], [s * .074, .250, 0], [s * .062, .200, 0]], .0062), K.TERRE])]) }),
  cruche: () => ({ nom: 'la cruche', son: 'terre', r: .072, h: .21, prise: .13, g: fusion([[tour([[0, 0], [.044, 0], [.046, .008], [.040, .014], [.062, .050], [.072, .090], [.060, .132], [.034, .158], [.030, .176], [.042, .200], [.045, .208], [.039, .206], [.027, .176], [.024, .150]], 52), K.TERRE], [tube([[.040, .196, 0], [.082, .200, 0], [.098, .150, 0], [.068, .098, 0]], .0068), K.TERRE]]) }),
  lampe: () => ({ nom: 'la lampe à huile', son: 'terre', r: .062, h: .055, prise: .03, g: fusion([[tour([[0, 0], [.032, 0], [.033, .005], [.050, .018], [.054, .028], [.046, .038], [.036, .041], [.033, .036], [.012, .033], [.006, .030], [0, .026]], 44), K.TERRE], [tube([[.036, .024, 0], [.066, .026, 0], [.088, .032, 0]], .0165, 14, 12), K.TERRE], [new THREE.TorusGeometry(.0135, .005, 8, 20).rotateX(Math.PI / 2).translate(.088, .046, 0), K.TERRE], [new THREE.TorusGeometry(.017, .0055, 8, 24).translate(-.064, .030, 0), K.TERRE]]) }),
  coupe: () => ({ nom: 'la coupe', son: 'bronze', r: .078, h: .105, prise: .05, g: fusion([[tour([[0, 0], [.040, 0], [.041, .004], [.018, .010], [.009, .022], [.011, .034], [.008, .044], [.030, .052], [.062, .070], [.076, .096], [.078, .104], [.074, .103], [.058, .076], [.028, .060], [0, .057]], 56), K.BRONZE]]) }),
  bol: () => ({ nom: 'le bol de faïence', son: 'verre', r: .082, h: .075, prise: .05, g: fusion([[tour([[0, .004], [.030, .004], [.032, 0], [.037, 0], [.038, .010], [.062, .032], [.078, .062], [.082, .074], [.078, .074], [.058, .036], [.030, .016], [0, .014]], 60), K.FAIENCE]]) }),
  orange: () => ({ nom: 'l’orange', son: 'fruit', r: .041, h: .078, prise: .039, roule: true, g: fusion([[new THREE.SphereGeometry(.041, 36, 26).scale(1, .95, 1).translate(0, .039, 0), K.ORANGE], [new THREE.CylinderGeometry(.0028, .0045, .006, 6).translate(0, .0785, 0), K.BOIS]]) }),
  grenade: () => ({ nom: 'la grenade', son: 'fruit', r: .044, h: .10, prise: .042, roule: true, g: fusion([[new THREE.SphereGeometry(.044, 36, 26).scale(1, .93, 1).translate(0, .041, 0), K.GRENADE], [new THREE.CylinderGeometry(.0165, .010, .020, 12, 3, true).translate(0, .088, 0), K.GRENADE], ...Array.from({ length: 6 }, (_, i) => [new THREE.ConeGeometry(.0068, .016, 4).rotateX(.35).translate(0, .102, .0155).rotateY(i / 6 * TAU), K.GRENADE])]) }),
  aiguiere: () => ({ nom: 'l’aiguière', son: 'bronze', r: .066, h: .27, prise: .17, g: fusion([[tour([[0, 0], [.040, 0], [.042, .006], [.020, .020], [.016, .034], [.044, .062], [.062, .098], [.058, .134], [.032, .170], [.019, .206], [.018, .240], [.026, .262], [.022, .266], [.013, .240]], 56), K.ARGENT], [tube([[.022, .250, 0], [.070, .236, 0], [.088, .180, 0], [.056, .116, 0]], .0052), K.ARGENT], [tube([[-.054, .108, 0], [-.086, .142, 0], [-.094, .205, 0], [-.118, .234, 0]], .0092), K.ARGENT]]) }),
  strigile: () => ({ nom: 'le strigile', son: 'bronze', r: .10, h: .05, prise: .02, g: fusion([[new THREE.TorusGeometry(.060, .0065, 8, 30, 2.3).scale(1, 1, 2.1).rotateZ(-.62).translate(.030, -.034, 0), K.BRONZE], [bte(.115, .008, .020, -.075, .006, 0), K.BRONZE], [new THREE.TorusGeometry(.0105, .003, 8, 18).rotateX(Math.PI / 2).translate(-.140, .006, 0), K.BRONZE]]) }),
  flacon: () => ({ nom: 'le flacon d’huile', son: 'bronze', r: .045, h: .115, prise: .055, g: fusion([[tour([[0, 0], [.018, 0], [.030, .012], [.043, .038], [.040, .064], [.020, .084], [.012, .092], [.012, .104], [.024, .110], [.024, .115], [.010, .115], [.007, .100]], 44), K.BRONZE], ...[-1, 1].map(s => [new THREE.TorusGeometry(.0085, .0024, 6, 16).translate(s * .022, .092, 0), K.BRONZE])]) }),
  glaive: () => ({ nom: 'le glaive de bois', son: 'bois', r: .11, h: .05, prise: .025, g: fusion([[new THREE.CylinderGeometry(.022, .026, .34, 4, 1).scale(.30, 1, 1.05).rotateZ(Math.PI / 2).translate(.145, .025, 0), K.BOIS], [new THREE.ConeGeometry(.022, .06, 4).scale(.30, 1, 1.05).rotateZ(-Math.PI / 2).translate(.345, .025, 0), K.BOIS], [bte(.018, .030, .088, -.030, .025, 0), K.BOIS], [new THREE.CylinderGeometry(.0125, .0135, .098, 14).rotateZ(Math.PI / 2).translate(-.088, .025, 0), K.CUIR], [new THREE.SphereGeometry(.022, 18, 12).translate(-.146, .025, 0), K.BOIS]]) }),
};
// guéridon de pierre tourné, pour poser les objets à hauteur de main
const socle = h => fusion([[tour([[0, 0], [.20, 0], [.20, .045]], 48, 1), K.MARBRE], [tour([[.20, .045], [.185, .05], [.19, .075], [.165, .095], [.125, .115], [.105, .15], [.10, .30], [.092, h - .20], [.10, h - .13], [.135, h - .10], [.16, h - .085]], 48, 5), K.MARBRE], [tour([[.16, h - .085], [.27, h - .065], [.285, h - .05], [.285, h - .012], [.275, h], [0, h]], 64, 1), K.MARBRE]]);
const vasque = h => fusion([[tour([[0, 0], [.27, 0], [.27, .06]], 40, 1), K.MARBRE], [tour([[.27, .06], [.24, .09], [.13, .14], [.095, .22], [.09, h * .45], [.12, h - .30], [.16, h - .26], [.36, h - .16], [.50, h - .05], [.53, h - .01], [.52, h], [.48, h - .005], [.44, h - .06], [.30, h - .15], [0, h - .19]], 64, 4), K.MARBRE], [new THREE.CircleGeometry(.465, 56).rotateX(-Math.PI / 2).translate(0, h - .035, 0), K.EAU]]);
// battant de porte : gonds en x = 0, s = sens du battant ; le haut suit l'arc du passage
function battant(w, sp, arc, s, bois) {
  const L = [], e = bois ? .075 : .06, base = bois ? K.BOIS : K.BRONZE, orn = bois ? K.FER : K.BRONZE, top = x => sp + (arc ? Math.sqrt(Math.max(0, w * w - (w - x) ** 2)) : 0), sh = new THREE.Shape(); sh.moveTo(s * .006, .012); sh.lineTo(s * (w - .004), .012); for (let i = 0; i <= 20; i++) { const x = (w - .004) - (w - .010) * i / 20; sh.lineTo(s * x, top(x) - .012); } sh.closePath();
  L.push([new THREE.ExtrudeGeometry(sh, { depth: e, bevelEnabled: false }).translate(0, 0, -e / 2), base]);
  const y = bois ? [.22, sp * .5, sp * .93] : [.05, sp * .27, sp * .33, sp * .64, sp * .97];
  for (const f of [-1, 1]) {
    const z = f * (e / 2 + .008);
    if (bois) for (const q of y) { L.push([bte(w * .94, .085, .016, s * w * .49, q, z), orn]); for (let i = 0; i < 6; i++) L.push([boule(.019, s * w * (.09 + i * .16), q, z + f * .006), orn]); }
    else {
      for (const q of y) L.push([bte(w * .97, .07, .022, s * w * .5, q, z), orn]); for (const x of [.045, w - .05]) L.push([bte(.075, sp * .95, .022, s * x, sp * .5, z), orn]);
      for (const [a, b] of [[y[0], y[1]], [y[2], y[3]], [y[3], y[4]]]) { const m = (a + b) / 2, h = b - a - .22; L.push([bte(w * .66, h, .012, s * w * .5, m, z), base]); L.push([bte(w * .52, h - .16, .012, s * w * .5, m, z + f * .008), base]); }
      for (const q of y) for (let i = 0; i < 5; i++) L.push([boule(.021, s * w * (.1 + i * .2), q, z + f * .010), K.OR]);
    }
    const hx = s * (w - .16); L.push([boule(.034, hx, 1.16, z + f * .012), bois ? K.FER : K.OR]); L.push([new THREE.TorusGeometry(.068, .0095, 8, 28).translate(hx, 1.09, z + f * .034), bois ? K.FER : K.OR]);
  }
  return fusion(L);
}

// ---------- sons, calculés une fois ----------
function fabriquer(c) {
  const R = c.sampleRate, B = (d, f) => { const b = c.createBuffer(1, Math.ceil(d * R), R), a = b.getChannelData(0); f(a); let m = 0; for (const v of a) m = Math.max(m, Math.abs(v)); for (let i = 0; i < a.length; i++) a[i] *= .85 / (m || 1) * Math.min(1, (a.length - i) / (R * .02)); return b; };
  const modes = (d, L, choc = .25) => B(d, a => { for (const [f, g, q] of L) for (let i = 0; i < a.length; i++) { const t = i / R; a[i] += Math.sin(TAU * f * t) * g * Math.exp(-t / q); } for (let i = 0; i < R * .012; i++) a[i] += (Math.random() * 2 - 1) * choc * (1 - i / (R * .012)); });
  const bulle = (a, t0, f, d, g) => { let p = 0; for (let i = 0, n = d * 5 * R; i < n; i++) { const j = Math.floor(t0 * R) + i, t = i / R; if (j >= a.length) return; p += TAU * f * (1 + t * 7) / R; a[j] += Math.sin(p) * g * Math.exp(-t / d) * Math.min(1, t * 900); } };
  const bruit = (a, d, k0, k1, g) => { let x = 0, y = 0; for (let i = 0; i < a.length; i++) { const t = i / R, k = k0 + (k1 - k0) * Math.min(1, t / d); x += (Math.random() * 2 - 1 - x) * k; y += (x - y) * .06; a[i] += (x - y) * g * Math.exp(-t / d) * Math.min(1, t * 260); } };
  return {
    terre: modes(.4, [[830, 1, .035], [1910, .6, .025], [3120, .35, .016], [260, .7, .05]]), bronze: modes(1.8, [[640, 1, .42], [1490, .7, .30], [2730, .45, .20], [4180, .25, .12], [645, .5, .5]], .15), verre: modes(.7, [[1720, 1, .12], [3410, .6, .08], [5230, .3, .05]], .15), bois: modes(.3, [[230, 1, .035], [520, .6, .022], [1130, .25, .012]], .4), fruit: modes(.2, [[120, 1, .03], [210, .4, .02]], .12), pierre: modes(.2, [[340, 1, .02], [1250, .4, .01]], .6),
    porte: modes(1.1, [[62, 1, .20], [97, .8, .16], [171, .5, .09], [420, .2, .04]], .5),
    onde: B(.5, a => { bruit(a, .10, .30, .10, .5); bulle(a, .01, 620, .035, .5); bulle(a, .07, 930, .025, .35); bulle(a, .14, 760, .03, .25); }),
    plouf: B(1.3, a => { bruit(a, .26, .55, .12, 1.4); for (let i = 0; i < 16; i++) bulle(a, .03 + Math.random() ** 1.6 * .7, 330 + Math.random() * 950, .02 + Math.random() * .035, .5 * Math.random() + .1); }),
    // bois qui frotte sur ses gonds : une suite de petits accrochages qui font résonner la porte
    grince: B(1.9, a => { const F = [[310, .010], [690, .007], [1240, .005], [2050, .003]]; let t = .04; while (t < 1.75) { const u = t / 1.8, g = Math.sin(u * Math.PI) * (.5 + .5 * Math.random()), i0 = Math.floor(t * R); for (let i = 0; i < R * .04 && i0 + i < a.length; i++) { const s = i / R; for (const [f, d] of F) a[i0 + i] += Math.sin(TAU * f * (1 + .12 * Math.sin(u * 5)) * s) * Math.exp(-s / d) * g * .3; } t += 1 / (38 + 34 * Math.sin(u * 4.2) ** 2 + 8 * Math.random()); } }),
  };
}

export class Gestes {
  // lieu : { socles: [[x, z, h]], vasques: [[x, z, h]], appuis: [{x, z, r, y}], objets: [[nom, x, z, angle]], eaux: [{y, x, z, r} | {y, q: [x0, x1, z0, z1]}], portes: [...] }
  constructor({ scene, fx, cam, S, canvas, sound, shadow, noise, env, fill = 1, main, actif, pos, free, sol = () => 0, solides = null, lieu }) {
    Object.assign(this, { scene, fx, cam, S, canvas, sound, shadow, noise, env, fill, main, actif, pos, free, sol, lieu });
    this.objets = []; this.portes = []; this.eaux = [...(lieu.eaux || [])]; this.appuis = [...(lieu.appuis || [])]; this.decal = V(); this.vm = V(); this.G0 = V(); this.ferme = false; this.nf = 0; this.tenu = null; this.vise = null; this.rip = 0; this.appris = { objet: 0, porte: 0, eau: 0 };
    this.H = { value: 0 }; const fixe = (g, x, z) => { const m = this.maille(g); m.position.set(x, sol(x, z), z); m.updateMatrixWorld(); scene.add(m); return m; };
    this.fixes = []; for (const [x, z, h] of lieu.socles || []) { const y = sol(x, z); fixe(socle(h), x, z); this.appuis.push({ x, z, r: .27, y: y + h }); this.fixes.push({ x, z, y, r: .17, h }); solides?.push([x, z, .62]); }
    for (const [x, z, h] of lieu.vasques || []) { const y = sol(x, z); fixe(vasque(h), x, z); this.eaux.push({ x, z, r: .46, y: y + h - .035 }); this.fixes.push({ x, z, y, r: .36, h }); solides?.push([x, z, .9]); }
    for (const [type, x, z, a = 0] of lieu.objets || []) {
      const o = OBJETS[type](); o.type = type; o.mesh = this.maille(o.g); const s = this.dessous(x, z, 9); o.pos = V(x, s.y, z); o.q = Q().setFromAxisAngle(UP, a); o.pose0 = [o.pos.clone(), o.q.clone()]; o.vel = V(); o.rot = V(); o.etat = 'pose'; o.sur = s; o.h2 = 0; scene.add(o.mesh); this.objets.push(o); this.placer(o);
    }
    for (const p of lieu.portes || []) this.porte(p);
    this.ombres(); this.gouttes(); this.etiquette(); this.toucher();
  }
  // ---------- matière des objets et des portes ----------
  maille(g) {
    const u = { uHi: { value: 0 }, uRef: { value: 1 }, uFill: { value: typeof this.fill === 'function' ? this.fill() : this.fill } }, S = this.S, m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, side: THREE.DoubleSide }); m.defines = { ...m.defines, ...S.__defs };
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, S, u);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aK; varying float vK; varying vec3 vWP,vR,vRN;').replace('#include <project_vertex>', '#include <project_vertex>\nvWP=(modelMatrix*vec4(transformed,1.)).xyz; vR=position; vRN=normal; vK=aK;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vK; varying vec3 vWP,vR,vRN; uniform float uHi,uRef,uFill,uTime; uniform vec3 uSunDir,uSunCol; ${this.noise} ${this.shadow} ${ONDES} float pR,pM,pA; vec3 pN;`)
        .replace('#include <map_fragment>', `int k=int(vK+.5); vec3 al=vec3(.5), P=vR; pR=.8; pM=0.; pA=1.; pN=vec3(0.); float n=vn3(P*38.), z=vn3(P*140.), f=vn3(P*420.), a=atan(P.z,P.x);
          if(k==0){ float b=smoothstep(.35,.7,vn3(P*21.+7.)*.7+n*.3); al=mix(vec3(.40,.150,.066),vec3(.63,.295,.155),n*.55+z*.45); al=mix(al,vec3(.76,.60,.44),b*.35); float t=sin(P.y*1500.+vn(vec2(a*2.,P.y*60.))*3.); pN=vec3(0.,t*.05,0.)+(vec3(z,f,n)-.5)*.16; pR=.80+.12*z; }
          else if(k==1){ float pt=smoothstep(.45,.78,vn3(P*13.)*.65+n*.35); al=mix(vec3(.72,.43,.19),vec3(.88,.60,.30),z); pM=1.-.8*pt; al=mix(al,vec3(.085,.215,.165),pt*.72); pR=mix(.24,.60,pt)+.08*z; pN=(vec3(n,z,f)-.5)*.10; }
          else if(k==2){ al=vec3(.93,.915,.88); pM=1.; pR=.10+.10*n+.05*z; pN=(vec3(n,z,f)-.5)*.03; }
          else if(k==3){ float v=1.-abs(vn3(P*vec3(4.5,2.6,4.5)+vn3(P*11.)*1.3)*2.-1.); al=mix(vec3(.80,.765,.70),vec3(.45,.41,.38),pow(v,7.)*.8); al*=.92+.10*z; pR=.24+.22*n; pN=(vec3(n,z,f)-.5)*.035; }
          else if(k==4){ al=mix(vec3(.82,.25,.012),vec3(.94,.40,.028),n); float po=smoothstep(.55,.85,vn3(P*620.)); pN=(vec3(vn3(P*620.),vn3(P*620.+9.),vn3(P*620.+17.))-.5)*.34; pR=.42; pA=1.-.25*po; }
          else if(k==5){ al=vec3(.80,.79,.74); float r=length(P.xz), q=abs(fract(a*9./6.28318)-.5), w=(r-.036)/.046; float m=smoothstep(.06,.0,abs(q-.30*sin(clamp(w,0.,1.)*3.1416))-.03)+smoothstep(.0022,.0008,abs(r-.075))+smoothstep(.0022,.0008,abs(r-.042)); float c=smoothstep(.12,.05,length(vec2(q*.9,(w-.5)*.9))); al=mix(al,vec3(.018,.060,.30),clamp(m,0.,1.)*(.8+.2*z)); al=mix(al,vec3(.05,.28,.17),c*.9); pR=.10+.08*n; }
          else if(k==6){ vec3 p=P*vec3(1.,1.,1.); bool lg=abs(P.y)>.10; float pl=lg?floor(P.x*6.2):0., g=lg?vn(vec2(P.x*70.+pl*9.,P.y*2.6))*.6+vn(vec2(P.x*210.,P.y*7.))*.4:vn(vec2(P.z*260.+P.y*170.,P.x*14.)); al=mix(vec3(.13,.062,.027),vec3(.33,.180,.085),g*.75+.25*h21(vec2(pl,3.))); if(!lg) al*=1.45; float jt=lg?smoothstep(.035,.0,abs(fract(P.x*6.2)-.0)*min(1.,1.))+smoothstep(.965,1.,fract(P.x*6.2)):0.; pA=1.-.72*clamp(jt,0.,1.); al*=pA; pR=.62+.2*g; pN=vec3((g-.5)*.22,0.,(z-.5)*.05); }
          else if(k==7){ al=mix(vec3(.46,.028,.022),vec3(.74,.20,.075),smoothstep(.3,.8,n*.6+vn3(P*17.)*.4)); pR=.36+.2*z; pN=(vec3(n,z,f)-.5)*.10; }
          else if(k==8){ vec2 p=vWP.xz; float t=uTime; vec2 g=(vec2(vn(p*7.+t*.5),vn(p*7.-t*.45+7.))-.5)*.05+(vec2(vn(p*21.+t*1.1),vn(p*21.-t+17.))-.5)*.03+ondes(vWP,t); pN=vec3(-g.x,0.,-g.y); al=vec3(.055,.105,.098)*(.7+.6*vn(p*9.+g*4.)); pR=.03; }
          else if(k==9){ al=mix(vec3(.055,.050,.046),vec3(.16,.085,.048),smoothstep(.5,.8,n)); pM=.75; pR=.46+.25*z; pN=(vec3(n,z,f)-.5)*.22; }
          else if(k==10){ vec2 q=vec2(vR.z+vR.x,vR.y)*vec2(1.1,2.1); q.x+=.5*mod(floor(q.y),2.); vec2 e=min(fract(q),1.-fract(q)); al=mix(vec3(.30,.225,.14),vec3(.46,.36,.235),h21(floor(q))*.5+n*.5)*mix(.55,1.,smoothstep(.0,.05,min(e.x,e.y))); pA=exp(-max(0.,vR.z)*.85)*.55; al*=pA; pR=.95; }
          else if(k==11){ al=mix(vec3(.085,.040,.022),vec3(.17,.085,.045),n); float t=sin(P.x*900.); pN=vec3(t*.25,0.,0.); pR=.68; }
          else { al=mix(vec3(1.,.70,.32),vec3(1.,.80,.46),n); pM=1.; pR=.20+.14*z; pN=(vec3(n,z,f)-.5)*.06; }
          diffuseColor.rgb=al;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(pR,.02,1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=pM;')
        .replace('#include <normal_fragment_maps>', 'normal=normalize(normal+(viewMatrix*vec4(pN,0.)).xyz); vec3 wN=inverseTransformDirection(normal,viewMatrix);')
        .replace('#include <lights_fragment_begin>', 'float sunVis=softShadow(vWP,wN,uSunDir);\n' + THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color*=sunVis;'))
        .replace('#include <aomap_fragment>', `reflectedLight.indirectDiffuse=mix(vec3(dot(reflectedLight.indirectDiffuse,vec3(.3,.6,.1)))*(k==3?vec3(1.04,1.,.93):vec3(1.)),reflectedLight.indirectDiffuse,k==3?.35:1.)*pA*uFill; reflectedLight.indirectSpecular*=uRef*pA*mix(1.,uFill,.35)*(k==10?.0:1.); totalEmissiveRadiance+=uHi*vec3(1.,.60,.20)*(.05+1.1*pow(1.-abs(dot(normal,normalize(vViewPosition))),2.2));`);
    };
    m.customProgramCacheKey = () => 'gestes'; const k = new THREE.Mesh(g, m); k.userData.u = u; m.userData.fill = u.uFill; (this.mats ||= []).push(m); return k;
  }
  // ---------- portes ----------
  // { x, z, axe: [dx, dz] sens d'ouverture, w: demi-largeur, h: naissance de l'arc, arc, bois, ouvert, couloir } ou { battants: [{ mesh, x, z, a }] } pour des battants déjà dessinés
  porte(p) {
    const L = Math.hypot(...p.axe), n = [p.axe[0] / L, p.axe[1] / L], u = [n[1], -n[0]], y = this.sol(p.x, p.z), P = { ...p, n, u, y, o: p.ouvert ? 1 : 0, v: 0, cible: null, c: V(p.x, y + 1.12, p.z) };
    if (!p.battants) { // u : direction du premier gond ; un battant part du gond vers le milieu
      P.battants = [1, -1].map(s => { const m = this.maille(battant(p.w, p.h, p.arc, 1, p.bois)), rf = m.userData.u.uRef.value = p.reflet ?? 1, ferme = Math.atan2(s * u[1], -s * u[0]), ouvre = Math.atan2(-n[1], n[0]); let a = ouvre - ferme; a = Math.atan2(Math.sin(a), Math.cos(a)); this.scene.add(m); return { mesh: m, x: p.x + u[0] * s * p.w, z: p.z + u[1] * s * p.w, y, base: ferme, a: a * (p.max || .97) }; });
      if (p.couloir) { const [w, h, d] = p.couloir, g = fusion([[new THREE.BoxGeometry(w * 2, h, d).translate(0, h / 2, d / 2 + .03), K.COULOIR]]), m = this.maille(g); m.material.side = THREE.BackSide; m.position.set(p.x, y - .02, p.z); m.rotation.y = Math.atan2(n[0], n[1]); m.material.defines.COULOIR = 1; m.updateMatrixWorld(); this.scene.add(m); P.fond = m; }
    }
    this.portes.push(P); this.tourner(P); return P;
  }
  tourner(P) { for (const b of P.battants) { const a = (b.base || 0) + b.a * P.o; if (b.fixe) b.mesh.matrix.makeTranslation(b.x, 0, b.z).multiply(M4().makeRotationY(a)).multiply(M4().makeTranslation(-b.x, 0, -b.z)); else b.mesh.matrix.makeTranslation(b.x, b.y, b.z).multiply(M4().makeRotationY(a)); b.mesh.matrixAutoUpdate = false; b.mesh.matrixWorldNeedsUpdate = true; } }
  local(P, x, z) { const dx = x - P.x, dz = z - P.z; return [dx * P.n[0] + dz * P.n[1], dx * P.u[0] + dz * P.u[1]]; }
  // le visiteur ne traverse pas une porte fermée ; il la pousse en marchant
  passe(x, z) { for (const P of this.portes) { if (P.o > .55) continue; const [a, b] = this.local(P, x, z); if (Math.abs(b) < P.w + .3 && Math.abs(a) < .34) { const [a0] = this.local(P, this.pos.x, this.pos.z); if (Math.abs(a) < Math.abs(a0)) return false; } } return true; }
  ouvrir(P, c) { if (!c && this.gene(P)) c = 1; if (P.cible === c || (P.cible === null && Math.abs(P.o - c) < .02)) return; P.cible = c; this.son('grince', P.c, .5, 2.2, P.bois ? .85 + Math.random() * .1 : .62 + Math.random() * .08); }
  gene(P) { const [a, b] = this.local(P, this.pos.x, this.pos.z); return Math.abs(b) < P.w + .35 && a > -.45 && a < P.w + .35; }
  bouger(P, dt) {
    const [a, b] = this.local(P, this.pos.x, this.pos.z), près = Math.abs(b) < P.w + .2 && Math.abs(a) < .62; if (près && P.o < .5 && this.marche > .15 && P.cible !== 1) { this.ouvrir(P, 1); this.appris.porte++; }
    if (P.pris) return; const o0 = P.o; if (P.cible !== null) { const tv = clamp((P.cible - P.o) * 3.2, -.95, .95); P.v += (tv - P.v) * Math.min(1, dt * 5); if (Math.abs(P.cible - P.o) < .012) { P.o = P.cible; P.v = 0; this.son(P.cible ? 'bois' : 'porte', P.c, P.cible ? .35 : .9, 2.4); P.cible = null; } } else P.v *= Math.exp(-dt * 2.4);
    P.o = clamp(P.o + P.v * dt, 0, 1); if (P.o !== o0 || P.sale) { P.sale = false; this.tourner(P); }
  }
  // ---------- eau ----------
  dansEau(e, x, z, m = 0) { if (e.t) { const [a, b, u, v, l, p] = e.t, dx = x - a, dz = z - b; return Math.abs(dx * u + dz * v) < l + m && Math.abs(dz * u - dx * v) < p + m; } return e.q ? x > e.q[0] - m && x < e.q[1] + m && z > e.q[2] - m && z < e.q[3] + m : Math.hypot(x - e.x, z - e.z) < e.r + m; }
  onde(x, y, z, fort = 0) {
    const u = this.S.uRip.value[this.rip = (this.rip + 1) % RONDS], t = this.S.uTime.value; u.set(x, y, z, t); if (fort) { const w = this.S.uRip.value[this.rip = (this.rip + 1) % RONDS]; w.set(x, y, z, t + .16); }
    this.son(fort > .5 ? 'plouf' : 'onde', V(x, y, z), fort > .5 ? .8 : .38 + .3 * fort, 1.6, .88 + Math.random() * .25); this.eclabousse(x, y, z, fort > .5 ? 34 : 5 + 14 * fort, .7 + fort);
  }
  gouttes() {
    const n = this.nG = 90, g = new THREE.BufferGeometry(); this.gp = new Float32Array(n * 3).fill(-99); this.gv = new Float32Array(n * 3); this.gl = new Float32Array(n); this.gy = new Float32Array(n); g.setAttribute('position', new THREE.BufferAttribute(this.gp, 3)); this.ig = 0;
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uSunCol: this.S.uSunCol, uH: { value: 800 } }, vertexShader: 'uniform float uH; void main(){ vec4 p=viewMatrix*vec4(position,1.); gl_Position=projectionMatrix*p; gl_PointSize=clamp(uH*.0085/max(.1,-p.z),1.,14.); }', fragmentShader: 'precision highp float; uniform vec3 uSunCol; void main(){ vec2 q=gl_PointCoord-.5; float r=length(q); if(r>.5) discard; float h=smoothstep(.22,.0,length(q+vec2(.14,.16))); gl_FragColor=vec4(vec3(.42,.52,.55)*.5+uSunCol*.22*h,(.30+.7*h)*smoothstep(.5,.36,r)); }' });
    this.pts = new THREE.Points(g, m); this.pts.frustumCulled = false; this.pts.visible = false; this.fx.add(this.pts);
  }
  eclabousse(x, y, z, n, k) { for (let i = 0; i < n; i++) { const j = this.ig = (this.ig + 1) % this.nG, a = Math.random() * TAU, v = (.15 + .65 * Math.random()) * k; this.gp.set([x + Math.cos(a) * .02, y + .005, z + Math.sin(a) * .02], j * 3); this.gv.set([Math.cos(a) * v, (.7 + 1.3 * Math.random()) * k, Math.sin(a) * v], j * 3); this.gl[j] = 1.2; this.gy[j] = y; } this.pts.visible = true; }
  // ---------- ombre au pied de chaque objet : contact, et ombre portée si le soleil y arrive ----------
  ombres() {
    const n = this.nO = this.fixes.length + this.objets.length + 1, q = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), g = new THREE.InstancedBufferGeometry(); g.index = q.index; g.setAttribute('position', q.attributes.position); g.instanceCount = n; this.oa = new Float32Array(n * 4); this.ob = new Float32Array(n * 4); g.setAttribute('iA', new THREE.InstancedBufferAttribute(this.oa, 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(this.ob, 4));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, defines: { ...this.S.__defs }, uniforms: { ...this.S }, vertexShader: 'attribute vec4 iA,iB; varying vec3 vP; varying vec4 a,b; uniform vec3 uSunDir; void main(){ a=iA; b=iB; vec2 s=-uSunDir.xz/uSunDir.y*(iB.x+iB.y); float e=iA.w*2.2+.06+iB.y*.4; vec2 lo=min(vec2(0.),s)-e, hi=max(vec2(0.),s)+e; vP=vec3(iA.x,iA.y+.004,iA.z); vP.xz+=mix(lo,hi,position.xz+.5); gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }',
      fragmentShader: `precision highp float; precision highp int; varying vec3 vP; varying vec4 a,b; uniform vec3 uSunDir; ${this.noise} ${this.shadow}
        void main(){ if(a.w<=0.) discard; vec2 q=vP.xz-a.xz; vec2 s=-uSunDir.xz/uSunDir.y; vec2 p0=s*b.y, d=s*b.x; float t=clamp(dot(q-p0,d)/max(dot(d,d),1e-5),0.,1.), l=length(q-p0-d*t), w=.006+a.w*.10+(t*b.x+b.y)*.055; float su=smoothstep(a.w*.92+w,a.w*.92-w,l)*softShadow(vP,vec3(0.,1.,0.),uSunDir)*.60;
          float co=smoothstep(a.w*1.9,a.w*.55,length(q))*.46/(1.+b.y*14.); gl_FragColor=vec4(0.,0.,0.,1.-(1.-su)*(1.-co)); }` });
    this.om = new THREE.Mesh(g, m); this.om.frustumCulled = false; this.fx.add(this.om); this.fixes.forEach((f, i) => { this.oa.set([f.x, f.y, f.z, f.r], i * 4); this.ob.set([f.h, 0, 0, 0], i * 4); });
  }
  // ---------- objets ----------
  // ce qu'il y a sous un point : un appui, l'eau ou le sol
  dessous(x, z, y) { let b = { y: this.sol(x, z) }; for (const a of this.appuis) if (Math.hypot(x - a.x, z - a.z) < a.r && (!a.r0 || Math.hypot(x - a.x, z - a.z) > a.r0) && a.y <= y + .06 && a.y > b.y) b = { y: a.y, a }; for (const e of this.eaux) if (this.dansEau(e, x, z) && e.y <= y + .12 && e.y >= b.y - 1.6 && !(b.a && b.y > e.y)) b = { y: e.y, eau: e }; return b; }
  placer(o) { o.mesh.matrix.compose(o.pos, o.q, V(1, 1, 1)); o.mesh.matrixAutoUpdate = false; o.mesh.matrixWorldNeedsUpdate = true; }
  centre(o, out = V()) { return out.set(0, o.prise, 0).applyQuaternion(o.q).add(o.pos); }
  prendre(o, sansMain = false) { o.etat = 'tenu'; o.main = !sansMain; o.vel.set(0, 0, 0); this.tenu = o; this.t0 = 0; this.son(o.son, o.pos, .25, 1, 1.15); this.appris.objet++; const q = this.repere(); this.qr = (sansMain ? this.cam.quaternion : q).clone().invert().multiply(o.q); o.p0 = this.centre(o).clone(); o.k = 0; }
  // d : direction du regard de la main, pour reposer l'objet sur le meuble visé
  lacher(d = null, vit = null, vise = false) {
    const o = this.tenu; if (!o) return; this.tenu = null; o.etat = 'chute'; const c = this.cam.position;
    if (d && (vise || !vit || vit.length() < .8)) for (const a of this.appuis) { const t = (a.y + o.prise * .6 - c.y) / d.y, x = c.x + d.x * t, z = c.z + d.z * t; if (!(t > 0 && t < 2.6)) continue; const r = Math.hypot(x - a.x, z - a.z); if (r < a.r + .10 && (!a.r0 || r > a.r0 - .1)) { const m = a.r0 ? clamp(r, a.r0 + .02, a.r - .03) : Math.min(r, Math.max(0, a.r - o.r * .8)), k = m / Math.max(r, 1e-4); let px = a.x + (x - a.x) * k, pz = a.z + (z - a.z) * k; for (const b of this.objets) if (b !== o && b.etat === 'pose') { const h = Math.hypot(px - b.pos.x, pz - b.pos.z), l = o.r + b.r; if (h < l && Math.abs(b.pos.y - a.y) < .1) { px = b.pos.x + (px - b.pos.x + 1e-3) / (h + 1e-3) * l; pz = b.pos.z + (pz - b.pos.z) / (h + 1e-3) * l; } } o.etat = 'repose'; o.vers = V(px, a.y, pz); o.de = o.pos.clone(); o.qd = o.q.clone(); o.k = 0; return; } }
    if (vit) { o.vel.copy(vit).multiplyScalar(1.25).clampLength(0, 4); o.rot.set(vit.z, 0, -vit.x).multiplyScalar(1.6); } else { o.vel.set(0, 0, 0); o.rot.set(0, 0, 0); }
    // l'objet tenu près d'un mur retombe du côté du visiteur
    if (!this.libre(o.pos.x, o.pos.z)) { o.pos.x = this.pos.x + (o.pos.x - this.pos.x) * .3; o.pos.z = this.pos.z + (o.pos.z - this.pos.z) * .3; }
  }
  libre(x, z) { return this.free(x, z) || this.eaux.some(e => this.dansEau(e, x, z, .75)) || this.appuis.some(a => Math.hypot(x - a.x, z - a.z) < a.r); }
  debout(q) { const e = new THREE.Euler().setFromQuaternion(q, 'YXZ'); return Q().setFromAxisAngle(UP, e.y); }
  vivre(o, dt, t) {
    if (o.etat === 'pose') { if (o.sur?.eau) { const y = o.sur.y - Math.min(.05, o.h * .35) + Math.sin(t * 1.9 + o.r * 90) * .004; o.pos.y += (y - o.pos.y) * Math.min(1, dt * 4); this.placer(o); } else if (o !== this.vise && this.pos.distanceTo(o.pos) > 9 && o.pos.distanceTo(o.pose0[0]) > 3) this.ranger(o); return; }
    if (o.etat === 'repose') { o.k = Math.min(1, o.k + dt * 2.6); const k = sstep(0, 1, o.k); o.pos.lerpVectors(o.de, o.vers, k); o.pos.y += Math.sin(k * Math.PI) * .05; o.q.copy(o.qd).slerp(this.debout(o.qd), Math.min(1, k * 1.4)); if (o.k === 1) { o.etat = 'pose'; o.pos.copy(o.vers); o.sur = this.dessous(o.pos.x, o.pos.z, o.pos.y); this.son(o.son, o.pos, .45, 1); } this.placer(o); return; }
    if (o.etat !== 'chute') return;
    for (let i = 0; i < 2; i++) {
      const h = dt / 2; o.vel.y -= 9.8 * h; const x = o.pos.x + o.vel.x * h, z = o.pos.z + o.vel.z * h, y0 = o.pos.y; if (this.libre(x, z)) { o.pos.x = x; o.pos.z = z; } else { o.vel.x *= -.35; o.vel.z *= -.35; if (o.vel.lengthSq() > 1) this.son(o.son, o.pos, .5, 1.4); } o.pos.y += o.vel.y * h; if (o.rot.lengthSq() > 1e-4) o.q.premultiply(Q().setFromAxisAngle(o.rot.clone().normalize(), o.rot.length() * h));
      const s = this.dessous(o.pos.x, o.pos.z, y0), haut = o.h > o.r * 2.4 && !o.roule, bas = o.couche ? o.r * .9 : 0; if (o.pos.y > s.y + bas) continue;
      if (s.eau) { o.pos.y = s.y - .06; this.onde(o.pos.x, s.y, o.pos.z, Math.min(1, .3 - o.vel.y * .25)); o.etat = 'pose'; o.sur = s; o.vel.set(0, 0, 0); o.q.copy(this.debout(o.q)); break; }
      const v = -o.vel.y; o.pos.y = s.y + bas; if (v > .35) this.son(o.son, o.pos, clamp(v * .16, .12, .8), 1.5, .92 + Math.random() * .16);
      if (haut && !o.couche && v > 2.2) { o.couche = true; o.ax = Math.random() * TAU; o.pos.y = s.y + o.r * .9; }
      if (v > .9) { o.vel.y = v * .28; o.vel.x *= .6; o.vel.z *= .6; o.rot.multiplyScalar(.4); } else { o.vel.y = 0; const f = Math.exp(-h * (o.roule ? 1.6 : 7)); o.vel.x *= f; o.vel.z *= f; if (o.roule) o.rot.set(o.vel.z, 0, -o.vel.x).multiplyScalar(1 / o.r); else o.rot.set(0, 0, 0); const but = o.couche ? Q().setFromAxisAngle(UP, o.ax).multiply(Q().setFromAxisAngle(V(0, 0, 1), Math.PI / 2)) : this.debout(o.q); if (!o.roule) o.q.slerp(but, 1 - Math.exp(-h * 14)); if (Math.hypot(o.vel.x, o.vel.z) < .03 && (o.roule || o.q.angleTo(but) < .04)) { o.etat = 'pose'; o.sur = s; o.vel.set(0, 0, 0); break; } }
    }
    this.placer(o);
  }
  ranger(o) { o.pos.copy(o.pose0[0]); o.q.copy(o.pose0[1]); o.vel.set(0, 0, 0); o.etat = 'pose'; o.couche = false; o.sur = this.dessous(o.pos.x, o.pos.z, o.pos.y); this.placer(o); }
  vider() { this.tenu = null; this.ferme = false; for (const p of this.portes) { p.pris = null; p.cible = null; p.v = 0; p.o = p.ouvert ? 1 : 0; this.tourner(p); } this.objets.forEach(o => this.ranger(o)); this.dire(''); }
  // ---------- son ----------
  son(n, p, vol = .5, ref = 1.5, rate = 1) { const s = this.sound, c = s?.ctx; if (!c || c.state !== 'running') return; try { const b = (this.sons ||= fabriquer(c))[n], a = c.createBufferSource(); a.buffer = b; a.playbackRate.value = rate; a.connect(s.at(p.x, p.y, p.z, vol, ref, s.amb)); a.start(); } catch (e) { console.warn('son', n, e); } }
  // ---------- petite étiquette près de ce qu'on vise ----------
  etiquette() { const e = this.el = document.createElement('div'); e.id = 'geste'; e.setAttribute('role', 'status'); e.style.cssText = 'position:fixed;left:0;top:0;z-index:4;padding:7px 13px;border-radius:4px;background:#1d1109cc;color:#fff6e6;font-size:15px;line-height:1.3;white-space:nowrap;pointer-events:none;opacity:0;transition:opacity .25s;will-change:transform'; document.body.append(e); }
  dire(s, p = null) {
    const e = this.el; if (!s) { if (this.mot) { this.mot = ''; e.style.opacity = 0; } return; } if (s !== this.mot) { this.mot = s; e.textContent = s; e.style.opacity = 1; this.lw = e.offsetWidth; }
    const q = V().copy(p).project(this.cam); if (q.z > 1) { e.style.opacity = 0; return; } e.style.opacity = 1; const w = innerWidth, h = innerHeight, x = clamp((q.x * .5 + .5) * w - this.lw / 2, 10, w - this.lw - 10), y = clamp((.5 - q.y * .5) * h - 74, 70, h - 210); e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
  }
  // ---------- viser : ce qui est le plus proche du rayon qui part de l'œil ----------
  viser(d, ecart = .12, loin = 2.7) {
    const c = this.cam.position; let b = null, s = 1; const T = V();
    for (const o of this.objets) { if (o === this.tenu) continue; this.centre(o, T).sub(c); const l = T.length(); if (l > loin) continue; const a = Math.max(0, Math.acos(clamp(T.dot(d) / l, -1, 1)) - Math.atan(o.r / l)) / ecart; if (a < s) { s = a; b = { type: 'objet', o, p: this.centre(o), k: a, l }; } }
    // portes : le rayon traverse-t-il un battant ?
    for (const P of this.portes) for (const f of P.battants) { const ang = this.angle(P, f), dx = Math.cos(ang), dz = -Math.sin(ang), nx = -dz, nz = dx, den = d.x * nx + d.z * nz; if (Math.abs(den) < .05) continue; const t = ((f.x - c.x) * nx + (f.z - c.z) * nz) / den; if (!(t > .1 && t < loin + .3)) continue; const p = V().copy(d).multiplyScalar(t).add(c), u = (p.x - f.x) * dx + (p.z - f.z) * dz, y = p.y - P.y; if (u < .02 || u > P.w + .04 || y < .1 || y > 2.6) continue; if (b && b.l < t + .1) continue; const e = 0; b = { type: 'porte', o: P, f, p, k: e, l: t, u }; s = 0; }
    for (const e of this.eaux) { const t = (e.y - c.y) / d.y; if (!(d.y < 0 && t > .1 && t < loin + .4)) continue; const x = c.x + d.x * t, z = c.z + d.z * t; if (!this.dansEau(e, x, z)) continue; if (b && (b.type === 'objet' ? b.k < .6 : b.l < t)) continue; b = { type: 'eau', o: e, p: V(x, e.y, z), k: 0, l: t }; }
    return b;
  }
  angle(P, f) { return f.fixe ? f.a0 + f.a * P.o : f.base + f.a * P.o; }
  // ---------- toucher l'écran ----------
  toucher() {
    let d = null; const c = this.canvas; c.addEventListener('pointerdown', e => { d = [e.clientX, e.clientY, performance.now(), e.pointerId]; });
    c.addEventListener('pointerup', e => { if (!d || d[3] !== e.pointerId) return; const m = Math.hypot(e.clientX - d[0], e.clientY - d[1]), t = performance.now() - d[2]; d = null; if (m < 9 && t < 420 && this.actif()) this.clic(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); });
  }
  clic(x, y) {
    const d = V(x, y, .5).unproject(this.cam).sub(this.cam.position).normalize(); if (this.tenu && !this.tenu.main) { const e = this.viser(d, .1); if (e?.type === 'porte') return this.basculer(e.o); const b = this.sousRayon(d); return this.lacher(d, b ? b.sub(this.tenu.pos).multiplyScalar(1.1).setY(.6) : null, true); }
    const v = this.viser(d, .09, 3.2); if (!v) return; if (v.type === 'objet' && !this.tenu) this.prendre(v.o, true); else if (v.type === 'porte') this.basculer(v.o); else if (v.type === 'eau') { this.appris.eau++; this.onde(v.p.x, v.p.y, v.p.z, .45); }
  }
  sousRayon(d) { if (d.y > -.12) return null; const c = this.cam.position, e = this.viser(d, .01, 3.2); if (e?.type === 'eau') return e.p; const t = Math.min(2.6, -c.y / d.y); return V().copy(d).multiplyScalar(t).add(c); }
  basculer(P) { this.appris.porte++; this.ouvrir(P, (P.cible ?? P.o) > .5 ? 0 : 1); }
  // ---------- main : posture et prise ----------
  repere() { const L = this.main()?.L; if (!L) return this.cam.quaternion; const y = V().subVectors(L[9], L[0]).normalize(), n = V().subVectors(L[5], L[17]).cross(y).normalize(), x = V().crossVectors(y, n); return Q().setFromRotationMatrix(M4().makeBasis(x, y, n)).premultiply(this.cam.quaternion); }
  lireMain(h) {
    const L = h.M || h.L, D = (a, b) => L[a].distanceTo(L[b]), pa = D(0, 9) || .09; const pince = D(4, 8) / pa, bouts = (D(8, 5) + D(12, 9) + D(16, 13) + D(20, 17)) / 4 / pa; // doigts tendus : environ 0,9 ; poing : 0,4
    const veut = this.ferme ? !(pince > .52 && bouts > .66) : pince < .36 || bouts < .52; if (veut !== this.ferme) { if ((this.nf += 1) > 3) { this.ferme = veut; this.nf = 0; return veut ? 1 : -1; } } else this.nf = 0; return 0;
  }
  update(dt, t) {
    const act = this.actif(), h = this.main(), cam = this.cam; for (const m of this.mats) m.envMap = this.env(); if (typeof this.fill === 'function') { const f = this.fill(), k = 1 - Math.exp(-dt * 3); for (const m of this.mats) m.userData.fill.value += (f - m.userData.fill.value) * k; } this.marche = act ? (this.pp ? Math.hypot(this.pos.x - this.pp.x, this.pos.z - this.pp.z) / dt : 0) : 0; (this.pp ||= V()).copy(this.pos);
    const vue = act && h?.mesh && h.have && h.show > .35 && performance.now() - h.seen < 420; let cible = null, geste = 0; const G = V(), C = V(), D0 = V();
    if (vue) {
      const L = h.L; geste = this.lireMain(h); G.copy(L[4]).add(L[8]).add(L[12]).add(L[9]).multiplyScalar(.25); C.copy(L[5]).add(L[9]).add(L[13]).multiplyScalar(1 / 6).addScaledVector(L[8], .2).addScaledVector(L[12], .2).addScaledVector(L[4], .1); this.C = (this.C || V()).copy(C);
      if (!this.vueAvant) { this.G0.copy(G); this.vm.set(0, 0, 0); } this.vm.lerp(V().subVectors(G, this.G0).divideScalar(dt), Math.min(1, dt * 14)); this.G0.copy(G); this.perdue = 0;
      const dir = V().copy(G).normalize().applyQuaternion(cam.quaternion), P = this.portePrise;
      if (this.tenu?.main) { // l'objet suit la main, un peu plus loin de l'œil pour le voir en entier
        D0.copy(C).normalize().multiplyScalar(Math.max(0, .52 - C.length())); if (geste < 0) { const v = V().copy(this.vm).applyQuaternion(cam.quaternion); this.lacher(V().copy(C).normalize().applyQuaternion(cam.quaternion), v); }
      } else if (P) { // la porte suit la main : pousser ouvre, tirer referme, ou l'inverse de l'autre côté
        const s = V().copy(G).applyMatrix4(cam.matrixWorld), a = s.x * P.n[0] + s.z * P.n[1], o0 = P.o; P.o = clamp(P.pris.o + (a - P.pris.a) / .30, 0, 1); if (this.gene(P)) P.o = Math.max(P.o, Math.min(o0, .9)); P.v = (P.o - o0) / dt; P.pris.max = Math.max(P.pris.max, Math.abs(P.o - P.pris.o)); if (Math.abs(P.o - o0) > .004 && !P.pris.son) { P.pris.son = 1; this.son('grince', P.c, .45, 2.2, .75); } this.tourner(P);
        const b = P.pris.f, an = this.angle(P, b), p = V(b.x + Math.cos(an) * P.pris.u, P.pris.y, b.z - Math.sin(an) * P.pris.u); D0.copy(p).sub(cam.position).applyQuaternion(cam.quaternion.clone().invert()).sub(G);
        if (geste < 0) this.lacherPorte();
      } else {
        cible = this.viser(dir); if (cible) { const c = V().copy(cible.p).sub(cam.position).applyQuaternion(cam.quaternion.clone().invert()), l = c.length(), r = cible.type === 'objet' ? cible.o.r * .8 : cible.type === 'porte' ? .05 : 0, bas = V(0, 1, 0).applyQuaternion(cam.quaternion.clone().invert()), ref = cible.type === 'eau' ? L.reduce((m, q) => q.dot(bas) < m.dot(bas) ? q : m, L[0]) : G; D0.copy(c).multiplyScalar(Math.max(.2, l - r) / l).sub(ref).multiplyScalar(1 - sstep(.55, 1, cible.k)); if (D0.dot(c) < 0) D0.set(0, 0, 0); }
        // les doigts se ferment : on garde la dernière chose visée pendant un court instant
        if (cible) this.souvenir = [cible, t]; const m = cible || (this.souvenir && t - this.souvenir[1] < .3 ? this.souvenir[0] : null);
        if (geste > 0 && m?.type === 'objet') { this.prendre(m.o); this.tenuDit = 2.6; } else if (geste > 0 && m?.type === 'porte') { const s = V().copy(G).applyMatrix4(cam.matrixWorld), q = m.o; q.pris = { o: q.o, a: s.x * q.n[0] + s.z * q.n[1], max: 0, f: m.f, u: clamp(m.u, .1, q.w - .08), y: m.p.y }; q.cible = null; this.portePrise = q; this.son('pierre', q.c, .3, 1.5); }
        else if (cible?.type === 'porte' && !this.ferme && this.decal.distanceTo(D0) < .5) { const v = V().copy(this.vm).applyQuaternion(cam.quaternion), s = v.x * cible.o.n[0] + v.z * cible.o.n[1]; if (Math.abs(s) > .42 && this.vm.z < -.35 && t - (cible.o.tp || 0) > .7) { cible.o.tp = t; this.appris.porte++; this.ouvrir(cible.o, s > 0 ? 1 : 0); } }
      }
    } else if (this.tenu?.main || this.portePrise) { if ((this.perdue = (this.perdue || 0) + dt) > 1.1 || !act) { if (this.portePrise) this.lacherPorte(); else this.lacher(); this.ferme = false; } }
    else this.ferme = false; this.vueAvant = vue;
    // déplacement de la main affichée vers ce qu'elle touche
    this.decal.lerp(D0, 1 - Math.exp(-dt * (this.portePrise ? 22 : 9))); h?.decal?.copy(this.decal); if (h?.mesh?.visible && this.decal.lengthSq() > 1e-7) { h.mesh.matrix.copy(cam.matrixWorld).multiply(M4().makeTranslation(this.decal.x, this.decal.y, this.decal.z)); h.mesh.matrixWorld.copy(h.mesh.matrix); }
    // eau : le bout des doigts entre dans l'eau, puis chaque mouvement fait une onde
    const e = cible?.type === 'eau' && this.decal.distanceTo(D0) < .16 ? cible : null; if (e) { const p = e.p; if (!this.mouille) { this.onde(p.x, p.y, p.z, .4); this.appris.eau++; this.mouille = p.clone(); this.tm = t; } else if (p.distanceTo(this.mouille) > .07 && t - this.tm > .11) { this.onde(p.x, p.y, p.z, Math.min(.35, p.distanceTo(this.mouille) * .9)); this.mouille.copy(p); this.tm = t; } } else if (this.mouille && t - this.tm > .25) { this.eclabousse(this.mouille.x, this.mouille.y + .04, this.mouille.z, 5, .4); this.mouille = null; }
    // objet tenu
    const o = this.tenu; if (o) {
      o.k = Math.min(1, o.k + dt * 3); let q; const p = V(); if (o.main) { if (vue || this.C) p.copy(this.C).add(this.decal); q = this.repere(); } else { p.set(innerWidth < innerHeight ? .05 : .16, -.13, -.62); q = cam.quaternion; } p.applyMatrix4(cam.matrixWorld); const but = q.clone().multiply(this.qr); if (o.main) o.q.slerp(but, 1 - Math.exp(-dt * 14)); else o.q.slerp(this.debout(but), 1 - Math.exp(-dt * 10));
      p.lerpVectors(o.p0, p, sstep(0, 1, o.main ? o.k * 1.5 : o.k)); o.couche = false; o.pos.copy(p).sub(V(0, o.prise, 0).applyQuaternion(o.q)); this.placer(o);
    }
    for (const b of this.objets) if (b !== o) this.vivre(b, dt, t); for (const p of this.portes) this.bouger(p, dt);
    // reflet doré sur ce qu'on peut prendre, et mot d'aide tant que le geste n'est pas acquis
    const regard = act && !cible && !vue && !this.tenu ? this.viser(cam.getWorldDirection(V()), .30, 2.5) : null; this.vise = cible?.type === 'objet' ? cible.o : null;
    for (const b of this.objets) { const w = b === this.vise ? 1 : act && b !== o && !this.appris.objet && b.pos.distanceTo(cam.position) < 3.2 ? .20 + .14 * Math.sin(t * 2.6) : 0; b.h2 += (w - b.h2) * Math.min(1, dt * 8); b.mesh.userData.u.uHi.value = b.h2; }
    const v = cible || regard, doigt = !h?.on; let mot = ''; if (v && this.appris[v.type] < 2) mot = v.type === 'objet' ? (cible ? 'Ferme la main pour prendre ' : doigt ? 'Touche l’écran pour prendre ' : 'Tends la main vers ') + v.o.nom : v.type === 'porte' ? (doigt ? 'Touche la porte' : v.o.o > .95 && v.o.cible === null ? 'Attrape la porte pour la fermer' : v.o.o < .4 && v.o.cible === null ? 'Pousse la porte avec la main' : '') : doigt ? 'Touche l’eau' : 'Trempe tes doigts dans l’eau';
    if (o && (this.tenuDit = (this.tenuDit ?? 2.6) - dt) > 0 && this.appris.objet < 3) mot = o.main ? 'Ouvre la main pour poser' : 'Touche un endroit pour poser'; else if (!o) this.tenuDit = 2.6; this.dire(act ? mot : '', o ? this.centre(o) : v?.p);
    // ombres et gouttes
    const n0 = this.fixes.length; this.objets.forEach((b, i) => { const j = (n0 + i) * 4, s = this.dessous(b.pos.x, b.pos.z, b.pos.y + .02), y = b.pos.y - s.y - (b.couche ? b.r * .9 : 0); if (s.eau || y > 1.6) this.oa[j + 3] = 0; else { this.oa.set([b.pos.x, s.y, b.pos.z, b.r * .92], j); this.ob.set([b.couche ? b.r : b.h * .92, Math.max(0, y), 0, 0], j); } }); this.om.geometry.attributes.iA.needsUpdate = this.om.geometry.attributes.iB.needsUpdate = true;
    if (this.pts.visible) { let v = 0; for (let i = 0; i < this.nG; i++) if (this.gl[i] > 0) { v = 1; const j = i * 3; this.gl[i] -= dt; this.gv[j + 1] -= 9.8 * dt; for (let k = 0; k < 3; k++) this.gp[j + k] += this.gv[j + k] * dt; if (this.gl[i] <= 0 || this.gp[j + 1] < this.gy[i]) { this.gl[i] = 0; this.gp[j + 1] = -99; } } this.pts.geometry.attributes.position.needsUpdate = true; this.pts.material.uniforms.uH.value = innerHeight * Math.min(2, devicePixelRatio || 1) * .75; this.pts.visible = !!v; }
  }
  lacherPorte() { const P = this.portePrise; this.portePrise = null; if (!P) return; const m = P.pris.max, v = P.v; P.pris = null; this.appris.porte++; P.v = clamp(v, -1, 1); if (m < .10) this.ouvrir(P, P.o > .5 ? 0 : 1); else if (Math.abs(v) > .5) P.cible = v > 0 ? 1 : 0; else if (P.o < .12) P.cible = 0; else if (P.o > .9) P.cible = 1; }
}
