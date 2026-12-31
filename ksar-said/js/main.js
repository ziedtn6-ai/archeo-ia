import * as THREE from 'three';
import { buildPalace, SUN, ROOMS, SOLIDS, CHANDELIERS, VANTAUX, hash } from './palace.js';
import { bakeDetail, bakeSky, NOISE } from './shaders.js';
import { palaceMaterial, leafMaterial, crystalMaterial, SUN_SHADOW } from './matter.js';
import { Post } from './post.js';
import { StepTracker } from './walk.js';
import { Sound } from './sound.js';

const MAIN3D = window.ARCHEO_MAIN || new URL('../main3d/', import.meta.url);   // main 3D, commune aux monuments

const $ = id => document.getElementById(id), OPT = window.KSAR_OPTIONS || {}, HERE = new URL('..', import.meta.url);
const sound = new Sound(), mobile = matchMedia('(pointer:coarse)').matches || Math.min(screen.width, screen.height) < 600;
const TIER = mobile ? { shadow: 2048, det: 1024, sky: 1024, steps: 12, ao: 7, dpr: 2, scale: .75, block: 5, pcf: 9, dust: 700, cube: 256, refl: .4, drops: 1 }
                    : { shadow: 4096, det: 1024, sky: 2048, steps: 20, ao: 12, dpr: 1.5, scale: 1, block: 8, pcf: 16, dust: 1500, cube: 512, refl: .6, drops: 1.5 };
