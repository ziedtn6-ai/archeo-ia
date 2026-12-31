// Accueil d'Archeo IA. Chaque monument vit dans son dossier (index.html, css, js, audio) :
// pour en ajouter un, copier son dossier ici et passer son entrée à ouvert: true.
const SITES = [
  { id: 'el-jem', nom: 'El Jem', texte: 'L’amphithéâtre romain de Thysdrus, neuf, vers l’an 238.', image: 'img/el-jem.jpg', ouvert: true },
  { id: 'ksar-said', nom: 'Ksar Saïd', texte: 'Le palais du bey, au Bardo, au temps de Sadok Bey.', image: 'img/ksar-said.jpg', ouvert: true },
  { id: 'thermes-antonin', nom: 'Thermes d’Antonin', texte: 'Les grands bains romains de Carthage, face à la mer.', image: 'img/thermes-antonin.jpg', ouvert: true },
  { id: 'mactaris', nom: 'Mactaris', texte: 'La ville romaine de Makthar : son arc de Trajan, son forum et ses thermes.', image: 'img/mactaris.jpg', ouvert: true },
  { id: 'zitouna', nom: 'Mosquée Zitouna', texte: 'La grande mosquée de Tunis : sa cour, son minaret et sa salle de prière.', image: 'img/zitouna.jpg', ouvert: true }
];
const $ = id => document.getElementById(id), root = new URL('..', import.meta.url);
window.ARCHEO_MAIN = new URL('main3d/', root); // main 3D commune à tous les monuments

// le premier monument occupe l'affiche, les suivants forment des bandes en dessous
$('sites').innerHTML = SITES.map((s, i) => s.ouvert
  ? `<a class="open${i ? ' band' : ''}" href="#${s.id}"><img src="${s.image}" alt="Vue 3D de ${s.nom}"><div class="txt"><h2>${s.nom}</h2><p>${s.texte}</p><span class="go">Entrer</span></div></a>`
  : `<section class="soon"><h2>${s.nom}</h2><p>${s.texte} Bientôt.</p></section>`).join('');

// ---------- ouverture d'un monument ----------
// La page du monument est placée dans ce document : la caméra et les capteurs autorisés pour l'application restent valables.
const mem = { get: () => { try { return sessionStorage.archeoSite; } catch { return null; } }, set: v => { try { v ? sessionStorage.archeoSite = v : delete sessionStorage.archeoSite; } catch {} } };
let current = null;
async function open(site) {
  if (current) return; current = site.id; mem.set(site.id); document.body.classList.add('busy'); $('err').textContent = '';
  const base = new URL(site.id + '/', root);
  try {
    const r = await fetch(new URL('index.html', base)); if (!r.ok) throw Error(r.status);
    const doc = new DOMParser().parseFromString(await r.text(), 'text/html');
    const entry = doc.querySelector('script[type=module][src]').getAttribute('src');
    await Promise.all([...doc.querySelectorAll('link[rel=stylesheet]')].map(l => new Promise((ok, no) => {
      const href = new URL(l.getAttribute('href'), base).href, n = document.createElement('link'), own = href.startsWith(base.href);
      n.rel = 'stylesheet'; n.href = href; n.onload = ok; n.onerror = own ? no : ok; document.head.append(n); if (!own) ok();
    })));
    $('appcss').remove(); document.body.className = ''; document.body.dataset.s = 'load';
    doc.querySelectorAll('script').forEach(s => s.remove());
    document.body.replaceChildren(...doc.body.childNodes); document.title = 'Archeo IA';
    // retour à la liste depuis l'écran d'entrée du monument
    const b = document.createElement('button'); b.id = 'liste'; b.textContent = 'Tous les monuments'; b.onclick = home;
    b.style.cssText = 'position:absolute;top:calc(12px + env(safe-area-inset-top));left:calc(12px + env(safe-area-inset-left));padding:0 18px;background:#1d1109b3;border-radius:4px;font-size:16px';
    $('home').prepend(b); await import(new URL(entry, base).href);
  } catch (e) { console.error(e); mem.set(null); if ($('err')) { current = null; document.body.className = 'app'; history.replaceState(null, '', location.pathname); $('err').textContent = site.nom + ' n’a pas pu s’ouvrir. Vérifie ta connexion et réessaie.'; } else location.reload(); }
}
// Recharger la page libère toute la mémoire graphique du monument avant d'en ouvrir un autre.
function home() { mem.set(null); current = null; location.hash = 'accueil'; setTimeout(() => location.reload(), 30); }
const wanted = () => SITES.find(s => s.ouvert && '#' + s.id === location.hash);
$('sites').addEventListener('click', e => { const a = e.target.closest('a.open'); if (!a) return; e.preventDefault(); const s = SITES.find(s => a.hash === '#' + s.id); location.hash = s.id; open(s); });
addEventListener('hashchange', () => { const s = wanted(); if (s && !current) open(s); else if (!s && current) home(); });
// Après l'autorisation de la caméra, la page se recharge : on revient directement dans le monument.
const first = wanted() || (location.hash !== '#accueil' && SITES.find(s => s.ouvert && s.id === mem.get()));
if (first) open(first);
