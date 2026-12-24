// CI : contrôle final des scénarios. Échoue si un scénario du plan n'a pas tourné, a tourné
// deux fois, a été sauté ou a échoué ; écrit les durées par fichier pour ci_plan.mjs.
//   node ci_bilan.mjs plan.json DOSSIER_DES_RAPPORTS durees.json
import { appendFileSync, existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { testsOf } from './ci_rapport.mjs';

const [planFile, dir, timings] = process.argv.slice(2);
const plan = JSON.parse(readFileSync(planFile, 'utf8'));
const reports = existsSync(dir) ? readdirSync(dir, { recursive: true }).filter((f) => f.endsWith('.json')) : [];
const ran = reports.flatMap((f) => testsOf(JSON.parse(readFileSync(path.join(dir, f), 'utf8'))));

const times = new Map();
for (const t of ran) times.set(t.id, (times.get(t.id) ?? 0) + 1);
const problems = [
  ...plan.tests.filter((id) => !times.has(id)).map((id) => `pas lancé : ${id}`),
  ...[...times].filter(([, n]) => n > 1).map(([id, n]) => `lancé ${n} fois : ${id}`),
  ...ran.filter((t) => !plan.tests.includes(t.id)).map((t) => `hors du plan : ${t.id}`),
  ...ran.filter((t) => t.status !== 'expected').map((t) => `${t.status} : ${t.id}`),
];
const files = {};
for (const t of ran) files[t.file] = Math.round(((files[t.file] ?? 0) + t.s) * 10) / 10;
writeFileSync(timings, JSON.stringify(files, null, 1));

const slow = Object.entries(files).sort((a, b) => b[1] - a[1]).slice(0, 10);
const text = [
  `**${ran.length} scénarios lancés sur ${plan.tests.length} prévus, ${problems.length} problème(s)**`, '',
  ...problems.map((p) => `- ❌ ${p}`), '',
  ...(slow.length ? ['| Fichiers les plus longs | s |', '|---|---|', ...slow.map(([f, s]) => `| ${f} | ${s} |`)] : []),
].join('\n');
console.log(text);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, text + '\n');
process.exit(problems.length ? 1 : 0);
