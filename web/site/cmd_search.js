// Recherche de commande par son nom (« / » ou le bouton Rechercher) : un habitué de Fusion tape le
// nom qu'il connaît (« Snap Fit », « Hole », « Shell »), le nom français, ou un mot de l'infobulle.
// Lance le bouton de la barre lui-même, même rangé dans un menu ▾.

// Noms de Fusion 360 (anglais, et français quand il diffère) et mots courants, par commande.
const ALIASES = {
  sketch: ['Create Sketch', 'Créer une esquisse', 'dessin'], extrude: ['Extrude', 'Extruder'], revolve: ['Revolve', 'Tourner'], box: ['Box', 'cube', 'pavé'],
  loft: ['Loft', 'Lissage'], sweep: ['Sweep', 'Balayage', 'tuyau'], cylinder: ['Cylinder'], sphere: ['Sphere'], torus: ['Torus'], coil: ['Coil', 'Hélice', 'spirale'],
  hole: ['Hole', 'Trou', 'vis', 'fraisure', 'lamage', 'taraudage'], importstl: ['Insert Mesh', 'Insérer un maillage', 'importer'], text: ['Text', 'gravure', 'lettres'],
  thread: ['Thread', 'Filetage', 'pas de vis'], rod: ['tige', 'vis', 'boulon'], boss: ['Boss', 'insert', 'colonnette'],
  snap: ['Snap Fit', 'Ajustement par encliquetage', 'encliquetage', 'clip', 'crochet', 'languette'], gear: ['Spur Gear', 'Engrenage droit', 'pignon', 'roue dentée'],
  pattern: ['Rectangular Pattern', 'Circular Pattern', 'Pattern on Path', 'Réseau rectangulaire', 'Réseau circulaire', 'répéter', 'copies'],
  grid: ['grille', 'aération', 'perforations'], mirror: ['Mirror', 'Miroir'], fillet: ['Fillet', 'Raccord', 'arrondi', 'rayon'], chamfer: ['Chamfer', 'biseau'],
  presspull: ['Press Pull', 'Appuyer/Tirer', 'Offset Face', 'Décaler la face'], shell: ['Shell', 'Coque', 'évider', 'creuser'], split: ['Split Body', 'Scinder le corps', 'couper en deux'],
  combine: ['Combine', 'Combiner', 'union', 'soustraire', 'booléen'], appearance: ['Appearance', 'couleur', 'matériau'], move: ['Move/Copy', 'Déplacer/Copier', 'translater', 'tourner'],
  scale: ['Scale', 'Mise à l’échelle'], offsetplane: ['Offset Plane', 'Plan de décalage'], midplane: ['Midplane', 'Plan médian'], angleplane: ['Plane at Angle', 'Plan selon un angle'],
  tangentplane: ['Tangent Plane', 'Plan tangent'], pathplane: ['Plane Along Path', 'Plan le long de la trajectoire'], component: ['New Component', 'Nouveau composant', 'pièce'],
  edit: ['Edit Feature', 'Modifier la fonction', 'cotes'], params: ['Change Parameters', 'Modifier les paramètres', 'variables'], suppress: ['Suppress', 'Supprimer temporairement'],
  delete: ['Delete', 'Effacer'], fit: ['Fit', 'Zoom'], measure: ['Measure', 'Mesurer', 'distance', 'cote'], section: ['Section Analysis', 'Analyse de coupe', 'couper la vue'],
  zebra: ['Zebra Analysis', 'Analyse zébrée'], thickness: ['épaisseur de paroi'], draft: ['Draft Analysis', 'Analyse de dépouille'], props: ['Properties', 'Propriétés', 'masse', 'volume'],
  capture: ['Capture Image', 'Capturer une image', 'capture d’écran'], motion: ['Animate Joint', 'Animer', 'mouvement'], study: ['Motion Study', 'Étude de mouvement'],
  interference: ['Interference', 'Interférence', 'collision'], gaps: ['Clearance', 'gap', 'tolérance', 'jeu d’impression'], explode: ['Explode', 'Vue éclatée'], joint: ['Joint', 'As-built Joint', 'Liaison', 'pivot', 'glissière'],
  copycomp: ['Copy Component', 'Copier le composant'], link: ['Link', 'Motion Link', 'Lien de mouvement', 'couplage'],
};