Object.assign(TIER, OPT.tier);
const step = (t, k) => { $('load').style.setProperty('--k', k); $('loadt').textContent = t; return new Promise(r => setTimeout(r, 30)); };
const image = n => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error(n)); i.src = new URL('tex/' + n, HERE); });
const pixels = i => { const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d', { willReadFrequently: true, colorSpace: 'srgb' }); x.drawImage(i, 0, 0); return x.getImageData(0, 0, i.width, i.height).data; };

async function start() {
  const canvas = $('view'); let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!OPT.keep }); } catch (e) { return fail('Ce navigateur ne peut pas afficher la 3D (WebGL 2 est nécessaire).'); }
  const gl = renderer.getContext(); if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) return fail('Ce téléphone ne prend pas en charge le rendu HDR nécessaire.');
  renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); fail('Le téléphone a manqué de mémoire graphique. Recharge la page pour reprendre.'); });

  // ---------- matières ----------
  await step('Marbre et faïence', .08); let done = 0; const tick0 = p => p.then(v => (step('Marbre et faïence', .08 + .30 * ++done / 18), v));
  const [marble, light, ...mo] = await Promise.all([image('marbre.jpg'), image('lumiere.png'), ...Array.from({ length: 8 }, (_, i) => image(`mo${i}.jpg`)), ...Array.from({ length: 8 }, (_, i) => image(`aux${i}.png`))].map(tick0));
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const layers = (imgs, cs) => { const w = imgs[0].width, n = w * w * 4, a = new Uint8Array(n * imgs.length); imgs.forEach((im, i) => a.set(pixels(im), i * n)); const t = new THREE.DataArrayTexture(a, w, w, imgs.length); t.format = THREE.RGBAFormat; t.colorSpace = cs; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true; t.onUpdate = () => { t.source.data.data = null; t.onUpdate = null; }; return t; };
  const alb = layers(mo.slice(0, 8), THREE.SRGBColorSpace), aux = layers(mo.slice(8), THREE.NoColorSpace);
  const mt = new THREE.Texture(marble); mt.wrapS = mt.wrapT = THREE.RepeatWrapping; mt.colorSpace = THREE.NoColorSpace; mt.anisotropy = aniso; mt.needsUpdate = true;
  const sunCol = new THREE.Color(1, .83, .62).multiplyScalar(5.6), sun = new THREE.Vector3(...SUN), RAD = 27, RANGE = 80, dummy = new THREE.DataTexture(new Uint8Array(4), 1, 1); dummy.needsUpdate = true;
  const S = { uTime: { value: 0 }, uSunDir: { value: sun }, uSunCol: { value: sunCol }, uStone: { value: bakeDetail(renderer, 0, TIER.det) }, uMarble: { value: mt }, uAlb: { value: alb }, uAux: { value: aux }, uShadow: { value: null }, uShadowM: { value: new THREE.Matrix4() }, uShadowTexel: { value: 1 / TIER.shadow }, uRefl: { value: dummy }, uReflM: { value: new THREE.Matrix4() }, uReflOn: { value: 0 }, uRip: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, -99, 0, -99)) } };
  Object.defineProperty(S, '__defs', { enumerable: false, value: { BLOCK_N: TIER.block, PCF_N: TIER.pcf, SHADOW_RANGE: RANGE.toFixed(1), SHADOW_WIDTH: (RAD * 2).toFixed(1) } });

  // ---------- palais ----------
  await step('Colonnes et arcades', .42);
  const scene = new THREE.Scene(), fx = new THREE.Scene(), B = buildPalace(), E = pixels(light), V = (x, y, z) => new THREE.Vector3(x, y, z);
  const BOX = [[V(-60, -1, -60), V(60, 60, 60), V(0, 12, 0), 1.0], [V(-7.9, 0, -7.9), V(7.9, 11, 7.9), V(2.6, 2.4, 2.6), .55], [V(-5.4, 0, -19.7), V(5.4, 7.2, -8.8), V(.4, 2.5, -13.2), .62], [V(-5.4, 0, 8.8), V(5.4, 5.9, 19.7), V(.4, 2.3, 14.2), .85]];
  const zones = [], vantaux = []; let off = 0;
  B.zones.forEach((z, k) => {
    const g = new THREE.BufferGeometry(), c = z.c, n = new Int16Array(c * 4), e = new Uint8Array(c * 4); for (let i = 0; i < c; i++) { for (let j = 0; j < 3; j++) { n[i * 4 + j] = Math.round(z.n[i * 3 + j] * 32767); e[i * 4 + j] = E[(off + i) * 4 + j]; } } off += c;
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(z.p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 4, true)); g.setAttribute('aUv', new THREE.BufferAttribute(new Float32Array(z.u), 2)); g.setAttribute('aMat', new THREE.BufferAttribute(new Float32Array(z.m), 3)); g.setAttribute('aE', new THREE.BufferAttribute(e, 4, true)); const mob = VANTAUX.filter(v => v.zone === k).sort((a, b) => a.i0 - b.i0); let fix = [], at = 0; for (const v of mob) { v.idx = z.i.slice(v.i0, v.i1); fix = fix.concat(z.i.slice(at, v.i0)); at = v.i1; } g.setIndex(new THREE.BufferAttribute(new Uint32Array(mob.length ? fix.concat(z.i.slice(at)) : z.i), 1));
    const [a, b, p, mean] = BOX[k], u = { uBoxA: { value: a }, uBoxB: { value: b }, uBoxP: { value: p }, uMean: { value: mean } }, m = new THREE.Mesh(g, palaceMaterial(S, u)); scene.add(m); zones.push(m); for (const v of mob) { const h = new THREE.BufferGeometry(); for (const n in g.attributes) h.setAttribute(n, g.attributes[n]); h.setIndex(new THREE.BufferAttribute(new Uint32Array(v.idx), 1)); v.mesh = new THREE.Mesh(h, palaceMaterial(S, u, true)); v.mesh.frustumCulled = false; scene.add(v.mesh); vantaux.push(v); } z.p = z.n = z.u = z.m = z.i = null;
  });
  await step('Orangers', .50);
  const leafy = makeLeaves(S, B.leaves), fruit = makeFruits(S, B.fruits); scene.add(leafy, fruit);

  // ---------- ombre du soleil ----------
  const depthMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false }), sRT = new THREE.WebGLRenderTarget(TIER.shadow, TIER.shadow, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); sRT.depthTexture = new THREE.DepthTexture(TIER.shadow, TIER.shadow, THREE.UnsignedIntType); sRT.depthTexture.minFilter = sRT.depthTexture.magFilter = THREE.NearestFilter;
  { const oc = new THREE.OrthographicCamera(-RAD, RAD, RAD, -RAD, 0, RANGE); oc.position.copy(sun).multiplyScalar(RANGE / 2); oc.lookAt(0, 0, 0); oc.updateMatrixWorld(); scene.overrideMaterial = depthMat; renderer.setRenderTarget(sRT); renderer.render(scene, oc); scene.overrideMaterial = null; renderer.setRenderTarget(null); S.uShadowM.value.multiplyMatrices(oc.projectionMatrix, oc.matrixWorldInverse); S.uShadow.value = sRT.depthTexture; }

  // ---------- ciel HDR ----------
  await step('Ciel HDR', .58);
  const pm = new THREE.PMREMGenerator(renderer), envSky = bakeSky(renderer, sun, 512, false), skyPM = pm.fromEquirectangular(envSky.texture).texture; scene.environment = skyPM; envSky.dispose();
  const skyRT = bakeSky(renderer, sun, TIER.sky, false), dome = new THREE.Mesh(new THREE.SphereGeometry(400, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { t: { value: skyRT.texture }, L: S.uSunDir }, vertexShader: 'varying vec3 d; void main(){ d=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }', fragmentShader: 'precision highp float; varying vec3 d; uniform sampler2D t; uniform vec3 L; void main(){ vec3 n=normalize(d); vec2 u=vec2(atan(n.z,n.x)/6.2831853+.5,asin(clamp(n.y,-1.,1.))/3.14159265+.5); gl_FragColor=vec4(textureLod(t,u,0.).rgb+vec3(1.,.88,.7)*60.*smoothstep(.99985,.99996,dot(n,L)),1.); }' }));
  dome.frustumCulled = false; dome.renderOrder = 10; scene.add(dome);
  const dl = new THREE.DirectionalLight(sunCol, 1); dl.position.copy(sun).multiplyScalar(100); scene.add(dl);

  // ---------- lustres, puis reflets de chaque pièce ----------
  const lamps = CHANDELIERS.map(c => makeChandelier(c, TIER.drops)); lamps.forEach(l => scene.add(l.lights));
  const cubes = BOX.map((b, k) => k ? new THREE.WebGLCubeRenderTarget(TIER.cube, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }) : null), pmr = [skyPM];
  zones.forEach(z => z.material.envMap = skyPM);
  for (let pass = 0; pass < 2; pass++) for (let k = 1; k < 4; k++) { await step('Reflets des salons', .64 + .05 * (pass * 3 + k)); const cc = new THREE.CubeCamera(.08, 500, cubes[k]); cc.position.copy(BOX[k][2]); scene.add(cc); cc.update(renderer, scene); scene.remove(cc); const old = pmr[k]; pmr[k] = pm.fromCubemap(cubes[k].texture); zones[k].material.envMap = pmr[k].texture; old?.dispose?.(); }
  vantaux.forEach(v => v.mesh.material.envMap = pmr[v.zone].texture); cubes[1].dispose(); const golds = [2, 3].map(k => { const m = palaceMaterial(S, { uBoxA: { value: BOX[k][0] }, uBoxB: { value: BOX[k][1] }, uBoxP: { value: BOX[k][2] }, uMean: { value: BOX[k][3] } }); m.envMap = pmr[k].texture; return m; });
  lamps.forEach((l, i) => { const m = crystalMaterial(S, cubes[i + 2].texture, { uBoxP: { value: BOX[i + 2][2] }, uLamp: { value: V(l.at[0], l.at[1], l.at[2]) } }); l.build(m, golds[i]); scene.add(l.group); });
  const jets = makeJets(S); fx.add(jets); const dust = makeDust(S, TIER.dust); fx.add(dust);

  // ---------- caméra et reflet du sol ----------
  const cam = new THREE.PerspectiveCamera(62, 1, .06, 500), post = new Post(renderer, S, TIER), rc = new THREE.PerspectiveCamera(), rRT = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
  let dpr = Math.min(devicePixelRatio || 1, TIER.dpr), scale = TIER.scale || 1, best = 1;
  const resize = () => { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(dpr * scale); renderer.setSize(w, h, false); const z = renderer.getDrawingBufferSize(new THREE.Vector2()); post.resize(z.x, z.y); rRT.setSize(Math.ceil(z.x * TIER.refl), Math.ceil(z.y * TIER.refl)); cam.aspect = w / h; dust.material.uniforms.uH.value = jets.material.uniforms.uH.value = z.y; fitVideo(); };
  const st = { mode: 'home', t: 0, yaw: 0, pitch: 0, gyro: null, pos: V(.75, 1.62, 4.35), reveal: 1, target: 1, mv: [0, 0], auto: 0, keys: {}, walk: 0, lastStep: 0, trans: 1, tale: 0, wait: 0, boom: 0, pace: 2, exp: 1 };
  const YAW0 = .06; st.yaw = YAW0; st.pitch = .03;
  const video = $('cam'), vt = new THREE.VideoTexture(video); vt.colorSpace = THREE.NoColorSpace; post.comp.u.uVideo.value = vt;
  function fitVideo() { const a = innerWidth / innerHeight, v = (video.videoWidth || 4) / (video.videoHeight || 3); post.comp.u.uVidScale.value.set(a < v ? a / v : 1, a < v ? 1 : v / a); }
  video.addEventListener('loadedmetadata', fitVideo); video.addEventListener('resize', fitVideo); addEventListener('resize', resize); resize();

  // ---------- main droite suivie par la caméra ----------
  import(new URL('ecran.js', MAIN3D).href).then(m => m.ecran()).catch(e => console.warn('écran', e));
  let hand = null; const makeHand = async () => { try { const { Hand } = await import(new URL('hand.js', MAIN3D).href); hand = new Hand({ scene, cam, S, video, vidScale: post.comp.u.uVidScale.value, shadow: SUN_SHADOW, noise: NOISE, base: MAIN3D, fill: 2.1, env: () => (k => pmr[k].texture || pmr[k])(cam.position.y > 6 ? 0 : cam.position.z < -8.6 ? 2 : cam.position.z > 8.6 ? 3 : 1), say: e => { if (e === 'error' && st.mode !== 'home') $('cap').textContent = CAP + ' La main 3D n’est pas disponible sur ce navigateur.'; } }); } catch (e) { console.warn('main 3D', e); } };
  // ---------- objets à prendre, eau, portes : agir avec la main ----------
  let gestes = null; const makeGestes = async () => { try { const { Gestes } = await import(new URL('gestes.js', MAIN3D).href); gestes = new Gestes({ scene, fx, cam, S, canvas, sound, shadow: SUN_SHADOW, noise: NOISE, fill: 2.1, env: () => (k => pmr[k].texture || pmr[k])(cam.position.y > 6 ? 0 : cam.position.z < -8.6 ? 2 : cam.position.z > 8.6 ? 3 : 1), main: () => hand, actif: () => st.mode === 'in', pos: st.pos, free: free, solides: SOLIDS, lieu: {
    socles: [[1.5, 2.75, .92], [1.15, 11.3, .92]], appuis: [{ x: 0, z: 0, r: 1.48, r0: 1.28, y: .53 }, { x: 0, z: -14.25, r: .5, y: .786 }],
    objets: [['aiguiere', 1.42, 2.70, .6], ['grenade', 1.62, 2.86], ['orange', .52, 1.27], ['bol', .14, 1.37], ['orange', -.24, 1.36], ['orange', .37, -14.02], ['grenade', .38, -14.42], ['cruche', 1.09, 11.24, .5], ['lampe', 1.24, 11.42, 2.2]],
    eaux: [{ x: 0, z: 0, r: 1.25, y: .40 }, { x: 0, z: 0, r: .58, y: 1.105 }],
    portes: [-1, 1].map(sg => ({ x: 0, z: sg * 8.72, axe: [0, sg], w: 1.03, ouvert: sg > 0, bois: true, battants: vantaux.filter(v => Math.sign(v.z) === sg).map(v => { const d = Math.atan2(Math.sin(v.ferme - v.ouvert), Math.cos(v.ferme - v.ouvert)); return { mesh: v.mesh, fixe: true, x: v.x, z: v.z, base: d, a: -d, a0: v.ferme }; }) })) } }); } catch (e) { console.warn('gestes', e); } };
  const handOn = async () => { if (!hand) await makeHand(); if (stream) hand?.start(); };

  const permP = (async () => { try { return await window.claude?.use?.('permissions') } catch { return null } })();
  let perm = null; permP.then(p => perm = p);
  let stream = null;
  async function openCamera() {
    const btn = $('go'); btn.disabled = true; say('Ouverture de la caméra…');
    // iOS exige que la demande de capteurs parte directement du geste
    const DO = window.DeviceOrientationEvent; let gy = Promise.resolve();
    if (DO?.requestPermission) gy = DO.requestPermission().catch(() => 0); askSteps(); listenGyro();
    if (perm?.request) { try { sessionStorage.ksar = '1'; await perm.request(['camera', 'motion']); } catch {} }
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } }, audio: false });
      video.srcObject = stream; await video.play(); fitVideo(); post.comp.u.uHasVideo.value = 1; await gy; $('mixbox').hidden = false; begin(true); handOn();
    } catch (e) {
      const no = e?.name === 'NotFoundError' ? 'Aucune caméra trouvée sur cet appareil.' : 'La caméra n’est pas accessible ici. Ouvre cette page dans Safari ou Chrome et autorise la caméra.';
      say(no + ' Tu peux aussi entrer sans caméra.');
    }
    btn.disabled = false;
  }
  function begin(real) { st.mode = 'real'; st.real = real; st.wait = 0; st.t = 0; st.trans = reduce ? 1 : 0; st.reveal = reduce ? 0 : 1; hushTale(); st.target = 1; document.body.dataset.s = 'dive'; say(''); $('mix').value = 100; sound.unlock(); if (!sound.song) sound.intro(); sound.ambience(true); $('cap').textContent = real ? 'Tends la main droite devant la caméra : elle prend les objets, touche l’eau et pousse les portes. ' + CAP : CAP; }
  function leave() { gestes?.vider(); hand?.stop(); stream?.getTracks().forEach(t => t.stop()); stream = null; video.srcObject = null; post.comp.u.uHasVideo.value = 0; $('mixbox').hidden = true; st.mode = 'home'; st.t = 0; st.trans = 1; hushTale(); st.reveal = st.target = 1; document.body.dataset.s = 'home'; post.first = true; st.auto = 0; sound.ambience(false); sound.intro(); }
  $('go').onclick = openCamera; $('nocam').onclick = () => { const DO = window.DeviceOrientationEvent; if (DO?.requestPermission) DO.requestPermission().catch(() => 0); askSteps(); listenGyro(); begin(false); }; $('out').onclick = leave;
  $('mix').oninput = e => st.target = e.target.value / 100;
  try { if (sessionStorage.ksar) { delete sessionStorage.ksar; say('Autorisation reçue. Appuie encore une fois pour entrer.'); } } catch {}

  // ---------- vrais pas ----------
  const tracker = new StepTracker(d => { if (st.mode === 'in') st.auto = Math.min(6, st.auto + d * st.pace); }); let stepsSeen = false, stepsOn = false;
  const CAP = $('cap').textContent;
  function askSteps() {
    const DM = window.DeviceMotionEvent; if (DM?.requestPermission) DM.requestPermission().catch(() => 0); if (stepsOn) return; stepsOn = true;
    addEventListener('devicemotion', e => { const a = e.accelerationIncludingGravity; if (!a || a.x == null) return; stepsSeen = true; tracker.push(a.x, a.y, a.z, e.timeStamp / 1000); });
  }
  // longueur du pas au choix, retenue d'une visite à l'autre
  const PACES = [1, 2, 3, 4]; st.pace = 2; try { const k = +localStorage.ksarPas; if (PACES.includes(k)) st.pace = k; } catch {}
  const showPace = () => $('pace').textContent = 'Pas × ' + st.pace; showPace(); $('pace').onclick = () => { st.pace = PACES[(PACES.indexOf(st.pace) + 1) % PACES.length]; showPace(); try { localStorage.ksarPas = st.pace; } catch {} };
  // ---------- récit ----------
  let telling = false; const taleBtn = on => { telling = on; $('tale').textContent = on ? 'Arrêter le récit' : 'Écouter l’histoire'; if (!on) $('sub').textContent = ''; };
  function hushTale() { st.tale = 0; if (telling) sound.hush(); taleBtn(false); }
  function tell() { st.tale = 0; taleBtn(true); sound.tell(l => $('sub').textContent = l, () => taleBtn(false)); }
  $('tale').onclick = () => telling ? hushTale() : tell();
  // ---------- son ----------
  sound.unlock(); sound.intro();                    // démarre au premier geste si le navigateur bloque le son
  for (const n of ['click', 'touchend', 'keydown']) addEventListener(n, () => sound.unlock(), { passive: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden) sound.ctx?.suspend?.(); else sound.ctx?.resume?.(); });
  $('snd').onclick = () => { const on = sound.toggle(); $('snd').textContent = on ? 'Couper le son' : 'Remettre le son'; };

  let gyroOn = false;
  function listenGyro() { if (gyroOn) return; gyroOn = true; const f = e => { if (e.alpha == null || e.beta == null) return; st.gyro = { a: e.alpha, b: e.beta, g: e.gamma }; }; addEventListener('deviceorientation', f); }
  const qg = new THREE.Quaternion(), q1 = new THREE.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2), q0 = new THREE.Quaternion(), zz = new THREE.Vector3(0, 0, 1), yy = new THREE.Vector3(0, 1, 0), eu = new THREE.Euler(), sm = new THREE.Quaternion(); let smOK = false, yawOff = null;
  function look(out, dt) {
    if (st.gyro) {
      const d = Math.PI / 180, o = (screen.orientation?.angle ?? window.orientation ?? 0) * d; qg.setFromEuler(eu.set(st.gyro.b * d, st.gyro.a * d, -st.gyro.g * d, 'YXZ')).multiply(q1).multiply(q0.setFromAxisAngle(zz, -o));
      if (yawOff === null) { const f = new THREE.Vector3(0, 0, -1).applyQuaternion(qg); yawOff = YAW0 - Math.atan2(-f.x, -f.z); st.yaw = 0; }
      if (!smOK) { sm.copy(qg); smOK = true; } else sm.slerp(qg, 1 - Math.exp(-dt * 22));
      out.setFromAxisAngle(yy, yawOff + st.yaw).multiply(sm);
    } else out.setFromEuler(eu.set(st.pitch, st.yaw, 0, 'YXZ'));
  }
  // regard au doigt, marche au manche
  let drag = null; canvas.addEventListener('pointerdown', e => { drag = [e.pointerId, e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => { if (!drag || drag[0] !== e.pointerId || st.mode !== 'in') return; const k = .0042; st.yaw += (e.clientX - drag[1]) * k; if (!st.gyro) st.pitch = THREE.MathUtils.clamp(st.pitch + (e.clientY - drag[2]) * k, -1.35, 1.45); drag[1] = e.clientX; drag[2] = e.clientY; });
  for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, () => drag = null);
  const joy = $('joy'), nub = $('nub'); let jid = null;
  const jm = e => { const b = joy.getBoundingClientRect(), R = b.width / 2; let x = (e.clientX - b.left - R) / R, y = (e.clientY - b.top - R) / R; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } st.mv = [x, y]; nub.style.transform = `translate(${x * R * .55}px,${y * R * .55}px)`; };
  joy.addEventListener('pointerdown', e => { jid = e.pointerId; joy.setPointerCapture(jid); jm(e); }); joy.addEventListener('pointermove', e => { if (e.pointerId === jid) jm(e); });
  for (const n of ['pointerup', 'pointercancel']) joy.addEventListener(n, () => { jid = null; st.mv = [0, 0]; nub.style.transform = ''; });
  const KEY = { KeyW: [0, -1], KeyS: [0, 1], KeyA: [-1, 0], KeyD: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
  addEventListener('keydown', e => { if (KEY[e.code] && st.mode === 'in' && e.target.id !== 'mix') { st.keys[e.code] = 1; e.preventDefault(); } if (e.code === 'Escape' && st.mode !== 'home') leave(); }); addEventListener('keyup', e => delete st.keys[e.code]); addEventListener('blur', () => st.keys = {});

  // trajectoire de la plongée : les orangers, le toit, le patio
  const path = new THREE.CatmullRomCurve3([V(27, 5.5, 33), V(20, 13, 23), V(9.5, 15.5, 13), V(3.4, 11.5, 6.2), V(1.3, 6.4, 3.9), st.pos.clone()], false, 'centripetal');
  const aim = new THREE.CatmullRomCurve3([V(0, 5, 12), V(0, 4, 4), V(0, 1, 0), V(0, 0, -1), V(.2, 1.2, -4), V(.2, 1.8, -8)]);
  const DIVE = 7.5, lm = new THREE.Matrix4(), ql = new THREE.Quaternion(), qt = new THREE.Quaternion(), tmp = V(0, 0, 0), ease = x => x * x * x * (x * (x * 6 - 15) + 10), reduce = matchMedia('(prefers-reduced-motion:reduce)').matches, ea = V(0, 0, 0), eb = V(0, 0, 0);
  // l'œil s'habitue : exposition selon la pièce
  const expo = p => { const k = THREE.MathUtils.smoothstep(Math.abs(p.z), 7.2, 9.6), roof = p.y < 6 ? 1 : 0; return THREE.MathUtils.lerp(roof ? EXPO[0] : 1.0, p.z < 0 ? EXPO[1] : EXPO[2], k * roof); };

  function tick(dt, t) {
    S.uTime.value = t; st.t += dt; const tall = innerWidth < innerHeight; let fov = tall ? 74 : 58;
    if (st.mode === 'home') { const a = reduce ? 0 : Math.sin(t * .11); cam.position.set(a * .55, 1.55, tall ? -9.3 : -9.7); cam.lookAt(a * .12, tall ? 2.55 : 2.35, -19); fov = tall ? 76 : 62; }
    else if (st.mode === 'real') { cam.position.copy(path.getPoint(0)); cam.lookAt(aim.getPoint(0));
      if (st.real && (video.readyState < 2 || !video.videoWidth) && (st.wait += dt) < 4) st.t = 0;         // attend une vraie image de la caméra
      if (reduce) { if (st.t > 1.2) { st.mode = 'dive'; st.t = 0; } } else { const h = st.real ? 1.1 : .1; if (st.t > h && !st.boom) { st.boom = 1; sound.passage(); } st.trans = Math.max(.001, Math.min(.34, (st.t - h) / 1.9 * .34)); if (st.trans >= .34) { st.mode = 'dive'; st.t = 0; st.boom = 0; } } }
    else if (st.mode === 'dive') { const D = reduce ? .01 : DIVE, k = Math.min(1, st.t / D), e = ease(k); cam.position.copy(path.getPoint(e)); lm.lookAt(cam.position, aim.getPoint(e), yy); ql.setFromRotationMatrix(lm); look(qt, dt); cam.quaternion.copy(ql).slerp(qt, ease(Math.max(0, (k - .62) / .38))); fov += Math.sin(k * Math.PI) * 12; if (reduce) st.reveal = Math.min(1, st.t / .01); else st.trans = Math.min(1, .34 + .66 * st.t / 3.8);
      if (k >= 1) { st.mode = 'in'; st.t = 0; st.pos.copy(path.getPoint(1)); st.reveal = st.trans = 1; st.tale = 4; document.body.dataset.s = 'in'; tracker.reset(); st.auto = 0; if (sound.ctx) sound.fade(sound.music, .38, 3); if (mobile && !stepsSeen) $('cap').textContent = 'Tends la main droite devant la caméra : elle prend les objets, touche l’eau et pousse les portes. Le capteur de pas n’est pas accessible : avance avec le manche. Glisse le doigt pour regarder.'; } }
    else {
      look(cam.quaternion, dt); let [x, y] = st.mv; for (const k in st.keys) { x += KEY[k][0]; y += KEY[k][1]; } const l = Math.hypot(x, y), f = tmp.set(0, 0, -1).applyQuaternion(cam.quaternion);
      if (l > .08) { const a = Math.atan2(-f.x, -f.z), v = Math.min(1, l) * 2.6 * dt / Math.max(1, l); move((x * Math.cos(a) + y * Math.sin(a)) * v, (y * Math.cos(a) - x * Math.sin(a)) * v); st.walk += v * l; }
      if (st.auto > .002) { const h = Math.hypot(f.x, f.z) || 1, m = Math.min(st.auto, Math.max(.6, st.auto * 2.6) * dt); st.auto -= m; move(f.x / h * m, f.z / h * m); st.walk += m; }
      if (st.walk - st.lastStep > .68) { st.lastStep = st.walk; const rug = st.pos.z < -9.3 && Math.abs(st.pos.x) < 4.8 || Math.abs(st.pos.z - 14.25) < 2.7 && Math.abs(st.pos.x) < 1.3; sound.step(rug ? .07 : .34); }
      cam.position.copy(st.pos); if (!reduce) cam.position.y += Math.sin(st.walk * 4.6) * .022; st.reveal += (st.target - st.reveal) * Math.min(1, dt * 8); if (Math.abs(st.reveal - st.target) < .002) st.reveal = st.target;
    }
    if (Math.abs(cam.fov - fov) > .01 || cam.userData.a !== cam.aspect) { cam.fov = fov; cam.userData.a = cam.aspect; cam.updateProjectionMatrix(); } cam.updateMatrixWorld();
    if (st.tale > 0 && st.mode === 'in' && (st.tale -= dt) <= 0) tell();
    if (video.readyState > 1 && (st.trans < 1 || st.reveal < 1)) vt.needsUpdate = true;
    const X = expo(cam.position); st.exp = post.first ? X : st.exp + (X - st.exp) * Math.min(1, dt * 1.8); post.shared.uExp.value = st.exp; post.shared.uDensity.value = cam.position.y > 6 ? .35 : Math.abs(cam.position.z) > 8.6 ? .85 : 1; dust.material.uniforms.uK.value = 1.3 / st.exp;
    hand?.update(dt, st.mode === 'in' && !!stream); if (gestes) try { gestes.update(dt, t); } catch (e) { console.warn('gestes', e); gestes = null; }
    sound.update(dt, cam, st.mode === 'in', ea, eb); dust.material.uniforms.uC.value.copy(cam.position); post.comp.u.uReveal.value = st.reveal; post.comp.u.uTrans.value = st.trans;
  }
  const free = (x, z) => ROOMS.some(r => x >= r[0] && x <= r[1] && z >= r[2] && z <= r[3]);
  const passe = (x, z) => free(x, z) && (!gestes || gestes.passe(x, z));
  function move(dx, dz) {
    const p = st.pos, n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / .12)); for (let i = 0; i < n; i++) { if (passe(p.x + dx / n, p.z)) p.x += dx / n; if (passe(p.x, p.z + dz / n)) p.z += dz / n;
      for (const [x, z, r] of SOLIDS) { const qx = p.x - x, qz = p.z - z, l = Math.hypot(qx, qz); if (l < r && l > 1e-4) { const nx = x + qx / l * r, nz = z + qz / l * r; if (free(nx, p.z)) p.x = nx; if (free(p.x, nz)) p.z = nz; } } }
  }

  const rq = new THREE.Vector3(), ru = new THREE.Vector3(), rt = new THREE.Vector3(), mir = new THREE.Matrix4().makeScale(1, -1, 1);
  function mirror() {                                   // la scène vue depuis l'autre côté du sol
    if (cam.position.y > 6) { S.uReflOn.value = 0; return; }
    rq.setFromMatrixPosition(cam.matrixWorld); rt.set(0, 0, -1).applyQuaternion(cam.quaternion); ru.set(0, 1, 0).applyQuaternion(cam.quaternion); rt.y *= -1; ru.y *= -1; rq.y *= -1;
    rc.position.copy(rq); rc.up.copy(ru); rc.lookAt(rt.add(rq)); rc.near = cam.near; rc.far = 200; rc.fov = cam.fov; rc.aspect = cam.aspect; rc.updateProjectionMatrix(); rc.updateMatrixWorld(); S.uReflM.value.multiplyMatrices(rc.projectionMatrix, rc.matrixWorldInverse);
    S.uReflOn.value = 0; S.uRefl.value = dummy; renderer.setRenderTarget(rRT); renderer.render(scene, rc); renderer.setRenderTarget(null); S.uRefl.value = rRT.texture; S.uReflOn.value = 1;
  }
  const vis = () => { const p = cam.position, inS = p.z < -8.8 && p.y < 6, inH = p.z > 8.8 && p.y < 6; if (p.y > 6) return zones.forEach(z => z.visible = true); zones[3].visible = lamps[1].group.visible = !inS || Math.abs(p.x) < 3; };
  const draw = dt => { vis(); mirror(); post.render(scene, fx, cam, dt); };
  let last = performance.now(), T = 20, acc = 0, n = 0;
  function frame(now) {
    requestAnimationFrame(frame); if (document.hidden) { last = now; return; }
    const raw = (now - last) / 1000; last = now; const dt = Math.min(.05, Math.max(.001, raw)); T += dt; tick(dt, T); draw(dt);
    // la résolution s'adapte à la puissance du téléphone
    acc += raw; if (++n === 40) { const f = acc / n; if (f > .027 && scale > .4) { scale = Math.max(.4, scale * .85); best = Math.max(.45, scale * 1.05); resize(); } else if (f < .0178 && scale * 1.1 <= best) { scale *= 1.1; resize(); } acc = n = 0; }
  }
  await makeGestes(); await step('Ouverture des portes', .97); tick(.016, T); draw(.016);
  document.body.dataset.s = 'home'; $('load').hidden = true;
  if (OPT.manual) window.KSAR = { get hand() { return hand; }, get gestes() { return gestes; }, handOn, openCamera, THREE, tell, sound, tracker, st, cam, tick, post, scene, fx, S, begin, resize, renderer, zones, free, move, EXPO, render(dt = .016) { draw(dt); } };
  else requestAnimationFrame(t => { last = t; frame(t); });
}
const EXPO = [1.35, 2.5, 2.1];
const say = t => $('msg').textContent = t;
function fail(t) { $('loadt').textContent = t; $('load').classList.add('err'); }

