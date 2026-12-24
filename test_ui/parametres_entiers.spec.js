// Paramètres entiers : un nombre de dents se règle par pas de 1, une valeur tapée avec des
// décimales est arrondie, et le code garde un entier.
import { test, expect } from './fixtures.js';
import { open, shot, code } from './lib.js';

test('paramètre entier : curseur par pas de 1, code entier', async ({ page }) => {
  await open(page, 'reducteur');
  await expect(page.locator('#status')).toContainText('4 pièces');
  await page.getByRole('button', { name: 'Paramètres' }).click();
  const row = page.locator('#dialog .prow', { has: page.locator('.pname', { hasText: /^z4$/ }) });
  await expect(row.locator('input[type=range]')).toHaveAttribute('step', '1');
  const box = row.locator('input[type=number]');
  // « 4 » seul est hors de la plage : le modèle ne doit pas passer en erreur pendant la frappe.
  await box.click(); await box.press('ControlOrMeta+a'); await page.keyboard.type('4'); await page.waitForTimeout(600);
  await expect(page.locator('#status')).toContainText('4 pièces');
  await page.keyboard.type('1.6'); await box.press('Tab');
  await expect(box).toHaveValue('42');
  await shot(page, 'parametre-entier');
  await page.getByRole('button', { name: 'OK' }).click();
  await expect.poll(() => code(page)).toContain('let%param z4 = 42 [@range 16, 60] in');
  await expect(page.locator('#status')).toContainText('4 pièces');
});
