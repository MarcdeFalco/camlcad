// Black Book ch. 7, Practical 2 (répartiteur de freinage), suite de tuto_humain_ch7_f1_1_support : vérin, coude, tige.
import { test, expect } from './fixtures.js';
import { cmd, open, shot, box, contour, sel, step, ok, feats, sketchOn, circle, rect, cylinder, extrude, offsetPlane, drill, component, finishComponent, turn, humanSketch, etape, reprendre, hexagon as humanSketchHex } from './lib7.js';

test('ch. 7 Practical 2 : répartiteur de freinage (2) vérin, coude et tige', async ({ page }) => {
  test.setTimeout(600000);
  await open(page); await reprendre(page, 'ch7_f1_1');
  await step('vérin : chape, corps, colliers, raccords', async () => {
    await component(page, 'vérin');
    await sketchOn(page, 'Plan XZ', [-15, -20, 40, 20]); await circle(page, 0, 0, 22); await extrude(page, 8, { dir: 'Symétrique' }); await feats(page, 1);
    await sketchOn(page, 'Plan XZ', [-15, -20, 40, 20]); await rect(page, [0, -11], [20, 11]); await extrude(page, 8, { op: 'Joindre', dir: 'Symétrique' }); await feats(page, 2);
    const a = await offsetPlane(page, 'Plan YZ', 18); await sketchOn(page, a, [-25, -25, 25, 25]); await circle(page, 0, 0, 36); await extrude(page, 95, { op: 'Joindre', dir: 'Un côté' }); await feats(page, 3);
    const b = await offsetPlane(page, 'Plan YZ', 108); await sketchOn(page, b, [-25, -25, 25, 25]); await circle(page, 0, 0, 42); await extrude(page, 5, { op: 'Joindre', dir: 'Un côté' }); await feats(page, 4);
    await sketchOn(page, 'Plan XY', [0, -40, 120, 40]); await circle(page, 40, 0, 16); await extrude(page, 32, { op: 'Joindre', dir: 'Un côté' }); await feats(page, 5);
    const c = await offsetPlane(page, 'Plan XY', 32); await sketchOn(page, c, [0, -40, 120, 40]); await page.locator('[data-tool=polygon]').click(); await humanSketchHex(page, 40, 0, 12); await extrude(page, 5, { op: 'Joindre', dir: 'Un côté' }); await feats(page, 6);
    await sketchOn(page, 'Plan XY', [0, -40, 120, 40]); await page.locator('[data-tool=polygon]').click(); await humanSketchHex(page, 88, 0, 14); await extrude(page, 32, { op: 'Joindre', dir: 'Un côté' }); await feats(page, 7);
    await page.locator('#home').click(); await page.waitForTimeout(400); await page.keyboard.press('f'); await page.waitForTimeout(300); await shot(page, 'ch7-p2-verin-brut');
    await drill(page, [88, 0, 32], { d: 8.4, depth: 8 }); await feats(page, 8);
    await drill(page, [40, 0, 37], { d: 8, depth: 25 }); await feats(page, 9);
    await drill(page, [113, 0, 0], { d: 10.6, depth: 90 }); await feats(page, 10);
    await drill(page, [0, -4, 0], { d: 14.4 }); await feats(page, 11);
    await shot(page, 'ch7-p2-verin'); expect((await box(page)).map((v) => Math.round(v))).toEqual([-11, -21, -21, 113, 21, 37]); await finishComponent(page); await shot(page, 'ch7-p2-pieces');
  });
  await step('coude et tige', async () => {
    await component(page, 'coude');
    await sketchOn(page, 'Plan XZ', [-14, -12, 20, 16]); await contour(page, [[0, -8], [0, 12], [12, 12]]);
    await page.getByRole('button', { name: 'Congé' }).click(); await humanSketch(page, 0, 12); await page.keyboard.type('7'); await page.keyboard.press('Enter');
    await page.locator('#sketch-pipe').click(); await sel(page, 'Rayon').fill('4'); await sel(page, 'Paroi').fill('1.2'); await ok(page); await feats(page, 1);
    expect((await box(page)).map((v) => Math.round(v))).toEqual([-4, -4, -8, 12, 4, 16]); await finishComponent(page);
    await component(page, 'tige'); await cylinder(page, 5, 100); await feats(page, 1);
    await cmd(page, 'Tige filetée'); await sel(page, 'Taille').selectOption({ label: 'M10' }); await sel(page, 'Longueur').fill('25'); await page.locator('#dialog .drow', { hasText: 'Position' }).locator('input').nth(2).fill('99'); await ok(page); await feats(page, 2);
    expect((await box(page)).map((v) => Math.round(v))).toEqual([-5, -5, 0, 5, 5, 124]); await finishComponent(page); await turn(page, 'iso'); await page.keyboard.press('f'); await page.waitForTimeout(300); await shot(page, 'ch7-p2-pieces');
  });
  await etape(page, 'ch7_f1_2');
});
