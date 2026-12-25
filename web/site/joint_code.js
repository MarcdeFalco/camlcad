// Liaisons du code : lues en champs, écrites, et modifiées sur place, où seul l'argument changé est
// récrit : les expressions (« ~limits:(0., tours *. 360.) »), l'ordre et les commentaires restent.
import { readArgs, unquote, skipBlank } from './code_args.js';

const KIND = /^(?:(?:Cad_mech\.)?Joint\.)?(fixed|revolute|prismatic|screw|cylindrical|pin_slot|planar|ball)\b/, applyIn = (t, changes) => changes.reverse().sort((a, b) => b.from - a.from).reduce((s, c) => s.slice(0, c.from) + c.insert + s.slice(c.to), t);
const flo = (x) => { const s = String(Number(Number(x).toFixed(4))); return /[.e]/.test(s) ? s : s + '.'; };
export const num = (x) => (Number(x) < 0 ? `(${flo(x)})` : flo(x));
const val = (x) => (typeof x === 'string' ? x : num(x)); // une valeur, ou son code gardé tel quel
const number = (s) => { const t = s.replace(/[()\s_]/g, ''); return /^-?\.?\d[\d.]*(e[-+]?\d+)?$/i.test(t) ? Number(t) : s.trim(); };
// Les deux moitiés d'un couple « (a, b) » : positions dans text, ou null.
function halves(text, a) {
  if (text[a.from] !== '(') return null;
  let d = 0, cut = -1; for (let i = a.from; i < a.to; i++) { if ('([{'.includes(text[i])) d++; else if (')]}'.includes(text[i])) d--; else if (text[i] === ',' && d === 1) { if (cut >= 0) return null; cut = i; } }
  if (cut < 0) return null;
  const trim = (x, y) => { while (/\s/.test(text[x])) x++; while (y > x && /\s/.test(text[y - 1])) y--; return { from: x, to: y }; };
  return [trim(a.from + 1, cut), trim(cut + 1, a.to - 1)];
}
// Une extrémité : « Part.(a @: "p") », « (a @: "p") », « (a, "p") ».
const END = /^(?:(?:Cad_mech\.)?Part\.)?\(\s*(?:Part\.)?([a-z_][\w']*)\s*(?:@:|,)\s*"([^"]+)"\s*\)$/, SEAT = /^\(\s*(?:(?:Cad_mech\.)?Part\.)?in_place\s+([a-z_][\w']*)\s+([\s\S]*\))\s*\)$/;

function read(text) {
  const m = KIND.exec(text); if (!m) return null;
  const { args } = readArgs(text, m[0].length), t = (a) => text.slice(a.from, a.to), ends = args.filter((a) => !a.label);
  return { kind: m[1], kindAt: m[0].length - m[1].length, head: m[0].length, args, ends, t, lab: (l) => args.find((a) => a.label === l) ?? null };
}
// Liaison écrite → { kind, name, limits, travel, tilt, init, pitch, a, pa, b, pb, here } ; null si autrement.
// Une valeur est un nombre, ou le texte de son expression. Pièces gardées en place : la seconde est
// « (Part.in_place b Part.(a @: "p")) », et here est vrai.
export function parseJoint(text) {
  const r = read(text); if (!r || r.ends.length !== 2) return null;
  const [x, y] = r.ends.map(r.t), a = END.exec(x), w = SEAT.exec(y), seat = w && END.exec(w[2]), here = !!(a && seat && seat[1] === a[1] && seat[2] === a[2]), b = here ? [null, w[1], null] : END.exec(y);
  if (!a || !b) return null;
  const one = (l) => { const g = r.lab(l); return g ? number(r.t(g)) : null; }, two = (l) => { const g = r.lab(l), h = g && halves(text, g); return !g ? null : h ? h.map((q) => number(r.t(q))) : r.t(g); };
  const nm = r.lab('name');
  if (nm && text[nm.from] !== '"') return null;
  return { kind: r.kind, name: nm ? unquote(r.t(nm)) : null, limits: two('limits'), travel: two('travel'), tilt: one('tilt'), init: one('init'), pitch: one('pitch'), a: a[1], pa: a[2], b: b[1], pb: b[2], here };
}

