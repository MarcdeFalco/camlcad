// Congé et chanfrein d'arête : la matière retirée est celle de l'arête cliquée, et rien d'autre.
// Relecture du 24 décembre : l'outil, prolongé le long de l'arête, creusait aussi la plaque dessous.
import { test, expect } from './fixtures.js';
import { open, worldPoint, clickAt, cmd } from './lib.js';

const volume = (page) => page.evaluate(() => {
  const P = window.camlcadView.part?.geometry.attributes.position.array ?? []; let v = 0;
  for (let i = 0; i < P.length; i += 9) v += P[i] * (P[i + 4] * P[i + 8] - P[i + 5] * P[i + 7]) + P[i + 1] * (P[i + 5] * P[i + 6] - P[i + 3] * P[i + 8]) + P[i + 2] * (P[i + 3] * P[i + 7] - P[i + 4] * P[i + 6]);
  return Math.round(v / 0.6) / 10;
});
const load = async (page, shape, v) => {
  await open(page, 'nouveau');
  await page.locator('#open-file').setInputFiles({ name: 'p.ml', mimeType: 'text/plain', buffer: Buffer.from(`open Cad\nlet model : Shape.t Doc.t =\n  let%feat piece = ${shape} in\n  Doc.return piece\n`) });
  await expect.poll(() => volume(page)).toBe(v);
  await cmd(page, 'Ajuster');
};
// Congé de rayon 2 sur l'arête au point p : volume retiré, (1 − π/4) r² par mm d'arête.
const fillet = async (page, p, before) => {
  await cmd(page, 'Congé');
  await clickAt(page, await worldPoint(page, p));
  await expect(page.locator('#dialog')).toContainText('vive');
  await page.locator('#dialog .primary').click();
  await expect.poll(() => volume(page)).not.toBe(before);
  return before - await volume(page);
};
const PER_MM = (1 - Math.PI / 4) * 4;

test('arête d’un bloc posé sur une plaque : la plaque reste pleine', async ({ page }) => {
  await load(page, 'Shape.(cube (Geom.V3.v 30. 30. 5.) + (cube (Geom.V3.v 10. 10. 10.) |> translate (Geom.V3.v 10. 10. 5.)))', 5500);
  expect(Math.abs(await fillet(page, [20, 10, 11], 5500) - 10 * PER_MM)).toBeLessThan(0.4);
});

test('deux blocs alignés : seule l’arête cliquée est arrondie', async ({ page }) => {
  await load(page, 'Shape.(cube (Geom.V3.v 40. 10. 5.) + (cube (Geom.V3.v 10. 10. 10.) |> translate (Geom.V3.v 0. 0. 5.)) + (cube (Geom.V3.v 10. 10. 10.) |> translate (Geom.V3.v 30. 0. 5.)))', 4000);
  expect(Math.abs(await fillet(page, [35, 0, 15], 4000) - 10 * PER_MM)).toBeLessThan(0.4);
});

test('arête raccourcie par un congé voisin : arrondie jusqu’au bout', async ({ page }) => {
  await load(page, 'Shape.cube (Geom.V3.v 30. 20. 10.)', 6000);
  const v = 6000 - await fillet(page, [30, 0, 5], 6000); // arête verticale
  await fillet(page, [10, 0, 10], v);
  const top = await page.evaluate(() => { const P = window.camlcadView.part.geometry.attributes.position.array; let m = 0; for (let i = 0; i < P.length; i += 3) if (P[i + 1] < 0.001 && P[i + 2] > m) m = P[i + 2]; return m; });
  expect(top).toBeCloseTo(8, 1); // plus rien de la face avant au-dessus de z = 8
  const lip = await page.evaluate(() => { const P = window.camlcadView.part.geometry.attributes.position.array; let m = 0; for (let i = 0; i < P.length; i += 3) if (P[i + 1] < 0.55 && P[i + 2] > m) m = P[i + 2]; return m; });
  expect(lip).toBeLessThan(9.5); // y compris dans l'arrondi du coin
});

test('arête d’une face en L : du bon côté', async ({ page }) => {
  await load(page, 'Shape.extrude ~h:20. (Profile.polygon Geom.V2.[ v 0. 0.; v 30. 0.; v 30. 30.; v 25. 30.; v 25. 5.; v 0. 5. ])', 5500);
  await page.evaluate(() => window.camlcadView.view('Dessus')); await page.waitForTimeout(500);
  expect(Math.abs(await fillet(page, [12, 5, 20], 5500) - 25 * PER_MM)).toBeLessThan(1.5);
});
