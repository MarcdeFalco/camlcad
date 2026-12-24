// Black Book ch. 7, Practice 2 (vilebrequin quatre cylindres), suite de tuto_humain_ch7_vilebrequin_6b_pistons :
// mouvement des quatre pistons, collisions sur un tour, jeux d'impression, export.
import { test, expect } from './fixtures.js';
import { open, shot, step, sel, where, inter, turn, reprendre } from './lib7.js';

test('ch. 7 Practice 2 : vilebrequin (7) mouvement et contrôles', async ({ page }) => {
  test.setTimeout(600000);
  await open(page); await reprendre(page, 'ch7_vilebrequin_6'); await turn(page, 'Avant'); await page.keyboard.press('f');
  const z = async () => { const r = []; for (const n of ['piston', 'piston 2', 'piston 3', 'piston 4']) r.push((await where(page, n))[2]); return r; };
  const law = (deg) => [1, -1, -1, 1].map((s) => { const a = (deg * Math.PI) / 180; return expect.closeTo(s * 10 * Math.cos(a) + Math.sqrt(1600 - (10 * Math.sin(a)) ** 2), 1); }); // manivelle de 10, bielle de 40
  await step('les pistons extérieurs montent quand les intérieurs descendent', async () => {
    await expect.poll(z).toEqual(law(0));
    await page.getByRole('button', { name: 'Mouvement' }).click(); const s = page.locator('#dialog input[data-name=pivot_vilebrequin]'); await s.focus();
    for (const deg of [60, 90, 180]) { while (Number(await s.inputValue()) < deg) await page.keyboard.press('ArrowRight'); await expect.poll(z).toEqual(law(deg)); await expect.poll(() => inter(page)).toEqual([]); if (deg === 60) await shot(page, 'ch7-e2-mouvement'); }
    await page.getByRole('button', { name: 'Fermer' }).click();
  });
  await step('aucune collision sur un tour', async () => {
    await page.getByRole('button', { name: 'Interférences' }).click(); await sel(page, 'Articulation').selectOption('pivot_vilebrequin'); await page.locator('#inter-course').click();
    await expect(page.locator('#course-list li')).toHaveText(['Aucune interférence de -180 à 180 °.'], { timeout: 60000 }); await shot(page, 'ch7-e2-course'); await page.getByRole('button', { name: 'Fermer' }).click();
  });
  await step('jeux et export', async () => {
    await page.getByRole('button', { name: 'Jeux' }).click(); await expect(page.locator('#gap-list')).toContainText('vilebrequin et bielle', { timeout: 60000 }); await shot(page, 'ch7-e2-jeux');
    for (const t of ['vilebrequin et bielle 4 : 0.24 mm', 'vilebrequin et coussinet 3 : 0.24 mm', 'bielle 2 et axe 2 : 0.24 mm', 'bâti et piston 4 : 0.29 mm']) await expect(page.locator('#gap-list')).toContainText(t); // imprimables séparément, puis libres
    await expect(page.locator('#gap-list li.bad')).toHaveCount(0);
    await page.getByRole('button', { name: 'Fermer' }).click();
    const file = page.waitForEvent('download'); await page.getByRole('button', { name: '3MF' }).click(); await page.getByRole('button', { name: 'Exporter' }).click(); expect((await file).suggestedFilename()).toMatch(/\.3mf$/);
  });
});
