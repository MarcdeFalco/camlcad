// Contrôles d'un mécanisme : interférences à la pose courante (Black Book ch. 8) ou sur toute la
// course d'une articulation, et jeux entre pièces (impression 3D : 0,2 à 0,4 mm pour tourner).
import { el, fmt } from './timeline.js';
import { choice, row, num } from './dialogs.js';

const PAIR = /^(.+) \/ (.+) : ([\d.]+) mm³$/;
const STEPS = 36;

export function interPanel(mech, d) {
  const s = mech.state; if (!s) return;
  mech.showInter = true;
  const P = { joint: s.coords[0]?.name }; let run = 0;
  const out = el('ul', { id: 'course-list', className: 'inter-list' }), go = el('button', { textContent: 'Toute la course', id: 'inter-course', title: 'Contrôle l’articulation d’une butée à l’autre' });
  const button = (t, act) => { const b = el('button', { className: 'link', textContent: t }); b.onclick = act; return el('li', {}, b); };
  go.onclick = async () => {
    const me = ++run, c = s.coords.find((x) => x.name === P.joint), from = new Map(s.pose), found = new Map(); mech.stop(); let stuck = 0;
    for (let k = 0; k <= STEPS; k++) {
      const q = c.lo + ((c.hi - c.lo) * k) / STEPS, m = await mech.ask(new Map([[c.name, q]]));
      if (me !== run || mech.state !== s) return;
      out.replaceChildren(el('li', { textContent: `Contrôle… ${Math.round((100 * k) / STEPS)} %` }));
      if (!m.ok) { stuck++; continue; }
      for (const t of m.interferences ?? []) { const [, a, b, v] = PAIR.exec(t) ?? []; if (!a) continue; const key = `${a} et ${b}`, r = found.get(key) ?? { lo: q, hi: q, v: 0, at: q }; r.hi = q; if (Number(v) > r.v) { r.v = Number(v); r.at = q; } found.set(key, r); }
    }
    mech.drivers = new Map([[c.name, from.get(c.name)]]); await mech.ask(mech.drivers); if (me !== run) return;
    out.replaceChildren(...(found.size ? [...found].map(([key, r]) => button(`${key} : de ${fmt(r.lo)} à ${fmt(r.hi)} ${c.unit}, au pire ${fmt(r.v)} mm³ à ${fmt(r.at)} ${c.unit}`, () => { mech.drivers = new Map([[c.name, r.at]]); mech.send(mech.drivers, true); })) : [el('li', { textContent: `Aucune interférence de ${fmt(c.lo)} à ${fmt(c.hi)} ${c.unit}.` })]),
      ...(stuck ? [el('li', { textContent: `${stuck} position${stuck > 1 ? 's' : ''} hors d’atteinte.` })] : []));
  };
  d.open('INTERFÉRENCES', [el('ul', { id: 'inter-list', className: 'inter-list' }), el('div', { className: 'hint', textContent: 'À la pose courante (Mouvement pour en changer).' }),
    ...(s.coords.length ? [row('Articulation', choice(Object.fromEntries(s.coords.map((c) => [c.name, c.name])), P.joint, (v) => { P.joint = v; })), el('div', { className: 'drow' }, go), out] : [])], { key: 'inter', okLabel: 'Fermer', cancel: false });
  d.ctx.onCloseExtra = () => { run++; mech.showInter = false; mech.paint(); };
  mech.paint();
}

// Jeux : distance entre pièces voisines à la pose courante. Moins de 0,2 mm, deux pièces mobiles
// imprimées risquent de coller ; les paires encastrées sont dites (à coller ou à ajuster).
export function gapsPanel(mech, d, request) {
  const s = mech.state; if (!s) return;
  const P = { min: 0.2 }, list = el('ul', { id: 'gap-list', className: 'inter-list' }); let last = null;
  const rigid = (a, b) => { // reliées par des encastrements seulement
    const g = new Set([mech.index(a)]), l = s.links.filter((x) => x.kind === 'fixed'); for (let n = -1; n !== g.size;) { n = g.size; for (const x of l) if (g.has(x.a) || g.has(x.b)) { g.add(x.a); g.add(x.b); } } return g.has(mech.index(b));
  };
  const show = () => { if (last) list.replaceChildren(...(last.length ? last.map(([a, b, g]) => { const r = rigid(a, b), bad = !r && g < P.min - 0.005; return el('li', { className: bad ? 'bad' : r ? '' : 'good', textContent: `${a} et ${b} : ${g < 0.005 ? 'contact' : `${fmt(Math.round(g * 100) / 100)} mm`}${r ? ' (encastrés)' : bad ? ' — trop serré pour bouger une fois imprimé' : ''}` }); }) : [el('li', { textContent: 'Aucune paire à moins de 1 mm.' })])); };
  mech.onGaps = (m) => { last = m.gaps.sort((x, y) => x[2] - y[2]); show(); };
  mech.onMove = () => { clearTimeout(mech.gapTimer); mech.gapTimer = setTimeout(() => request(1), 250); };
  d.open('JEUX ENTRE PIÈCES', [row('Jeu minimal', num(P.min, (v) => { P.min = v; show(); }, { min: 0, step: 0.05 }), el('span', { className: 'unit', textContent: 'mm' })), list,
    el('div', { className: 'hint', textContent: 'Impression FDM : 0,2 mm pour glisser, 0,3 à 0,4 mm pour tourner librement ; 0,1 mm pour emmancher.' })], { key: 'gaps', okLabel: 'Fermer', cancel: false });
  d.ctx.onCloseExtra = () => { mech.onGaps = mech.onMove = null; clearTimeout(mech.gapTimer); };
  request(1);
}
