import * as THREE from 'three';
import { buildMonument, growOlive, scatterShrubs, garlands, groundY, E as onEllipse, N as normalAt, ARENA, TRENCH, PEDESTAL, POTS, portesArene, BREACH } from './monument.js';
import { Pass, bakeDetail, bakeMarble, bakeSky, patch, NOISE, SUN_SHADOW } from './shaders.js';
import { Post } from './post.js';
import { StepTracker } from './walk.js';
import { Sound } from './sound.js';
import { makeGladiators } from './gladiators.js';

const MAIN3D = window.ARCHEO_MAIN || new URL('../main3d/', import.meta.url);   // main 3D, commune aux monuments

const $ = id => document.getElementById(id), OPT = window.ELJEM_OPTIONS || {};
const ANTIQUE = OPT.ruine !== true;            // false : l'état actuel, en ruine
const sound = new Sound();
const mobile = matchMedia('(pointer:coarse)').matches || Math.min(screen.width, screen.height) < 600;
const TIER = mobile ? { shadow: 2048, det: 1024, sky: 2048, steps: 10, ao: 7, dpr: 2, scale: .75, crowd: 4200, block: 5, pcf: 9, dust: 900, aoDirs: 40, env: 128, leaf: 44 }
                    : { shadow: 4096, det: 1024, sky: 4096, steps: 16, ao: 12, dpr: 1.5, scale: 1, crowd: 7000, block: 8, pcf: 16, dust: 2200, aoDirs: 64, env: 256, leaf: 80 };
Object.assign(TIER, OPT.tier);
const step = (t, k) => { $('load').style.setProperty('--k', k); $('loadt').textContent = t; return new Promise(r => setTimeout(r, 30)); };

