// Changer des nombres sans recompiler, ou ne recompiler que les étapes modifiées, ne donne jamais
// une pièce périmée : un worker reçoit une suite de modifications, un second worker, neuf, ne
// reçoit que le texte final, qu'il compile d'un bloc. Réponses comparées : journal, positions, erreurs,
// poses, mesures des maillages. Tirage déterministe.
import Module from 'manifold-3d';
import { createRequire } from 'node:module';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import fs from 'node:fs';
import path from 'node:path';

async function serve() {
  const wasm = await Module(); wasm.setup(); globalThis.__manifold = wasm;
  globalThis.postMessage = (m) => parentPort.postMessage(m);
  createRequire(import.meta.url)(workerData);
  parentPort.on('message', (code) => globalThis.onmessage({ data: { kind: 'eval', id: 1, overrides: [], code } }));
}

// Fil d'exécution séparé, comme dans le navigateur : rien n'est partagé entre deux workers.
async function worker(top) {
  const w = new Worker(new URL(import.meta.url), { workerData: fs.realpathSync(path.resolve(top)), stdout: true });
  w.on('error', (e) => { throw e; });
  const answer = () => new Promise((r) => w.once('message', r));
  await answer();
  const ask = (code) => { const m = answer(); w.postMessage(code); return m; };
  return { ask, stop: () => w.terminate() };
}

function generator(seed) { return (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); }; }
// Nombres hors commentaires, chaînes et identifiants, sans signe.
function numbers(code) {
  const blank = code.replace(/\(\*[\s\S]*?\*\)|"[^"]*"/g, (t) => ' '.repeat(t.length));
  return [...blank.matchAll(/(?<![\w.'])\d+(\.\d*)?(?![\w.'])/g)].map((m) => ({ at: m.index, text: m[0] }));
}
function edit(code, random) {
  const all = numbers(code), { at, text } = all[random(all.length)];
  const v = Number(text), to = text.includes('.') ? (v * (1 + (random(9) - 4) / 40)).toFixed(3) : String(v + random(2));
  return code.slice(0, at) + to + code.slice(at + text.length);
}
// Une réponse réduite à ce qui décrit la pièce : journal sans numéros de formes (ils dépendent de
// ce qui a été évalué avant), et pour chaque maillage ses mesures (l'ordre des triangles et le
// découpage d'une face plane dépendent de ce que le noyau a déjà calculé).
function measures({ vertices: v, triangles: t }) {
  const p = (i) => [v[3 * i], v[3 * i + 1], v[3 * i + 2]];
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], moment = [0, 0, 0];
  let volume = 0, area = 0;
  for (let k = 0; k < t.length; k += 3) {
    const [a, b, c] = [p(t[k]), p(t[k + 1]), p(t[k + 2])];
    const u = b.map((x, i) => x - a[i]), w = c.map((x, i) => x - a[i]);
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const s = Math.hypot(...n) / 2;
    volume += (a[0] * n[0] + a[1] * n[1] + a[2] * n[2]) / 6; area += s;
    for (let i = 0; i < 3; i++) { moment[i] += s * (a[i] + b[i] + c[i]) / 3; for (const q of [a, b, c]) { lo[i] = Math.min(lo[i], q[i]); hi[i] = Math.max(hi[i], q[i]); } }
  }
  return { volume, area, centre: moment.map((x) => x / area), lo, hi };
}
function reduce({ timings, journal, vertices, triangles, parts, ...m }) {
  const j = JSON.parse(journal);
  for (const f of j?.features ?? []) delete f.shape;
  return { ...m, journal: j, mesh: vertices?.length ? measures({ vertices, triangles }) : null,
    parts: parts?.map(({ vertices, triangles, ...p }) => ({ ...p, mesh: measures({ vertices, triangles }) })) };
}
// Première différence entre deux réponses (nombres à 1e-5 près en relatif), ou null.
function difference(a, b, at = '') {
  if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) <= 1e-5 * Math.max(1, Math.abs(a)) ? null : `${at} ${a} ${b}`;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return a === b ? null : `${at} ${a} ${b}`;
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { const d = difference(a[k] ?? null, b[k] ?? null, `${at}.${k}`); if (d) return d; }
  return null;
}

