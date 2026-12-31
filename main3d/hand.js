// Main droite en 3D : suivie dans l'image de la caméra, doigt par doigt, et affichée dans le monument.
// Le navigateur ne donne pas accès au LiDAR : la distance est déduite de la taille apparente de la main.
// Maillage, squelette et photo de peau : MakeHuman (CC0). Reconnaissance : MediaPipe Hand Landmarker (Apache 2.0).
import * as THREE from 'three';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();

// filtre One Euro : stable quand la main est immobile, vif quand elle bouge
class Euro { constructor(min, beta) { this.m = min; this.b = beta; this.x = null; this.d = 0; } go(x, dt) { if (this.x === null) return this.x = x; const a = f => 1 / (1 + 1 / (6.2832 * f * dt)); this.d += ((x - this.x) / dt - this.d) * a(1); return this.x += (x - this.x) * a(this.m + this.b * Math.abs(this.d)); } reset() { this.x = null; this.d = 0; } }

export class Hand {
  constructor({ scene, cam, S, video, vidScale, shadow, noise, base, env, fill = 1, say = () => {} }) { this.fill = fill;
    Object.assign(this, { scene, cam, S, video, vidScale, shadow, noise, base, env, say });
    this.on = false; this.busy = false; this.seen = 0; this.show = 0; this.next = 0; this.last = 0; this.ms = 0; this.have = false;
    this.goal = Array.from({ length: 21 }, () => V()); this.L = Array.from({ length: 21 }, () => V()); this.f = Array.from({ length: 63 }, () => new Euro(2.2, 14)); this.ft = [new Euro(2.4, 9), new Euro(2.4, 9), new Euro(1.3, 5)]; this.scale = 1; this.decal = V(); // decal : la main affichée va toucher plus loin (gestes.js)
  }
  // petit état affiché à l'écran tant que la main n'a pas été vue : il dit où cela bloque
  tell(s, hide = 0) {
    if (this.msg === s) return; this.msg = s; clearTimeout(this.tm);
    if (!this.el) { const e = this.el = document.createElement('div'); e.id = 'etat-main'; e.setAttribute('role', 'status'); e.style.cssText = 'position:fixed;z-index:5;right:calc(12px + env(safe-area-inset-right));bottom:calc(96px + env(safe-area-inset-bottom));max-width:min(230px,56vw);padding:9px 14px;border-radius:4px;background:#1d1109cc;color:#fff6e6;font-size:15px;line-height:1.35;pointer-events:none;transition:opacity .3s'; }
    if (!this.el.isConnected) document.body.append(this.el); this.el.textContent = s; this.el.style.opacity = s && this.on ? 1 : 0; if (hide) this.tm = setTimeout(() => { this.el.style.opacity = 0; }, hide);
  }
  start() { this.on = true; this.msg = null; this.count = 0; this.lost(); this.tell(this.ready ? 'Main 3D prête : tends la main droite' : 'Main 3D : chargement (25 Mo la première fois)…'); if (!this.loading) this.loading = this.load().catch(e => { console.warn('main 3D', e); this.failed = true; this.err = String(e?.message || e).slice(0, 90); this.tell('Main 3D en panne : ' + this.err); this.say('error'); }); else if (this.failed) { this.tell('Main 3D en panne : ' + this.err); this.say('error'); } }
  stop() { this.on = false; this.tell(''); this.show = 0; this.lost(); if (this.mesh) this.mesh.visible = false; }
  lost() { this.have = false; for (const f of [...this.f, ...this.ft]) f.reset(); }

  async load() {
    const at = n => new URL(n, this.base).href, bin = async n => { const r = await fetch(at(n)); if (!r.ok) throw Error(n + ' ' + r.status); return r; };
    const tex = (n, cs) => new Promise((ok, no) => new THREE.TextureLoader().load(at(n), t => { t.colorSpace = cs; t.anisotropy = 4; ok(t); }, undefined, () => no(Error(n))));
    const [info, data, skin, relief] = await Promise.all([bin('main.json').then(r => r.json()), bin('maillage.json').then(r => r.json()).then(j => Uint8Array.from(atob(j.donnees), c => c.charCodeAt(0)).buffer), tex('peau.jpg', THREE.SRGBColorSpace), tex('relief.jpg', THREE.NoColorSpace)]);
    this.build(info, data, skin, relief);
    await this.engine(at); this.eye = document.createElement('canvas'); this.ready = true; if (this.on) this.tell('Main 3D prête : tends la main droite'); this.say('ready');
  }

