// Touche E en esquisse : elle ouvre l'extrusion et la distance se tape aussitôt.
import { test, expect } from './fixtures.js';
import { open, clickSketch, sketchPoint } from './lib.js';

test('E en esquisse : la touche est consommée, elle ne s’écrit pas dans le champ Distance', async ({ page }) => {
  // Selon la vitesse du solveur, le dialogue s'ouvrait avant la frappe : « e10 », cote illisible.
  await open(page, 'nouveau');
  await page.keyboard.press('s'); await page.locator('#tree .row', { hasText: 'Plan XY' }).click(); await expect(page.locator('#palette')).toBeVisible();
  await page.keyboard.press('c'); await clickSketch(page, 0, 0); await page.mouse.move(...await sketchPoint(page, 4, 3), { steps: 3 }); await page.keyboard.type('20'); await page.keyboard.press('Enter');
  const consumed = await page.evaluate(() => !document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'e', bubbles: true, cancelable: true })));
  expect(consumed).toBe(true);
  await expect(page.locator('#dialog')).toContainText('EXTRUSION'); await page.keyboard.type('10'); await page.keyboard.press('Enter');
  await expect(page.locator('#status')).toContainText('20 × 20 × 10 mm');
});
