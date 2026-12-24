import { frameFromNumbers } from './planes.js';
import { evalExpr } from './expr.js';
import { fromSolver, solverCons } from './sketch_angle.js'; import { fromJournal } from './sketch_source.js';

// Relecture d'une esquisse écrite par l'éditeur (format de Cad.Sketch_desc.to_code) pour la
// rouvrir à la souris (« Modifier l'esquisse », Black Book ch. 2). Le code reste la source : si le
// texte n'est pas exactement celui que l'éditeur écrirait, l'esquisse se rouvre telle qu'elle s'est
// évaluée (prepareSource), et seules les retouches sont reportées dans le texte (sketch_source.js).

const num = (s) => Number(s.replace(/[()]/g, ''));
const idx = (s) => Number(s.slice(1));

// Corps d'un « let%sketch name = … in » : { name, from, to, text } (positions dans le code).
export function findSketch(code, name) {
  const re = new RegExp(`^  let%sketch ${name} =\\n`, 'm'), m = re.exec(code);
  if (!m) return null;
  const from = m.index + m[0].length, end = /^  in$/m;
  end.lastIndex = 0;
  const rest = code.slice(from), e = /^  in$/m.exec(rest);
  if (!e) return null;
  return { name, from, to: from + e.index, text: rest.slice(0, e.index), header: m.index };
}

// Courbes lisses qui ne bordent aucun contour : la région n'en dit rien, un commentaire les garde
// avant elle, « (* courbes ouvertes : p0 p1 p2 ; p5 p6 *) », et la relecture les rend.
const OPEN = /^ *\(\* courbes ouvertes : (.*) \*\)\n/m;
export function withOpenCurves(code, curves) {
  if (!code || !curves.length) return code;
  const at = code.lastIndexOf('\n', code.trimEnd().length - 1) + 1, pad = /^ */.exec(code.slice(at))[0]; // la région est la dernière ligne
  return `${code.slice(0, at)}${pad}(* courbes ouvertes : ${curves.map((s) => s.map((i) => `p${i}`).join(' ')).join(' ; ')} *)\n${code.slice(at)}`;
}

