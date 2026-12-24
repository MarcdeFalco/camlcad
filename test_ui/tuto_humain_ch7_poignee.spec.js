// Black Book ch. 7, Practical 1 (poignée tournante) comme un utilisateur, depuis un document vide :
// moyeu (boule percée, tige, deux petites boules à trou borgne), puis la poignée dans un second
// composant, copiée, et deux encastrements cliqués dans la vue. Cotes inventées (les pièces du
// livre viennent d'un fichier fourni) : boule R20, alésage Ø16, tige Ø8 × 160, boules R12,
// trous Ø8,4 pour une tige Ø8 (0,2 mm de jeu au rayon, pour l'impression).
import { test, expect } from './fixtures.js';
import { cmd, open, shot, sketchPoint, worldPoint, code, humanClick, humanSketch, partPoint, where, inter, box, approach, frame, contour, sel, step } from './lib7.js';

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
      const planes = page.locator('#tree .row', { hasText: /^▱plan\d+/ }), n = await planes.count();
      await cmd(page, 'Plan décalé'); await sel(page, 'Distance').fill(String(z)); await ok(); await expect(planes).toHaveCount(n + 1);
      await page.locator('#tree .row', { hasText: /^▱plan\d+/ }).last().click(); await page.waitForTimeout(400); await page.keyboard.press('f'); await page.waitForTimeout(200); await page.locator('#snap-grid').check();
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
    await hole([0, 80, 8], 8.4, 14); await feats(8); await hole([0, -80, 8], 8.4, 14); await feats(9);
    await expect.poll(async () => (await code(page)).match(/percage\d+ =\s+let repere = Face\.on \w+ "[^"]+" in/g)?.length).toBe(3); // perçages liés à leur face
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
    await cmd(page, 'Révolution'); await expect(page.locator('#dialog')).toContainText('RÉVOLUTION'); await ok(); await feats(1);
    await shot(page, 'ch7-p1-poignee');
    expect(await box(page)).toEqual([expect.closeTo(-8, 1), expect.closeTo(-8, 1), 0, expect.closeTo(8, 1), expect.closeTo(8, 1), 67]);
    await page.getByRole('button', { name: 'Terminer le composant' }).click(); await page.waitForTimeout(1500);
    await shot(page, 'ch7-p1-deux-pieces');
  });
  const joint = async (piece, hole) => {
    await page.getByRole('button', { name: 'Liaison' }).click(); await sel(page, 'Type').selectOption({ label: 'Encastrement' });
    await approach(page, () => partPoint(page, piece, [0, 0, 13]));
    const rim = await partPoint(page, piece, [8 * Math.SQRT1_2, -8 * Math.SQRT1_2, 13]);
    await page.mouse.move(...rim, { steps: 4 }); await shot(page, `ch7-p1-survol-${hole > 0 ? 2 : 1}`); await humanClick(page, rim);
    await approach(page, () => partPoint(page, 'moyeu', [0, hole, 8])); await humanClick(page, await partPoint(page, 'moyeu', [4.2, hole, 8])); await shot(page, `ch7-p1-apercu-${hole > 0 ? 2 : 1}`);
    await ok(); await expect(page.locator('#dialog')).toBeHidden();
  };
  const joints = (n) => expect(page.locator('#tree')).toContainText(`Liaisons (${n})`);
  await step('encastrement cliqué : collet de la poignée sur le trou de la petite boule', async () => {
    await page.locator('#home').click(); await page.waitForTimeout(400); await page.keyboard.press('f'); await page.waitForTimeout(300);
    await joint('poignée', -80); await joints(1);
    await expect.poll(() => where(page, 'poignée')).toEqual([0, -80, -5]); // le collet (z = 13) porte sur le méplat (z = 8)
    await expect.poll(() => where(page, 'poignée', [0, 0, 67])).toEqual([0, -80, 62]); // manche vers le haut
  });
  await step('copie de la poignée et second encastrement', async () => {
    await page.locator('#tree .row', { hasText: 'poignée' }).first().click(); await page.getByRole('button', { name: 'Copier' }).click(); await ok();
    await expect(page.locator('#tree')).toContainText('Composants (3)'); await page.waitForTimeout(500); await shot(page, 'ch7-p1-copie');
    await joint('poignée 2', 80); await joints(2);
    await expect.poll(() => where(page, 'poignée 2')).toEqual([0, 80, -5]);
    await expect.poll(() => inter(page)).toEqual([]); // jeu de 0,2 mm au rayon : rien ne se traverse
    await page.locator('#home').click(); await page.waitForTimeout(400); await shot(page, 'ch7-p1-assemblee');
  });
  await step('jeux entre pièces, export', async () => {
    await page.getByRole('button', { name: 'Jeux' }).click(); await expect(page.locator('#gap-list')).toContainText('moyeu'); await page.waitForTimeout(800); await shot(page, 'ch7-p1-jeux');
    await expect(page.locator('#gap-list li')).toHaveText(['moyeu et poignée : contact (encastrés)', 'moyeu et poignée 2 : contact (encastrés)']);
    await page.getByRole('button', { name: 'Fermer' }).click();
    const file = page.waitForEvent('download'); await page.getByRole('button', { name: '3MF' }).click(); await page.getByRole('button', { name: 'Exporter' }).click(); expect((await file).suggestedFilename()).toMatch(/\.3mf$/);
  });
});
