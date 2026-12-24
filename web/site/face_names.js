// Références aux faces par leur nom (Cad.Face.on / upto : « Face.on extrusion1 "p3-p7" »).
// Le nom d'un flanc vient des points de l'esquisse ; quand on modifie l'esquisse et que ses
// points sont renumérotés (suppression, congé, encoche), les références du code sont réécrites.

const REF = /Face\.(on|at|upto|point_[xy]|outline|meet)\b|Edge\.(between|length)\b|Thread\.cut\b/;
export const FACE_REF = String.raw`Face\.(?:frame [a-z_][\w']* \d+|on [a-z_][\w']* "[^"]*")`; // repère de face dans le code

// Étape et numéro de la face désignée par « Face.frame f k » ou « Face.on f "nom" », ou null.
// « Face.on f "nom^autre" » (« ^-autre ») : up = { k, neg }, la face qui oriente l'axe y.
export function faceIndex(journal, text) {
  const m = /Face\.(?:frame\s+([a-z_][\w']*)\s+(\d+)|on\s+([a-z_][\w']*)\s+"([^"]*)")/.exec(text);
  const ft = m && journal?.features?.find((f) => f.name === (m[1] ?? m[3]));
  if (!ft?.faces) return null;
  const at = (k) => (ft.faces[k] ? { ft, k, arg: m[1] ? m[2] : `"${m[4]}"` } : null);
  if (m[1]) return at(Number(m[2]));
  const [name, up] = m[4].split('^'), r = at(indexOf(ft, name));
  if (!r || up == null) return r;
  const neg = up.startsWith('-'), k = indexOf(ft, neg ? up.slice(1) : up);
  return k >= 0 ? { ...r, up: { k, neg } } : null;
}
function indexOf(ft, name) {
  const names = ft.face_names ?? [], k = names.indexOf(name);
  if (k >= 0) return k;
  const ends = names.flatMap((n, i) => (n?.endsWith(`/${name}`) ? [i] : []));
  return ends.length === 1 ? ends[0] : -1;
}
// Coordonnée ('x', 'y') du sommet i de cette face, à écrire dans le code : par nom si la face en a un.
export function cornerCode({ ft, k, arg }, axis, i) {
  const n = ft.corner_names?.[k]?.[i], byName = arg.startsWith('"') && n != null && ft.corner_names[k].indexOf(n) === ft.corner_names[k].lastIndexOf(n);
  return byName ? `Face.point_${axis} ${ft.name} ${arg} "${n}"` : `Face.corner_${axis} ${ft.name} ${k} ${i}`;
}
// Désignation de la face k d'une étape du journal : [fonction pour un repère, fonction pour une
// hauteur, argument] ; null pour une facette d'arc (elle change avec le découpage de l'arc).
export function designation(ft, k) {
  const n = ft.face_names?.[k];
  return n === '' ? null : n ? { on: 'on', upto: 'upto', arg: `"${n}"` } : { on: 'frame', upto: 'distance', arg: String(k) };
}

// ---------- Suivi des côtés pendant la modification d'une esquisse ----------
const side = (a, b) => `p${Math.min(a, b)}-p${Math.max(a, b)}`;
// Au début : nom d'origine de chaque ligne et de chaque point.
export const startTrace = (ed) => ({ l: ed.lines.map(([a, b]) => side(a, b)), p: ed.pts.map((_, i) => i) });
// Suppression : M.l et M.p, ancien indice → nouveau (sketch_delete.js).
export function traceDelete(ed, M) {
  if (!ed.trace) return;
  const { li, ghost, c, a, e } = ed.trace;
  const move = (old, m) => { const out = []; for (const [i, j] of m) out[j] = old[i] ?? null; return out; };
  ed.trace = { l: move(ed.trace.l, M.l), p: move(ed.trace.p, M.p), ...(li ? { li: move(li, M.l), ghost: move(ghost, M.l), c: move(c, M.c), a: move(a, M.a), e: move(e, M.e), cut: true } : {}) }; // rangs d'une esquisse du code (sketch_source.js)
}
export const sameTopology = (trace) => !trace.cut; // rien n'a été supprimé
// Nom actuel du côté qui s'appelait n au début : celui de sa ligne, sinon de ses deux points.
function newName(n, trace, lines) {
  const l = trace.l.indexOf(n);
  if (l >= 0 && lines[l]) return side(...lines[l]);
  const [a, b] = n.split('-').map((p) => trace.p.indexOf(Number(p.slice(1))));
  return a >= 0 && b >= 0 ? side(a, b) : `${n} supprimé`; // erreur claire à l'évaluation, pas une autre face
}