async function start() {
  const canvas = $('view');
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!OPT.keep }); } catch (e) { return fail('Ce navigateur ne peut pas afficher la 3D (WebGL 2 est nécessaire).'); }
  if (!renderer.getContext().getExtension('EXT_color_buffer_float') && !renderer.getContext().getExtension('EXT_color_buffer_half_float')) return fail('Ce téléphone ne prend pas en charge le rendu HDR nécessaire.');
  renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.info.autoReset = true;
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); fail('Le téléphone a manqué de mémoire graphique. Recharge la page pour reprendre.'); });

  // ---------- soleil ----------
  const az = ANTIQUE ? 0.95 : BREACH + 0.52, el = ANTIQUE ? 0.80 : 0.66, sun = new THREE.Vector3(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)).normalize();
  const sunCol = new THREE.Color(1, 0.83, 0.62).multiplyScalar(5.6);
  const RAD = 82, RANGE = 220;
  const S = { uTime: { value: 0 }, uCheer: { value: 0 }, uSunDir: { value: sun }, uSunCol: { value: sunCol }, uStone: { value: null }, uSand: { value: null }, uMarble: { value: null }, uShadow: { value: null }, uShadowM: { value: new THREE.Matrix4() }, uShadowTexel: { value: 1 / TIER.shadow }, uShadow2: { value: null }, uShadowM2: { value: new THREE.Matrix4() } };
  S.uRip = { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, -99, 0, -99)) }; Object.defineProperty(S, '__defs', { enumerable: false, value: { BLOCK_N: TIER.block, PCF_N: TIER.pcf, SHADOW_RANGE: RANGE.toFixed(1), SHADOW_WIDTH: (RAD * 2).toFixed(1), WEAR: ANTIQUE ? '.12' : '.62' } });

  await step('Taille des pierres', .12);
  const scene = new THREE.Scene(), fx = new THREE.Scene(), B = buildMonument(ANTIQUE), leaves = [];
  await step('Plantation des oliviers', .4);
  if (ANTIQUE) { POTS.forEach(([x, z, s], i) => growOlive(B, x, z, .62 * s, [3, 8, 11][i], leaves, TIER.leaf >> 1, .95 * s)); garlands(leaves, TIER.leaf); growOlive(B, 52, 60, 1.6, 4, leaves, 14); }
  else { growOlive(B, -9.6, 12.2, 1.55, 3, leaves, TIER.leaf); growOlive(B, 24.5, 5.5, 1.25, 8, leaves, TIER.leaf >> 1); }
  growOlive(B, -74, 62, 2.2, 5, leaves, 16); scatterShrubs(leaves);
  const geo = B.geometry(), count = B.c; geo.setAttribute('aAO', new THREE.BufferAttribute(new Uint8Array(count).fill(255), 1, true));

  await step('Relief et rugosité', .52);
  S.uStone.value = bakeDetail(renderer, 0, TIER.det); S.uSand.value = bakeDetail(renderer, 1, TIER.det); S.uMarble.value = bakeMarble(renderer, TIER.det);
  const stoneMat = patch(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .9 }), S, { stone: true });
  const mon = new THREE.Mesh(geo, stoneMat); mon.frustumCulled = false; scene.add(mon);

  // ---------- feuilles ----------
  const lg = new THREE.BufferGeometry(), lp = [[0, 0, 0], [.17, .32, .05], [-.17, .32, .05], [.13, .7, .03], [-.13, .7, .03], [0, 1, -.05], [0, .32, 0], [0, .7, -.02]];
  lg.setAttribute('position', new THREE.Float32BufferAttribute(lp.flat(), 3)); lg.setAttribute('normal', new THREE.Float32BufferAttribute(lp.map(p => [p[0] * -1.4, 0, 1]).flat(), 3));
  lg.setIndex([0, 1, 6, 0, 6, 2, 6, 1, 3, 6, 3, 7, 2, 6, 7, 2, 7, 4, 7, 3, 5, 4, 7, 5]);
  const leafMat = patch(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .48 }), S, { leaf: true });
  const foliage = new THREE.InstancedMesh(lg, leafMat, leaves.length), ld = new Float32Array(leaves.length * 4), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Eu = new THREE.Euler(), V3 = new THREE.Vector3(), Sc = new THREE.Vector3();
  leaves.forEach((l, i) => { const g = l[7] === 2; Q.setFromEuler(Eu.set(g ? (l[4] - .5) * 1.1 : l[4] * 2.8 - .4, l[5] * 6.28, g ? (l[6] - .5) * 1.1 : l[6] * 6.28, 'YXZ')); const w = g ? l[3] * .22 : l[7] === 1 ? l[3] * 1.8 : l[3]; M.compose(V3.set(l[0], l[1], l[2]), Q, Sc.set(w, l[3], w)); foliage.setMatrixAt(i, M); ld.set([l[4], l[5], l[6], l[7]], i * 4); });
  lg.setAttribute('aLeaf', new THREE.InstancedBufferAttribute(ld, 4)); foliage.frustumCulled = false; scene.add(foliage);

  // ---------- casque et bouclier chromés ----------
  const chrome = patch(new THREE.MeshStandardMaterial({ metalness: 1, roughness: .045, color: new THREE.Color(.86, .87, .89), side: THREE.DoubleSide }), S);
  const gold = patch(new THREE.MeshStandardMaterial({ metalness: 1, roughness: .16, color: new THREE.Color(1, .66, .27), side: THREE.DoubleSide }), S);
  const props = armour(chrome, gold); props.position.set(PEDESTAL.x, PEDESTAL.top, PEDESTAL.z); scene.add(props);

  // ---------- public dans les gradins, rambarde de bronze ----------
  const crowd = ANTIQUE ? makeCrowd(S, B.seats, TIER.crowd) : new THREE.Group(); scene.add(crowd);
  if (ANTIQUE) scene.add(makeRail(gold));

  // ---------- ombre du soleil ----------
  await step('Course du soleil', .6);
  const depthMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false });
  const depthRT = n => { const rt = new THREE.WebGLRenderTarget(n, n, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); rt.depthTexture = new THREE.DepthTexture(n, n, THREE.UnsignedIntType); rt.depthTexture.minFilter = rt.depthTexture.magFilter = THREE.NearestFilter; return rt; };
  const oc = new THREE.OrthographicCamera(-RAD, RAD, RAD, -RAD, 0, RANGE), shoot = (dir, rt, out) => { oc.position.copy(dir).multiplyScalar(RANGE / 2); oc.up.set(Math.abs(dir.y) > .9 ? 1 : 0, Math.abs(dir.y) > .9 ? 0 : 1, 0); oc.lookAt(0, 0, 0); oc.updateMatrixWorld(); scene.overrideMaterial = depthMat; renderer.setRenderTarget(rt); renderer.render(scene, oc); scene.overrideMaterial = null; out.multiplyMatrices(oc.projectionMatrix, oc.matrixWorldInverse); };
  const sRT = depthRT(TIER.shadow); shoot(sun, sRT, S.uShadowM.value); S.uShadow.value = sRT.depthTexture;
  // seconde carte, serrée sur les duels, redessinée à chaque image
  const DUELS = [[-2.2, 4.0, 1.72], [3.2, -10.2, 2.25]], mRT = depthRT(1024), mc = new THREE.OrthographicCamera(-11, 11, 11, -11, 0, 60); mc.layers.set(1); mc.position.copy(sun).multiplyScalar(30).add(V3.set(.5, 0, -3.1)); mc.lookAt(.5, 0, -3.1); mc.updateMatrixWorld(); S.uShadowM2.value.multiplyMatrices(mc.projectionMatrix, mc.matrixWorldInverse); S.uShadow2.value = mRT.depthTexture;
  const moveShadow = () => { scene.overrideMaterial = depthMat; renderer.setRenderTarget(mRT); renderer.clear(); renderer.render(scene, mc); scene.overrideMaterial = null; renderer.setRenderTarget(null); }; moveShadow();

  // ---------- occlusion ambiante cuite : le ciel vu depuis chaque sommet ----------
  await step('Occlusion ambiante', .68); crowd.visible = false;
  {
    const n = Math.ceil(Math.sqrt(count)), P = new Float32Array(n * n * 4), Nn = new Float32Array(n * n * 4), p = geo.attributes.position.array, q = geo.attributes.normal.array;
    for (let i = 0; i < count; i++) { P[i * 4] = p[i * 3]; P[i * 4 + 1] = p[i * 3 + 1]; P[i * 4 + 2] = p[i * 3 + 2]; Nn[i * 4] = q[i * 4] / 127; Nn[i * 4 + 1] = q[i * 4 + 1] / 127; Nn[i * 4 + 2] = q[i * 4 + 2] / 127; }
    const tx = a => { const t = new THREE.DataTexture(a, n, n, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; }, tp = tx(P), tn = tx(Nn);
    const dRT = depthRT(1024), acc = new THREE.WebGLRenderTarget(n, n, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false }), out = new THREE.WebGLRenderTarget(n, n, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
    const ap = new Pass(`precision highp float; varying vec2 vUv; uniform highp sampler2D P,N,D; uniform mat4 M; uniform vec3 L; void main(){ ivec2 i=ivec2(gl_FragCoord.xy); vec3 p=texelFetch(P,i,0).xyz,n=texelFetch(N,i,0).xyz; float w=max(0.,dot(n,L)); vec3 c=(M*vec4(p+n*.28+L*.12,1.)).xyz*.5+.5; bool o=any(lessThan(c.xy,vec2(0.)))||any(greaterThan(c.xy,vec2(1.))); float v=o?1.:step(c.z-.0012,texture2D(D,c.xy).r); gl_FragColor=vec4(v*w,w,0.,1.); }`, { P: { value: tp }, N: { value: tn }, D: { value: dRT.depthTexture }, M: { value: new THREE.Matrix4() }, L: { value: new THREE.Vector3() } }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
    renderer.setRenderTarget(acc); renderer.setClearColor(0, 0); renderer.clear(); mon.geometry.computeBoundingSphere();
    const K = TIER.aoDirs;
    for (let i = 0; i < K; i++) { const y = .04 + .94 * (i + .5) / K, a = i * 2.39996, r = Math.sqrt(1 - y * y); ap.u.L.value.set(Math.cos(a) * r, y, Math.sin(a) * r); shoot(ap.u.L.value, dRT, ap.u.M.value); renderer.autoClear = false; ap.render(renderer, acc); renderer.autoClear = true; if (i % 8 === 7) await step('Occlusion ambiante', .68 + .16 * i / K); }
    new Pass(`precision highp float; uniform sampler2D A; void main(){ vec4 a=texelFetch(A,ivec2(gl_FragCoord.xy),0); float up=a.g/${(K / 2).toFixed(1)}; gl_FragColor=vec4(vec3(clamp(a.r/max(a.g,.5),0.,1.)),1.); }`, { A: { value: acc.texture } }).render(renderer, out);
    const px = new Uint8Array(n * n * 4); renderer.readRenderTargetPixels(out, 0, 0, n, n, px); const ao = geo.attributes.aAO.array; for (let i = 0; i < count; i++) ao[i] = Math.max(10, px[i * 4]); geo.attributes.aAO.needsUpdate = true;
    crowd.visible = true; [dRT, acc, out, tp, tn].forEach(t => t.dispose()); renderer.setRenderTarget(null);
  }

  // ---------- ciel HDR et éclairage par l'image ----------
  await step('Ciel HDR', .87);
  const pm = new THREE.PMREMGenerator(renderer), envSky = bakeSky(renderer, sun, 1024, false); scene.environment = pm.fromEquirectangular(envSky.texture).texture; scene.environmentIntensity = 1.0;
  const skyRT = bakeSky(renderer, sun, TIER.sky, false);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1000, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { t: { value: skyRT.texture }, L: S.uSunDir }, vertexShader: 'varying vec3 d; void main(){ d=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }', fragmentShader: 'precision highp float; varying vec3 d; uniform sampler2D t; uniform vec3 L; void main(){ vec3 n=normalize(d); vec2 u=vec2(atan(n.z,n.x)/6.2831853+.5,asin(clamp(n.y,-1.,1.))/3.14159265+.5); gl_FragColor=vec4(textureLod(t,u,0.).rgb+vec3(1.,.88,.7)*60.*smoothstep(.99985,.99996,dot(n,L)),1.); }' }));
  dome.frustumCulled = false; dome.renderOrder = 10; scene.add(dome);
  const dl = new THREE.DirectionalLight(sunCol, 1); dl.position.copy(sun).multiplyScalar(100); scene.add(dl);

  // reflets du monument dans le chrome
  props.visible = false; const cRT = new THREE.WebGLCubeRenderTarget(TIER.env * 2, { type: THREE.HalfFloatType, generateMipmaps: false }), cc = new THREE.CubeCamera(.2, 1100, cRT); cc.position.set(PEDESTAL.x, PEDESTAL.top + .35, PEDESTAL.z); scene.add(cc); cc.update(renderer, scene); chrome.envMap = gold.envMap = pm.fromCubemap(cRT.texture).texture; props.visible = true; scene.remove(cc); cRT.dispose(); envSky.dispose();

  if (ANTIQUE) scene.add(makeBirds(S, 34));

  // ---------- gladiateurs ----------
  const steel = patch(new THREE.MeshStandardMaterial({ metalness: 1, roughness: .17, color: new THREE.Color(.80, .80, .82), side: THREE.DoubleSide }), S), bronze = patch(new THREE.MeshStandardMaterial({ metalness: 1, roughness: .25, color: new THREE.Color(.95, .62, .28), side: THREE.DoubleSide }), S); steel.envMap = bronze.envMap = chrome.envMap;
  const glad = ANTIQUE ? makeGladiators(S, { steel, gold: bronze, pairs: DUELS }) : null; if (glad) { glad.group.visible = false; scene.add(glad.group); }
  // ---------- poussière ----------
  const dust = makeDust(S, TIER.dust), puffs = makePuffs(S, 70); fx.add(dust, puffs.mesh);

  // ---------- caméra, regard, déplacement ----------
  const cam = new THREE.PerspectiveCamera(62, 1, .1, 1200), post = new Post(renderer, S, TIER);
  let dpr = Math.min(devicePixelRatio || 1, TIER.dpr), scale = TIER.scale || 1, best = 1;
  const resize = () => { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(dpr * scale); renderer.setSize(w, h, false); const z = renderer.getDrawingBufferSize(new THREE.Vector2()); post.resize(z.x, z.y); cam.aspect = w / h; dust.material.uniforms.uH.value = z.y; fitVideo(); };
  const st = { mode: 'home', t: 0, yaw: 0, pitch: 0, gyro: null, gyro0: 0, pos: new THREE.Vector3(-6.5, 1.65, 8.3), reveal: 1, target: 1, mv: [0, 0], auto: 0, cheer: 0, keys: {}, walk: 0, lastPuff: 0, trans: 1, tale: 0, wait: 0, boom: 0, pace: 2 };
  const YAW0 = ANTIQUE ? -0.74 : -0.88;
  st.yaw = YAW0; st.pitch = ANTIQUE ? .10 : .06;
  const video = $('cam'), vt = new THREE.VideoTexture(video); vt.colorSpace = THREE.NoColorSpace; post.comp.u.uVideo.value = vt;
  function fitVideo() { const a = innerWidth / innerHeight, v = (video.videoWidth || 4) / (video.videoHeight || 3); post.comp.u.uVidScale.value.set(a < v ? a / v : 1, a < v ? 1 : v / a); }
  video.addEventListener('loadedmetadata', fitVideo); video.addEventListener('resize', fitVideo); addEventListener('resize', resize); resize();

  // ---------- main droite suivie par la caméra ----------
  import(new URL('ecran.js', MAIN3D).href).then(m => m.ecran()).catch(e => console.warn('écran', e));
  let hand = null; const makeHand = async () => { try { const { Hand } = await import(new URL('hand.js', MAIN3D).href); hand = new Hand({ scene, cam, S, video, vidScale: post.comp.u.uVidScale.value, shadow: SUN_SHADOW, noise: NOISE, base: MAIN3D, env: () => scene.environment, say: e => { if (e === 'error' && st.mode !== 'home') $('cap').textContent = CAP + ' La main 3D n’est pas disponible sur ce navigateur.'; } }); } catch (e) { console.warn('main 3D', e); } };
  // ---------- objets à prendre, eau, portes : agir avec la main ----------
  let gestes = null; const makeGestes = async () => { try { const { Gestes } = await import(new URL('gestes.js', MAIN3D).href); gestes = new Gestes({ scene, fx, cam, S, canvas, sound, shadow: SUN_SHADOW, noise: NOISE, fill: 1, env: () => scene.environment, main: () => hand, actif: () => st.mode === 'in', pos: st.pos, free: (x, z) => Math.hypot(x / (ARENA.a - .3), z / (ARENA.b - .3)) < 1, sol: groundY, lieu: {
    socles: [[-4.35, 7.4, .92]], vasques: [[-2.9, 8.6, .86]], objets: [['glaive', -4.33, 7.30, .55], ['amphore', -4.46, 7.52, .3], ['coupe', -4.24, 7.55]], portes: portesArene() } }); } catch (e) { console.warn('gestes', e); } };
  const handOn = async () => { if (!hand) await makeHand(); if (stream) hand?.start(); };

  const permP = (async () => { try { return await window.claude?.use?.('permissions') } catch { return null } })();
  let perm = null; permP.then(p => perm = p);
  let stream = null;
  async function openCamera() {
    const btn = $('go'); btn.disabled = true; say('Ouverture de la caméra…');
    // iOS exige que la demande de capteurs parte directement du geste
    const DO = window.DeviceOrientationEvent; let gy = Promise.resolve();
    if (DO?.requestPermission) gy = DO.requestPermission().catch(() => 0); askSteps(); listenGyro();
    if (perm?.request) { try { sessionStorage.eljem = '1'; await perm.request(['camera', 'motion']); } catch {} }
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
  try { if (sessionStorage.eljem) { delete sessionStorage.eljem; say('Autorisation reçue. Appuie encore une fois pour entrer.'); } } catch {}

  // ---------- vrais pas ----------
  const tracker = new StepTracker(d => { if (st.mode === 'in') st.auto = Math.min(7, st.auto + d * st.pace); }); let stepsSeen = false, stepsOn = false;
  const CAP = $('cap').textContent;
  function askSteps() {
    const DM = window.DeviceMotionEvent; if (DM?.requestPermission) DM.requestPermission().catch(() => 0); if (stepsOn) return; stepsOn = true;
    addEventListener('devicemotion', e => { const a = e.accelerationIncludingGravity; if (!a || a.x == null) return; stepsSeen = true; tracker.push(a.x, a.y, a.z, e.timeStamp / 1000); });
  }
  // longueur du pas au choix, retenue d'une visite à l'autre
  const PACES = [1, 2, 3, 4]; st.pace = 2; try { const k = +localStorage.eljemPas; if (PACES.includes(k)) st.pace = k; } catch {}
  const showPace = () => $('pace').textContent = 'Pas × ' + st.pace; showPace(); $('pace').onclick = () => { st.pace = PACES[(PACES.indexOf(st.pace) + 1) % PACES.length]; showPace(); try { localStorage.eljemPas = st.pace; } catch {} };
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

  // trajectoire de la plongée : le parvis, le mur, l'arène
  const A0 = 2.02, on = (t, d, y) => new THREE.Vector3((ARENA.a + d) * Math.cos(t), y, (ARENA.b + d) * Math.sin(t));
  const path = new THREE.CatmullRomCurve3([on(A0, 118, 9), on(A0 + .02, 84, 20), on(A0 + .03, 50, 44), on(A0 + .06, 18, 36), on(A0 + .12, -6, 13), st.pos.clone()], false, 'centripetal');
  const aim = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 19, 0), new THREE.Vector3(0, 22, 0), new THREE.Vector3(2, 6, -4), new THREE.Vector3(3, 0, -4), new THREE.Vector3(6, 4, -12)]);
  const DIVE = 7.5, lm = new THREE.Matrix4(), ql = new THREE.Quaternion(), qt = new THREE.Quaternion(), tmp = new THREE.Vector3(), ease = x => x * x * x * (x * (x * 6 - 15) + 10), reduce = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const homeA = .62, ea = new THREE.Vector3(), eb = new THREE.Vector3();

  function tick(dt, t) {
    S.uTime.value = t; st.t += dt; let fov = innerWidth < innerHeight ? 74 : 58;
    if (st.mode === 'home') { const a = homeA + (reduce ? 0 : Math.sin(t * .05) * .10), tall = innerWidth < innerHeight; tmp.copy(on(a, tall ? 112 : 88, 5)); cam.position.copy(tmp); cam.lookAt(0, tall ? 2 : 4, 0); fov = tall ? 66 : 50; }
    else if (st.mode === 'real') { cam.position.copy(path.getPoint(0)); cam.lookAt(aim.getPoint(0));
      // attend une vraie image de la caméra avant de lancer l'animation
      if (st.real && (video.readyState < 2 || !video.videoWidth) && (st.wait += dt) < 4) st.t = 0;
      if (reduce) { if (st.t > 1.2) { st.mode = 'dive'; st.t = 0; } } else { const h = st.real ? 1.1 : .1; if (st.t > h && !st.boom) { st.boom = 1; sound.passage(); } st.trans = Math.max(.001, Math.min(.34, (st.t - h) / 1.9 * .34)); if (st.trans >= .34) { st.mode = 'dive'; st.t = 0; st.boom = 0; } } }
    else if (st.mode === 'dive') { const D = reduce ? .01 : DIVE, k = Math.min(1, st.t / D), e = ease(k); cam.position.copy(path.getPoint(e)); lm.lookAt(cam.position, aim.getPoint(Math.min(1, e * 1.0)), yy); ql.setFromRotationMatrix(lm); look(qt, dt); cam.quaternion.copy(ql).slerp(qt, ease(Math.max(0, (k - .55) / .45))); fov += Math.sin(k * Math.PI) * 16; if (reduce) st.reveal = Math.min(1, st.t / .01); else st.trans = Math.min(1, .34 + .66 * st.t / 3.8);
      if (k >= 1) { st.mode = 'in'; st.t = 0; st.pos.copy(path.getPoint(1)); st.reveal = st.trans = 1; st.tale = 4.5; document.body.dataset.s = 'in'; tracker.reset(); st.auto = 0; st.cheer = 6.5; sound.cheer(); if (sound.ctx) sound.fade(sound.music, .38, 3); if (mobile && !stepsSeen) $('cap').textContent = 'Tends la main droite devant la caméra : elle prend les objets, touche l’eau et pousse les portes. Le capteur de pas n’est pas accessible : avance avec le manche. Glisse le doigt pour regarder.'; for (let i = 0; i < 26; i++) puffs.emit(st.pos.x + (Math.random() - .5) * 3, st.pos.z + (Math.random() - .5) * 3, .9, t); } }
    else {
      look(cam.quaternion, dt); let [x, y] = st.mv; for (const k in st.keys) { x += KEY[k][0]; y += KEY[k][1]; } const l = Math.hypot(x, y);
      if (l > .08) { const f = tmp.set(0, 0, -1).applyQuaternion(cam.quaternion), a = Math.atan2(-f.x, -f.z), v = Math.min(1, l) * 3.8 * dt / Math.max(1, l); st.pos.x += (x * Math.cos(a) + y * Math.sin(a)) * v; st.pos.z += (y * Math.cos(a) - x * Math.sin(a)) * v; st.walk += v * l; collide(st.pos); } if (st.auto > .002) { const f = tmp.set(0, 0, -1).applyQuaternion(cam.quaternion), h = Math.hypot(f.x, f.z) || 1, m = Math.min(st.auto, Math.max(.6, st.auto * 2.6) * dt); st.auto -= m; st.pos.x += f.x / h * m; st.pos.z += f.z / h * m; st.walk += m; collide(st.pos); }
      { if (st.walk - st.lastPuff > .7) { sound.step(); st.lastPuff = st.walk; for (let i = 0; i < 5; i++) puffs.emit(st.pos.x, st.pos.z, .5, t); } }
      st.pos.y = 1.65 + groundY(st.pos.x, st.pos.z); cam.position.copy(st.pos); if (!reduce) cam.position.y += Math.sin(st.walk * 4.4) * .028; st.reveal += (st.target - st.reveal) * Math.min(1, dt * 8); if (Math.abs(st.reveal - st.target) < .002) st.reveal = st.target;
      if (Math.random() < dt * .9) { const a = Math.random() * 6.28, r = 3 + Math.random() * 12; puffs.emit(st.pos.x + Math.cos(a) * r, st.pos.z + Math.sin(a) * r, 1.5, t); }
    }
    if (Math.abs(cam.fov - fov) > .01 || !cam.userData.a || cam.userData.a !== cam.aspect) { cam.fov = fov; cam.userData.a = cam.aspect; cam.updateProjectionMatrix(); } cam.updateMatrixWorld();
    if (st.tale > 0 && st.mode === 'in' && (st.tale -= dt) <= 0) tell();
    if (glad) { glad.group.visible = st.mode === 'in' || (st.mode === 'dive' && st.t > 2); if (glad.group.visible) glad.update(dt, t, { step: (x, z) => { for (let i = 0; i < 3; i++) puffs.emit(x, z, .45, t); }, clash: (x, y, z, s) => { if (st.mode === 'in') sound.clash(x, y, z, s); } }); }
    if (video.readyState > 1 && (st.trans < 1 || st.reveal < 1)) vt.needsUpdate = true;
    if (st.cheer > 0) st.cheer -= dt; S.uCheer.value += ((st.cheer > 1.5 ? 1 : 0) - S.uCheer.value) * Math.min(1, dt * 2.2);
    if (sound.update(dt, cam, st.mode === 'in', ea, eb) === 'cheer') { st.cheer = 9; setTimeout(() => sound.cheer(), 2600); }
    hand?.update(dt, st.mode === 'in' && !!stream); if (gestes) try { gestes.update(dt, t); } catch (e) { console.warn('gestes', e); gestes = null; }
    dust.material.uniforms.uC.value.copy(cam.position); post.comp.u.uReveal.value = st.reveal; post.comp.u.uTrans.value = st.trans;
  }
  function collide(p) {
    const a = ARENA.a - 1.3, b = ARENA.b - 1.3, e = Math.hypot(p.x / a, p.z / b); if (e > 1) { p.x /= e; p.z /= e; }
    const m = .75; if (!ANTIQUE) { const dx = TRENCH.x + m - Math.abs(p.x), dz = TRENCH.z + m - Math.abs(p.z); if (dx > 0 && dz > 0) { if (dx < dz) p.x = Math.sign(p.x) * (TRENCH.x + m); else p.z = Math.sign(p.z || 1) * (TRENCH.z + m); } }
    for (const [x, z, r] of [[PEDESTAL.x, PEDESTAL.z, .95], [-4.35, 7.4, .62], [-2.9, 8.6, .9], ...(glad ? glad.duels.map(d => [d.c.x, d.c.z, 2.1]) : []), ...(ANTIQUE ? POTS.map(p => [p[0], p[1], 1.05]) : [[-9.6, 12.2, .9], [24.5, 5.5, .8]])]) { const qx = p.x - x, qz = p.z - z, l = Math.hypot(qx, qz); if (l < r) { p.x = x + qx / l * r; p.z = z + qz / l * r; } }
  }

  const draw = dt => { if (glad?.group.visible) moveShadow(); post.render(scene, fx, cam, dt); };
  let last = performance.now(), T = 20, acc = 0, n = 0;
  function frame(now) {
    if (!OPT.manual) requestAnimationFrame(frame); if (document.hidden) { last = now; return; }
    const raw = (now - last) / 1000; last = now; const dt = Math.min(.05, Math.max(.001, raw)); T += dt; tick(dt, T); draw(dt);
    // la résolution s'adapte à la puissance du téléphone
    acc += raw; if (++n === 40) { const f = acc / n; if (!OPT.manual) { if (f > .027 && scale > .4) { scale = Math.max(.4, scale * .85); best = Math.max(.45, scale * 1.05); resize(); } else if (f < .0178 && scale * 1.1 <= best) { scale *= 1.1; resize(); } } acc = n = 0; }
  }
  await makeGestes(); await step('Ouverture des portes', .97); if (glad) { glad.update(.016, T, { step() {}, clash() {} }); glad.group.visible = true; moveShadow(); renderer.compile(scene, cam); } tick(.016, T); draw(.016);
  document.body.dataset.s = 'home'; $('load').hidden = true;
  if (OPT.manual) window.ELJEM = { get hand() { return hand; }, get gestes() { return gestes; }, handOn, openCamera, THREE, glad, tell, sound, tracker, st, cam, tick, post, scene, fx, S, puffs, begin, resize, renderer, render(dt = .016) { draw(dt); } };
  else requestAnimationFrame(t => { last = t; frame(t); });
}
const say = t => $('msg').textContent = t;
function fail(t) { $('loadt').textContent = t; $('load').classList.add('err'); }

