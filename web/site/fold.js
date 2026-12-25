// Replier : le mouvement d'ensemble d'un assemblage à charnières (boîte imprimée à plat). Un
// curseur par articulation, son étape et la valeur atteinte ; un curseur et deux boutons pour tout
// replier ou déplier ; contrôle de tout le trajet : collisions, serrages, jeux. OK écrit les
// étapes dans le code (~stages de l'assemblage).
import { el, fmt, digits } from './timeline.js';
import { choice, row, num } from './dialogs.js';
import { applyChanges, setStages } from './assembly_code.js';

const PER_STAGE = 18, SPEED = 1100; // positions contrôlées, et durée (ms), par étape
const RED = 0x990000, AMBER = 0x8a5a00;
export const tolerance = { grip: 0.2, gap: 0.2 }; // mm ; gardées d'une ouverture à l'autre. Un taquet entre en serrant de 0,1 à 0,2 mm ; 0,3 mm bloque une charnière.

// a : { dialogs, notify, code(), write(code), mech } ; post(message) : vers le worker
let asks = 0; // numéro de la dernière position demandée
// again : « Replier » avait été cliqué juste avant une évaluation, on le reprend.
export function foldDialog(a, post, again = false) {
  const { dialogs: d, mech } = a;
  const s = { get coords() { return mech.state.coords; }, get stages() { return mech.state.stages; }, get pose() { return mech.state.pose; } }; // l'état change à chaque évaluation
  if (!mech.state?.coords.length) { a.notify('Replier : il faut un assemblage avec au moins une liaison mobile.', true); return; }
  const coord = (n) => s.coords.find((c) => c.name === n), far = (c) => (Math.abs(c.lo) > Math.abs(c.hi) ? c.lo : c.hi);
  // Une ligne par articulation et par étape où elle bouge ; sans étapes, une articulation après l'autre.
  const known = s.stages.flatMap((l, k) => l.map(([name, to]) => ({ name, k: k + 1, to })));
  const lines = s.coords.flatMap((c, i) => { const l = known.filter((x) => x.name === c.name); return l.length ? l : [{ name: c.name, k: known.length ? 0 : i + 1, to: Math.abs(far(c)) >= 180 && c.unit === '°' ? 90 * (Math.sign(far(c)) || 1) : far(c) }]; });
  // Étapes dans l'ordre, sans numéro sauté.
  const stages = () => [...new Set(lines.filter((x) => x.k).map((x) => x.k))].sort((x, y) => x - y).map((k) => lines.filter((x) => x.k === k).map((x) => [x.name, x.to]));
  const count = () => stages().length;
  let u = 0, run = 0, found = null, chosen = known.length > 0; // chosen : étapes du code, de l'utilisateur ou de la recherche ; sinon « Replier » en cherche
  let asked = false; // « Replier » en cours, repris si une évaluation l'interrompt

  const all = el('input', { type: 'range', id: 'fold-all', min: 0, step: 'any' }), at = el('span', { className: 'unit', id: 'fold-at' });
  const now = el('div', { className: 'hint', id: 'fold-now' }), list = el('ul', { id: 'fold-list', className: 'inter-list' }), table = el('div', { className: 'study', id: 'fold-table' });
  const place = (x) => { const n = count(), k = Math.min(n, Math.floor(x + 1e-6) + 1), p = Math.round((x - k + 1) * 100); return x < 1e-6 ? 'à plat' : x > n - 1e-6 ? 'replié' : `étape ${k}, ${p} %`; };
  const show = () => { all.max = count(); all.value = u; at.textContent = place(u); };
  const message = (x, more = {}) => ({ kind: 'fold', u: x, stages: stages(), first: false, ...more });
  const go = (x) => { u = Math.max(0, Math.min(count(), x)); mech.drivers = new Map(); mech.post(() => post(message(u))); show(); };
  const halt = () => { run++; mech.muted = false; mech.stop(); };
  all.oninput = () => { asked = false; halt(); go(Number(all.value)); };

  // ---------- Une ligne par articulation ----------
  const changed = () => { asked = false; halt(); found = null; chosen = true; report(); u = Math.min(u, count()); show(); };
  const draw = () => table.replaceChildren(...lines.map((x) => {
    const c = coord(x.name), v = s.pose.get(x.name) ?? 0, out = el('span', { className: 'unit', textContent: `${fmt(v)} ${c.unit}` });
    const slide = el('input', { type: 'range', min: c.lo, max: c.hi, step: 'any', value: v }); slide.dataset.name = c.name;
    slide.oninput = () => { asked = false; halt(); mech.drivers = new Map([[c.name, Number(slide.value)]]); out.textContent = `${fmt(Number(slide.value))} ${c.unit}`; mech.send(mech.drivers); };
    const goal = el('input', { type: 'number', step: 'any', value: digits(x.to), className: 'noenter', title: 'Valeur atteinte' });
    goal.oninput = () => { const q = Number(goal.value); if (goal.value !== '' && Number.isFinite(q)) { x.to = q; changed(); } };
    const n = Math.max(s.coords.length, ...lines.map((y) => y.k)), pick = choice(Object.fromEntries([['0', 'ne bouge pas'], ...Array.from({ length: n }, (_, k) => [String(k + 1), `étape ${k + 1}`])]), String(x.k), (k) => { x.k = Number(k); changed(); });
    pick.title = 'Étape où elle bouge';
    return el('div', { className: 'fold' }, el('div', { className: 'drow' }, el('label', { textContent: x.name, title: x.name }), el('div', { className: 'dctrl' }, slide, out)),
      el('div', { className: 'drow' }, el('label', { textContent: '' }), el('div', { className: 'dctrl' }, pick, goal, el('span', { className: 'unit', textContent: c.unit }))));
  }));

  // ---------- Tout replier, tout déplier ----------
  const play = (end) => new Promise((done) => {
    halt(); const me = run, from = u, t0 = performance.now(), span = Math.abs(end - from) * SPEED;
    const tick = (t) => {
      if (me !== run) return;
      const k = span ? Math.min(1, Math.max(0, t - t0) / span) : 1; go(from + (end - from) * k);
      mech.anim = k < 1 ? requestAnimationFrame(tick) : null; if (k === 1) done(me);
    };
    mech.anim = requestAnimationFrame(tick);
  });
  // En un clic : l'ordre s'il n'est pas choisi, le pliage, et le verdict de tout le trajet.
  const foldAll = async () => {
    asked = true;
    if (!chosen) { const me = run + 1, ok = await search(true); if (run !== me) return; chosen = true; u = 0; if (!ok) a.notify('Aucun ordre sans collision trouvé : pliage une charnière après l’autre.', true); }
    if (!count()) { asked = false; a.notify('Donnez une étape à au moins une articulation.', true); return; }
    if (found) { asked = false; play(count()); return; }
    if (u < 1e-6) { check({ end: count(), pace: SPEED / PER_STAGE }); return; } // le contrôle parcourt le pliage : on le regarde se faire
    const me = await play(count()); if (me === run) check({ hidden: true });
  };
  const button = (id, textContent, title, onclick, className = '') => Object.assign(el('button', { id, textContent, title, className }), { onclick });

  const order = button('fold-order', 'Trouver un ordre sans collision', 'Essaie les charnières l’une après l’autre et réunit celles qui peuvent plier ensemble', async () => { if (await search()) { u = 0; check(); } });

  // ---------- Contrôle de tout le trajet ----------
  // D'abord à pas réguliers, puis plus finement autour de chaque rencontre.
  // end : avancement montré à la fin ; pace : durée minimale d'une position ; hidden : la vue ne bouge pas.
  const check = async ({ end = u, pace = 0, hidden = false } = {}) => {
    halt(); const me = run, n = count(), step = 1 / PER_STAGE, todo = Array.from({ length: n * PER_STAGE + 1 }, (_, k) => k * step), t0 = performance.now(); let m = null, fine = false; found = null;
    for (let k = 0; k < todo.length; k++) {
      mech.muted = hidden || fine;
      m = await mech.ask2(++asks, () => post(message(todo[k], { id: asks, search: Math.max(tolerance.gap, 0.05), step, first: k === 0 })));
      if (me !== run) return;
      if (!m.ok) { asked = false; mech.muted = false; list.replaceChildren(el('li', { className: 'bad', textContent: `${place(todo[k])} : ${m.error}` })); return; }
      if (!mech.muted) { u = todo[k]; show(); const wait = t0 + (k + 1) * pace - performance.now(); if (wait > 0) { await new Promise((ok) => setTimeout(ok, wait)); if (me !== run) return; } }
      if (k === todo.length - 1 && !fine) { fine = true; todo.push(...m.around.filter((x) => x > 0 && x < n)); }
      list.replaceChildren(el('li', { textContent: `Contrôle… ${Math.round((100 * k) / todo.length)} %` }));
    }
    asked = false; mech.muted = false; found = m.passes; go(end); report();
  };
  // Ordre sans collision, cherché par le worker ; les lignes prennent les étapes trouvées → vrai s'il y en a un.
  const search = (auto = false) => new Promise((done) => {
    halt(); const me = run, goals = new Map(lines.filter((x) => x.k).map((x) => [x.name, x.to])); found = null;
    if (!goals.size) { a.notify('Donnez une étape à au moins une articulation.', true); done(false); return; }
    list.replaceChildren(el('li', { textContent: 'Recherche d’un ordre sans collision…' })); order.disabled = true;
    const id = ++asks; // un ordre demandé par le dialogue d'avant une évaluation peut arriver ici
    mech.onOrder = (m) => {
      if (m.id !== id) return;
      mech.onOrder = null; order.disabled = false; if (me !== run) { report(); done(false); return; }
      if (auto) for (const x of lines) if (!m.free.includes(x.name)) { x.k = 0; goals.delete(x.name); } // elle suit les autres
      if (!m.stages) { if (auto) draw(); list.replaceChildren(el('li', { className: 'bad', textContent: 'Aucun ordre trouvé : pliées l’une après l’autre, des pièces se touchent toujours. « Contrôler » montre lesquelles.' })); done(false); return; }
      const rest = lines.filter((x) => !x.k && !goals.has(x.name)); lines.splice(0, lines.length, ...m.stages.flatMap((l, k) => l.map(([name, to]) => ({ name, k: k + 1, to }))), ...rest);
      chosen = true; draw(); done(true);
    };
    post({ kind: 'order', id, auto, goals: [...goals], grip: tolerance.grip + 0.005, search: Math.max(tolerance.gap, 0.05) });
  });
  // Articulations qui font bouger une pièce par rapport à l'autre : celles du chemin qui les relie.
  const between = (a, b) => {
    const from = mech.index(a), to = mech.index(b), links = mech.state.links.filter((l) => !l.loop), prev = new Map([[from, null]]), todo = [from], out = new Set();
    for (const i of todo) for (const l of links) for (const [x, y] of [[l.a, l.b], [l.b, l.a]]) if (x === i && !prev.has(y)) { prev.set(y, [x, l.name]); todo.push(y); }
    for (let e = prev.get(to); e; e = prev.get(e[0])) out.add(e[1]); return (n) => [...out].some((l) => n === l || n.startsWith(`${l}.`));
  };
  // « étape 3, pli_couvercle 85° à 90° » : l'avancement, dit par les articulations qui bougent.
  const angles = (pair, x, y = x) => {
    const st = stages(), k = Math.max(0, Math.min(st.length - 1, Math.ceil(y - 1e-6) - 1)), prev = (n) => { for (let j = k - 1; j >= 0; j--) { const f = st[j].find((z) => z[0] === n); if (f) return f[1]; } return coord(n)?.init ?? 0; };
    const mine = between(...pair), [n, to] = st[k].find((z) => mine(z[0])) ?? st[k][0], q = (z) => prev(n) + (to - prev(n)) * Math.max(0, Math.min(1, z - k)), c = coord(n);
    if (y < 1e-6) return 'à plat';
    return `étape ${k + 1}, ${n} ${x < y - 1e-6 ? (x < k - 1e-6 ? 'jusqu’à ' : `de ${fmt(q(x))} à `) : 'à '}${fmt(q(y))} ${c.unit}`;
  };
  const kind = (t, v) => (v > 0 ? (t > tolerance.grip + 0.005 ? 'bad' : 'warn') : 'good');
  function report() {
    if (!found) { list.replaceChildren(); return; }
    const over = found.filter((p) => p.volume > 0).sort((x, y) => y.thickness - x.thickness), tight = found.filter((p) => !(p.volume > 0) && p.gap < tolerance.gap - 0.005).sort((x, y) => x.gap - y.gap);
    const bad = over.filter((p) => kind(p.thickness, p.volume) === 'bad').length;
    const li = (p, cls, text) => { const b = el('button', { className: 'link', textContent: text, title: 'Voir cette position' }); b.onclick = () => { halt(); go(p.worst); }; return el('li', { className: cls }, b); };
    // À la fermeture : la paire ne se rapproche qu'au dernier dixième d'une étape, puis reste ainsi, pièce
    // repliée comprise (taquet dans son logement). Le reste frotte ou serre pendant le trajet.
    const closing = (p) => p.first > 0 && p.first >= Math.ceil(p.first - 1e-6) - 0.1 && p.last >= count() - 1e-6;
    const most = (l) => { const p = l[0], how = p.volume > 0 ? `${digits(p.thickness.toFixed(2))} mm de serrage` : `${digits(p.gap.toFixed(2))} mm de jeu`; return `${l.length > 1 ? `à ${l.length} endroits, surtout ` : ''}entre ${p.a} et ${p.b} (${how})`; };
    const all = [...over, ...tight], end = all.filter(closing), route = all.filter((p) => !closing(p));
    const says = bad ? `Ne se replie pas librement : ${bad} collision${bad > 1 ? 's' : ''} en route, la pire entre ${over[0].a} et ${over[0].b} (${digits(over[0].thickness.toFixed(2))} mm).`
      : `Se replie sans collision${route.length ? '' : ' ni frottement'}.${route.length ? ` En route, ça ${route[0].volume > 0 ? 'serre' : 'risque de frotter'} ${most(route)}.` : ''}${end.length ? ` À la fermeture, ajustement serré ${most(end)}.` : ''}`;
    list.replaceChildren(el('li', { className: bad ? 'bad' : 'good', id: 'fold-verdict', textContent: says }),
      ...over.map((p) => li(p, kind(p.thickness, p.volume), `${kind(p.thickness, p.volume) === 'bad' ? 'Collision' : 'Serré'} : ${p.a} et ${p.b}, ${digits(p.thickness.toFixed(2))} mm d’épaisseur (${digits(p.volume.toFixed(2))} mm³), ${angles([p.a, p.b], p.first, p.last)}`)),
      ...tight.map((p) => li(p, closing(p) ? '' : 'warn', `${closing(p) ? 'À la fermeture' : 'Jeu faible'} : ${p.a} et ${p.b}, ${digits(p.gap.toFixed(2))} mm${closing(p) ? ' de jeu' : ''}, ${angles([p.a, p.b], p.worst)}`)),
      ...(tight.length ? [] : [el('li', { className: 'good', textContent: `Ailleurs, au moins ${digits(tolerance.gap)} mm de jeu.` })]));
  }
  // Pose affichée : recouvrements du moment, en rouge (collision) ou en orangé (serré).
  const live = () => {
    const o = mech.state.overlaps; if (!o) return; const color = new Map();
    for (const [x, y, v, t] of o) { if (mech.welded(x, y)) continue; const c = kind(t, v) === 'bad' ? RED : AMBER; for (const n of [x, y]) if (color.get(n) !== RED) color.set(n, c); }
    mech.state.meshes.forEach((m, i) => { const c = color.get(mech.state.parts[i].name); if (c) m.material.emissive?.setHex(c); });
    const seen = o.filter(([x, y]) => !mech.welded(x, y)).map(([x, y, v, t]) => `${kind(t, v) === 'bad' ? 'collision' : 'serré'} ${x} et ${y} (${digits(t.toFixed(2))} mm)`);
    now.textContent = seen.length ? `À cette position : ${seen.join(', ')}.` : 'À cette position : aucune pièce n’en touche une autre.'; mech.ctx.viewport.wake();
  };
  const limit = (key, id) => { const i = num(tolerance[key], (v) => { if (v >= 0) { tolerance[key] = v; report(); mech.paint(); live(); } }, { min: 0, step: 0.05 }); i.id = id; return i; };

  d.open('REPLIER', [
    row('Avancement', all, at),
    el('div', { className: 'drow' }, button('fold-open', '◀ Déplier', 'Tout remettre à plat', () => { asked = false; play(0); }), button('fold-close', 'Replier ▶', 'Cherche un ordre sans collision si aucune étape n’est choisie, replie, et dit si tout se ferme', foldAll, 'primary'),
      button('fold-check', 'Contrôler', 'Tout le pliage : collisions, serrages et jeux, en dix-huit positions par étape, et plus finement autour des contacts', () => check())),
    el('div', { className: 'drow', id: 'fold-limits' }, el('label', { textContent: 'Serrage ≤', title: 'Recouvrement accepté : en dessous, la pièce serre ; au-dessus, c’est une collision', htmlFor: 'fold-grip' }), limit('grip', 'fold-grip'), el('label', { textContent: 'Jeu ≥', title: 'Jeu minimal : les pièces plus proches sont signalées', htmlFor: 'fold-gap' }), limit('gap', 'fold-gap'), el('span', { className: 'unit', textContent: 'mm' })),
    el('div', { className: 'drow' }, order), now, list, table,
    el('div', { className: 'hint', textContent: '« Replier » trouve l’ordre tout seul. On peut aussi tirer une pièce à la souris : seule sa charnière plie. OK garde les étapes dans le code.' }),
  ], { key: 'fold', ok: () => {
    const next = setStages(a.code(), stages()); if (next == null) { a.notify('Pas d’assemblage dans le code.', true); return false; }
    if (next.length) a.write(applyChanges(a.code(), next));
  } });
  // Après open : il ferme le dialogue précédent, qui retire ses abonnements.
  mech.onMove = live; mech.onFail = (t) => { now.textContent = `Position impossible : ${t}.`; };
  // Évaluation reçue dialogue ouvert. Liaisons ou étapes changées : autres curseurs, autres étapes (asked : cliqué entre-temps).
  const was = JSON.stringify(s.stages);
  mech.onStale = (same) => {
    const redo = asked; halt(); found = null; report(); order.disabled = false;
    if (!same || JSON.stringify(s.stages) !== was) setTimeout(() => { if (d.key === 'fold') foldDialog(a, post, redo || asked); }); else if (redo) foldAll();
  };
  const vp = d.ctx.viewport; vp.setInset(d.box.offsetWidth + 24);
  d.ctx.onCloseExtra = () => { halt(); mech.onMove = mech.onFail = mech.onStale = mech.onOrder = null; vp.setInset(0); mech.paint(); };
  // Avancement de départ : replié si la pose affichée l'est déjà.
  const st = stages(), last = new Map(st.flat()); if (st.length && [...last].every(([n, q]) => Math.abs((s.pose.get(n) ?? 0) - q) < 0.01)) u = st.length;
  draw(); show(); mech.send(new Map(), true); if (again) foldAll();
}
