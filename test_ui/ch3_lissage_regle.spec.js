// Black Book, chapitre 3 (Loft) : trois carrés empilés, flancs réglés (une arête à chaque
// profil). Au clic humain depuis un document vide ; le diabolo est fait de deux troncs de pyramide.
import { test, expect } from './fixtures.js';
import { open, shot, sketchPoint, triangles, cmd, code } from './lib.js';
import { exportStl } from './geometry.js';

const ok = (page) => page.getByRole('button', { name: 'OK' }).click();
async function carre(page, a) { // esquisse déjà ouverte : carré de côté a, tapé
  await expect(page.locator('#palette')).toBeVisible();
  await page.waitForFunction(() => !window.camlcadView.anim);
  await page.locator('[data-tool=crect]').click();
  await page.mouse.click(...await sketchPoint(page, 0, 0));
  await page.mouse.move(...await sketchPoint(page, 6, 5), { steps: 3 });
  await page.keyboard.type(String(a)); await page.keyboard.press('Tab'); await page.keyboard.type(String(a)); await page.keyboard.press('Enter');
  await page.locator('#sketch-finish').click();
  await expect(page.locator('#palette')).toBeHidden();
}

test('lissage réglé par trois profils', async ({ page }) => {
  await open(page, 'nouveau');
  await page.getByRole('button', { name: 'Esquisse' }).click();
  await page.locator('#browser').getByText('XY', { exact: false }).first().click();
  await carre(page, 20);
  for (const [z, a] of [[10, 10], [20, 20]]) {
    await cmd(page, 'Plan décalé');
    await page.locator('#dialog .drow', { hasText: 'Distance' }).locator('input').fill(String(z));
    await ok(page);
    await page.keyboard.press('s');
    await carre(page, a);
  }
  expect((await code(page)).match(/let%sketch/g)).toHaveLength(3);
  await cmd(page, 'Lissage');
  await expect(page.locator('#loft-profiles li')).toHaveCount(3); // proposés dans l'ordre de l'empilement
  await page.locator('#dialog .drow', { hasText: 'Flancs' }).locator('select').selectOption('ruled');
  await ok(page);
  await expect.poll(() => triangles(page)).toBe(20); // 8 flancs et 2 bouts
  await page.getByRole('button', { name: 'Ajuster' }).click();
  await shot(page, 'ch3-lissage-regle');
  const s = await exportStl(page);
  expect(s.closed).toBe(true);
  expect(s.volume).toBeCloseTo(2 * (10 / 3) * (400 + 100 + 200), 0);
});
