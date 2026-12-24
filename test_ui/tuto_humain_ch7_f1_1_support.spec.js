// Black Book ch. 7, Practical 2 (répartiteur de freinage de F1) comme un utilisateur, depuis un
// document vide : support, barre filetée, rotule, vérin, coude, tige, puis les liaisons cliquées
// et la copie du second vérin. Cotes inventées (le livre part d'un fichier fourni), vrai filet
// M14 au lieu d'un pivot simple : la barre avance de 2 mm par tour et déplace les vérins.
import { test, expect } from './fixtures.js';
import { cmd, open, shot, box, contour, sel, step, ok, feats, sketchOn, circle, rect, cylinder, extrude, offsetPlane, drill, component, finishComponent, etape } from './lib7.js';

test('ch. 7 Practical 2 : répartiteur de freinage (1) support, barre et rotule', async ({ page }) => {
  test.setTimeout(600000);
  await open(page);
  await step('support : bagues, équerre creuse, alésages', async () => {
    await sketchOn(page, 'Plan XY', [-35, -35, 35, 35]); await circle(page, 0, 0, 60); await extrude(page, 50); await feats(page, 1);
    const p15 = await offsetPlane(page, null, 15);
    await sketchOn(page, p15, [-38, -38, 38, 38]); await circle(page, 0, 0, 50); await circle(page, 0, 0, 70); await extrude(page, 20, { op: 'Couper', dir: 'Un côté' }); await feats(page, 2);
    await sketchOn(page, 'Plan XZ', [-100, -5, -10, 55]); await contour(page, [[-20, 0], [-95, 0], [-95, 6], [-32, 50], [-20, 50], [-20, 0]]); await extrude(page, 44, { op: 'Joindre', dir: 'Symétrique' }); await feats(page, 3);
    await sketchOn(page, 'Plan XZ', [-100, -5, 5, 60]); await rect(page, [-88, 6], [-36, 58]); await extrude(page, 34, { op: 'Couper', dir: 'Symétrique' }); await feats(page, 4);
    await shot(page, 'ch7-p2-equerre');
    await sketchOn(page, 'Plan XY', [-40, -40, 40, 40]); await circle(page, 0, 0, 36); await extrude(page, 51.5, { op: 'Joindre', dir: 'Un côté' }); await feats(page, 5);
    await sketchOn(page, 'Plan XZ', [-30, 0, 30, 50]); await circle(page, 0, 25, 20); await extrude(page, 54, { op: 'Joindre', dir: 'Symétrique' }); await feats(page, 6);
    await sketchOn(page, 'Plan XY', [-95, -30, 25, 30]); await circle(page, 0, 0, 30); await extrude(page, 60, { op: 'Couper', dir: 'Un côté' }); await feats(page, 7);
    await sketchOn(page, 'Plan XY', [-95, -30, 25, 30]); await circle(page, -72, 0, 16); await circle(page, -48, 0, 10); await extrude(page, 10, { op: 'Couper', dir: 'Un côté' }); await feats(page, 8);
    await cmd(page, 'Tige filetée'); await sel(page, 'Taille').selectOption({ label: 'M14' }); await sel(page, 'Longueur').fill('64'); await sel(page, 'Axe').selectOption({ label: 'Y' });
    const xyz = page.locator('#dialog .drow', { hasText: 'Position' }).locator('input'); await xyz.nth(1).fill('-32'); await xyz.nth(2).fill('25');
    await sel(page, 'Opération').selectOption({ label: 'Couper' }); await sel(page, 'Jeu').fill('0.4'); await ok(page); await feats(page, 9);
    await page.locator('#home').click(); await page.waitForTimeout(400); await page.keyboard.press('f'); await page.waitForTimeout(400); await shot(page, 'ch7-p2-support');
    expect(await box(page)).toEqual([-95, expect.closeTo(-30, 1), 0, 30, expect.closeTo(30, 1), 51.5]);
  });
  await step('barre : arbre étagé, filet M14', async () => {
    await component(page, 'barre', 'support');
    await cylinder(page, 3, 108, [0, 0, -54]); await feats(page, 1); await cylinder(page, 5, 82, [0, 0, -41]); await feats(page, 2);
    await cmd(page, 'Tige filetée'); await sel(page, 'Taille').selectOption({ label: 'M14' }); await sel(page, 'Longueur').fill('64'); await page.locator('#dialog .drow', { hasText: 'Position' }).locator('input').nth(2).fill('-32'); await ok(page); await feats(page, 3);
    expect(await box(page)).toEqual([expect.closeTo(-7, 1), expect.closeTo(-7, 1), -54, expect.closeTo(7, 1), expect.closeTo(7, 1), 54]);
    await shot(page, 'ch7-p2-barre'); await finishComponent(page);
  });
  await step('rotule : boule à deux méplats, percée', async () => {
    await component(page, 'rotule');
    await cmd(page, 'Sphère'); await sel(page, 'Rayon').fill('7'); await ok(page); await feats(page, 1);
    await sketchOn(page, 'Plan XY', [-10, -10, 10, 10]); await circle(page, 0, 0, 16); await extrude(page, 10, { op: 'Intersection', dir: 'Symétrique' }); await feats(page, 2);
    await page.locator('#home').click(); await page.waitForTimeout(400); await page.keyboard.press('f'); await page.waitForTimeout(300);
    await drill(page, [0, 0, 5], { d: 6.4 }); await feats(page, 3);
    await shot(page, 'ch7-p2-rotule'); await finishComponent(page);
  });
  await etape(page, 'ch7_f1_1');
});