// ---------- feuillage ----------
function makeLeaves(S, L) {
  const g = new THREE.BufferGeometry(), p = [[0, 0, 0], [.20, .28, .06], [-.20, .28, .06], [.21, .60, .05], [-.21, .60, .05], [0, 1, -.10], [0, .28, 0], [0, .60, -.01]];
  g.setAttribute('position', new THREE.Float32BufferAttribute(p.flat(), 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(p.map(q => { const l = Math.hypot(q[0] * 1.2, 1); return [-q[0] * 1.2 / l, 0, 1 / l]; }).flat(), 3)); g.setIndex([0, 1, 6, 0, 6, 2, 6, 1, 3, 6, 3, 7, 2, 6, 7, 2, 7, 4, 7, 3, 5, 4, 7, 5]);
  const m = new THREE.InstancedMesh(g, leafMaterial(S), L.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), Sc = new THREE.Vector3(), o = new THREE.Vector3(), u = new THREE.Vector3(), r = new THREE.Vector3(), a = new Float32Array(L.length * 4), b = new Float32Array(L.length * 3);
  L.forEach((l, i) => { const h = k => hash(i, k, 9); o.set(l[4] + (h(1) - .5) * 1.1, l[5] + .35 + (h(2) - .5) * .9, l[6] + (h(3) - .5) * 1.1).normalize(); u.set(l[4] * .6 + (h(4) - .5) * 1.6, -.25 + (h(5) - .5) * 1.4, l[6] * .6 + (h(6) - .5) * 1.6).addScaledVector(o, -u.dot(o)).normalize(); r.crossVectors(u, o).normalize(); M.makeBasis(r, u, o); Q.setFromRotationMatrix(M); M.compose(P.set(l[0], l[1], l[2]), Q, Sc.setScalar(l[3])); m.setMatrixAt(i, M); a.set([l[7], Math.min(1, .12 + 1.0 * Math.pow(l[8], 3)), 0, 0], i * 4); b.set([l[4], l[5], l[6]], i * 3); });
  g.setAttribute('aLeaf', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('aOut', new THREE.InstancedBufferAttribute(b, 3)); m.frustumCulled = false; return m;
}
function makeFruits(S, F) { const m = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 8), leafMaterial(S, true), F.length), M = new THREE.Matrix4(); F.forEach((f, i) => m.setMatrixAt(i, M.makeScale(f[3], f[3] * .93, f[3]).setPosition(f[0], f[1], f[2]))); m.frustumCulled = false; return m; }

