import * as THREE from 'three';
import { buildPalace, SUN, ROOMS, COUR, SOLIDS, LAMPS } from './zitouna.js';
import { bakeDetail, bakeSky, NOISE } from './shaders.js';
import { palaceMaterial, SUN_SHADOW } from './matter.js';
import { Post } from './post.js';
import { StepTracker } from './walk.js';
import { Sound } from './sound.js';

const MAIN3D = window.ARCHEO_MAIN || new URL('../main3d/', import.meta.url);   // main 3D, commune aux monuments

const $ = id => document.getElementById(id), OPT = window.ZITOUNA_OPTIONS || {}, HERE = new URL('..', import.meta.url);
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
  await step('Pierres, bois et nattes', .08); let done = 0; const tick0 = p => p.then(v => (step('Pierres, bois et nattes', .08 + .30 * ++done / 18), v));
  const [marble, light, ...mo] = await Promise.all([image('marbre.jpg'), image('lumiere.png'), ...Array.from({ length: 8 }, (_, i) => image(`mo${i}.jpg`)), ...Array.from({ length: 8 }, (_, i) => image(`aux${i}.png`))].map(tick0));
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const layers = (imgs, cs) => { const w = imgs[0].width, n = w * w * 4, a = new Uint8Array(n * imgs.length); imgs.forEach((im, i) => a.set(pixels(im), i * n)); const t = new THREE.DataArrayTexture(a, w, w, imgs.length); t.format = THREE.RGBAFormat; t.colorSpace = cs; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true; t.onUpdate = () => { t.source.data.data = null; t.onUpdate = null; }; return t; };
  const alb = layers(mo.slice(0, 8), THREE.SRGBColorSpace), aux = layers(mo.slice(8), THREE.NoColorSpace);
  const mt = new THREE.Texture(marble); mt.wrapS = mt.wrapT = THREE.RepeatWrapping; mt.colorSpace = THREE.NoColorSpace; mt.anisotropy = aniso; mt.needsUpdate = true;
  const sunCol = new THREE.Color(1, .87, .69).multiplyScalar(5.6), sun = new THREE.Vector3(...SUN), RAD = 56, RANGE = 200, dummy = new THREE.DataTexture(new Uint8Array(4), 1, 1); dummy.needsUpdate = true;
  const S = { uTime: { value: 0 }, uSunDir: { value: sun }, uSunCol: { value: sunCol }, uStone: { value: bakeDetail(renderer, 0, TIER.det) }, uMarble: { value: mt }, uAlb: { value: alb }, uAux: { value: aux }, uShadow: { value: null }, uShadowM: { value: new THREE.Matrix4() }, uShadowF: { value: null }, uShadowMF: { value: new THREE.Matrix4() }, uShadowTexel: { value: 1 / TIER.shadow }, uRefl: { value: dummy }, uReflM: { value: new THREE.Matrix4() }, uReflOn: { value: 0 }, uRip: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, -99, 0, -99)) } };
  Object.defineProperty(S, '__defs', { enumerable: false, value: { BLOCK_N: TIER.block, PCF_N: TIER.pcf, SHADOW_RANGE: RANGE.toFixed(1), SHADOW_WIDTH: (RAD * 2).toFixed(1) } });

  // ---------- palais ----------
  await step('Cour, minaret et salle de prière', .42);
  const scene = new THREE.Scene(), fx = new THREE.Scene(), B = buildPalace(), E = pixels(light), V = (x, y, z) => new THREE.Vector3(x, y, z);
  const BOX = [[V(-300, -8, -300), V(300, 120, 300), V(0, 9, -18), 1.5, 1], [V(-27.5, 0, 6.4), V(27.5, 8.2, 30.2), V(.6, 2.6, 17), .8, FILL], [V(-28.4, 0, -.3), V(28.4, 7, 5.4), V(3.8, 2.4, 2.4), 1.0, 1.7]];
  const zones = []; let off = 0;
  B.zones.forEach((z, k) => {
    const g = new THREE.BufferGeometry(), c = z.c, n = new Int16Array(c * 4), e = new Uint8Array(c * 4); for (let i = 0; i < c; i++) { for (let j = 0; j < 3; j++) { n[i * 4 + j] = Math.round(z.n[i * 3 + j] * 32767); e[i * 4 + j] = E[(off + i) * 4 + j]; } } off += c;
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(z.p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 4, true)); g.setAttribute('aUv', new THREE.BufferAttribute(new Float32Array(z.u), 2)); g.setAttribute('aMat', new THREE.BufferAttribute(new Float32Array(z.m), 3)); g.setAttribute('aE', new THREE.BufferAttribute(e, 4, true)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(z.i), 1));
    const [a, b, p, mean, fill] = BOX[k], u = { uBoxA: { value: a }, uBoxB: { value: b }, uBoxP: { value: p }, uMean: { value: mean }, uFill: { value: fill }, uLime: { value: 0 } }, m = new THREE.Mesh(g, palaceMaterial(S, u)); scene.add(m); zones.push(m); z.p = z.n = z.u = z.m = z.i = null;
  });
  B.zones.length = 0;

  // ---------- ombre du soleil ----------
  const depthMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false });
  const shadowMap = (rad, at, range) => { const rt = new THREE.WebGLRenderTarget(TIER.shadow, TIER.shadow, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); rt.depthTexture = new THREE.DepthTexture(TIER.shadow, TIER.shadow, THREE.UnsignedIntType); rt.depthTexture.minFilter = rt.depthTexture.magFilter = THREE.NearestFilter;
    const oc = new THREE.OrthographicCamera(-rad, rad, rad, -rad, 0, range); oc.position.copy(sun).multiplyScalar(range / 2).add(at); oc.lookAt(at); oc.updateMatrixWorld(); scene.overrideMaterial = depthMat; renderer.setRenderTarget(rt); renderer.render(scene, oc); scene.overrideMaterial = null; renderer.setRenderTarget(null); return [rt.depthTexture, new THREE.Matrix4().multiplyMatrices(oc.projectionMatrix, oc.matrixWorldInverse)]; };
  [S.uShadow.value, S.uShadowM.value] = shadowMap(RAD, V(1, 8, -9), RANGE); [S.uShadowF.value, S.uShadowMF.value] = shadowMap(240, V(0, 0, -8), 640);

  // ---------- ciel HDR ----------
  await step('Ciel HDR', .58);
  const pm = new THREE.PMREMGenerator(renderer), envSky = bakeSky(renderer, sun, 512, false), skyPM = pm.fromEquirectangular(envSky.texture).texture; scene.environment = skyPM; envSky.dispose();
  const skyRT = bakeSky(renderer, sun, TIER.sky, false), dome = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { t: { value: skyRT.texture }, L: S.uSunDir }, vertexShader: 'varying vec3 d; void main(){ d=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }', fragmentShader: 'precision highp float; varying vec3 d; uniform sampler2D t; uniform vec3 L; void main(){ vec3 n=normalize(d); vec2 u=vec2(atan(n.z,n.x)/6.2831853+.5,asin(clamp(n.y,-1.,1.))/3.14159265+.5); gl_FragColor=vec4(textureLod(t,u,0.).rgb+vec3(1.,.90,.74)*60.*smoothstep(.99985,.99996,dot(n,L)),1.); }' }));
  dome.frustumCulled = false; dome.renderOrder = 10; scene.add(dome);
  const dl = new THREE.DirectionalLight(sunCol, 1); dl.position.copy(sun).multiplyScalar(100); scene.add(dl);

  // ---------- lueur des lustres, puis reflets de chaque salle ----------
  const flames = makeFlames(S); scene.add(flames);
  const pmr = [skyPM]; zones.forEach(z => z.material.envMap = skyPM);
  for (let pass = 0; pass < 2; pass++) for (let k = 1; k < 3; k++) { await step('Reflets des salles', .64 + .07 * (pass * 2 + k)); const rt = new THREE.WebGLCubeRenderTarget(TIER.cube, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), cc = new THREE.CubeCamera(.1, 1200, rt); cc.position.copy(BOX[k][2]); scene.add(cc); cc.update(renderer, scene); scene.remove(cc); const old = pmr[k]; pmr[k] = pm.fromCubemap(rt.texture); zones[k].material.envMap = pmr[k].texture; old?.dispose?.(); rt.dispose(); }
  const dust = makeDust(S, TIER.dust); fx.add(dust);

  // ---------- caméra et reflet du sol ----------
  const cam = new THREE.PerspectiveCamera(62, 1, .1, 3200), post = new Post(renderer, S, TIER), rc = new THREE.PerspectiveCamera(), rRT = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
  let dpr = Math.min(devicePixelRatio || 1, TIER.dpr), scale = TIER.scale || 1, best = 1;
  const resize = () => { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(dpr * scale); renderer.setSize(w, h, false); const z = renderer.getDrawingBufferSize(new THREE.Vector2()); post.resize(z.x, z.y); rRT.setSize(Math.ceil(z.x * TIER.refl), Math.ceil(z.y * TIER.refl)); cam.aspect = w / h; dust.material.uniforms.uH.value = flames.material.uniforms.uH.value = z.y; fitVideo(); };
  const st = { mode: 'home', t: 0, yaw: 0, pitch: 0, gyro: null, pos: V(7.6, 1.62, -6.2), reveal: 1, target: 1, mv: [0, 0], auto: 0, keys: {}, walk: 0, lastStep: 0, trans: 1, tale: 0, wait: 0, boom: 0, pace: 2, exp: 1 };
  const YAW0 = .66; st.yaw = YAW0; st.pitch = .17;
  const video = $('cam'), vt = new THREE.VideoTexture(video); vt.colorSpace = THREE.NoColorSpace; post.comp.u.uVideo.value = vt;
  function fitVideo() { const a = innerWidth / innerHeight, v = (video.videoWidth || 4) / (video.videoHeight || 3); post.comp.u.uVidScale.value.set(a < v ? a / v : 1, a < v ? 1 : v / a); }
  video.addEventListener('loadedmetadata', fitVideo); video.addEventListener('resize', fitVideo); addEventListener('resize', resize); resize();

  // ---------- main droite suivie par la caméra ----------
  import(new URL('ecran.js', MAIN3D).href).then(m => m.ecran()).catch(e => console.warn('écran', e));
  let hand = null; const makeHand = async () => { try { const { Hand } = await import(new URL('hand.js', MAIN3D).href); hand = new Hand({ scene, cam, S, video, vidScale: post.comp.u.uVidScale.value, shadow: SUN_SHADOW, noise: NOISE, base: MAIN3D, fill: 1.4, env: () => (k => pmr[k].texture || pmr[k])(zoneOf(cam.position)), say: e => { if (e === 'error' && st.mode !== 'home') $('cap').textContent = CAP + ' La main 3D n’est pas disponible sur ce navigateur.'; } }); } catch (e) { console.warn('main 3D', e); } };
  // ---------- objets à prendre, eau, portes : agir avec la main ----------
  let gestes = null; const makeGestes = async () => { try { const { Gestes } = await import(new URL('gestes.js', MAIN3D).href); gestes = new Gestes({ scene, fx, cam, S, canvas, sound, shadow: SUN_SHADOW, noise: NOISE, fill: () => zoneOf(cam.position) ? 1.5 : 1.1, env: () => (k => pmr[k].texture || pmr[k])(zoneOf(cam.position)), main: () => hand, actif: () => st.mode === 'in', pos: st.pos, free: free, solides: SOLIDS, lieu: {
    socles: [[4.7, 1.55, .92], [-8.2, -5.2, .92]], vasques: [[-4.7, 1.7, .95]], objets: [['cruche', 4.62, 1.50, .8], ['bol', 4.84, 1.62], ['orange', 4.66, 1.70], ['aiguiere', -8.28, -5.24, .4], ['lampe', -8.06, -5.12, 2.4]],
    eaux: [{ x: 2.9, z: -20.5, r: .46, y: .84 }, { x: -11.5, z: -9.5, r: .46, y: .84 }],
    portes: [{ x: 0, z: 5.95, axe: [0, 1], w: 1.28, h: 3.33, arc: true, bois: true }] } }); } catch (e) { console.warn('gestes', e); } };
  const handOn = async () => { if (!hand) await makeHand(); if (stream) hand?.start(); };

  const permP = (async () => { try { return await window.claude?.use?.('permissions') } catch { return null } })();
  let perm = null; permP.then(p => perm = p);
  let stream = null;
  async function openCamera() {
    const btn = $('go'); btn.disabled = true; say('Ouverture de la caméra…');
    // iOS exige que la demande de capteurs parte directement du geste
    const DO = window.DeviceOrientationEvent; let gy = Promise.resolve();
    if (DO?.requestPermission) gy = DO.requestPermission().catch(() => 0); askSteps(); listenGyro();
    if (perm?.request) { try { sessionStorage.zitouna = '1'; await perm.request(['camera', 'motion']); } catch {} }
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
  try { if (sessionStorage.zitouna) { delete sessionStorage.zitouna; say('Autorisation reçue. Appuie encore une fois pour entrer.'); } } catch {}

  // ---------- vrais pas ----------
  const tracker = new StepTracker(d => { if (st.mode === 'in') st.auto = Math.min(6, st.auto + d * st.pace); }); let stepsSeen = false, stepsOn = false;
  const CAP = $('cap').textContent;
  function askSteps() {
    const DM = window.DeviceMotionEvent; if (DM?.requestPermission) DM.requestPermission().catch(() => 0); if (stepsOn) return; stepsOn = true;
    addEventListener('devicemotion', e => { const a = e.accelerationIncludingGravity; if (!a || a.x == null) return; stepsSeen = true; tracker.push(a.x, a.y, a.z, e.timeStamp / 1000); });
  }
  // longueur du pas au choix, retenue d'une visite à l'autre
  const PACES = [1, 2, 3, 4]; st.pace = 2; try { const k = +localStorage.zitounaPas; if (PACES.includes(k)) st.pace = k; } catch {}
  const showPace = () => $('pace').textContent = 'Pas × ' + st.pace; showPace(); $('pace').onclick = () => { st.pace = PACES[(PACES.indexOf(st.pace) + 1) % PACES.length]; showPace(); try { localStorage.zitounaPas = st.pace; } catch {} };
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

  // trajectoire de la plongée : les toits de la médina, un tour devant le minaret, la coupole, puis la descente dans la cour
  const path = new THREE.CatmullRomCurve3([V(118, 58, -58), V(72, 47, -20), V(34, 38, 4), V(6, 30, 2), V(-7, 20, -12), V(-4, 11, -23), V(5, 5.2, -20), V(9.4, 2.6, -12), V(7.6, 1.62, -6.2)], false, 'centripetal');
  const aim = new THREE.CatmullRomCurve3([V(-6, 6, -14), V(-14, 14, -30), V(-20, 26, -43), V(-20, 27, -43), V(-3, 11, 2), V(1, 9.5, 2.6), V(0, 7.5, 2.6), V(-12, 8, -20), V(-10, 6.4, -29)], false, 'centripetal');
  const DIVE = 11, lm = new THREE.Matrix4(), ql = new THREE.Quaternion(), qt = new THREE.Quaternion(), tmp = V(0, 0, 0), ease = x => x * x * x * (x * (x * 6 - 15) + 10), reduce = matchMedia('(prefers-reduced-motion:reduce)').matches, ea = V(0, 0, 0), eb = V(0, 0, 0);
  // l'œil s'habitue : exposition selon la salle
  const zoneOf = p => p.y > 8.6 || Math.abs(p.x) > 28.6 ? 0 : p.z > 6.2 && p.z < 32 ? 1 : p.z > .1 && p.z <= 6.2 ? 2 : 0;
  const expo = p => EXPO[zoneOf(p)] + (zoneOf(p) === 0 && !dansCour(p.x, p.z, 1) && p.y < 7 ? .25 : 0);

  function tick(dt, t) {
    S.uTime.value = t; st.t += dt; const tall = innerWidth < innerHeight; let fov = tall ? 74 : 58;
    if (st.mode === 'home') { const a = reduce ? 0 : Math.sin(t * .11); cam.position.set(tall ? 6.6 + a * .4 : 6.2 + a * .4, 1.7, tall ? 2.5 : 3.3); cam.lookAt(tall ? -14 : -11, tall ? 14 : 12, -41); fov = tall ? 80 : 64; }
    else if (st.mode === 'real') { cam.position.copy(path.getPoint(0)); cam.lookAt(aim.getPoint(0));
      if (st.real && (video.readyState < 2 || !video.videoWidth) && (st.wait += dt) < 4) st.t = 0;         // attend une vraie image de la caméra
      if (reduce) { if (st.t > 1.2) { st.mode = 'dive'; st.t = 0; } } else { const h = st.real ? 1.1 : .1; if (st.t > h && !st.boom) { st.boom = 1; sound.passage(); } st.trans = Math.max(.001, Math.min(.34, (st.t - h) / 1.9 * .34)); if (st.trans >= .34) { st.mode = 'dive'; st.t = 0; st.boom = 0; } } }
    else if (st.mode === 'dive') { const D = reduce ? .01 : DIVE, k = Math.min(1, st.t / D), e = ease(Math.pow(k, .92)); cam.position.copy(path.getPoint(e)); lm.lookAt(cam.position, aim.getPoint(e), yy); ql.setFromRotationMatrix(lm); look(qt, dt); cam.quaternion.copy(ql).slerp(qt, ease(Math.max(0, (k - .74) / .26))); fov += Math.sin(k * Math.PI) * 12; if (reduce) st.reveal = Math.min(1, st.t / .01); else st.trans = Math.min(1, .34 + .66 * st.t / 3.8);
      if (k >= 1) { st.mode = 'in'; st.t = 0; st.pos.copy(path.getPoint(1)); st.reveal = st.trans = 1; st.tale = 4; document.body.dataset.s = 'in'; tracker.reset(); st.auto = 0; sound.stopIntro(4); if (mobile && !stepsSeen) $('cap').textContent = 'Tends la main droite devant la caméra : elle prend les objets, touche l’eau et pousse les portes. Le capteur de pas n’est pas accessible : avance avec le manche. Glisse le doigt pour regarder.'; } }
    else {
      look(cam.quaternion, dt); let [x, y] = st.mv; for (const k in st.keys) { x += KEY[k][0]; y += KEY[k][1]; } const l = Math.hypot(x, y), f = tmp.set(0, 0, -1).applyQuaternion(cam.quaternion);
      if (l > .08) { const a = Math.atan2(-f.x, -f.z), v = Math.min(1, l) * 3.4 * dt / Math.max(1, l); move((x * Math.cos(a) + y * Math.sin(a)) * v, (y * Math.cos(a) - x * Math.sin(a)) * v); st.walk += v * l; }
      if (st.auto > .002) { const h = Math.hypot(f.x, f.z) || 1, m = Math.min(st.auto, Math.max(.6, st.auto * 2.6) * dt); st.auto -= m; move(f.x / h * m, f.z / h * m); st.walk += m; }
      if (st.walk - st.lastStep > .68) { st.lastStep = st.walk; sound.step(zoneOf(st.pos) === 1 ? .30 : .22, zoneOf(st.pos) === 1); }
      cam.position.copy(st.pos); if (!reduce) cam.position.y += Math.sin(st.walk * 4.6) * .022; st.reveal += (st.target - st.reveal) * Math.min(1, dt * 8); if (Math.abs(st.reveal - st.target) < .002) st.reveal = st.target;
    }
    if (Math.abs(cam.fov - fov) > .01 || cam.userData.a !== cam.aspect) { cam.fov = fov; cam.userData.a = cam.aspect; cam.updateProjectionMatrix(); } cam.updateMatrixWorld();
    if (st.tale > 0 && st.mode === 'in' && (st.tale -= dt) <= 0) tell();
    if (video.readyState > 1 && (st.trans < 1 || st.reveal < 1)) vt.needsUpdate = true;
    const X = expo(cam.position); st.exp = post.first ? X : st.exp + (X - st.exp) * Math.min(1, dt * 1.8); post.shared.uExp.value = st.exp; post.shared.uDensity.value = [.55, 1.5, .9][zoneOf(cam.position)]; dust.material.uniforms.uK.value = 1.3 / st.exp;
    hand?.update(dt, st.mode === 'in' && !!stream); if (gestes) try { gestes.update(dt, t); } catch (e) { console.warn('gestes', e); gestes = null; }
    sound.update(dt, cam, st.mode === 'in', ea, eb); dust.material.uniforms.uC.value.copy(cam.position); post.comp.u.uReveal.value = st.reveal; post.comp.u.uTrans.value = st.trans;
  }
  const dansCour = (x, z, m = 0) => { let ok = false; for (let i = 0, j = COUR.length - 1; i < COUR.length; j = i++) { const [a, b] = COUR[i], [c, d] = COUR[j]; if (b > z !== d > z && x < (c - a) * (z - b) / (d - b) + a) ok = !ok; } return ok && (!m || Math.abs(x) < 23 && z > -30); };
  const free = (x, z) => ROOMS.some(r => x >= r[0] && x <= r[1] && z >= r[2] && z <= r[3]) || dansCour(x, z);
  const passe = (x, z) => free(x, z) && (!gestes || gestes.passe(x, z));
  function move(dx, dz) {
    const p = st.pos, n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / .12)); for (let i = 0; i < n; i++) { if (passe(p.x + dx / n, p.z)) p.x += dx / n; if (passe(p.x, p.z + dz / n)) p.z += dz / n;
      for (const [x, z, r] of SOLIDS) { const qx = p.x - x, qz = p.z - z, l = Math.hypot(qx, qz); if (l < r && l > 1e-4) { const nx = x + qx / l * r, nz = z + qz / l * r; if (free(nx, p.z)) p.x = nx; if (free(p.x, nz)) p.z = nz; } } }
  }

  const rq = new THREE.Vector3(), ru = new THREE.Vector3(), rt = new THREE.Vector3(), mir = new THREE.Matrix4().makeScale(1, -1, 1);
  function mirror() {                                   // la scène vue depuis l'autre côté du sol
    if (zoneOf(cam.position) !== 2) { S.uReflOn.value = 0; return; }
    rq.setFromMatrixPosition(cam.matrixWorld); rt.set(0, 0, -1).applyQuaternion(cam.quaternion); ru.set(0, 1, 0).applyQuaternion(cam.quaternion); rt.y *= -1; ru.y *= -1; rq.y *= -1;
    rc.position.copy(rq); rc.up.copy(ru); rc.lookAt(rt.add(rq)); rc.near = cam.near; rc.far = 3200; rc.fov = cam.fov; rc.aspect = cam.aspect; rc.updateProjectionMatrix(); rc.updateMatrixWorld(); S.uReflM.value.multiplyMatrices(rc.projectionMatrix, rc.matrixWorldInverse);
    S.uReflOn.value = 0; S.uRefl.value = dummy; const hv = zones[1].visible; zones[1].visible = false; renderer.setRenderTarget(rRT); renderer.render(scene, rc); zones[1].visible = hv; renderer.setRenderTarget(null); S.uRefl.value = rRT.texture; S.uReflOn.value = 1;
  }
  // on ne dessine que les salles que l'on peut voir d'ici
  const vis = () => { const p = cam.position, k = zoneOf(p); zones[1].visible = k > 0 || p.y < 7 && p.z > -26; };
  const draw = dt => { vis(); mirror(); post.render(scene, fx, cam, dt); };
  let last = performance.now(), T = 20, acc = 0, n = 0;
  function frame(now) {
    requestAnimationFrame(frame); if (document.hidden) { last = now; return; }
    const raw = (now - last) / 1000; last = now; const dt = Math.min(.05, Math.max(.001, raw)); T += dt; tick(dt, T); draw(dt);
    // la résolution s'adapte à la puissance du téléphone
    acc += raw; if (++n === 40) { const f = acc / n; if (f > .027 && scale > .4) { scale = Math.max(.4, scale * .85); best = Math.max(.45, scale * 1.05); resize(); } else if (f < .0178 && scale * 1.1 <= best) { scale *= 1.1; resize(); } acc = n = 0; }
  }
  await makeGestes(); await step('La Zitouna s’éveille', .97); tick(.016, T); draw(.016);
  document.body.dataset.s = 'home'; $('load').hidden = true;
  if (OPT.manual) window.ZITOUNA = { get hand() { return hand; }, get gestes() { return gestes; }, handOn, openCamera, THREE, tell, sound, tracker, st, cam, tick, post, scene, fx, S, begin, resize, renderer, zones, free, move, EXPO, render(dt = .016) { draw(dt); } };
  else requestAnimationFrame(t => { last = t; frame(t); });
}
const EXPO = [.72, 1.9, 1.75], FILL = 1.6;
const say = t => $('msg').textContent = t;
function fail(t) { $('loadt').textContent = t; $('load').classList.add('err'); }

