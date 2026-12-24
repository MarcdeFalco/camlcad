// Black Book, chapitre 3 (Tangent Plane, Plane at Angle, Plane Along Path), au clic humain depuis
// un document vide : ce qu'on dessine sur ces plans est relu dans le STL.
import { test, expect } from './fixtures.js';
import { open, shot, humanClick, humanSketch, sketchPoint, worldPoint, triangles, waitEval, code, cmd } from './lib.js';
import { exportStl, rayHits } from './geometry.js';

const field = (page, l) => page.locator('#dialog .drow', { hasText: l }).locator('input, select').first();
const ok = (page) => page.getByRole('button', { name: 'OK' }).click();
// Disque de rayon r centré à l'origine du plan qu'on vient de poser, puis extrusion.
async function disque(page, r, h, op) {
  await page.keyboard.press('s');
  await expect(page.locator('#palette')).toBeVisible();
  await page.waitForFunction(() => !window.camlcadView.anim);
  await page.locator('[data-tool=circle]').click();
  await humanSketch(page, 0, 0);
  await page.mouse.move(...await sketchPoint(page, r + 2, 0));
  await page.keyboard.type(String(2 * r)); await page.keyboard.press('Enter');
  await page.locator('#sketch-extrude').click();
  await field(page, 'Distance').fill(String(h));
  if (op) await field(page, 'Opération').selectOption(op);
  await ok(page);
}

test('plan tangent : trou borgne dans le flanc d’un arbre', async ({ page }) => {
  await open(page, 'nouveau');
  await cmd(page, 'Cylindre');
  await field(page, 'Rayon').fill('10'); await field(page, 'Hauteur').fill('40');
  await ok(page);
  await expect.poll(() => triangles(page)).toBeGreaterThan(20);
  await page.getByRole('button', { name: 'Ajuster' }).click();
  const t = await triangles(page);
  await cmd(page, 'Plan tangent');
  await humanClick(page, await worldPoint(page, [0, 0, 40])); // le dessus n'est pas un cylindre
  await expect(page.locator('#notice')).toContainText('pas un cylindre');
  await humanClick(page, await worldPoint(page, [0, -10, 20]));
  await expect(page.locator('#tangent-ref')).toHaveText('arbre Ø20, longueur 40');
  await expect(field(page, 'Angle')).toHaveValue('-90'); // calé sur l'axe, malgré la main
  await expect(field(page, 'Position')).toHaveValue('20'); // calé au milieu
  await field(page, 'Angle').fill('-60');
  await shot(page, 'ch3-plan-tangent-apercu');
  await ok(page);
  await disque(page, 3, 5, 'cut');
  await waitEval(page, t);
  await shot(page, 'ch3-plan-tangent');
  const s = await exportStl(page), c = Math.cos(Math.PI / 3), n = Math.sin(Math.PI / 3);
  expect(s.closed).toBe(true);
  // Vu depuis l'extérieur, à −60° : fond du trou à 5 sous la surface, au milieu de l'arbre.
  expect(rayHits(s.tris, [30 * c, -30 * n, 20.01], [-c, n, 0])[0]).toBeCloseTo(25, 1);
  expect(rayHits(s.tris, [30 * c, -30 * n, 24], [-c, n, 0])[0]).toBeCloseTo(20, 1);
});

test('plan à un angle autour d’une arête, puis plan au bout d’un chemin', async ({ page }) => {
  await open(page, 'nouveau');
  await page.getByRole('button', { name: 'Boîte' }).click();
  await field(page, 'Longueur').fill('233'); await field(page, 'Largeur').fill('30'); await field(page, 'Hauteur').fill('10');
  await ok(page);
  await expect.poll(() => triangles(page)).toBe(12);
  await page.getByRole('button', { name: 'Ajuster' }).click();
  await cmd(page, 'Plan à un angle');
  await humanClick(page, await worldPoint(page, [60, 4, 10])); // le dessus, près de l'arête avant
  await expect(field(page, 'Référence').locator('option:checked')).toHaveText('Face, autour de l’arête');
  await field(page, 'Angle').fill('30');
  await shot(page, 'ch3-plan-arete-apercu');
  await ok(page);
  await disque(page, 4, 20);
  await waitEval(page, 12);
  await shot(page, 'ch3-plan-arete');
  let s = await exportStl(page), P = s.tris.flat();
  // Axe du fût : du milieu de l'arête (116,5 ; 0 ; 10), penché de 30° vers l'avant, long de 20.
  expect(Math.max(...P.map((p) => p[2]))).toBeCloseTo(10 + 20 * Math.cos(Math.PI / 6) + 4 * 0.5, 1);
  expect(Math.min(...P.map((p) => p[1]))).toBeCloseTo(-20 * 0.5 - 4 * Math.cos(Math.PI / 6), 1);
  expect(Math.max(...P.filter((p) => p[2] > 20).map((p) => p[0]))).toBeCloseTo(120.5, 1);

  // Chemin en L sur le plan XY, à côté de la pièce ; un fût part de son extrémité, dans son axe.
  await page.getByRole('button', { name: 'Nouveau' }).click();
  await expect.poll(() => code(page)).not.toContain('let%feat');
  await cmd(page, 'Plan sur un chemin');
  await expect(page.locator('#notice')).toContainText('dessinez d’abord une esquisse');
  await page.getByRole('button', { name: 'Esquisse' }).click();
  await page.locator('#browser').getByText('XY', { exact: false }).first().click();
  await expect(page.locator('#palette')).toBeVisible();
  await page.waitForFunction(() => !window.camlcadView.anim);
  await page.locator('[data-tool=poly]').click();
  await humanSketch(page, 0, 0); await humanSketch(page, 30, 0); await humanSketch(page, 30, 20);
  await page.keyboard.press('Escape');
  await page.locator('#sketch-finish').click();
  await expect.poll(() => code(page)).toContain('let%sketch');
  await cmd(page, 'Plan sur un chemin');
  await field(page, 'Position').fill('1000'); // au-delà : au bout
  await shot(page, 'ch3-plan-chemin-apercu');
  await ok(page);
  await disque(page, 4, 12);
  await expect.poll(() => triangles(page)).toBeGreaterThan(12);
  const [, [ax, ay], [x, y]] = [...(await code(page)).matchAll(/Sketch\.point(?: ~fixed:true)? ([\d.]+) ([\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
  s = await exportStl(page); P = s.tris.flat();
  // Direction du dernier trait, tel que tracé à la main ; disque Ø8 perpendiculaire à elle.
  const L = Math.hypot(x - ax, y - ay), u = [(x - ax) / L, (y - ay) / L, 0], c = [x, y, 0];
  for (const k of [0, 1, 2]) {
    const v = P.map((p) => p[k]), r = 4 * Math.sqrt(1 - u[k] ** 2), e = c[k] + 12 * u[k];
    expect(Math.min(...v)).toBeCloseTo(Math.min(c[k], e) - r, 1); expect(Math.max(...v)).toBeCloseTo(Math.max(c[k], e) + r, 1);
  }
});
