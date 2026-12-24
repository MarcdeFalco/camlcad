// Black Book, ch. 11, Practical 2 (fig. 167 à 173) : mise en plan d'un assemblage et sa
// nomenclature avec bulles, au clic humain. Le kit du livre (maître-cylindre) manque : on prend
// l'assemblage bielle-manivelle des exemples. Vue de dessus (le mécanisme est plan), puis Nomenclature : une ligne par
// pièce (repère, quantité, désignation, matière) et une bulle reliée à chaque pièce.
import { test, expect } from './fixtures.js';
import { open, shot, humanSheet } from './lib.js';
import { readFile } from 'node:fs/promises';

test('ch. 11 Practical 2 : nomenclature d’assemblage', async ({ page }) => {
  await open(page, 'bielle');
  await expect(page.locator('#status')).toContainText('pièces');
  const names = await page.evaluate(() => window.camlcadDrawing.ctx.mesh().names);
  expect(names.length).toBeGreaterThan(2);
  await page.locator('#drawing').click();
  await expect(page.locator('#drawing-ws')).toBeVisible();
  // Vue de base (fig. 170, 171) : le mécanisme est plan, on le prend de dessus, à 1:1.
  await page.locator('#dws-orient').selectOption({ label: 'Dessus' });
  await page.locator('#dws-scale').selectOption({ label: '1:1' });
  await humanSheet(page, 110, 120);
  await expect(page.locator('.dws-main .view')).toHaveCount(1);
  // Table → Nomenclature (fig. 172, 173), posée en haut à gauche.
  await page.locator('.dws-tool', { hasText: 'Nomenclature' }).click();
  await page.locator('#dws-material').fill('PLA');
  await humanSheet(page, 20, 18);
  const rows = page.locator('.dws-main .bom .bom-row');
  await expect(rows).toHaveCount(names.length);
  await expect(rows.first()).toContainText(names[0]);
  await expect(rows.first()).toContainText('PLA');
  await expect(page.locator('.dws-main .balloon')).toHaveCount(names.length);
  await shot(page, 'c11p2-173');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'SVG', exact: true }).click()]);
  const svg = await readFile(await dl.path(), 'utf8');
  expect(svg).toContain('NOMENCLATURE');
  for (const n of names) expect(svg).toContain(`>${n}<`);
});
