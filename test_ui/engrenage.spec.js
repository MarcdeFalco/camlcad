// Commande « Engrenage » : roue droite avec moyeu, puis roue conique (distance de montage),
// cotes impossibles refusées avec leur raison.
import { test, expect } from './fixtures.js';
import { cmd, open, shot, code, box, sel, ok, feats } from './lib7.js';

test('engrenage droit et conique', async ({ page }) => {
  await open(page);
  await cmd(page, 'Engrenage'); await sel(page, 'Module').fill('2'); await sel(page, 'Nombre de dents').fill('20'); await sel(page, 'Largeur').fill('6');
  await expect(page.locator('#gear-hint')).toContainText('Diamètre primitif 40 mm');
  await sel(page, 'Alésage').fill('12'); await sel(page, 'Diamètre du moyeu').fill('10'); await ok(page);
  await expect(page.locator('#dialog')).toBeVisible(); await expect(page.locator('#gear-hint')).toContainText('alésage trop gros');
  await sel(page, 'Diamètre du moyeu').fill('18'); await sel(page, 'Longueur du moyeu').fill('4'); await ok(page); await feats(page, 1);
  expect(await box(page)).toEqual([expect.closeTo(-22, 1), expect.closeTo(-22, 1), 0, expect.closeTo(22, 1), expect.closeTo(22, 1), 10]);
  expect(await code(page)).toContain('Cad_parts.Gear.wheel ~module_:2. ~teeth:20 ~width:6. ~backlash:0.15 ~bore:12. ~hub:(18., 4.) ()');
  await page.getByRole('button', { name: 'Nouveau' }).click();
  await cmd(page, 'Engrenage'); await sel(page, 'Type').selectOption({ label: 'Conique (axes à 90°)' });
  await sel(page, 'Module').fill('1.25'); await sel(page, 'Nombre de dents').fill('16'); await sel(page, 'Dents de l’autre').fill('16'); await sel(page, 'Largeur').fill('5');
  await sel(page, 'Montage').fill('10'); await expect(page.locator('#gear-hint')).toContainText('distance de montage d’au moins 11.11 mm');
  await sel(page, 'Montage').fill('20'); await sel(page, 'Diamètre du moyeu').fill('14'); await expect(page.locator('#gear-hint')).toContainText('Sommet du cône à 20 mm'); await shot(page, 'engrenage-conique-dialogue');
  await ok(page); await feats(page, 1); await shot(page, 'engrenage-conique');
  expect((await box(page))[5]).toBeCloseTo(20 - 10 + 5 * Math.SQRT1_2, 2); // petit bout des dents
});