const FIELDS = ['name', 'pitch', 'limits', 'travel', 'tilt', 'init'];
const field = (j, l) => (j[l] == null ? null : l === 'name' ? JSON.stringify(j.name) : Array.isArray(j[l]) ? `(${j[l].map(val).join(', ')})` : val(j[l]));
// Une pièce nommée comme une fonction de Part (« port ») serait masquée sous « Part.( … ) » : le couple s'écrit alors tel quel.
const end = (id, port) => (['make', 'copy', 'down', 'port', 'in_place'].includes(id) ? `(${id}, ${JSON.stringify(port)})` : `Part.(${id} @: ${JSON.stringify(port)})`);
const endA = (j) => end(j.a, j.pa), endB = (j) => (j.here ? `(Part.in_place ${j.b} ${endA(j)})` : end(j.b, j.pb));
export const jointCode = (j) => `Joint.${j.kind}${FIELDS.map((l) => [l, field(j, l)]).filter(([, v]) => v != null).map(([l, v]) => ` ~${l}:${v}`).join('')} ${endA(j)} ${endB(j)}`;

// Texte de la liaison où [now] remplace ce qui a changé, et rien d'autre.
export function editJoint(text, now) {
  const r = read(text), old = parseJoint(text); if (!old) return jointCode(now);
  const out = [], same = (x, y) => (typeof x === 'number' && typeof y === 'number' ? Math.abs(x - y) < 1e-9 : x === y);
  if (now.kind !== old.kind) out.push({ from: r.kindAt, to: r.head, insert: now.kind });
  for (const l of FIELDS) {
    const g = r.lab(l), v = field(now, l);
    if (v == null) { if (g) out.push({ from: g.start, to: skipBlank(text, g.to), insert: '' }); continue; }
    if (!g) { const p = FIELDS.slice(0, FIELDS.indexOf(l)).reverse().map(r.lab).find((x) => x && !out.some((o) => o.from === x.start)), at = p ? p.to : r.head; out.push({ from: at, to: at, insert: ` ~${l}:${v}` }); continue; } // à sa place habituelle
    const h = Array.isArray(now[l]) && Array.isArray(old[l]) ? halves(text, g) : null;
    if (h) now[l].forEach((x, i) => { if (!same(x, old[l][i])) out.push({ from: h[i].from, to: h[i].to, insert: val(x) }); });
    else if (!same(now[l], old[l])) out.push({ from: g.from, to: g.to, insert: g.punned ? `${l}:${v}` : v });
  }
  if (now.a !== old.a || now.pa !== old.pa) out.push({ ...r.ends[0], insert: endA(now) });
  if (now.b !== old.b || now.here !== old.here || (now.here ? now.a !== old.a || now.pa !== old.pa : now.pb !== old.pb)) out.push({ ...r.ends[1], insert: endB(now) });
  return applyIn(text, out);
}
// Coordonnées d'une liaison : son nom suivi de ces suffixes (comme Cad_mech.Joint).
const SUFFIXES = { fixed: [], cylindrical: ['', '.z'], pin_slot: ['', '.x'], planar: ['', '.x', '.y'], ball: ['', '.x', '.y'] };
export const coordNames = (j) => (SUFFIXES[j.kind] ?? ['']).map((s) => j.name + s);
// Suivi des coordonnées quand la liaison [old] devient [now] (null : supprimée).
export const follow = (old, now) => (n) => { const k = coordNames(old).indexOf(n); if (k < 0) return n; const x = now && now.name + n.slice(old.name.length); return x != null && coordNames(now).includes(x) ? x : null; };