const norm = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’']/g, ' ');

// Commandes offertes : les boutons des onglets affichés (les menus ▾ compris), une fois chacune.
function commands() {
  const seen = new Set(), out = [];
  for (const b of document.querySelectorAll('#toolbar .tabpanel [data-cmd], .more-menu [data-cmd]')) {
    const menu = b.closest('.more-menu'), at = menu ? document.querySelector(`[data-menu="${menu.id}"]`) : b; // menu ▾ : posé hors de la barre
    const panel = at?.closest('.tabpanel'), tab = panel && document.querySelector(`#toolbar [data-tab=${panel.dataset.panel}]`);
    if (tab?.hidden || seen.has(b.dataset.cmd)) continue;
    seen.add(b.dataset.cmd);
    const label = [...b.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim();
    out.push({ b, label, title: b.title, aliases: ALIASES[b.dataset.cmd] ?? [] });
  }
  return out;
}

// Rang d'une commande pour la saisie q (plus petit : meilleur), et le nom de Fusion qui a servi.
export function rank(c, q) {
  const n = norm(q).trim(); if (!n) return null;
  const words = (s) => norm(s).split(/[^a-z0-9]+/);
  if (norm(c.label).startsWith(n)) return { r: 0 };
  const a = c.aliases.find((x) => norm(x).startsWith(n)) ?? c.aliases.find((x) => words(x).some((w) => w.startsWith(n)));
  if (words(c.label).some((w) => w.startsWith(n))) return { r: 1 };
  if (a) return { r: 2, via: a };
  if (norm(c.title).includes(n)) return { r: 3 };
  return null;
}

export function initCommandSearch() {
  const box = document.createElement('div'); box.id = 'cmd-search'; box.hidden = true;
  box.innerHTML = '<input type="text" placeholder="Commande : nom camlcad ou Fusion (Hole, Snap Fit, Shell…)" spellcheck="false" autocomplete="off"><ul></ul>';
  document.body.append(box);
  const input = box.querySelector('input'), list = box.querySelector('ul');
  let found = [], at = 0;
  const show = () => {
    const q = input.value;
    found = commands().map((c) => ({ c, m: rank(c, q) })).filter((x) => x.m).sort((x, y) => x.m.r - y.m.r).slice(0, 8);
    at = Math.min(at, Math.max(0, found.length - 1));
    list.replaceChildren(...found.map(({ c, m }, i) => {
      const li = document.createElement('li'); li.className = i === at ? 'on' : '';
      li.innerHTML = '<b></b> <span class="via"></span><div class="hint"></div>';
      li.querySelector('b').textContent = c.label; li.querySelector('.via').textContent = m.via ? `Fusion : ${m.via}` : '';
      li.querySelector('.hint').textContent = c.title;
      li.onpointerdown = (e) => { e.preventDefault(); go(i); };
      return li;
    }));
    if (q.trim() && !found.length) { const li = document.createElement('li'); li.className = 'none'; li.textContent = 'Aucune commande de ce nom'; list.append(li); }
  };
  const close = () => { box.hidden = true; input.value = ''; list.replaceChildren(); input.blur(); }; // sinon « / » tombe encore dans le champ caché
  const go = (i) => { const f = found[i]; close(); f?.c.b.click(); };
  input.oninput = () => { at = 0; show(); };
  input.onkeydown = (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') close();
    else if (e.key === 'Enter') { e.preventDefault(); go(at); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); at = Math.max(0, Math.min(found.length - 1, at + (e.key === 'ArrowDown' ? 1 : -1))); show(); }
  };
  input.onblur = () => setTimeout(() => { if (document.activeElement !== input) close(); }, 150); // un clic ailleurs ferme ; pas une recherche rouverte entre-temps
  const open = () => { box.hidden = false; input.value = ''; show(); input.focus(); };
  document.getElementById('cmd-search-btn')?.addEventListener('click', open);
  return { open, get active() { return !box.hidden; } };
}
