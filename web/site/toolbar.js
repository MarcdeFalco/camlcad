// Barre d'outils : comme dans un modeleur, chaque groupe montre ses commandes principales ;
// les autres ([data-more]) sont dans un menu ▾ au bout du groupe.
export function groupMenus() {
  const closeMenus = () => { let open = false; for (const m of document.querySelectorAll('.more-menu')) { open ||= !m.hidden; m.hidden = true; } return open; };
  for (const tools of document.querySelectorAll('#toolbar .group .tools')) {
    const more = [...tools.querySelectorAll(':scope > [data-more]')];
    if (!more.length) continue;
    const menu = Object.assign(document.createElement('div'), { className: 'more-menu', hidden: true });
    const id = `more-${document.querySelectorAll('.more-menu').length}`;
    menu.id = id;
    const toggle = Object.assign(document.createElement('button'), { className: 'more-toggle', textContent: '▾', title: 'Plus de commandes' });
    toggle.dataset.menu = id;
    for (const b of more) { menu.append(b); b.addEventListener('click', () => { menu.hidden = true; }); }
    toggle.onclick = (e) => {
      e.stopPropagation();
      for (const m of document.querySelectorAll('.more-menu')) if (m !== menu) m.hidden = true;
      menu.hidden = !menu.hidden;
      const r = toggle.getBoundingClientRect();
      menu.style.left = `${Math.max(0, Math.min(r.left, innerWidth - menu.offsetWidth - 4))}px`; menu.style.top = `${r.bottom + 2}px`; // jamais hors de l'écran (▾ du bout de la barre)
    };
    tools.append(toggle);
    document.body.append(menu);
  }
  document.addEventListener('pointerdown', (e) => { if (!e.target.closest('.more-menu,.more-toggle')) closeMenus(); });
  // Échap ferme d'abord le menu ouvert, sans annuler la commande en cours.
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && closeMenus()) { e.stopPropagation(); e.preventDefault(); } }, true);
  scrollingPanels();
}

// Fenêtre étroite : les outils défilent (molette, ou d'eux-mêmes jusqu'aux contraintes proposées
// pour la sélection) ; les sorties de l'esquisse, elles, restent toujours à l'écran (.ends).
function scrollingPanels() {
  const panels = document.querySelector('#toolbar .panels'), cons = document.getElementById('sketch-constraints');
  const overflow = () => panels.scrollWidth - panels.clientWidth;
  panels.addEventListener('wheel', (e) => { if (overflow() > 0 && !e.deltaX) { panels.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
  let shown = false;
  new MutationObserver(() => {
    const now = !!cons.querySelector('button');
    if (now !== shown) { shown = now; panels.scrollLeft = now ? overflow() : 0; }
  }).observe(cons, { childList: true });
}

// Aide des raccourcis (touche ?), comme la liste des raccourcis d'un modeleur.
export const SHORTCUTS = [
  ['/', 'Rechercher une commande (noms de Fusion compris)'], ['S', 'Esquisse'], ['E', 'Extrusion'], ['Q', 'Pousser / tirer'], ['H', 'Perçage'], ['M', 'Mesurer'], ['J', 'Liaison'],
  ['F', 'Ajuster la vue'], ['C', 'Centrer la vue sur la sélection (sinon la pièce)'], ['Suppr', 'Supprimer l’étape (ou les éléments d’esquisse)'], ['Ctrl+Z / Ctrl+Maj+Z', 'Annuler / rétablir'],
  ['Ctrl+E', 'Afficher le code'], ['Ctrl+S / Ctrl+O', 'Enregistrer / ouvrir le .ml'], ['Clic droit (vue)', 'Menu circulaire'], ['Échap', 'Annuler la commande'],
  ['Esquisse : R L C A P D S', 'Rectangle, contour, cercle, arc, polygone, cote, sélection'],
];
export function shortcutsHelp(dialogs) {
  const rows = SHORTCUTS.map(([k, v]) => { const r = document.createElement('div'); r.className = 'drow'; r.innerHTML = '<label></label><div class="dctrl"></div>'; r.firstChild.textContent = k; r.lastChild.textContent = v; return r; });
  dialogs.open('RACCOURCIS', rows, { key: 'help', okLabel: 'Fermer', cancel: false });
}

// Sous l'esquisse : le mode d'emploi de l'outil actif (l'infobulle de son bouton), et ce que veulent
// dire les degrés de liberté pour qui n'en a jamais vu.
export function toolHelp(sketch) {
  const b = document.querySelector(`[data-panel=sketch] [data-tool=${sketch.tool}]`), free = sketch.dof > 0 && !sketch.error;
  document.getElementById('tool-help').textContent = `${b?.title ?? ''}${free ? '\nDegrés de liberté : ce qui peut encore bouger. Des cotes le fixent, mais l’esquisse s’extrude aussi sans.' : ''}`;
}

// Palette d'esquisse repliable (comme celle d'un modeleur) : un clic sur son titre.
export function foldablePalette() {
  const head = document.getElementById('palette-head'), pal = document.getElementById('palette');
  head.onclick = () => { pal.classList.toggle('folded'); head.querySelector('.fold').textContent = pal.classList.contains('folded') ? '▸' : '▾'; };
}
