// Exemples de la skill (skills/camlcad/examples) ouverts comme dans l'éditeur : chaque
// fichier, tel quel, et chaque modèle complet de sa documentation, est compilé par le toplevel du worker (ppx compris) puis évalué.
import Module from 'manifold-3d';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const [top, dir, police, ...docs] = process.argv.slice(2).map((f) => path.resolve(f));
// Sous Node, le toplevel lit les vrais fichiers : la police que l'éditeur fournit (web/site/fonts.js) est dans le dossier courant.
process.chdir(path.dirname(police));
const wasm = await Module(); wasm.setup(); globalThis.__manifold = wasm;
let resolve;
globalThis.postMessage = (m) => resolve(m);
const ask = (msg) => new Promise((r) => { resolve = r; if (msg) globalThis.onmessage({ data: { overrides: [], ...msg } }); });
const readyP = ask(null);
createRequire(import.meta.url)(path.resolve(top));
await readyP;
const read = (f) => fs.readFileSync(f, 'utf8');
// Les .pp.ml sont les sorties du ppx, déposées là par dune.
const exemples = fs.readdirSync(dir).filter((f) => /^\w+\.ml$/.test(f)).sort().map((f) => [path.basename(f, '.ml'), read(path.join(dir, f))]);
// Modèles complets écrits dans la documentation.
const complets = docs.flatMap((f) => [...read(f).matchAll(/^```ocaml\n([^]*?)^```/gm)].map((m) => m[1]).filter((c) => c.includes('let model')).map((c) => [path.basename(f), c]));
for (const [ex, code] of [...exemples, ...complets]) {
  const m = await ask({ kind: 'eval', id: 1, code });
  if (!m.ok) { console.log(`${ex} : erreur l.${m.error.line} ${m.error.message.trim().split('\n').at(-1)}`); continue; }
  const j = JSON.parse(m.journal);
  const params = j.params.map((p) => `${p.name}=${p.value}`).join(' ');
  if (m.mode === 'mech')
    console.log(`${ex} : mécanisme ; params ${params} ; pièces ${m.parts.map((p) => p.name).join(',')} ; coordonnées ${m.coords.map((c) => c.name).join(',')} ; interférences ${m.interferences.length}`);
  else
    console.log(`${ex} : ${m.triangles.length > 0} ; params ${params} ; features ${j.features.map((f) => `${f.name}@${f.loc.line}`).join(' ')}`);
}