// ---------- public ----------
function makeCrowd(S, seats, n) {
  const P = [], Nn = [], Sk = [], add = (g, skin, f) => { f?.(g); g = g.toNonIndexed(); P.push(...g.attributes.position.array); Nn.push(...g.attributes.normal.array); for (let i = 0; i < g.attributes.position.count; i++) Sk.push(skin); };
  const v = (x, y) => new THREE.Vector2(x, y);
  add(new THREE.LatheGeometry([v(.24, 0), v(.21, .25), v(.225, .46), v(.08, .60)], 7), 0, g => g.scale(1, 1, .78));
  add(new THREE.BoxGeometry(.38, .17, .46), 0, g => g.translate(0, .09, .22)); add(new THREE.CylinderGeometry(.17, .21, .42, 6, 1, true), 0, g => { g.scale(1, 1, .6); g.translate(0, -.16, .44); });
  add(new THREE.SphereGeometry(.105, 7, 5), 1, g => { g.scale(.92, 1.15, 1); g.translate(0, .72, .01); }); add(new THREE.SphereGeometry(.118, 7, 3, 0, 6.2832, 0, 1.7), 2, g => { g.rotateX(-.45); g.translate(0, .735, -.012); });
  add(new THREE.CylinderGeometry(.04, .045, .34, 4, 1, true), 1, g => { g.rotateX(1.0); g.translate(.20, .27, .15); }); add(new THREE.CylinderGeometry(.04, .045, .34, 4, 1, true), 1, g => { g.rotateX(1.0); g.translate(-.20, .27, .15); });
  const base = new THREE.BufferGeometry(); base.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); base.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); base.setAttribute('aSkin', new THREE.Float32BufferAttribute(Sk, 1));
  const mat = patch(new THREE.MeshStandardMaterial({ roughness: .9 }), S, { crowd: true }), G = new THREE.Group(), K = 12, bins = Array.from({ length: K }, () => []), pr = n / seats.length;
  for (const s of seats) if (s[3] < pr) bins[Math.floor(s[0] / (Math.PI * 2) * K) % K].push(s);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), c = new THREE.Vector3();
  for (const b of bins) {
    const g = base.clone(), w = new Float32Array(b.length * 4), m = new THREE.InstancedMesh(g, mat, b.length);
    b.forEach((s, i) => { const e = onEllipse(s[0], s[1]), k = normalAt(s[0], s[1]), h = .92 + Math.random() * .16; Q.setFromAxisAngle(Y, Math.atan2(-k[0], -k[1]) + (Math.random() - .5) * .5); M.compose(p.set(e[0], s[2], e[1]), Q, c.set(h, h, h)); m.setMatrixAt(i, M); w.set([Math.random(), Math.random(), Math.random(), Math.random()], i * 4); });
    g.setAttribute('aWho', new THREE.InstancedBufferAttribute(w, 4)); m.computeBoundingSphere(); G.add(m);
  }
  return G;
}
function makeRail(mat) {
  const G = new THREE.Group(), pts = [], a0 = -Math.PI / 2 + .145, n = 240; for (let i = 0; i <= n; i++) { const e = onEllipse(a0 + (Math.PI * 2 - .29) * i / n, .22); pts.push(new THREE.Vector3(e[0], 0, e[1])); }
  const cu = new THREE.CatmullRomCurve3(pts); for (const [y, r] of [[4.24, .035], [3.86, .018]]) { const m = new THREE.Mesh(new THREE.TubeGeometry(cu, 300, r, 6), mat); m.position.y = y; G.add(m); }
  const q = 122, po = new THREE.InstancedMesh(new THREE.CylinderGeometry(.024, .03, .86, 8), mat, q), kn = new THREE.InstancedMesh(new THREE.SphereGeometry(.06, 10, 8), mat, q), M = new THREE.Matrix4(); for (let i = 0; i < q; i++) { const e = cu.getPoint(i / (q - 1)); po.setMatrixAt(i, M.makeTranslation(e.x, 3.83, e.z)); kn.setMatrixAt(i, M.makeTranslation(e.x, 4.30, e.z)); } G.add(po, kn); G.traverse(o => o.frustumCulled = false); return G;
}
// ---------- hirondelles qui tournent au-dessus de l'arène ----------
function makeBirds(S, n) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, .11, .035, 0, 0, -.035, 0, 0, 0, 0, -.07, .06, 0, -.17, -.06, 0, -.17, .13, 0, .03, .30, 0, -.10, -.13, 0, .03, -.30, 0, -.10], 3)); g.setIndex([0, 1, 2, 1, 3, 2, 3, 4, 1, 3, 5, 2, 1, 6, 3, 6, 7, 3, 2, 3, 8, 8, 3, 9]); g.instanceCount = n;
  const a = new Float32Array(n * 4); for (let i = 0; i < a.length; i++) a[i] = Math.random(); g.setAttribute('aR', new THREE.InstancedBufferAttribute(a, 4));
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: S, vertexShader: `attribute vec4 aR; uniform float uTime; varying float vU; vec3 at(float t){ float w=(.22+.2*aR.x)*(aR.y>.5?1.:-1.); float r=9.+20.*aR.z; return vec3(cos(t*w+aR.w*40.)*r*1.35+5.*sin(t*.31+aR.x*9.), 13.+17.*aR.y+3.*sin(t*.6+aR.z*20.), sin(t*w+aR.w*40.)*r+4.*cos(t*.37+aR.w*9.)); }
    void main(){ vec3 p=at(uTime), f=normalize(at(uTime+.08)-p), r=normalize(cross(f,vec3(0.,1.,0.))), u=cross(r,f); vec3 q=position*1.5; float gl=step(.1,sin(uTime*.9+aR.x*30.)); q.y+=abs(q.x)*(gl*.95*sin(uTime*24.+aR.z*30.)+(1.-gl)*.18); vU=u.y; gl_Position=projectionMatrix*viewMatrix*vec4(p+r*q.x+u*q.y+f*q.z,1.); }`, fragmentShader: `varying float vU; void main(){ gl_FragColor=vec4(gl_FrontFacing?vec3(.035,.045,.075):vec3(.22,.20,.18),1.); }` })); m.frustumCulled = false; return m;
}

