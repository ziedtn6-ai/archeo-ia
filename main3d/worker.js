// Le moteur tourne hors du fil d'affichage. S'il ne peut pas démarrer ici, hand.js le relance dans la page.
import { moteur } from './moteur.js';
const ready = (async () => { const c = new OffscreenCanvas(1, 1); if (!c.getContext('webgl2')) throw Error('WebGL absent du worker'); return moteur(c); })();
ready.then(() => postMessage({ ready: true }), e => postMessage({ error: String(e?.message || e) }));
onmessage = async ({ data }) => { try { const voir = await ready, r = voir(data.image, data.time); data.image.close?.(); postMessage(r); } catch (e) { postMessage({ error: String(e?.message || e) }); } };
