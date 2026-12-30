// Reconnaissance de la main : moteur commun au worker et à la page (MediaPipe Hand Landmarker, Google, licence Apache 2.0).
import { FilesetResolver, HandLandmarker } from './vision_bundle.mjs';
const here = n => new URL(n, import.meta.url).href;
// le modèle attend ses deux réseaux dans un même paquet : on l'assemble en mémoire
const CRC = new Uint32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n; });
const crc = b => { let c = -1; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return ~c >>> 0; };
function bundle(files) {
  const te = new TextEncoder(), parts = [], dir = []; let at = 0;
  for (const [name, data] of files) {
    const n = te.encode(name), pad = (4 - (at + 30 + n.length) % 4) % 4, sum = crc(data), h = new DataView(new ArrayBuffer(30 + n.length + pad)), c = new DataView(new ArrayBuffer(46 + n.length));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 10, true); h.setUint32(14, sum, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, n.length, true); h.setUint16(28, pad, true); new Uint8Array(h.buffer).set(n, 30);
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 10, true); c.setUint16(6, 10, true); c.setUint32(16, sum, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, n.length, true); c.setUint32(42, at, true); new Uint8Array(c.buffer).set(n, 46);
    parts.push(new Uint8Array(h.buffer), data); dir.push(new Uint8Array(c.buffer)); at += h.byteLength + data.length;
  }
  const size = dir.reduce((s, d) => s + d.length, 0), e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, at, true);
  const out = new Uint8Array(at + size + 22); let o = 0; for (const p of [...parts, ...dir, new Uint8Array(e.buffer)]) { out.set(p, o); o += p.length; } return out;
}
export async function moteur(canvas) {
  // le site ne sert pas les fichiers .tflite : les deux réseaux voyagent en base64 dans un JSON
  const r = await fetch(here('modeles.json')); if (!r.ok) throw Error('modeles.json ' + r.status);
  const m = await r.json(), oct = s => { const d = atob(s), o = new Uint8Array(d.length); for (let i = 0; i < o.length; i++) o[i] = d.charCodeAt(i); return o; }, a = oct(m.detecteur), b = oct(m.reperes);
  const fs = await FilesetResolver.forVisionTasks(here('.').replace(/\/$/, ''), true);
  // dans la page, la bibliothèque chargerait ce module comme un script classique : on le charge nous-mêmes
  if (typeof document !== 'undefined') { globalThis.ModuleFactory = (await import('./vision_wasm_module_internal.js')).default; delete fs.wasmLoaderPath; }
  // canvas fourni exprès : dans Chrome sur iPhone, la bibliothèque ne reconnaît pas le navigateur et chercherait « document », absent d'un worker
  const lm = await HandLandmarker.createFromOptions(fs, { canvas, baseOptions: { modelAssetBuffer: bundle([['hand_detector.tflite', a], ['hand_landmarks_detector.tflite', b]]), delegate: 'CPU' }, runningMode: 'VIDEO', numHands: 2, minHandDetectionConfidence: .55, minHandPresenceConfidence: .5, minTrackingConfidence: .5 });
  return (image, time) => {
    const t = performance.now(), r = lm.detectForVideo(image, time);
    return { hands: r.landmarks.map((p, i) => ({ side: r.handedness[i][0].categoryName, score: r.handedness[i][0].score, p: p.map(q => [q.x, q.y, q.z]), w: r.worldLandmarks[i].map(q => [q.x, q.y, q.z]) })), ms: performance.now() - t };
  };
}
