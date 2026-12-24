// Déplacer un dialogue de commande par son titre, quand il couvre la face à cliquer. La place
// choisie vaut pour les dialogues suivants (les réglages arrivent là où l'œil les attend) ; un
// double-clic sur le titre le remet à sa place. Il reste toujours entier dans la vue.
const MARGIN = 6;

export function draggable(box) {
  let place = null; // { x, y } dans la vue, ou null : place par défaut (feuille de style)
  const apply = () => {
    if (!place || box.hidden) { box.style.left = box.style.top = box.style.right = box.style.maxHeight = ''; return; }
    const v = box.offsetParent;
    if (!v) return;
    const x = Math.max(MARGIN, Math.min(place.x, v.clientWidth - box.offsetWidth - MARGIN));
    const y = Math.max(MARGIN, Math.min(place.y, v.clientHeight - Math.min(box.offsetHeight, v.clientHeight / 2) - MARGIN));
    Object.assign(box.style, { left: `${x}px`, top: `${y}px`, right: 'auto', maxHeight: `${v.clientHeight - y - MARGIN}px` });
  };
  box.addEventListener('pointerdown', (e) => {
    const head = e.target.closest('.dhead');
    if (!head || e.button !== 0 || e.target.closest('button,input,select')) return;
    e.preventDefault(); // la cote en cours de frappe garde le focus
    const v = box.offsetParent.getBoundingClientRect(), b = box.getBoundingClientRect(), dx = e.clientX - b.left, dy = e.clientY - b.top, x0 = e.clientX, y0 = e.clientY;
    let moved = false;
    head.setPointerCapture(e.pointerId);
    const move = (m) => {
      if (!moved && Math.hypot(m.clientX - x0, m.clientY - y0) < 4) return; // un clic ne déplace pas
      moved = true; place = { x: m.clientX - v.left - dx, y: m.clientY - v.top - dy }; apply();
    };
    const end = () => { head.removeEventListener('pointermove', move); head.removeEventListener('pointerup', end); head.removeEventListener('pointercancel', end); };
    head.addEventListener('pointermove', move); head.addEventListener('pointerup', end); head.addEventListener('pointercancel', end);
  });
  box.addEventListener('dblclick', (e) => { if (e.target.closest('.dhead')) { place = null; apply(); } });
  new ResizeObserver(apply).observe(box.parentElement); // fenêtre ou panneau de code redimensionné
  return apply;
}