// ---------- lustre : couronnes de cristaux, bras dorés, bougies ----------
function makeChandelier([x, y, z, s], k) {
  const drops = [], TAU = Math.PI * 2, add = (r, h, n, sx, sy, ph = 0) => { n = Math.round(n * k); for (let i = 0; i < n; i++) { const t = (i + ph) / n * TAU; drops.push([x + Math.cos(t) * r * s, y + h * s, z + Math.sin(t) * r * s, sx * s, sy * s, t]); } };
  for (const [r, h, n] of [[.62, .02, 60], [.50, -.10, 50], [.37, -.21, 38], [.24, -.31, 26], [.12, -.40, 14]]) { add(r, h, n, .016, .054); add(r - .03, h - .035, n, .013, .040, .5); }
  for (let j = 0; j < 7; j++) add(.09 + .46 * Math.pow(j / 6, 1.7), .70 - .62 * j / 6, 14 + j * 3, .010, .034, j * .5); for (const [r, h, n] of [[.20, .62, 22], [.26, .56, 26]]) add(r, h, n, .011, .040); drops.push([x, y - .52 * s, z, .042 * s, .062 * s, 0]);
  const lights = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, .70, .38).multiplyScalar(34) }), 24), M = new THREE.Matrix4(), arms = []; const P = [];
  for (let i = 0; i < 24; i++) { const inner = i >= 16, n = inner ? 8 : 16, t = (i + .5) / n * TAU, r = inner ? .34 : .66, h = inner ? .30 : .16; P.push([Math.cos(t) * r * s + x, y + h * s, Math.sin(t) * r * s + z]); lights.setMatrixAt(i, M.makeScale(.012 * s, .030 * s, .012 * s).setPosition(x + Math.cos(t) * r * s, y + (h + .115) * s, z + Math.sin(t) * r * s)); arms.push([t, r, h]); }
  const group = new THREE.Group(); return { at: [x, y + .22 * s, z], lights, group, build(mat, gold) {
    const g = new THREE.OctahedronGeometry(1, 0), im = new THREE.InstancedMesh(g, mat, drops.length), Q = new THREE.Quaternion(), E = new THREE.Euler(); drops.forEach((d, i) => { Q.setFromEuler(E.set(0, -d[5] + hash(i, 1, 1) * .8, 0)); im.setMatrixAt(i, M.compose(new THREE.Vector3(d[0], d[1], d[2]), Q, new THREE.Vector3(d[3], d[4], d[3] * .8))); }); group.add(im);
    // laiton doré : sommets habillés comme ceux du palais
    const parts = [], dress = g2 => { g2 = g2.toNonIndexed(); parts.push(g2); }; for (const [t, r, h] of arms) { const c = Math.cos(t), q = Math.sin(t), pt = (a, b) => new THREE.Vector3(x + c * a * s, y + b * s, z + q * a * s); dress(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([pt(.04, h - .02), pt(r * .45, h - .16), pt(r * .85, h - .13), pt(r, h)]), 14, .008 * s, 6)); const cup = new THREE.CylinderGeometry(.030 * s, .010 * s, .026 * s, 12); cup.translate(x + c * r * s, y + (h + .008) * s, z + q * r * s); dress(cup); }
    for (const [r, h] of [[.62, .07], [.50, -.05], [.37, -.16], [.24, -.26], [.23, .67]]) { const o = new THREE.TorusGeometry(r * s, .009 * s, 6, 64); o.rotateX(Math.PI / 2); o.translate(x, y + h * s, z); dress(o); } const ax = new THREE.LatheGeometry([[0, -.44], [.03, -.42], [.02, -.3], [.05, -.1], [.03, .05], [.07, .2], [.03, .35], [.05, .55], [.02, .75]].map(v => new THREE.Vector2(v[0] * s, v[1] * s)), 16); ax.translate(x, y, z); dress(ax);
    const candle = arms.map(([t, r, h]) => { const c = new THREE.CylinderGeometry(.012 * s, .012 * s, .085 * s, 8); c.translate(x + Math.cos(t) * r * s, y + (h + .055) * s, z + Math.sin(t) * r * s); return c.toNonIndexed(); });
    const merge = (L, m, mt) => { const n = L.reduce((q, a) => q + a.attributes.position.count, 0), G = new THREE.BufferGeometry(), a = new Float32Array(n * 3), b = new Float32Array(n * 3), u = new Float32Array(n * 2), mm = new Float32Array(n * 3), e = new Uint8Array(n * 4); let o = 0; for (const h of L) { a.set(h.attributes.position.array, o * 3); b.set(h.attributes.normal.array, o * 3); o += h.attributes.position.count; } for (let i = 0; i < n; i++) { mm[i * 3] = m; e.set([120, 100, 74, 255], i * 4); } G.setAttribute('position', new THREE.BufferAttribute(a, 3)); G.setAttribute('normal', new THREE.BufferAttribute(b, 3)); G.setAttribute('aUv', new THREE.BufferAttribute(u, 2)); G.setAttribute('aMat', new THREE.BufferAttribute(mm, 3)); G.setAttribute('aE', new THREE.BufferAttribute(e, 4, true)); return new THREE.Mesh(G, mt); };
    group.add(merge(parts, 7, gold), merge(candle, 0, gold));
  } };
}
// ---------- filets d'eau de la fontaine ----------
function makeJets(S) {
  const n = 620, g = new THREE.BufferGeometry(), a = new Float32Array(n * 3), b = new Float32Array(n); for (let i = 0; i < n; i++) { a[i * 3] = hash(i, 1); a[i * 3 + 1] = hash(i, 2); a[i * 3 + 2] = hash(i, 3); b[i] = i < 200 ? 0 : 1; } g.setAttribute('position', new THREE.BufferAttribute(a, 3)); g.setAttribute('aK', new THREE.BufferAttribute(b, 1));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...S, uH: { value: 800 } }, vertexShader: `attribute float aK; uniform float uTime,uH; uniform vec3 uSunDir; uniform highp sampler2D uShadow; uniform mat4 uShadowM; varying float vL,vA; void main(){ vec3 q=position; float T=aK<.5?.62:.40, t=fract(q.x+uTime/T)*T; vec3 p;
      if(aK<.5){ float a=q.y*6.2832; p=vec3(cos(a)*.42*t*(.5+q.z*.5),1.30+1.9*t-4.9*t*t,sin(a)*.42*t*(.5+q.z*.5)); } else { float a=(floor(q.y*12.)+.5+(q.z-.5)*.10)/12.*6.2832+.2618, r=.655+.30*t; p=vec3(cos(a)*r,1.12-4.9*t*t*.92,sin(a)*r); }
      vec4 v=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*v; gl_PointSize=clamp(uH*(.007+.006*q.z)/-v.z,1.5,26.); vec3 c=(uShadowM*vec4(p,1.)).xyz*.5+.5; vL=step(c.z-.0003,textureLod(uShadow,c.xy,0.).r); vA=smoothstep(.3,1.,-v.z); }`,
    fragmentShader: `varying float vL,vA; uniform vec3 uSunCol; void main(){ vec2 q=(gl_PointCoord-.5)*vec2(3.2,1.8); float r=length(q); if(r>1.) discard; float s=smoothstep(.45,.0,length(q-vec2(.15,-.3))); gl_FragColor=vec4(vec3(.42,.50,.56)*.5+uSunCol*vL*(.05+.55*s),smoothstep(1.,.3,r)*.42*vA); }` })); m.frustumCulled = false; return m;
}
function makeDust(S, n) {
  const g = new THREE.BufferGeometry(), a = new Float32Array(n * 3), b = new Float32Array(n * 4); for (let i = 0; i < n; i++) { for (let j = 0; j < 3; j++) a[i * 3 + j] = Math.random(); for (let j = 0; j < 4; j++) b[i * 4 + j] = Math.random(); }
  g.setAttribute('position', new THREE.BufferAttribute(a, 3)); g.setAttribute('aR', new THREE.BufferAttribute(b, 4));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...S, uC: { value: new THREE.Vector3() }, uH: { value: 800 }, uK: { value: 1 } },
    vertexShader: `attribute vec4 aR; uniform vec3 uC,uSunDir; uniform float uTime,uH,uK; uniform highp sampler2D uShadow; uniform mat4 uShadowM; varying float vK;
      void main(){ vec3 bx=vec3(12.,5.,12.); vec3 p=position*bx+vec3(uTime*(.03+.05*aR.x),uTime*(.03*(aR.y-.35)),uTime*.02)+.45*vec3(sin(uTime*.5+aR.z*40.),sin(uTime*.7+aR.w*30.)*.5,cos(uTime*.4+aR.y*50.));
        vec3 o=vec3(uC.x,2.4,uC.z); p=mod(p-o+bx*.5,bx)-bx*.5+o; vec4 v=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*v; float d=-v.z;
        gl_PointSize=clamp(uH*(  .0035+.006*aR.x*aR.x*aR.x)/max(d,.25),1.2,uH*.022);
        vec3 c=(uShadowM*vec4(p,1.)).xyz*.5+.5; float lit=step(c.z-.0003,textureLod(uShadow,c.xy,0.).r), mu=dot(normalize(p-uC),uSunDir);
        vK=(lit*(.14+1.5*pow(max(mu,0.),6.)+.25*max(mu,0.))+.006)*smoothstep(.2,.9,d)*smoothstep(5.,2.,d)*step(uC.y,6.)*uK; }`,
    fragmentShader: `varying float vK; uniform vec3 uSunCol; void main(){ float r=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(uSunCol*vec3(1.,.86,.66)*vK*smoothstep(1.,.1,r)*.2,1.); }` })); m.frustumCulled = false; return m;
}

start().catch(e => { console.error(e); fail('Le palais n’a pas pu se charger. Recharge la page pour réessayer.'); });
