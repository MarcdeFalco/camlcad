// Black Book ch. 7, Practical 1 (poignée tournante) comme un utilisateur, depuis un document vide :
// moyeu (boule percée, tige, deux petites boules à trou borgne), puis la poignée dans un second
// composant, copiée, et deux encastrements cliqués dans la vue. Cotes inventées (les pièces du
// livre viennent d'un fichier fourni) : boule R20, alésage Ø16, tige Ø8 × 160, boules R12.
import { test, expect } from './fixtures.js';
import { cmd, open, shot, sketchPoint, worldPoint, code, humanClick, humanSketch, partPoint, where, inter, box, frame, contour, sel, step } from './lib7.js';

test('ch. 7 Practical 1 : poignée assemblée au clic humain', async ({ page }) => {
  test.setTimeout(400000);
  await open(page);
  const feats = (n) => expect(page.locator('#timeline .feat')).toHaveCount(n);
  const ok = () => page.getByRole('button', { name: 'OK' }).click();
  await step('moyeu : boule, tige, petites boules', async () => {
    await cmd(page, 'Sphère'); await sel(page, 'Rayon').fill('20'); await ok(); await feats(1);
    await page.locator('#tree .row', { hasText: 'Plan XZ' }).click(); await page.waitForTimeout(400);
    await page.keyboard.press('c'); await humanSketch(page, 0, 0); await page.mouse.move(...await sketchPoint(page, 6, 1), { steps: 3 }); await page.keyboard.type('8'); await page.keyboard.press('Enter');
    await page.keyboard.press('e'); await sel(page, 'Direction').selectOption({ label: 'Symétrique' }); await sel(page, 'Distance').fill('160'); await ok(); await feats(2);
    await cmd(page, 'Sphère'); await sel(page, 'Rayon').fill('12'); await page.locator('#dialog .drow', { hasText: 'Centre' }).locator('input').nth(1).fill('80'); await ok(); await feats(3);
    await page.locator('#timeline .feat').last().click(); await cmd(page, 'Symétrie'); await sel(page, 'Plan').selectOption({ label: 'Plan XZ' }); await ok(); await feats(4);
    await page.keyboard.press('f'); await page.waitForTimeout(300); await shot(page, 'ch7-p1-moyeu-brut');
  });
  await step('méplats et trous', async () => {
    const flat = async (z, circles, d) => {
      await cmd(page, 'Plan décalé'); await sel(page, 'Distance').fill(String(z)); await ok();
      await page.locator('#tree .row', { hasText: /^▱plan\d+/ }).last().click(); await page.waitForTimeout(400); await page.keyboard.press('f'); await page.waitForTimeout(200);
      for (const [x, y] of circles) { await page.keyboard.press('c'); await humanSketch(page, x, y); await page.mouse.move(...await sketchPoint(page, x + d / 2, y + 1), { steps: 3 }); await page.keyboard.type(String(d)); await page.keyboard.press('Enter'); }
      await page.keyboard.press('e'); await sel(page, 'Opération').selectOption({ label: 'Couper' }); await sel(page, 'Direction').selectOption({ label: 'Un côté' }); await ok();
    };
    await flat(16, [[0, 0]], 30); await feats(5);
    await flat(8, [[0, 80], [0, -80]], 24); await feats(6);
    await shot(page, 'ch7-p1-meplats');
    const hole = async (p, dia, depth) => {
      await cmd(page, 'Perçage'); await humanClick(page, await worldPoint(page, p));
      await sel(page, 'Diamètre').fill(String(dia)); if (depth) { await sel(page, 'Traversant').uncheck(); await sel(page, 'Profondeur').fill(String(depth)); } await ok();
    };
    await hole([0, 0, 16], 16); await feats(7);
    await hole([0, 80, 8], 8, 14); await feats(8); await hole([0, -80, 8], 8, 14); await feats(9);
    await expect.poll(async () => (await code(page)).match(/percage\d+ =\s+let repere = Geom.Frame.make ~origin:(\(Geom.V3.v [^)]*\)? ?[^)]*\))/g)?.length).toBe(3);
    await shot(page, 'ch7-p1-moyeu');
  });
  await step('composant « poignée » : profil tourné', async () => {
    await cmd(page, 'Composant'); await page.locator('#comp-current').fill('moyeu'); await page.locator('#comp-name').fill('poignée'); await ok();
    await expect(page.locator('#compbar')).toContainText('poignée'); await expect(page.locator('#status')).toContainText('2 pièces');
    await shot(page, 'ch7-p1-composant');
    await page.locator('#tree .row', { hasText: 'Plan XZ' }).click(); await page.waitForTimeout(400); await page.locator('#snap-grid').check();
    await frame(page, [-5, 0, 12, 67]);
    await contour(page, [[0, 0], [4, 0], [4, 13], [8, 13], [8, 16], [5, 20], [5, 30], [7, 60]]);
    await page.keyboard.press('a'); for (const [x, y] of [[0, 60], [7, 60], [0, 67]]) await humanSketch(page, x, y);
    await contour(page, [[0, 67], [0, 0]]);
    await shot(page, 'ch7-p1-profil');
    await page.locator('#sketch-revolve').click(); await expect(page.locator('#dialog')).toContainText('RÉVOLUTION'); await ok(); await feats(1);
    await shot(page, 'ch7-p1-poignee');
    expect(await box(page)).toEqual([expect.closeTo(-8, 1), expect.closeTo(-8, 1), 0, expect.closeTo(8, 1), expect.closeTo(8, 1), 67]);
    await page.getByRole('button', { name: 'Terminer le composant' }).click(); await page.waitForTimeout(1500);
    await shot(page, 'ch7-p1-deux-pieces');
  });
  await step('encastrement cliqué : collet de la poignée sur le trou de la petite boule', async () => {
    await page.locator('#home').click(); await page.waitForTimeout(400); await page.keyboard.press('f'); await page.waitForTimeout(300);
    await page.getByRole('button', { name: 'Liaison' }).click(); await sel(page, 'Type').selectOption({ label: 'Encastrement' });
    await page.mouse.move(...await partPoint(page, 'poignée', [8 * Math.SQRT1_2, -8 * Math.SQRT1_2, 13]), { steps: 4 }); await shot(page, 'ch7-p1-survol');
    await humanClick(page, await partPoint(page, 'poignée', [8 * Math.SQRT1_2, -8 * Math.SQRT1_2, 13]));
    await humanClick(page, await partPoint(page, 'moyeu', [4, -80, 8]));
    await shot(page, 'ch7-p1-apercu');
    await ok(); await expect(page.locator('#tree')).toContainText('Liaisons (1)'); await shot(page, 'ch7-p1-encastree');
    console.log(await where(page, 'poignée'), await inter(page)); console.log((await code(page)).split('\n').slice(-30).join('\n'));
  });
});
