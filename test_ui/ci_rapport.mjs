// Lecture des rapports JSON de Playwright : un élément par scénario.
export function testsOf(report) {
  const out = [];
  const walk = (suite, path) => {
    for (const spec of suite.specs ?? []) for (const t of spec.tests) out.push({
      id: [spec.file, ...path, spec.title].join(' › '),
      file: spec.file,
      status: t.status, // expected, unexpected, flaky ou skipped
      s: t.results.reduce((s, r) => s + r.duration, 0) / 1000,
    });
    for (const sub of suite.suites ?? []) walk(sub, [...path, sub.title]);
  };
  for (const s of report.suites) walk(s, []); // premier niveau : le fichier
  return out;
}
