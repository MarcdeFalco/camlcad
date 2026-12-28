// Ce qui aide à reconnaître une étape dans l'historique : ses cotes principales (« 60 × 25 × 4 »,
// « Ø5 × 4 », « R 2 »), lues dans le code et évaluées avec les paramètres du moment. Dans le doute
// (cote qu'on ne sait pas évaluer, plusieurs formes réunies), rien : une cote fausse serait pire.
import { bindings, lineOf } from './part_defs.js';
import { namedValues, ocamlValue } from './ocaml_value.js';

const ATOM = String.raw`(\((?:[^()]|\([^()]*\))*\)|-?[\w.']+)`;
const short = (v) => Number(v.toPrecision(4)).toString().replace('-', '−');

// Liaison (let%feat, let%sketch) d'une étape dans le code : celle de ce nom, à cette ligne si le nom revient.
export function bindingOf(code, name, line) {
  const all = bindings(code).filter((b) => b.id === name && b.ext && b.ext !== 'param');
  return all.length < 2 ? all[0] ?? null : all.find((b) => lineOf(code, b.start) === line) ?? all.at(-1);
}

let memo = {}; // une évaluation : même code, mêmes paramètres
function context(code, params) {
  const key = params.map((p) => p.value).join();
  if (memo.code !== code || memo.key !== key) {
    const m = bindings(code).filter((b) => b.id === 'model').at(-1); // ses valeurs ne se lisent qu'à l'intérieur de « model »
    memo = { code, key, top: namedValues(code, m?.to ?? code.length, params), text: new Map() };
  }
  return memo;
}

// Cotes d'une étape f du journal ; '' si on ne sait pas.
export function detailOf(code, f, params) {
  if (!f.loc) return '';
  const c = context(code, params), key = `${f.name}:${f.loc.line}`;
  if (!c.text.has(key)) c.text.set(key, read(code, f, c.top));
  return c.text.get(key);
}
function read(code, f, top) {
  const b = bindingOf(code, f.name, f.loc.line); if (!b) return '';
  const all = bindings(code);
  if (all.some((y) => y.fn && y.from <= b.start && b.start < y.to)) return ''; // dans une fonction : ses arguments changent à chaque appel
  const known = [...top], text = code.slice(b.from, b.to);
  let mine = null; // première cote nommée par l'étape elle-même (« let rayon = 2. in »)
  for (const y of all) if (y !== b && !y.fn && y.start >= b.from && y.to <= b.to) { const v = ocamlValue(code.slice(y.from, y.to), known); if (v) { known.push({ name: y.id, value: v.v, integer: v.int }); mine ??= { name: y.id, v: v.v }; } }
  const num = (s) => { const v = s == null ? null : ocamlValue(s, known)?.v; return Number.isFinite(v) ? v : null; };
  const arg = (l) => { const m = new RegExp(String.raw`~${l}(?::\s*${ATOM}|(?![\w':]))`).exec(text); return m ? num(m[1] ?? l) : null; };
  const once = (w) => (text.match(new RegExp(String.raw`(?<![\w'])${w}(?![\w'])`, 'g')) ?? []).length === 1;
  const step = /^([a-z]+)\d+$/.exec(f.name)?.[1], dia = (r) => (r == null ? null : `Ø${short(2 * r)}`), far = (h) => h == null || Math.abs(h) >= 999;
  const mm = (v) => (v == null ? '' : `${short(v)} mm`);
  if (/\bscale\b/.test(text)) return '';
  if (step === 'conge') { const r = mine?.name === 'rayon' ? mine.v : arg('r'); return r == null ? '' : `R ${short(r)}`; }
  if (step === 'chanfrein') return mm(mine?.name === 'distance' ? mine.v : arg('d'));
  if (step === 'percage') return dia(arg('r')) ?? '';
  if (/Thread\./.test(text)) { const d = arg('d'), p = arg('pitch'); return [d && `Ø${short(d)}`, p && `pas ${short(p)}`].filter(Boolean).join(' · '); }
  if (/Gear\./.test(text)) { const n = arg('teeth'); return n ? `${short(n)} dents` : ''; }
  if (/Text\.|Font\./.test(text)) { const m = /"((?:[^"\\]|\\.)*)"\)*(?:\s|$)/.exec(text.replace(/of_file "[^"]*"/, '')); return m ? `« ${m[1]} »` : ''; }
  if (f.op === 'cavity') { const t = arg('t'); return t == null ? '' : `paroi ${short(t)}`; }
  if (f.op === 'cube' && once('cube')) {
    const m = new RegExp(String.raw`\bcube\s+(?:~center:\w+\s+)?\((?:Geom\.)?V3\.v\s+${ATOM}\s+${ATOM}\s+${ATOM}\s*\)`).exec(text), v = m?.slice(1).map(num);
    return v?.every((x) => x != null) ? v.map(short).join(' × ') : '';
  }
  if (f.op === 'cylinder' && once('cylinder')) { const d = dia(arg('r')), h = arg('h'); return !d ? '' : far(h) ? d : `${d} × ${short(h)}`; }
  if (f.op === 'sphere' && once('sphere')) return dia(arg('r')) ?? '';
  if (f.op === 'extrude' && once('extrude')) { const h = known.findLast((k) => k.name === 'h' && !top.includes(k))?.value ?? arg('h'); return far(h) ? '' : mm(h); }
  if (f.op === 'revolve' && once('revolve')) { const m = new RegExp(String.raw`revolve\s+~deg:\s*${ATOM}`).exec(text), d = m ? num(m[1]) : 360; return d == null ? '' : `${short(d)}°`; }
  return '';
}

// Ce qu'une esquisse du journal contient.
export function sketchDetail(s) {
  if (!s) return '';
  const n = (k, one) => (k ? [`${k} ${one}${k > 1 ? 's' : ''}`] : []);
  return [...n(s.lines.length, 'ligne'), ...n(s.arcs.length, 'arc'), ...n(s.circles.length + (s.ellipses?.length ?? 0), 'cercle')].slice(0, 2).join(' · ');
}