  // moteur dans un worker ; à défaut (vieux navigateur, worker bloqué, 25 s sans réponse), dans la page, moins souvent
  async engine(at) {
    let w; try {
      w = new Worker(at('worker.js'), { type: 'module' });
      await new Promise((ok, no) => { const tm = setTimeout(() => no(Error('délai')), 25000), end = (f, v) => { clearTimeout(tm); f(v); }; w.onerror = e => end(no, Error(e.message || 'worker')); w.onmessage = ({ data: d }) => d.ready ? end(ok) : end(no, Error(d.error)); });
      w.onmessage = e => this.result(e.data); w.onerror = () => { this.busy = false; }; this.pause = 24; this.voir = (b, t) => w.postMessage({ image: b, time: t }, [b]);
    } catch (e) {
      w?.terminate(); console.warn('main 3D : moteur dans la page,', e.message);
      const c = document.createElement('canvas'); c.width = c.height = 1; const voir = await (await import(at('moteur.js'))).moteur(c);
      this.pause = 70; this.voir = (b, t) => { let r; try { r = voir(b, t); } catch (e) { r = { error: String(e?.message || e) }; } b.close?.(); this.result(r); };
    }
  }

  build(info, data, skin, relief) {
    const n = info.n; let o = 0; const cut = (T, k) => { const a = new T(data, o, k); o += a.byteLength; return a; }, g = new THREE.BufferGeometry(), B = (T, k, s, nm) => new THREE.BufferAttribute(cut(T, k), s, nm);
    g.setAttribute('position', B(Float32Array, n * 3, 3)); g.setAttribute('uv', B(Float32Array, n * 2, 2)); g.setAttribute('normal', B(Int8Array, n * 4, 4, true)); g.setAttribute('skinIndex', B(Uint8Array, n * 4, 4)); g.setAttribute('skinWeight', B(Uint8Array, n * 4, 4, true)); g.setIndex(new THREE.BufferAttribute(cut(Uint16Array, info.i), 1));
    const R = this.R = info.rest.map(p => V(...p)), E = this.E = V(...info.elbow), heads = [R[0], R[0]]; for (let f = 0; f < 5; f++) for (let s = 1; s < 4; s++) heads.push(R[f * 4 + s]);
    this.heads = heads; this.bones = heads.map(() => { const b = new THREE.Bone(); b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; return b; }); this.rot = heads.map(Q); this.pos = heads.map(() => V());
    this.restBasis = this.basis(R, Q()); this.restLen = this.palm.length(); const u = this.u = { uShow: { value: 0 }, uElbow: { value: E }, uFill: { value: this.fill || 1 } }, S = this.S;
    const m = this.mat = new THREE.MeshStandardMaterial({ map: skin, normalMap: relief, normalScale: new THREE.Vector2(.85, .85), roughness: 1, metalness: 0 });
    m.defines = { ...m.defines, ...S.__defs };
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, S, u);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP,vR;').replace('#include <project_vertex>', '#include <project_vertex>\nvWP=(modelMatrix*vec4(transformed,1.)).xyz; vR=position;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP,vR; uniform float uShow,uFill; uniform vec3 uSunDir,uSunCol,uElbow; ${this.noise} ${this.shadow}`)
        // la main se forme et se défait en poussière dorée ; l'avant-bras s'efface vers le coude
        .replace('#include <map_fragment>', `float edge=0.; { float n=vn3(vR*95.)*.6+vn3(vR*310.)*.4, a=dot(vR,uElbow)/dot(uElbow,uElbow), k=uShow*1.25-.12-n; if(k<0.||a>.62+.22*n) discard; edge=smoothstep(.10,0.,k)*step(uShow,.995); }
          #include <map_fragment>
          vec3 tx=diffuseColor.rgb; diffuseColor.rgb=pow(tx,vec3(.98))*vec3(1.02,.98,.94);`)
        .replace('#include <roughnessmap_fragment>', 'float mxc=max(tx.r,max(tx.g,tx.b)), sat=(mxc-min(tx.r,min(tx.g,tx.b)))/mxc; float roughnessFactor=mix(.50,.26,smoothstep(.34,.16,sat)*smoothstep(.35,.55,tx.g))+.10*(vn3(vR*700.)-.5);')
        .replace('#include <lights_fragment_begin>', 'vec3 wN=inverseTransformDirection(normal,viewMatrix); float sunVis=softShadow(vWP,wN,uSunDir);\n' + THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color*=sunVis;'))
        // lumière diffusée sous la peau : transition rouge vers l'ombre, bords des doigts translucides à contre-jour
        .replace('#include <aomap_fragment>', `{ float nl=dot(wN,uSunDir), wr=max(0.,(nl+.45)/1.45); vec3 sss=(wr*wr-max(nl,0.)*.9)*vec3(1.,.30,.16); sss=max(sss,0.); vec3 Vw=normalize(cameraPosition-vWP); float thin=pow(max(dot(-uSunDir,Vw),0.),3.)*pow(1.-abs(dot(wN,Vw)),1.5);
          reflectedLight.directDiffuse+=diffuseColor.rgb*uSunCol*sunVis*RECIPROCAL_PI*(sss+thin*vec3(2.2,.42,.20)); reflectedLight.indirectDiffuse*=vec3(1.06,.99,.95)*uFill; totalEmissiveRadiance+=vec3(3.2,1.7,.5)*edge; }`);
    };
    m.customProgramCacheKey = () => 'main3d';
    const k = this.mesh = new THREE.SkinnedMesh(g, m); k.frustumCulled = false; k.matrixAutoUpdate = false; k.bindMode = 'detached'; k.visible = false;
    k.bind(new THREE.Skeleton(this.bones, heads.map(h => new THREE.Matrix4().makeTranslation(-h.x, -h.y, -h.z))), new THREE.Matrix4()); this.scene.add(k);
  }

  // repère de la paume : vers les doigts, vers l'index, perpendiculaire
  basis(P, q) {
    const a = this.palm = V().add(P[5]).add(P[9]).add(P[13]).add(P[17]).multiplyScalar(.25).sub(P[0]), y = a.clone().normalize(), n = V().subVectors(P[5], P[17]).cross(y).normalize(), x = V().crossVectors(y, n);
    return q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, n));
  }

  look(now) {
    const v = this.video; if (this.busy || !this.ready || now < this.next || v.readyState < 2 || !v.videoWidth) return;
    const c = this.eye, k = 448 / Math.max(v.videoWidth, v.videoHeight), w = Math.round(v.videoWidth * k), h = Math.round(v.videoHeight * k); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    (this.cx ||= c.getContext('2d')).drawImage(v, 0, 0, w, h); this.busy = true; this.next = now + (this.have ? this.pause : 140); this.t0 = now;
    createImageBitmap(c).then(b => this.voir(b, Math.round(now))).catch(e => { this.busy = false; this.tell('Main 3D en panne : ' + String(e?.message || e).slice(0, 90)); });
  }

  result(d) {
    this.busy = false; if (!this.on) return; if (d.error) return this.tell('Main 3D en panne : ' + d.error.slice(0, 90)); this.ms = d.ms; const near = h => this.have && performance.now() - this.seen < 700 && Math.hypot(h.p[0][0] - this.at[0], h.p[0][1] - this.at[1]) < .22, hs = (d.hands || []).filter(h => (h.side === 'Right' && h.score > .55) || near(h)); // une main déjà suivie le reste, même si le tri droite/gauche hésite
    if (!hs.length) { if (d.hands?.length) this.tell('Main gauche vue : montre la droite', 2500); else if (!this.have && performance.now() - this.seen > 4000) this.tell('Main 3D prête : tends la main droite'); return; }
    const size = h => Math.hypot(h.p[9][0] - h.p[0][0], h.p[9][1] - h.p[0][1]), h = hs.sort((a, b) => size(b) - size(a))[0];
    const now = performance.now(), dt = Math.min(.2, Math.max(.008, (this.t0 - this.last) / 1000)), fresh = !this.have || now - this.seen > 500; this.last = this.t0; if (fresh) this.lost();
    // position dans l'espace : la translation qui replace les 21 points là où la caméra les voit à l'écran
    const s = this.vidScale, ty = Math.tan(this.cam.fov * Math.PI / 360), tx = ty * this.cam.aspect; let a00 = 0, a02 = 0, a12 = 0, a22 = 0, b0 = 0, b1 = 0, b2 = 0;
    const W = h.w; for (let i = 0; i < 21; i++) { const u = (h.p[i][0] - .5) / s.x * 2 * tx, v = (h.p[i][1] - .5) / s.y * 2 * ty, rx = u * W[i][2] - W[i][0], ry = v * W[i][2] - W[i][1]; a00++; a02 -= u; a12 -= v; a22 += u * u + v * v; b0 += rx; b1 += ry; b2 -= u * rx + v * ry; }
    const z = (b2 - (a02 * b0 + a12 * b1) / a00) / (a22 - (a02 * a02 + a12 * a12) / a00), x = (b0 - a02 * z) / a00, y = (b1 - a12 * z) / a00; if (!(z > .08 && z < 2.5)) return;
    const T = [this.ft[0].go(x / z, dt), this.ft[1].go(y / z, dt), this.ft[2].go(Math.min(1.2, Math.max(.17, z)), dt)];
    for (let i = 0; i < 21; i++) this.goal[i].set(this.f[i * 3].go(W[i][0], dt) + T[0] * T[2], -(this.f[i * 3 + 1].go(W[i][1], dt) + T[1] * T[2]), -(this.f[i * 3 + 2].go(W[i][2], dt) + T[2]));
    if (fresh) this.snap = true, this.L.forEach((p, i) => p.copy(this.goal[i])); this.have = true; this.seen = now; this.at = h.p[0]; this.tell('Main droite vue', 1500);
  }

  // axes naturels de chaque doigt, mesurés sur la main au repos : u le long du doigt, v le sens de la flexion, h la charnière
  rig() {
    const R = this.R, B = this.restBasis, X = V(1, 0, 0).applyQuaternion(B), N = V(0, 0, 1).applyQuaternion(B), out = [];
    for (let f = 0; f < 5; f++) {
      const b = f * 4 + 1, e = k => V().subVectors(R[b + k + 1], R[b + k]).normalize(), r0 = e(0), h = f ? V().crossVectors(r0, N).normalize() : null, j = { a: [0, 0, 0, 0, 0, 0] };
      if (f) { j.h = h; j.u = V().crossVectors(N, h).normalize(); j.v = V().crossVectors(h, j.u); j.v0 = j.v.clone(); j.r0 = Math.atan2(r0.dot(j.v), r0.dot(j.u)); }
      else { j.u = r0; const w = X.clone().multiplyScalar(-.85).addScaledVector(N, .5); j.v = w.addScaledVector(r0, -w.dot(r0)).normalize(); j.h = V().crossVectors(j.u, j.v); j.r0 = 0; }
      const an = k => { const d = e(k); return Math.atan2(d.dot(j.v), d.dot(j.u)); }; j.r1 = an(1); j.r2 = an(2); out.push(j);
    }
    return out;
  }

  pose(dt = .016) {
    const L = this.L, R = this.R, { rot, pos, bones } = this, q = Q(), d = V(), r = V(), one = V(1, 1, 1);
    const P = rot[1].copy(this.basis(L, Q())).multiply(this.restBasis.clone().invert()), s = this.scale += (Math.min(1.35, Math.max(.7, this.palm.length() / this.restLen)) - this.scale) * .15; pos[1].copy(L[0]);
    // avant-bras : entre l'axe de la main et le coude du visiteur, supposé en bas à droite du téléphone
    d.copy(this.palm).normalize().multiplyScalar(-.62).add(V(.15, -.34, -.10).sub(L[0]).sub(this.decal).normalize().multiplyScalar(.38)).normalize(); r.copy(this.E).normalize().applyQuaternion(P); rot[0].copy(q.setFromUnitVectors(r, d)).multiply(P); pos[0].copy(L[0]);
    // doigts : chaque articulation ne fait que ce qu'une vraie main permet. On mesure des angles, on les borne, puis on replie la main au repos.
    const J = this.joints ||= this.rig(), iP = P.clone().invert(), dir = (i, j) => V().subVectors(L[j], L[i]).applyQuaternion(iP).normalize(), clamp = THREE.MathUtils.clamp, ease = 1 - Math.exp(-dt * 26);
    for (let f = 0; f < 5; f++) {
      const j = J[f], b = f * 4 + 1, d0 = dir(b, b + 1), d1 = dir(b + 1, b + 2), d2 = dir(b + 2, b + 3), q0 = Q(), A = [0, 0, 0, 0]; let u, v;
      if (f) {
        const x = d0.dot(j.h), n = d0.dot(j.v), y = d0.dot(j.u); A[0] = clamp(Math.atan2(n, y), -.45, 1.65); if (y < 0 && n < 0) A[0] = 1.65;
        A[1] = clamp(Math.asin(clamp(x, -1, 1)), -.36, .36) * (1 - .8 * Math.min(1, Math.max(0, (A[0] - .3) / .9)));        // doigt plié : il ne s'écarte presque plus
      } else {
        const w = V().crossVectors(j.u, d0), m = clamp(Math.asin(Math.min(1, w.length())), 0, .95); if (d0.dot(j.u) > 0 || w.length() > .3) w.normalize().multiplyScalar(m); else w.set(0, 0, 0); A[0] = w.x; A[1] = w.y; A[3] = w.z;
      }
      const g = j.a, set = i => g[i] = this.snap ? A[i] : g[i] + (A[i] - g[i]) * ease; set(0); set(1); set(3);
      if (f) q0.setFromAxisAngle(j.h, g[0]).multiply(q.setFromAxisAngle(j.v0, -g[1])).multiply(new THREE.Quaternion().setFromAxisAngle(j.h, -j.r0)); else { const w = V(g[0], g[1], g[3]), m = w.length(); if (m > 1e-5) q0.setFromAxisAngle(w.divideScalar(m), m); }
      // flexion des deux phalanges suivantes, dans le plan du doigt
      u = j.u.clone().applyQuaternion(q0); v = j.v.clone().applyQuaternion(q0);
      if (!f) { // le pouce pivote un peu sur lui-même quand il s'oppose aux doigts
        const w = V().addVectors(d1, d2); w.addScaledVector(u, -w.dot(u)); const h = V().crossVectors(u, v), c = w.dot(v), z = w.dot(h), l = w.length(), tw = c > 0 ? clamp(Math.atan2(z, c), -.6, .6) * THREE.MathUtils.smoothstep(l, .25, .8) : 0;
        g[5] = this.snap ? tw : g[5] + (tw - g[5]) * ease; q0.premultiply(q.setFromAxisAngle(u, g[5])); v.applyQuaternion(q);
      }
      const at2 = (d, lo, hi) => { const c = d.dot(u), s = d.dot(v); let a = Math.atan2(s, c); if (a < -1.6) a += Math.PI * 2; return clamp(a, lo, hi); };
      const k1 = at2(d1, f ? j.r0 - .08 : -.35, f ? j.r0 + 1.95 : 1.0), k2 = at2(d2, f ? -.10 : -.55, f ? 3.3 : 2.2); A[2] = k1; set(2); const e = f ? clamp(.45 * (k2 - k1) + .55 * .62 * Math.max(0, k1 - j.r0), -.08, 1.35) : clamp(k2 - k1, -.35, 1.3); g[4] = this.snap ? e : g[4] + (e - g[4]) * ease;
      const turn = [0, g[2] - j.r1, g[2] + g[4] - j.r2]; let at = V().copy(R[b]).multiplyScalar(s).applyQuaternion(P).add(L[0]);
      for (let k = 0; k < 3; k++) {
        const i = 2 + f * 3 + k; rot[i].copy(P).multiply(q0); if (k) rot[i].multiply(q.setFromAxisAngle(j.h, turn[k])); pos[i].copy(at);
        at = at.clone().add(r.subVectors(R[b + k + 1], R[b + k]).multiplyScalar(s).applyQuaternion(rot[i]));
      }
    }
    this.snap = false;
    one.setScalar(s); bones.forEach((b, i) => b.matrixWorld.compose(pos[i], rot[i], one));
  }

  update(dt, active) {
    if (!this.on || !this.mesh) return; const now = performance.now(); if (active) this.look(now);
    const alive = active && this.have && now - this.seen < 420; this.show += ((alive ? 1 : 0) - this.show) * (1 - Math.exp(-dt * (alive ? 7 : 5))); if (alive && this.show > .985) this.show = 1; if (!alive && this.show < .02) { this.show = 0; if (this.have && now - this.seen > 900) this.lost(); }
    this.mesh.visible = this.show > 0; if (!this.mesh.visible) return;
    const k = 1 - Math.exp(-dt * 32); this.L.forEach((p, i) => p.lerp(this.goal[i], k)); this.pose(dt); this.u.uShow.value = this.show; this.mat.envMap = this.env(); this.mesh.matrix.copy(this.cam.matrixWorld); this.mesh.matrixWorld.copy(this.cam.matrixWorld); this.mesh.matrixWorldNeedsUpdate = false;
  }
}