// Une définition de plus : le code n'est plus une suite d'étapes, il est compilé d'un bloc.
const whole = (code) => code + '\nlet _ = 0\n';
// Modifications de structure : étape insérée, forme redéfinie sous le même nom, étape renommée.
function restructure(code, random, kind) {
  const steps = [...code.matchAll(/^  let%(?:feat|param|sketch) (\w+)/gm)], feats = steps.slice(0, -1).filter((m) => m[0].includes('feat'));
  const insert = (at, text) => code.slice(0, at) + text + code.slice(at);
  if (kind === 'insérée' || !feats.length) return insert(steps[random(steps.length)].index, '  let%feat ajout = Shape.(cylinder ~r:2.5 ~h:3. ()) in\n');
  const f = feats[random(feats.length)], after = steps.filter((m) => m.index > f.index), name = f[1];
  if (kind === 'redéfinie') return insert(after[0].index, `  let ${name} = Shape.(translate (Geom.V3.v 0.5 0. 0.) ${name}) in\n`);
  return code.replace(new RegExp(`(?<![\\w.~'"])${name}(?![\\w'"])`, 'g'), `${name}_bis`);
}

async function check(top, name, original) {
  const live = await worker(top), random = generator(7);
  const first = await live.ask(original);
  let code = original, last = first, recompiled = 0, good = original;
  // Comparée au même code recompilé d'un bloc dans ce worker, puis dans un neuf. La
  // pose est gardée d'une évaluation à l'autre, voulu : un quatre-barres se monte de deux façons.
  // Elle ne se compare donc qu'au premier.
  const compare = async (code, m) => {
    const w = await worker(top);
    const [same, fresh] = (await Promise.all([live.ask(whole(code)), w.ask(whole(code))])).map(reduce);
    w.stop();
    const still = ({ matrices, pose, interferences, overlaps, ...r }) => r; // recouvrements : ceux de la pose
    return difference(reduce(m), same) ?? difference(still(reduce(m)), still(fresh));
  };
  const errors = [];
  for (let i = 0; i < 12; i++) {
    code = edit(good, random);
    const m = await live.ask(code);
    recompiled += m.timings.compiles - last.timings.compiles;
    if (m.ok) good = code; else errors.push([code, m]); // comparée, puis annulée
    last = m;
  }
  const end = await live.ask(good);
  const d = (await compare(good, end)) ?? (errors.length ? await compare(...errors[0]) : null);
  // Puis la structure, chaque modification partant du même modèle ; y revenir ne compile rien.
  const notes = [];
  for (const kind of ['insérée', 'redéfinie', 'renommée']) {
    const base = await live.ask(good), next = restructure(good, random, kind);
    const m = await live.ask(next), bad = m.ok ? await compare(next, m) : m.error.message;
    await live.ask(good);
    const back = await live.ask(next);
    notes.push(`${kind} ${m.timings.steps - base.timings.steps} (${back.timings.steps - m.timings.steps} au retour) ${bad ? `DIFFÉRENT :${bad}` : 'identique'}`);
  }
  live.stop();
  return `${name} : ${first.ok}, 12 nombres changés dont ${errors.length} refusés, ${recompiled} recompilations, ${d ? `DIFFÉRENT d'une évaluation neuve :${d}` : 'comme une évaluation neuve'} ; étapes compilées sur ${first.timings.steps} : ${notes.join(', ')}`;
}

async function main() {
  const [top, dir, half] = process.argv.slice(2); // half : 0 ou 1, un exemple sur deux
  const files = fs.readdirSync(dir).filter((f) => /^[a-z_0-9]+\.ml$/.test(f)).sort()
    .map((f) => [f, fs.readFileSync(path.join(dir, f), 'utf8')]).filter(([, code]) => /^let model/m.test(code))
    .filter((_, i) => i % 2 === Number(half));
  const lines = [];
  const next = async () => { while (files.length) { const f = files.shift(); lines.push(await check(top, ...f)); } };
  await Promise.all([next(), next()]); // deux à la fois
  console.log(lines.sort().join('\n'));
}

await (isMainThread ? main() : serve());
