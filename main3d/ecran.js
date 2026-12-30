// Commandes à l'écran : elles s'effacent après 10 secondes sans toucher et reviennent au premier toucher.
const DELAI = 10000;
export function ecran(hud = document.getElementById('hud')) {
  const s = document.createElement('style');
  s.textContent = `#hud{z-index:3;touch-action:none}#hud #cap{animation:none}#hud.vu:not(.repos) #cap{display:none}#hud>*{transition:opacity .5s,visibility .5s}
#hud.repos>:not(#sub){opacity:0;visibility:hidden;pointer-events:none!important}#hud.repos #tools button{pointer-events:none!important}
@media(prefers-reduced-motion:reduce){#hud>*{transition:none}}`;
  document.head.append(s);
  let last = performance.now(); const down = new Set(), wake = () => { last = performance.now(); hud.classList.remove('repos'); };
  // le toucher qui réveille l'écran ne déclenche aucun bouton : on ne les rend actifs qu'une fois le doigt levé
  addEventListener('pointerdown', e => { down.add(e.pointerId); wake(); }, true); addEventListener('pointermove', e => { if (e.pointerType === 'mouse' || down.has(e.pointerId)) wake(); }, true);
  for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => { down.delete(e.pointerId); last = performance.now(); }, true);
  for (const n of ['keydown', 'focusin']) addEventListener(n, wake, true);
  new MutationObserver(() => { down.clear(); wake(); hud.classList.remove('vu'); }).observe(document.body, { attributes: true, attributeFilter: ['data-s'] });
  setInterval(() => { if (document.body.dataset.s === 'in' && !down.size && performance.now() - last > DELAI) hud.classList.add('repos', 'vu'); }, 250);
}