// ---------- lueur des lustres ----------
function makeFlames(S) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(LAMPS.flatMap(l => [l[0], l[1], l[2]]), 3));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...S, uH: { value: 800 } }, vertexShader: `uniform float uH; varying float vI; void main(){ vI=fract(position.x*3.1+position.z*7.7); vec4 v=viewMatrix*vec4(position,1.); gl_Position=projectionMatrix*v; gl_PointSize=clamp(uH*.60/-v.z,2.,uH*.6); }`,
    fragmentShader: `precision highp float; uniform float uTime; varying float vI; ${NOISE} void main(){ vec2 p=(gl_PointCoord-.5)*2.; float r=length(p), t=.97+.03*vn(vec2(uTime*1.3,vI*50.)); vec3 c=vec3(1.,.80,.50)*(9.*smoothstep(.20,.10,r)+.75*exp(-r*r*16.)+.10*exp(-r*r*4.))*t*smoothstep(1.,.6,r); gl_FragColor=vec4(c,1.); }` })); m.frustumCulled = false; return m;
}
function makeDust(S, n) {
  const g = new THREE.BufferGeometry(), a = new Float32Array(n * 3), b = new Float32Array(n * 4); for (let i = 0; i < n; i++) { for (let j = 0; j < 3; j++) a[i * 3 + j] = Math.random(); for (let j = 0; j < 4; j++) b[i * 4 + j] = Math.random(); }
  g.setAttribute('position', new THREE.BufferAttribute(a, 3)); g.setAttribute('aR', new THREE.BufferAttribute(b, 4));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...S, uC: { value: new THREE.Vector3() }, uH: { value: 800 }, uK: { value: 1 } },
    vertexShader: `attribute vec4 aR; uniform vec3 uC,uSunDir; uniform float uTime,uH,uK; uniform highp sampler2D uShadow; uniform mat4 uShadowM; varying float vK;
      void main(){ vec3 bx=vec3(14.,6.,14.); vec3 p=position*bx+vec3(uTime*(.03+.05*aR.x),uTime*(.03*(aR.y-.35)),uTime*.02)+.45*vec3(sin(uTime*.5+aR.z*40.),sin(uTime*.7+aR.w*30.)*.5,cos(uTime*.4+aR.y*50.));
        vec3 o=vec3(uC.x,3.,uC.z); p=mod(p-o+bx*.5,bx)-bx*.5+o; vec4 v=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*v; float d=-v.z;
        gl_PointSize=clamp(uH*(  .0035+.006*aR.x*aR.x*aR.x)/max(d,.25),1.2,uH*.022);
        vec3 c=(uShadowM*vec4(p,1.)).xyz*.5+.5; float lit=step(c.z-.0003,textureLod(uShadow,c.xy,0.).r), mu=dot(normalize(p-uC),uSunDir);
        vK=(lit*(.14+1.5*pow(max(mu,0.),6.)+.25*max(mu,0.))+.006)*smoothstep(.2,.9,d)*smoothstep(5.,2.,d)*step(uC.y,12.)*uK; }`,
    fragmentShader: `varying float vK; uniform vec3 uSunCol; void main(){ float r=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(uSunCol*vec3(1.,.86,.66)*vK*smoothstep(1.,.1,r)*.2,1.); }` })); m.frustumCulled = false; return m;
}

start().catch(e => { console.error(e); fail('La Zitouna n’a pas pu se charger. Recharge la page pour réessayer.'); });