// Texte → structures de l'éditeur (pts, lines, circles, arcs, cons, loops) ; null si illisible.
export function parseSketch(text, params = []) {
  const pts = [], lines = [], circles = [], arcs = [], ellipses = [], cons = [], loops = [];
  for (const m of text.matchAll(/\b(p\d+) = Sketch\.point( ~fixed:true)? (\(?-?[\d.]+\)?) (\(?-?[\d.]+\)?)/g)) pts[idx(m[1])] = { x: num(m[3]), y: num(m[4]), fixed: !!m[2] };
  for (const m of text.matchAll(/\b(l\d+) = Sketch\.line (p\d+) (p\d+)/g)) lines[idx(m[1])] = [idx(m[2]), idx(m[3])];
  for (const m of text.matchAll(/\b(c\d+) = Sketch\.circle (p\d+) (\(?-?[\d.]+\)?)/g)) circles[idx(m[1])] = { c: idx(m[2]), r: num(m[3]) };
  for (const m of text.matchAll(/\b(e\d+) = Sketch\.ellipse (p\d+) (p\d+) (\(?-?[\d.]+\)?)/g)) ellipses[idx(m[1])] = { c: idx(m[2]), a: idx(m[3]), ry: num(m[4]) };
  for (const m of text.matchAll(/\b(a\d+) = Sketch\.arc (p\d+) (p\d+) (p\d+)/g)) arcs[idx(m[1])] = { c: idx(m[2]), a: idx(m[3]), b: idx(m[4]) };
  for (const m of text.matchAll(/\b(a\d+) = Sketch\.oval_arc (e\d+) (p\d+) (p\d+)/g)) arcs[idx(m[1])] = { c: ellipses[idx(m[2])]?.c, a: idx(m[3]), b: idx(m[4]), e: idx(m[2]) };
  // Contraintes : une liste « Sketch.[ … ] », ou plusieurs (paquets de 30, voir Sketch_desc.to_code).
  for (const cl of text.matchAll(/Sketch\.\[([\s\S]*?)\]/g)) for (const item of cl[1].split(';').map((s) => s.trim()).filter(Boolean)) {
    const w = item.split(/\s+/), kind = w[0], refs = [];
    let k = 1; while (k < w.length && /^[plcae]\d+$/.test(w[k])) refs.push(idx(w[k++]));
    const rest = w.slice(k).join(' ');
    if (!rest) cons.push({ kind, refs });
    else if (/^\(?-?[\d.]+\)?$/.test(rest)) cons.push({ kind, refs, value: num(rest) });
    else { const expr = rest.replace(/^\((.*)\)$/, '$1'), v = evalExpr(expr, params); cons.push({ kind, refs, value: kind === 'radius' ? v : v, expr }); }
  }
  for (let i = 0; i < cons.length; i++) cons[i] = fromSolver(cons[i], lines); // angle dessiné (sketch_angle.js)
  // Sommet de la face d'appui (« Face.corner_x … ») : valeur reprise de la position écrite.
  for (const c of cons) if (c.expr?.startsWith('Face.') && !Number.isFinite(c.value) && pts[c.refs[0]] && pts[c.refs[1]]) c.value = c.kind === 'hdistance' ? pts[c.refs[1]].x - pts[c.refs[0]].x : pts[c.refs[1]].y - pts[c.refs[0]].y;
  const reg = /Sketch\.\((.*)\)\s*$/.exec(text.trim());
  if (!reg) return null;
  // Listes « loop [ … ] » et « path [ … ] » (une courbe y porte sa propre liste) : crochets appariés.
  const src = reg[1], re = /(loop|path) \[/g; let m;
  while ((m = re.exec(src))) {
    let depth = 1, i = re.lastIndex, start = i;
    for (; i < src.length && depth; i++) { if (src[i] === '[') depth++; if (src[i] === ']') depth--; }
    const body = src.slice(start, i - 1), items = [];
    let d = 0, cur = '';
    for (const ch of body) { if (ch === '[') d++; if (ch === ']') d--; if (ch === ';' && d === 0) { items.push(cur.trim()); cur = ''; } else cur += ch; }
    if (cur.trim()) items.push(cur.trim());
    if (!items.length) { re.lastIndex = i; continue; } // « loop [] » : une esquisse de lignes ouvertes, sans contour
    loops.push(m[1] === 'loop' ? items.map(idx) : items.map((it) => {
      const sp = /^spline \[(.*)\]$/.exec(it);
      if (sp) return { s: sp[1].split(';').map((x) => idx(x.trim())) };
      const [k, r] = it.split(/\s+/);
      return k === 'pt' ? idx(r) : k === 'along' ? { a: idx(r) } : { r: idx(r) };
    }));
    re.lastIndex = i;
  }
  const dense = (a) => a.length === [...a].filter(Boolean).length;
  if (![pts, lines, circles, arcs, ellipses].every(dense)) return null;
  const open = OPEN.exec(text)?.[1].split(';').map((s) => s.trim().split(/\s+/).map(idx)) ?? [];
  if (open.flat().some((i) => !pts[i])) return null;
  const splines = open.length ? { splines: [...loops.flatMap((l) => l.filter((it) => it.s).map((it) => [...it.s])), ...open] } : {};
  return { pts, lines, circles, arcs, ellipses, cons, loops, ...splines };
}

// Plan d'une esquisse : le repère placé par la feature qui l'utilise (« place X »), avec X
// défini par « let X = … in » (plan d'origine, plan décalé, ou repère littéral d'une face).
export function sketchPlane(code, name, planes) {
  // Profil d'un lissage : « (plan, esquisse) » ; sinon « place X » dans la même feature.
  const use = new RegExp(`\\(([a-z_][\\w']*), ${name}\\)`).exec(code) ?? new RegExp(`\\b${name}\\b[^\\n]*\\|> place ([a-z_][\\w']*)\\)`).exec(code) ?? new RegExp(`\\b${name}\\b(?:(?!let%)[\\s\\S]){0,400}?\\|> place ([a-z_][\\w']*)\\)`).exec(code);
  // Esquisse terminée que rien n'utilise encore : son plan est déclaré juste avant elle.
  const before = !use && new RegExp(`let ([a-z_][\\w']*) = [^\\n]* in\\n\\s*let%sketch ${name} =`).exec(code);
  if (!use && !before) return inlinePlane(code, name, planes);
  const pl = (use ?? before)[1];
  if (planes[pl]) return { frame: planes[pl].frame, code: pl };
  const def = new RegExp(`let ${pl} = (.*) in\\n`).exec(code);
  if (!def) return null;
  const e = def[1].trim();
  if (planes[e]) return { frame: planes[e].frame, code: before ? pl : e }; // alias d'un plan nommé (esquisse gardée sur un plan de construction)
  const base = /^Geom\.Plane\.(xy|xz|yz)$/.exec(e);
  if (base) return { frame: planes[base[1].toUpperCase()].frame, code: before ? pl : e }; // esquisse libre : son plan par son nom
  const fm = /^Geom\.Frame\.make ~origin:\(Geom\.V3\.v (\S+) (\S+) (\S+)\) ~x:\(Geom\.V3\.v (\S+) (\S+) (\S+)\) ~z:\(Geom\.V3\.v (\S+) (\S+) (\S+)\)$/.exec(e.replace(/\(\-/g, '(-').replace(/\((-?[\d.]+)\)/g, '$1'));
  if (fm) return { literal: fm.slice(1).map(num), code: e };
  return null;
}

// Plan écrit sur place : « … name |> place Geom.Plane.xz », « Shape.on plan2 (extrude … name) ».
function inlinePlane(code, name, planes) {
  const P = String.raw`(?:Shape\.)?(?:place|on)\s+(?:Geom\.)?(Plane\.(?:xy|xz|yz)|[a-z_][\w']*)(?![\w'.])`, gap = String.raw`(?:(?!let%|\bin\b)[\s\S]){0,400}?`;
  const m = new RegExp(`(?<![\\w'])${name}(?![\\w'])${gap}\\|>\\s*${P}`).exec(code) ?? new RegExp(`${P}\\s*\\(${gap}(?<![\\w'])${name}(?![\\w'])`).exec(code);
  const p = m && (planes[m[1]] ?? planes[/^Plane\.(\w\w)$/.exec(m[1])?.[1].toUpperCase()]);
  return p ? { frame: p.frame, code: planes[m[1]] ? m[1] : `Geom.${m[1]}` } : null;
}

// Tout ce qu'il faut pour rouvrir l'esquisse `name` écrite par l'éditeur : { data, frame, planeCode,
// text }, ou null (écrite ou retouchée à la main : prepareSource).
export function prepareEdit(code, name, planes, params = []) {
  const body = findSketch(code, name), data = body && parseSketch(body.text, params), pl = body && sketchPlane(code, name, planes);
  if (!data || !pl) return null;
  return { data, frame: pl.frame ?? frameFromNumbers(pl.literal), planeCode: pl.code, text: body.text, name };
}
// La même, d'après ce que l'évaluation a dessiné (journal), quelle que soit son écriture.
// args : texte des valeurs dans le code (worker, « sketch_source »). null : jamais évaluée.
export function prepareSource(code, name, planes, journal, args) {
  const s = journal?.sketches?.find((x) => x.name === name);
  if (!s) return null;
  const pl = sketchPlane(code, name, planes) ?? lyingPlane(code, name, planes);
  return { data: fromJournal(s, args), frame: pl.frame ?? frameFromNumbers(pl.literal), planeCode: pl.code, name };
}
// Esquisse posée sans plan : à plat (extrude), ou debout si elle ne sert qu'à une révolution.
function lyingPlane(code, name, planes) {
  const turned = new RegExp(`\\brevolve\\b[^\\n]*(?<![\\w'])${name}(?![\\w'])`).test(code), k = turned ? 'XZ' : 'XY';
  return { frame: planes[k].frame, code: `Geom.Plane.${k.toLowerCase()}` };
}
// Même esquisse au sens de la structure : les positions et rayons initiaux (valeurs de départ
// du solveur, qui bougent quand un paramètre change) ne comptent pas.
const shape = (c) => c.replace(OPEN, '').replace(/(Sketch\.point(?: ~fixed:true)?) \(?-?[\d.]+\)? \(?-?[\d.]+\)?/g, '$1 _ _')
  .replace(/(Sketch\.circle p\d+) \(?-?[\d.]+\)?/g, '$1 _').replace(/\s+/g, ' ').trim();
export const sameCode = (a, b) => shape(a) === shape(b);
// Esquisse utilisée par une feature (extrusion, révolution…) : le premier nom lié par let%sketch
// qui paraît dans sa définition.
export function sketchOf(code, feat) {
  const names = new Set([...code.matchAll(/let%sketch\s+([a-z_][\w']*)/g)].map((m) => m[1]));
  const m = new RegExp(`let%feat\\s+${feat}\\s*=((?:(?!let%|\\bDoc\\.return\\b)[\\s\\S])*)`).exec(code);
  return m?.[1].match(/(?<![\w'.~])[a-z_][\w']*/g)?.find((w) => names.has(w)) ?? null;
}
// Description pour le solveur (Cad.Sketch_desc) des structures de l'éditeur.
export function descOf(ed) {
  return {
    points: ed.pts.map((p) => [p.x, p.y, p.fixed]),
    lines: ed.lines, circles: ed.circles.map((c) => [c.c, c.r]), arcs: ed.arcs.map((a) => (a.e == null ? [a.c, a.a, a.b] : [a.c, a.a, a.b, a.e])), ellipses: (ed.ellipses ?? []).map((e) => [e.c, e.a, e.ry]),
    constraints: ed.cons.map(solverCons), // angle dessiné → angle des directions (sketch_angle.js)
    loops: ed.loops,
  };
}
// Étape qui prend l'esquisse [name] comme profil (extrusion, révolution, lissage, balayage) :
// son nom, ou null. Une telle esquisse ne doit pas perdre tous ses contours fermés.
export function profileUse(code, name) {
  const m = new RegExp(`\\b(extrude|revolve|loft|sweep)\\b[^\\n]*(?<![\\w'])${name}(?![\\w'])`).exec(code);
  if (!m) return null;
  const feats = [...code.slice(0, m.index).matchAll(/let%feat\s+([\w']+)/g)];
  return feats.at(-1)?.[1] ?? name;
}
