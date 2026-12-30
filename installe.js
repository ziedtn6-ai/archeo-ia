// Version web : installation sur l'écran d'accueil et mises à jour.
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(e => console.warn('copie hors ligne', e));
const lire = () => fetch('./version.json', { cache: 'no-store' }).then(r => r.json()).then(j => j.version).catch(() => null), enliste = () => document.body.classList.contains('app');
let ici = await lire();
// l'application est restée ouverte en arrière-plan : au retour sur la liste, elle prend la nouvelle version toute seule
document.addEventListener('visibilitychange', async () => { if (document.hidden || !enliste()) return; const v = await lire(); if (v && ici && v !== ici && enliste()) location.reload(); ici ||= v; });
// conseil d'installation, seulement dans un navigateur de téléphone
const seul = matchMedia('(display-mode: standalone)').matches || navigator.standalone, ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
if (!seul && enliste() && (ios || /Android/.test(navigator.userAgent))) {
  const p = document.createElement('p'); p.id = 'installer'; p.style.cssText = 'margin:0;padding:14px 22px;background:#fff3e2;color:#2c1809';
  p.textContent = ios ? 'Pour l’installer : touche Partager, puis « Sur l’écran d’accueil ».' : 'Pour l’installer : ouvre le menu du navigateur, puis « Ajouter à l’écran d’accueil ».';
  document.querySelector('footer').before(p);
}
