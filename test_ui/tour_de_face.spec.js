// Congé et chanfrein de tout le tour d'une face : le dessus d'un couvercle à coins arrondis se fait
// d'un clic sur son bord, et suit les cotes. C'était refusé (« arêtes droites seulement ») sur les
// coins, et un congé côté par côté ne se raccordait pas.
import { test, expect } from './fixtures.js';
import { open, shot, worldPoint, clickAt, cmd, code } from './lib.js';

const volume = (page) => page.evaluate(() => {
  const P = window.camlcadView.part?.geometry.attributes.position.array ?? []; let v = 0;
  for (let i = 0; i < P.length; i += 9) v += P[i] * (P[i + 4] * P[i + 8] - P[i + 5] * P[i + 7]) + P[i + 1] * (P[i + 5] * P[i + 6] - P[i + 3] * P[i + 8]) + P[i + 2] * (P[i + 3] * P[i + 7] - P[i + 4] * P[i + 6]);
  return Math.round(v / 0.6) / 10;
});
const load = async (page, body) => {
  await open(page, 'nouveau');
  await page.locator('#open-file').setInputFiles({ name: 'p.ml', mimeType: 'text/plain', buffer: Buffer.from(`open Cad\nlet model : Shape.t Doc.t =\n${body}`) });
  await expect.poll(() => volume(page)).toBeGreaterThan(0);
  await cmd(page, 'Ajuster');
};
const edge = async (page, tool, p) => { await cmd(page, tool); await clickAt(page, await worldPoint(page, p)); await expect(page.locator('#dialog')).toBeVisible(); };
// Matière retirée au tour d'un contour de périmètre p, arrondi (k = π) ou à coins vifs (k = 4).
const removed = (p, k, r, u) => { let v = 0; const n = 2000; for (let i = 0; i < n; i++) { const x = u(((i + 0.5) / n) * r); v += ((p * x - k * x * x) * r) / n; } return v; };
const round = (r) => (z) => r - Math.sqrt(r * r - z * z);

// Plaque 40 × 30 à coins de rayon 5, épaisse de h.
const PLAQUE = `  let%param h = 12. [@range 4., 30.] in
  let%sketch s =
    let open Sketch.Syntax in
    let* a = Sketch.point ~fixed:true 5. 0. and* b = Sketch.point ~fixed:true 35. 0. and* c = Sketch.point ~fixed:true 40. 5. and* d = Sketch.point ~fixed:true 40. 25.
    and* e = Sketch.point ~fixed:true 35. 30. and* f = Sketch.point ~fixed:true 5. 30. and* g = Sketch.point ~fixed:true 0. 25. and* i = Sketch.point ~fixed:true 0. 5.
    and* c1 = Sketch.point ~fixed:true 35. 5. and* c2 = Sketch.point ~fixed:true 35. 25. and* c3 = Sketch.point ~fixed:true 5. 25. and* c4 = Sketch.point ~fixed:true 5. 5. in
    let* a1 = Sketch.arc c1 b c and* a2 = Sketch.arc c2 d e and* a3 = Sketch.arc c3 f g and* a4 = Sketch.arc c4 i a in
    let+ () = Sketch.constrain [] in
    Sketch.(path [ pt a; pt b; along a1; pt d; along a2; pt f; along a3; pt i; along a4 ])
  in
  let%feat plaque = Shape.extrude ~h s in
  Doc.return plaque
`;

test('dessus à coins arrondis : congé du tour en un clic, qui suit la hauteur', async ({ page }) => {
  await load(page, PLAQUE);
  const plein = await volume(page);
  await edge(page, 'Congé', [20, 0, 12]);
  await expect(page.locator('#edge-extent')).toHaveValue('loop');
  await expect(page.locator('#dialog')).toContainText('tour de la face, 131 mm');
  await page.keyboard.type('6'); await page.locator('#dialog .primary').click();
  await expect(page.locator('#notice')).toContainText('trop grand : moins de'); // plus que l'arrondi des coins
  await page.locator('#dialog .drow', { hasText: 'Rayon' }).locator('input').fill('3');
  await shot(page, 'tour-conge-apercu');
  await page.locator('#dialog .primary').click();
  const attendu = removed(100 + 10 * Math.PI, Math.PI, 3, round(3));
  await expect.poll(async () => Math.abs(plein - (await volume(page)) - attendu)).toBeLessThan(3);
  await expect.poll(() => code(page)).toMatch(/Cad_parts\.Edges\.fillet ~r:rayon \(Face\.on plaque "haut"\) \(Face\.outline plaque "haut" "0"\)/); // entre deux arcs, un sommet n’a qu’un numéro
  await shot(page, 'tour-conge');
  // Hauteur changée : le congé reste sur le dessus.
  await cmd(page, 'Paramètres');
  await page.locator('#dialog input').first().fill('20'); await page.locator('#dialog .primary').click();
  await expect.poll(async () => Math.abs((plein * 20) / 12 - (await volume(page)) - attendu)).toBeLessThan(5);
});

test('boîte à coins vifs : l’arête seule, ou le tour au choix ; bord d’une poche', async ({ page }) => {
  await load(page, '  let%feat boite = Shape.(cube (Geom.V3.v 40. 30. 20.) - translate (Geom.V3.v 10. 10. 10.) (cube (Geom.V3.v 20. 10. 20.))) in\n  Doc.return boite\n');
  await edge(page, 'Chanfrein', [20, 0, 20]);
  await expect(page.locator('#edge-extent')).toHaveValue('one');
  await page.locator('#edge-extent').selectOption('loop');
  await expect(page.locator('#dialog')).toContainText('tour de la face, 140 mm');
  await page.locator('#dialog .drow', { hasText: 'Distance' }).locator('input').fill('2');
  await page.locator('#dialog .primary').click();
  const v1 = 22000 - removed(140, 4, 2, (z) => z);
  await expect.poll(async () => Math.abs((await volume(page)) - v1)).toBeLessThan(1);
  // Poche : la matière est autour du contour.
  await edge(page, 'Chanfrein', [20, 20, 20]);
  await page.locator('#edge-extent').selectOption('loop');
  await page.locator('#dialog .drow', { hasText: 'Distance' }).locator('input').fill('1');
  await shot(page, 'tour-poche-apercu');
  await page.locator('#dialog .primary').click();
  await expect.poll(async () => Math.abs((await volume(page)) - (v1 - removed(60, -4, 1, (z) => z)))).toBeLessThan(1);
  await expect.poll(() => code(page)).toContain('~hole:true');
  await shot(page, 'tour-poche');
});
