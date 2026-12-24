// Raccord tangent (Takeoff, chapitre 9) : une queue lissée depuis le bout d'un cylindre part dans
// son prolongement, sans arête, au lieu de se resserrer d'un coup. Angle et étendue réglables.
import { test, expect } from './fixtures.js';
import { cmd, open, shot, clickSketch, sketchPoint, worldPoint, clickAt, triangles, code } from './lib.js';
import { exportStl, rayHits } from './geometry.js';

test('lissage : départ tangent au cylindre', async ({ page }) => {
  await open(page, 'nouveau');
  const type = async (t) => { await page.keyboard.type(String(t)); await page.keyboard.press('Enter'); };
  const circle = async (d) => { await page.keyboard.press('c'); await clickSketch(page, 0, 0); await page.mouse.move(...await sketchPoint(page, 4, 3), { steps: 3 }); await type(d); };
  const sketches = (n) => expect.poll(async () => ((await code(page)).match(/let%sketch/g) ?? []).length).toBe(n);
  const ok = async () => { const t = await triangles(page); await page.locator('#dialog').getByRole('button', { name: 'OK' }).click(); await expect.poll(() => triangles(page)).not.toBe(t); };
  const plane = async (dz) => { await cmd(page, 'Plan décalé'); await page.locator('#tree .row', { hasText: 'Plan XY' }).click(); await type(dz); await page.keyboard.press('s'); await expect(page.locator('#palette')).toBeVisible(); };

  // Cylindre Ø20 haut de 10, puis un cercle Ø20 à z = 10 et un cercle Ø8 à z = 30.
  await page.keyboard.press('s'); await clickAt(page, await worldPoint(page, [30, 30, 0]));
  await circle(20); await page.keyboard.press('e'); await expect(page.locator('#dialog')).toContainText('EXTRUSION'); await type(10);
  await expect.poll(() => triangles(page)).toBeGreaterThan(12);
  await plane(10); await circle(20); await page.keyboard.press('Enter'); await sketches(2);
  await plane(30); await circle(8); await page.keyboard.press('Enter'); await sketches(3);

  await cmd(page, 'Lissage'); await expect(page.locator('#loft-profiles li')).toHaveCount(2);
  const start = page.locator('#loft-start');
  await expect(start.locator('input').first()).toBeHidden();
  await start.locator('select').selectOption({ label: 'Tangent' });
  await expect(start.locator('input')).toHaveCount(2);
  await page.locator('#home').click(); await shot(page, '440-raccord-dialogue');
  await ok(); await page.locator('#home').click(); await shot(page, '441-raccord');
  expect(await code(page)).toMatch(/Shape\.loft ~start:\(Shape\.takeoff \(\)\)\n/);

  // Rayon à 1 mm au-dessus du cylindre : presque inchangé (réglé : 9,7) ; à mi-hauteur, plus large.
  const radius = async (z) => { const s = await exportStl(page); expect(s.closed).toBe(true); return 20 - rayHits(s.tris, [-20, 0.013, z], [1, 0, 0])[0]; };
  expect(await radius(11)).toBeGreaterThan(9.95);
  const mid = await radius(20); expect(mid).toBeGreaterThan(7.5); expect(mid).toBeLessThan(9);

  // Évasé de 30° : le flanc sort du gabarit du cylindre.
  await page.keyboard.press('ControlOrMeta+z'); await expect.poll(() => code(page)).not.toContain('takeoff');
  await cmd(page, 'Lissage'); await start.locator('select').selectOption({ label: 'Tangent' });
  await start.locator('input').nth(0).fill('0.8'); await start.locator('input').nth(1).fill('30'); await ok();
  expect(await code(page)).toContain('~start:(Shape.takeoff ~weight:0.8 ~angle:30. ())');
  expect(await radius(12)).toBeGreaterThan(10.4);
  await page.locator('#home').click(); await shot(page, '442-raccord-evase');
});
