// Black Book, chapitres 4 et 6 : pousser / tirer une face (Press Pull), tore, ressort (Coil).
import { test, expect } from './fixtures.js';
import { open, shot, worldPoint, clickAt, triangles, cmd, code } from './lib.js';

// Remplace le document en y collant un modèle.
const setCode = async (page, text) => {
  await page.locator('.cm-content').click();
  await page.keyboard.press('ControlOrMeta+A');
  await page.evaluate((t) => { const d = new DataTransfer(); d.setData('text/plain', t); document.querySelector('.cm-content').dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); }, text);
};
const field = (page, label) => page.locator('#dialog .drow', { hasText: label }).locator('input, select').first();
const bbox = (page) => page.evaluate(() => {
  const g = window.camlcadView.part.geometry; g.computeBoundingBox();
  const r = (v) => v.toArray().map((c) => Math.round(c * 10) / 10 + 0);
  return [r(g.boundingBox.min), r(g.boundingBox.max)];
});

test('pousser / tirer une face', async ({ page }) => {
  await open(page, 'nouveau');
  await page.getByRole('button', { name: 'Boîte' }).click();
  await field(page, 'Longueur').fill('30'); await field(page, 'Largeur').fill('20'); await field(page, 'Hauteur').fill('10');
  await page.getByRole('button', { name: 'OK' }).click();
  await expect.poll(() => triangles(page)).toBe(12);
  await page.getByRole('button', { name: 'Ajuster' }).click();
  // Tirer la face du dessus de 5 mm.
  await page.getByRole('button', { name: 'Pousser/tirer' }).click();
  await clickAt(page, await worldPoint(page, [15, 10, 10]));
  await expect(page.locator('#dialog')).toContainText('POUSSER / TIRER');
  await field(page, 'Distance').fill('5');
  await shot(page, '104-tirer-apercu');
  await page.getByRole('button', { name: 'OK' }).click();
  await expect.poll(() => bbox(page)).toEqual([[0, 0, 0], [30, 20, 15]]);
  // La pousser de 3 mm.
  await page.getByRole('button', { name: 'Pousser/tirer' }).click();
  await clickAt(page, await worldPoint(page, [15, 10, 15]));
  await field(page, 'Distance').fill('-3');
  await page.getByRole('button', { name: 'OK' }).click();
  await expect.poll(() => bbox(page)).toEqual([[0, 0, 0], [30, 20, 12]]);
  await expect(page.locator('#timeline .feat')).toHaveCount(3);
});

test('tore et ressort', async ({ page }) => {
  await open(page, 'nouveau');
  await cmd(page, 'Ressort');
  await field(page, 'Rayon (axe)').fill('10'); await field(page, 'Rayon du fil').fill('1.5');
  await field(page, 'Pas').fill('5'); await field(page, 'Tours').fill('4');
  await shot(page, '105-ressort-apercu');
  await page.getByRole('button', { name: 'OK' }).click();
  await expect.poll(() => bbox(page)).toEqual([[-11.5, -11.5, -1.5], [11.5, 11.5, 21.5]]); // fil d'épaisseur vraie, centré à 0 et 20
  await cmd(page, 'Tore');
  await field(page, 'Rayon (axe)').fill('15'); await field(page, 'Rayon du tube').fill('2');
  await page.getByRole('button', { name: 'OK' }).click();
  await expect.poll(() => bbox(page)).toEqual([[-17, -17, -2], [17, 17, 21.5]]);
  await page.getByRole('button', { name: 'Ajuster' }).click();
  await shot(page, '106-tore-ressort');
});

// Petite face loin de l'origine : la poussée est posée sur la face par son nom, et suit la hauteur
// quand un paramètre la change (le repère était écrit en nombres).
test('tirer une petite face loin de l’origine : elle suit le paramètre', async ({ page }) => {
  await open(page, 'nouveau');
  await setCode(page, `open Cad
open Geom
let model : Shape.t Doc.t =
  let%param haut = 5. [@range 1., 50.] [@unit "mm"] in
  let%feat plot = Shape.(translate (V3.v 60. 0. 0.) (cube (V3.v 3. 3. haut))) in
  Doc.return plot`);
  await expect.poll(() => bbox(page)).toEqual([[60, 0, 0], [63, 3, 5]]);
  await page.getByRole('button', { name: 'Ajuster' }).click();
  await page.getByRole('button', { name: 'Pousser/tirer' }).click();
  await clickAt(page, await worldPoint(page, [61.5, 1.5, 5]));
  await field(page, 'Distance').fill('2');
  await page.getByRole('button', { name: 'OK' }).click();
  await expect.poll(() => bbox(page)).toEqual([[60, 0, 0], [63, 3, 7]]);
  await setCode(page, (await code(page)).replace('haut = 5.', 'haut = 9.'));
  await expect.poll(() => bbox(page)).toEqual([[60, 0, 0], [63, 3, 11]]);
});
