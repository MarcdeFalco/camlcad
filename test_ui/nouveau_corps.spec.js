// « Nouveau corps » : un couvercle dessiné sur sa boîte reste une pièce à part, à sa place, avec
// son rebord qui s'emboîte ; chaque pièce s'exporte dans son STL.
import { readFile } from 'node:fs/promises';
import { test, expect } from './fixtures.js';
import { open, shot, cmd, code, clickAt, worldPoint, triangles } from './lib.js';
import { stlOf } from './geometry.js';

const row = (page, label) => page.locator('#dialog .drow', { hasText: label });
const fill = (page, label, v) => row(page, label).locator('input').first().fill(String(v));
const ok = async (page) => { await page.getByRole('button', { name: 'OK', exact: true }).click(); await expect(page.locator('#dialog')).toBeHidden(); };
const at = async (page, p) => clickAt(page, await worldPoint(page, p));
const newBody = (page) => row(page, 'Opération').locator('select').selectOption({ label: 'Nouveau corps' });

test('boîte et couvercle à rebord : deux pièces en place, un STL chacune', async ({ page }) => {
  await open(page, 'nouveau');
  await cmd(page, 'Boîte'); await fill(page, 'Longueur', 60); await fill(page, 'Largeur', 40); await fill(page, 'Hauteur', 25); await ok(page);
  await expect.poll(() => triangles(page)).toBe(12);
  await cmd(page, 'Ajuster');
  await cmd(page, 'Coque'); await at(page, [30, 20, 25]); await expect(page.locator('#shell-faces')).toContainText('Dessus'); await ok(page);
  await expect.poll(() => triangles(page)).toBe(28);
  // Couvercle : rectangle posé sur les coins du bord de la boîte.
  await cmd(page, 'Esquisse'); await at(page, [59, 20, 25]); await expect(page.locator('#sketch-extrude')).toBeVisible();
  await page.keyboard.press('r'); await at(page, [0, 0, 25]); await at(page, [60, 40, 25]);
  await page.keyboard.press('e'); await fill(page, 'Distance', 3); await newBody(page); await shot(page, 'nouveau-corps-1-couvercle'); await ok(page);
  await expect(page.locator('#compbar')).toContainText('corps 2');
  await expect(page.locator('#notice')).toContainText('pièce à part');
  await expect(page.locator('#status')).toContainText('2 pièces');
  // Rebord sous le couvercle, 0,2 mm de jeu, dessiné en voyant la boîte en transparence.
  await page.mouse.move(700, 400); await page.mouse.down(); await page.mouse.move(700, 60, { steps: 12 }); await page.mouse.up();
  await cmd(page, 'Esquisse'); await at(page, [52, 20, 25]); await expect(page.locator('#sketch-extrude')).toBeVisible();
  await page.keyboard.press('r'); await at(page, [2.2, 2.2, 25]); await at(page, [57.8, 37.8, 25]);
  await page.keyboard.press('e'); await fill(page, 'Distance', 3); await shot(page, 'nouveau-corps-2-rebord'); await ok(page);
  await expect(page.locator('#timeline .feat')).toHaveCount(2);
  await page.getByRole('button', { name: '✔ Terminer le composant' }).click();
  await expect(page.locator('#compbar')).toBeHidden(); await page.locator('#home').click(); await page.waitForTimeout(600);
  await shot(page, 'nouveau-corps-3-ensemble');
  expect(await page.evaluate(() => window.camlcadMech.state.inter)).toEqual([]); // le rebord entre sans toucher
  const got = []; page.on('download', (d) => got.push(d));
  await page.getByRole('button', { name: 'STL', exact: true }).click();
  await expect(page.locator('#export-bodies li')).toHaveCount(2); await expect(page.locator('#export-bodies li').first()).toContainText('corps 1 : 60 × 40 × 25 mm');
  await shot(page, 'nouveau-corps-4-export');
  await page.getByRole('button', { name: 'Exporter' }).click(); await expect.poll(() => got.length).toBe(2);
  expect(got.map((d) => d.suggestedFilename())).toEqual(['sans titre-corps 1.stl', 'sans titre-corps 2.stl']);
  const [box, lid] = await Promise.all(got.map(async (d) => stlOf(await readFile(await d.path()))));
  expect([box.closed, lid.closed]).toEqual([true, true]);
  expect(box.volume).toBeCloseTo(60 * 40 * 25 - 56 * 36 * 23, 0);
  expect(lid.min[2]).toBeCloseTo(22, 2); expect(lid.max[2]).toBeCloseTo(28, 2); // resté sur la boîte
  expect(Math.abs(lid.volume - (60 * 40 * 3 + 55.6 * 35.6 * 3))).toBeLessThan(80); // rebord cliqué à la souris
});

test('face extrudée puis primitive en nouveau corps ; Ctrl+Z rend la pièce seule', async ({ page }) => {
  await open(page, 'nouveau');
  await cmd(page, 'Boîte'); await ok(page); await expect.poll(() => triangles(page)).toBe(12);
  await cmd(page, 'Ajuster');
  await cmd(page, 'Extrusion'); await at(page, [10, 10, 10]); await expect(page.locator('#dialog')).toContainText('EXTRUSION');
  await fill(page, 'Distance', 4); await newBody(page); await ok(page);
  await expect(page.locator('#status')).toContainText('2 pièces');
  const top = () => page.evaluate(() => { const p = window.camlcadMech.state.parts[1].vertices, z = p.filter((_, i) => i % 3 === 2); return [Math.min(...z), Math.max(...z)]; });
  expect(await top()).toEqual([10, 14]); // posé sur la face, sans la traverser
  await cmd(page, 'Cylindre'); await newBody(page); await ok(page); // depuis le corps ouvert : un troisième
  await expect(page.locator('#status')).toContainText('3 pièces');
  expect(await code(page)).toContain('[ corps_1; corps_2; corps_3 ]');
  await page.locator('#undo').click(); await expect(page.locator('#status')).toContainText('2 pièces');
  await page.locator('#undo').click(); await expect.poll(() => triangles(page)).toBe(12);
  await expect(page.locator('#compbar')).toBeHidden();
  expect(await code(page)).not.toContain('Assembly');
});