const definition = (code, name) => new RegExp(`let%(?:feat|sketch) ${name} =([\\s\\S]*?)\\n  in\\n|let%(?:feat|sketch) ${name} =([^\\n]*) in`).exec(code)?.slice(1).find(Boolean) ?? '';
// L'étape f, au bout du chemin (« g/ », « d/ »), est-elle dessinée par l'esquisse ?
function drawnBy(code, f, path, sketch, seen = new Set()) {
  if (seen.has(f)) return false;
  seen.add(f);
  const def = definition(code, f), words = new Set(def.match(/[a-z_][\w']*/g) ?? []);
  if (path.length) {
    const m = /Shape\.\(\s*([a-z_][\w']*) [-+*] ([a-z_][\w']*)\s*\)/.exec(def);
    return !!m && drawnBy(code, path[0] === 'g' ? m[1] : m[2], path.slice(1), sketch, seen);
  }
  if (words.has(sketch)) return true;
  const from = [...words].filter((w) => new RegExp(`let%feat ${w} =`).test(code));
  return from.length === 1 && drawnBy(code, from[0], path, sketch, seen); // copie, symétrie, coque
}
// Code où les références aux côtés de l'esquisse suivent leur nouvelle numérotation.
export function renameSides(code, sketch, trace, lines) {
  if (!trace || !REF.test(code)) return code;
  const dirs = (path) => path.split('/').filter((x) => /^[gd]$/.test(x)); // « decale: » (Profile.offset) : même esquisse
  const face = (f, path, n) => `${path}${/^p\d+-p\d+$/.test(n) && drawnBy(code, f, dirs(path), sketch) ? newName(n, trace, lines) : n}`;
  // « g/p1-p2^-haut » : la face et celle qui l'oriente.
  const oriented = (f, full) => full.split('^').map((n) => { const [, s, path, last] = /^(-?)((?:[gd]\/)*(?:decale:)*)(.*)$/.exec(n); return s + face(f, path, last); }).join('^');
  const point = (c) => c.replace(/^p(\d+)(?=\/|$)/, (all, i) => { const j = trace.p.indexOf(Number(i)); return j >= 0 ? `p${j}` : `${all} supprimé`; });
  return code
    // Arête de deux faces : « Edge.between extrusion1 "haut" "p3-p7" ».
    .replace(/(Edge\.(?:between(?: ~concave:true)?|length)\s+([a-z_][\w']*)\s+)"((?:[gd]\/)*(?:decale:)*)([^"/:]*)"\s+"((?:[gd]\/)*(?:decale:)*)([^"/:]*)"/g, (_, head, f, p1, n1, p2, n2) => `${head}"${face(f, p1, n1)}" "${face(f, p2, n2)}"`)
    // Face ronde à fileter, coin d'une coupe : « Thread.cut tour1 "p3-p7" », « Face.meet plan1 extrusion1 "haut" "p3-p7" ».
    .replace(/(Thread\.(?:cut|sleeve)\b[^"\n]*?\b([a-z_][\w']*)\s+)"((?:[gd]\/)*)(p\d+-p\d+)"/g, (_, head, f, path, n) => `${head}"${face(f, path, n)}"`)
    .replace(/(Face\.meet\s+(?:[a-z_][\w']*|\([^)]*\))\s+([a-z_][\w']*)\s+)"((?:[gd]\/)*(?:decale:)*)([^"/:]*)"\s+"((?:[gd]\/)*(?:decale:)*)([^"/:]*)"/g, (_, head, f, p1, n1, p2, n2) => `${head}"${face(f, p1, n1)}" "${face(f, p2, n2)}"`)
    .replace(/(Face\.(?:on|at|upto\s+\S+)\s+([a-z_][\w']*)\s+)"([^"]*)"/g, (_, head, f, n) => `${head}"${oriented(f, n)}"`)
    .replace(/(Face\.(?:point_[xy]|outline)\s+([a-z_][\w']*)\s+)"([^"]*)"\s+"([^"]*)"/g, (_, head, f, n, c) =>
      `${head}"${oriented(f, n)}" "${drawnBy(code, f, dirs(/^(?:[gd]\/)*/.exec(n)[0]), sketch) ? point(c) : c}"`);
}
