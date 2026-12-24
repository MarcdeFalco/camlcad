// Black Book, chapitre 3 (Extrude) : les options d'étendue de l'extrusion, au clic humain,
// depuis un document vide. Deux côtés, traversant, paroi mince, départ sur une face (qui suit).
// Volumes et cotes lus dans le STL exporté.
import { test, expect } from './fixtures.js';
import { open, shot, humanSketch, humanClick, sketchPoint, worldPoint, triangles, waitEval, code } from './lib.js';
import { exportStl } from './geometry.js';

const field = (page, l) => page.locator('#dialog .drow', { hasText: l }).locator('input, select').first();
const ok = (page) => page.getByRole('button', { name: 'OK' }).click();
async function rect(page, w, h) { // rectangle centré sur l'origine, cotes tapées au tracé
  await page.locator('[data-tool=crect]').click();
  await humanSketch(page, 0, 0);
  await page.mouse.move(...await sketchPoint(page, w / 2, h / 2), { steps: 3 });
  await page.keyboard.type(String(w)); await page.keyboard.press('Tab'); await page.keyboard.type(String(h)); await page.keyboard.press('Enter');
}
async function circle(page, x, y, d) {
  await page.locator('[data-tool=circle]').click();
  await humanSketch(page, x, y);
  await page.mouse.move(...await sketchPoint(page, x + d / 2, y));
  await page.keyboard.type(String(d)); await page.keyboard.press('Enter');
}
async function sketchXY(page) { // plan XY choisi dans le navigateur
  await page.getByRole('button', { name: 'Esquisse' }).click();
  await page.locator('#browser').getByText('XY', { exact: false }).first().click();
  await expect(page.locator('#palette')).toBeVisible();
}

test('deux côtés, puis découpe traversante', async ({ page }) => {
  await open(page, 'nouveau');
  await sketchXY(page);
  await rect(page, 40, 30);
  await page.locator('#sketch-extrude').click();
  await field(page, 'Direction').selectOption('two');
  await field(page, 'Second côté').fill('5');
  await shot(page, 'ch3-extrusion-deux-cotes');
  await ok(page);
  await expect.poll(() => triangles(page)).toBe(12);
  let s = await exportStl(page);
  expect(s.closed).toBe(true);
  expect(s.volume).toBeCloseTo(40 * 30 * 15, 0);
  expect([s.min[2], s.max[2]]).toEqual([-5, 10]);

  // Le plan XY est maintenant dans la matière : un perçage Ø10 traversant de part et d'autre.
  await sketchXY(page);
  await circle(page, 0, 0, 10);
  await page.locator('#sketch-extrude').click();
  await field(page, 'Direction').selectOption('two');
  await page.getByText('Plus d’options').click();
  await page.locator('#extrude-all').check();
  await ok(page); // encore « Joindre » : refusé avec une explication
  await expect(page.locator('#notice')).toContainText('Traversant');
  await field(page, 'Opération').selectOption('cut');
  await field(page, 'Direction').selectOption('two');
  await shot(page, 'ch3-extrusion-traversant');
  await ok(page);
  await waitEval(page, 12);
  s = await exportStl(page);
  expect(s.closed).toBe(true);
  expect(Math.abs(s.volume - (18000 - Math.PI * 25 * 15))).toBeLessThan(15); // cercle à facettes
  expect([s.min[2], s.max[2]]).toEqual([-5, 10]);
});

test('paroi mince, puis couvercle posé sur la face du dessus', async ({ page }) => {
  await open(page, 'nouveau');
  await sketchXY(page);
  await rect(page, 40, 30);
  await page.locator('#sketch-extrude').click();
  await field(page, 'Distance').fill('20');
  await page.getByText('Plus d’options').click();
  await field(page, 'Paroi mince').fill('2');
  await shot(page, 'ch3-extrusion-paroi');
  await ok(page);
  await expect.poll(() => triangles(page)).toBe(32);
  let s = await exportStl(page);
  expect(s.closed).toBe(true);
  expect(s.volume).toBeCloseTo((40 * 30 - 36 * 26) * 20, 0);

  // Couvercle dessiné sur le plan XY, extrudé depuis la face du dessus de la paroi.
  await sketchXY(page);
  await rect(page, 40, 30);
  await page.locator('#sketch-extrude').click();
  await field(page, 'Distance').fill('3');
  await page.getByText('Plus d’options').click();
  await page.locator('#extrude-from').click();
  await humanClick(page, await worldPoint(page, [-19, 0, 20]));
  await expect(page.locator('#extrude-start')).toHaveValue('20');
  await shot(page, 'ch3-extrusion-depart');
  await ok(page);
  await waitEval(page, 32);
  expect(await code(page)).toMatch(/Face\.upto plan\d+ extrusion\d+ "haut"/);
  s = await exportStl(page);
  expect(s.closed).toBe(true);
  expect(s.max[2]).toBeCloseTo(23, 4);
  expect(s.volume).toBeCloseTo(5280 + 40 * 30 * 3, 0);

  // La paroi passe à 30 de haut : le couvercle suit.
  await page.locator('#timeline .feat').first().dblclick();
  const h = page.locator('#dialog .lit', { hasText: '20.' }).locator('input').first();
  await h.fill('30'); await h.press('Enter');
  await expect.poll(async () => (await exportStl(page)).max[2]).toBeCloseTo(33, 4);
});
