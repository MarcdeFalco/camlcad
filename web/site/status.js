// Ligne d'état : ce que la pièce mesure d'abord (c'est ce qu'on vérifie avant d'imprimer),
// puis les triangles ; les temps de calcul restent dans l'infobulle.
// Un cylindre de rayon 10, en facettes, mesure 19,99 : on lit 20.
export const facets = (x) => { const d = Math.round(x * 10) / 10; return Math.abs(x - d) < 0.015 ? d : Math.round(x * 100) / 100; };
const mm = (x) => String(facets(x)).replace('.', ',');

// Encombrement x × y × z. Une pièce ronde mesure un peu moins dans une direction (facettes) :
// 22 × 21,98 se lit 22 × 22.
function sizes(vertices) {
  const [x, y, z] = partSize(vertices), near = (a, b) => (b > a && b - a < 0.0015 * b ? b : a);
  return [near(x, Math.max(y, 0)), near(y, x), z].map(mm);
}
export function partSize(vertices) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < vertices.length; i++) { const k = i % 3, x = vertices[i]; if (x < lo[k]) lo[k] = x; if (x > hi[k]) hi[k] = x; }
  return lo.map((x, k) => hi[k] - x);
}

export function showStatus(el, m, ntri) {
  const t = m.timings || {}, mech = m.mode === 'mech';
  const text = !m.ok ? '⚠ erreur' : `${mech ? `${m.parts.length} pièces · ` : ntri ? `${sizes(m.vertices).join(' × ')} mm · ` : ''}${ntri} triangles`;
  el.textContent = text; el.classList.toggle('err', !m.ok);
  el.title = m.ok ? `${mech ? '' : 'Encombrement x × y × z. '}Compilation ${(t.compile ?? 0).toFixed(0)} ms, évaluation ${((t.run ?? 0) + (t.mesh ?? 0)).toFixed(0)} ms.` : '';
  return text;
}