// ---------- casque de gladiateur ----------
function armour(chrome, gold) {
  const g = new THREE.Group(), add = (geo, m, f) => { const o = new THREE.Mesh(geo, m); f?.(o); g.add(o); return o; }, v = (...a) => new THREE.Vector2(...a);
  const dome = []; for (let i = 0; i <= 22; i++) { const a = i / 22 * Math.PI / 2; dome.push(v(Math.max(.0001, Math.sin(a)) * .155, .30 + Math.cos(a) * .165)); } dome.push(v(.158, .24), v(.152, .17));
  add(new THREE.LatheGeometry(dome, 56), chrome, o => o.scale.set(1, 1, 1.14));
  add(new THREE.LatheGeometry([v(.150, .222), v(.2, .212), v(.262, .185), v(.268, .19), v(.262, .197), v(.2, .226), v(.150, .236)], 64), chrome, o => { o.scale.set(1, 1, 1.12); o.position.z = .008; });
  const crest = new THREE.Shape(); crest.moveTo(-.17, .30); crest.bezierCurveTo(-.24, .46, -.10, .62, .10, .585); crest.bezierCurveTo(.20, .56, .245, .50, .235, .43); crest.bezierCurveTo(.20, .47, .16, .47, .13, .43); crest.absarc(0, .30, .165, .85, Math.PI, false);
  add(new THREE.ExtrudeGeometry(crest, { depth: .018, bevelEnabled: true, bevelSize: .007, bevelThickness: .007, bevelSegments: 3, curveSegments: 24 }), chrome, o => { o.rotation.y = -Math.PI / 2; o.position.x = .009; });
  add(new THREE.CylinderGeometry(.156, .128, .2, 48, 1, true, -1.25, 2.5), chrome, o => { o.position.y = .115; o.scale.z = 1.18; });
  add(new THREE.CylinderGeometry(.153, .15, .13, 40, 1, true, 1.25, 3.78), chrome, o => { o.position.y = .12; o.scale.z = 1.12; });
  for (const s of [-1, 1]) { add(new THREE.TorusGeometry(.042, .008, 10, 32), gold, o => { o.position.set(s * .063, .152, .168); o.rotation.y = s * .4; }); add(new THREE.CircleGeometry(.04, 24), new THREE.MeshBasicMaterial({ color: 0x050403 }), o => { o.position.set(s * .063, .152, .167); o.rotation.y = s * .4; }); for (let i = -1; i <= 1; i++) add(new THREE.CylinderGeometry(.0035, .0035, .08, 6), gold, o => o.position.set(s * .063 + i * .02, .152, .172 - Math.abs(i) * .001)); add(new THREE.SphereGeometry(.02, 20, 14), gold, o => o.position.set(s * .157, .30, .02)); }
  add(new THREE.TorusGeometry(.157, .006, 8, 64), gold, o => { o.rotation.x = Math.PI / 2; o.scale.set(1, 1.14, 1); o.position.y = .245; });
  add(new THREE.TorusGeometry(.13, .007, 8, 48, 2.5), gold, o => { o.rotation.set(Math.PI / 2, 0, .32); o.position.y = .016; o.scale.set(1, 1.18, 1); });
  g.rotation.y = -1.28;                              // le casque regarde le visiteur
  const sh = new THREE.Group(), p = []; for (let i = 0; i <= 26; i++) { const r = i / 26 * .43; p.push(v(Math.max(.0001, r), .10 * Math.cos(r / .43 * 1.35) + (r < .085 ? .055 * Math.cos(r / .085 * 1.57) : 0))); }
  sh.add(new THREE.Mesh(new THREE.LatheGeometry(p, 72), chrome)); for (const [r, y, w] of [[.43, .022, .014], [.30, .06, .006], [.092, .098, .006]]) { const o = new THREE.Mesh(new THREE.TorusGeometry(r, w, 10, 72), gold); o.rotation.x = Math.PI / 2; o.position.y = y; sh.add(o); }
  const all = new THREE.Group(); all.add(g); all.add(sh); sh.position.set(-.66, -.70, .06); sh.rotation.set(1.18, -Math.PI / 2, 0, 'YXZ');
  all.traverse(o => o.frustumCulled = false); return all;
}

