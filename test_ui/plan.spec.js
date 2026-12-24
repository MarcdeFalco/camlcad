// Black Book, chapitres 11 (Drawing) et 1 (Capture Image) : plan automatique de l'équerre
// (face, dessus, gauche, isométrique, coupe A-A, cotes d'encombrement, cartouche) en SVG, et
// capture PNG de la vue.
import { test, expect } from './fixtures.js';
import { open, shot, cmd } from './lib.js';
import { readFile } from 'node:fs/promises';

test('mise en plan et capture', async ({ page }) => {
  await open(page, 'support');
  await page.locator('#drawing').click(); // bouton « Plan » de la barre du haut
  await expect(page.locator('#drawing-ws')).toBeVisible();
  await page.getByRole('button', { name: 'Plan automatique' }).click();
  await expect(page.locator('.dws-main .view')).toHaveCount(5);
  await expect(page.locator('.dws-main .tb-échelle')).toHaveText('2:1');
  await expect.poll(() => page.locator('.dws-main .dim text').allTextContents()).toEqual(['60', '30', '25']);
  await shot(page, '113-mise-en-plan');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'SVG', exact: true }).click()]);
  expect(dl.suggestedFilename()).toBe('support-plan.svg');
  const svg = await readFile(await dl.path(), 'utf8');
  expect((svg.match(/class="view"/g) ?? []).length).toBe(5);
  // Coupe A-A hachurée (Section View) : contour en L, trait de coupe sur la vue de dessus.
  expect(svg).toMatch(/data-orient="coupe"[^]*?class="hatch" fill="url\(#hach\)"/);
  expect(svg).toContain('COUPE A-A');
  expect(svg).toContain('class="cutline" data-cut="A"');
  expect(svg).toContain('>2:1<');
  // Les trous de la semelle sont cachés en vue de face : traits interrompus.
  expect(svg).toMatch(/data-orient="face"[^]*?class="hidden"/);
  await page.getByRole('button', { name: 'Fermer la mise en plan' }).click();
  await expect(page.locator('#drawing-ws')).toBeHidden();
  // Capture de la vue 3D (menu ▾ d'Inspecter).
  const [png] = await Promise.all([page.waitForEvent('download'), cmd(page, 'Capture de la vue')]);
  const buf = await readFile(await png.path());
  expect(buf.subarray(1, 4).toString()).toBe('PNG');
  expect(buf.length).toBeGreaterThan(10_000);
});
