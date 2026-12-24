// Ligne d'état : ce que la pièce mesure d'abord (c'est ce qu'on vérifie avant d'imprimer),
// puis les triangles ; les temps de calcul restent dans l'infobulle.
const mm = (x) => String(Math.round(x * 100) / 100).replace('.', ',');

export function partSize(vertices) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < vertices.length; i++) { const k = i % 3, x = vertices[i]; if (x < lo[k]) lo[k] = x; if (x > hi[k]) hi[k] = x; }
  return lo.map((x, k) => hi[k] - x);
}

export function showStatus(el, m, ntri) {
  const t = m.timings || {}, mech = m.mode === 'mech';
  const text = !m.ok ? '⚠ erreur' : `${mech ? `${m.parts.length} pièces · ` : ntri ? `${partSize(m.vertices).map(mm).join(' × ')} mm · ` : ''}${ntri} triangles`;
  el.textContent = text; el.classList.toggle('err', !m.ok);
  el.title = m.ok ? `${mech ? '' : 'Encombrement x × y × z. '}Compilation ${(t.compile ?? 0).toFixed(0)} ms, évaluation ${((t.run ?? 0) + (t.mesh ?? 0)).toFixed(0)} ms.` : '';
  return text;
}