// ---------- grains de poussière en suspension ----------
function makeDust(S, n) {
  const g = new THREE.BufferGeometry(), a = new Float32Array(n * 3), b = new Float32Array(n * 4); for (let i = 0; i < n; i++) { for (let j = 0; j < 3; j++) a[i * 3 + j] = Math.random(); for (let j = 0; j < 4; j++) b[i * 4 + j] = Math.random(); }
  g.setAttribute('position', new THREE.BufferAttribute(a, 3)); g.setAttribute('aR', new THREE.BufferAttribute(b, 4));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...S, uC: { value: new THREE.Vector3() }, uH: { value: 800 } },
    vertexShader: `attribute vec4 aR; uniform vec3 uC,uSunDir; uniform float uTime,uH; uniform highp sampler2D uShadow; uniform mat4 uShadowM; varying float vK;
      void main(){ vec3 bx=vec3(18.,7.,18.); vec3 p=position*bx+vec3(uTime*(.22+.3*aR.x),uTime*(.03*(aR.y-.35)),uTime*.13)+.45*vec3(sin(uTime*.5+aR.z*40.),sin(uTime*.7+aR.w*30.)*.5,cos(uTime*.4+aR.y*50.));
        vec3 o=vec3(uC.x,3.2,uC.z); p=mod(p-o+bx*.5,bx)-bx*.5+o; vec4 v=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*v; float d=-v.z;
        gl_PointSize=clamp(uH*(.006+.012*aR.x*aR.x*aR.x)/max(d,.25),1.2,uH*.022);
        vec3 c=(uShadowM*vec4(p,1.)).xyz*.5+.5; float lit=step(c.z-.0003,textureLod(uShadow,c.xy,0.).r), mu=dot(normalize(p-uC),uSunDir);
        vK=(lit*(.14+1.5*pow(max(mu,0.),6.)+.25*max(mu,0.))+.006)*smoothstep(.2,.9,d)*smoothstep(5.,2.,d)*step(uC.y,9.); }`,
    fragmentShader: `varying float vK; uniform vec3 uSunCol; void main(){ float r=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(uSunCol*vec3(1.,.86,.66)*vK*smoothstep(1.,.1,r)*.2,1.); }` })); m.frustumCulled = false; return m;
}
// ---------- volutes soulevées par les pas et le vent ----------
function makePuffs(S, n) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = n;
  const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4).fill(-99), 4), b = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); g.setAttribute('aA', a); g.setAttribute('aB', b); let k = 0;
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: S,
    vertexShader: `attribute vec4 aA,aB; uniform float uTime; uniform highp sampler2D uShadow; uniform mat4 uShadowM; varying vec2 vP; varying float vK,vLit,vS; void main(){ float t=(uTime-aA.w)/(2.4+aB.x*2.4); vP=position.xy; vS=aB.w*40.;
      vec3 c=aA.xyz; float s=aB.y*(.35+1.5*sqrt(clamp(t,0.,1.))); c+=vec3(.55+aB.z*.5,.0,.3)*t*1.5; c.y+=s*.45+t*.35; vec3 q=(uShadowM*vec4(c,1.)).xyz*.5+.5; vLit=step(q.z-.0003,textureLod(uShadow,q.xy,0.).r);
      vK=(t<0.||t>1.)?0.:smoothstep(0.,.12,t)*pow(1.-t,1.5); vec4 v=viewMatrix*vec4(c,1.); vK*=smoothstep(.7,2.2,-v.z); v.xy+=position.xy*s*vec2(1.25,.8); gl_Position=vK<=0.?vec4(2.,2.,2.,1.):projectionMatrix*v; }`,
    fragmentShader: `precision highp float; varying vec2 vP; varying float vK,vLit,vS; uniform vec3 uSunCol; uniform float uTime; ${NOISE} void main(){ float r=length(vP), n=vn(vP*1.8+vS+uTime*.12)*.6+vn(vP*4.6+vS-uTime*.2)*.4; float a=smoothstep(1.,.15,r+(n-.5)*.7)*n*vK*.34; gl_FragColor=vec4(vec3(.66,.50,.33)*(uSunCol*vLit*.32+vec3(.34,.38,.45)),a); }` })); mesh.frustumCulled = false;
  return { mesh, emit(x, z, s, t) { const i = k++ % n; a.setXYZW(i, x + (Math.random() - .5) * .5, groundY(x, z), z + (Math.random() - .5) * .5, t); b.setXYZW(i, Math.random(), s * (.5 + Math.random() * .6), Math.random(), Math.random()); a.needsUpdate = b.needsUpdate = true; } };
}
start().catch(e => { console.error(e); fail('Le monument n’a pas pu se charger. Recharge la page pour réessayer.'); });
