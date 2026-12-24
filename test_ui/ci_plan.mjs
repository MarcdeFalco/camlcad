// CI : répartit les scénarios entre N jobs, équilibrés par durée, et décide s'il faut les lancer.
//   node ci_plan.mjs N [durees.json] [--sans-scenarios]
// Écrit plan.json ({ tests, lots }) et, sous GitHub Actions, la sortie `lots` (matrice).
// Les durées viennent des exécutions précédentes (ci_bilan.mjs) ; un fichier inconnu est
// estimé d'après la taille de son source : l'équilibre en dépend, jamais la couverture,
// que ci_bilan.mjs contrôle à la fin contre la liste `tests` établie ici.
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { testsOf } from './ci_rapport.mjs';

const args = process.argv.slice(2);
const none = args.includes('--sans-scenarios');
const [count, timings] = args.filter((a) => !a.startsWith('--'));
const jobs = Number(count);
if (!Number.isInteger(jobs) || jobs < 1) throw new Error('usage : node ci_plan.mjs N [durees.json] [--sans-scenarios]');

const listed = execFileSync('npx', ['playwright', 'test', '--list', '--reporter=json'],
  { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'inherit'] });
const tests = testsOf(JSON.parse(listed)).map((t) => t.id);
if (!tests.length) throw new Error('aucun scénario trouvé');

const known = timings && existsSync(timings) ? JSON.parse(readFileSync(timings, 'utf8')) : {};
const files = [...new Set(tests.map((id) => id.split(' › ')[0]))];
const size = (f) => statSync(new URL(f, import.meta.url)).size;
const seen = files.filter((f) => known[f] > 0);
// Secondes par octet de source, mesurées sur les fichiers connus (à défaut : 3 s par Ko).
const rate = seen.length ? seen.reduce((s, f) => s + known[f], 0) / seen.reduce((s, f) => s + size(f), 0) : 0.003;
const cost = (f) => known[f] || size(f) * rate;

// Du plus long au plus court, chaque fichier va au lot le moins chargé.
const lots = Array.from({ length: Math.min(jobs, files.length) }, () => ({ s: 0, files: [] }));
for (const f of [...files].sort((a, b) => cost(b) - cost(a) || (a < b ? -1 : 1))) {
  const lot = lots.reduce((a, b) => (b.s < a.s ? b : a));
  lot.files.push(f); lot.s += cost(f);
}
const matrix = lots.map((l, i) => ({ lot: i + 1, files: l.files.map((f) => `/${f}`).join(' ') }));
writeFileSync('plan.json', JSON.stringify({ tests: none ? [] : tests, lots: matrix }, null, 1));
for (const [i, l] of lots.entries()) console.log(`lot ${i + 1} : ${l.files.length} fichiers, environ ${Math.round(l.s)} s`);
console.log(`${tests.length} scénarios, ${seen.length}/${files.length} durées connues${none ? ' ; documentation seule : non lancés' : ''}`);
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `lots=${JSON.stringify(matrix)}\n`);
