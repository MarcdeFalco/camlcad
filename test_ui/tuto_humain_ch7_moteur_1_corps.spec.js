// Black Book ch. 7, Practice 1 (moteur et renvoi d'angle) comme un utilisateur, depuis un
// document vide : dix pièces modelées, puis assemblées au clic. L'arbre du moteur entraîne deux
// galets par trois engrenages coniques. Cotes inventées (les pièces du livre viennent d'un
// fichier fourni ; proportions relevées sur les figures 105 à 107) : moteur de 42 mm, module 1,25,
// 16 dents, montage 20 et 13 mm. Le manchon, soudé au moteur dans le livre, est ici une pièce à
// part : c'est lui qui tourne. Jeux d'impression : 0,2 mm au rayon entre pièces emmanchées.
import { test, expect } from './fixtures.js';
import { cmd, open, shot, where, box, contour, sel, step, ok, feats, sketchOn, circle, rect, cylinder, extrude, offsetPlane, component, finishComponent, humanSketch, etape } from './lib7.js';

test('ch. 7 Practice 1 : moteur et renvoi d’angle (1) moteur, arbre, étrier', async ({ page }) => {
  test.setTimeout(600000);
  await open(page);
  const cut = 'Couper', gear = async (o) => { await cmd(page, 'Engrenage'); await sel(page, 'Type').selectOption({ label: 'Conique (axes à 90°)' }); for (const [k, v] of Object.entries(o)) await sel(page, k).fill(String(v)); await ok(page); };
  const near = (b) => expect.poll(() => box(page)).toEqual(b.map((v) => expect.closeTo(v, 1)));
  const R = Math.SQRT1_2, rim = (part, r, z, view, k = 1) => ({ part, at: [k * r * R, -r * R, z], view }), at = (n, z, p) => expect.poll(() => where(page, n, p)).toEqual(z);
  await step('moteur : corps, rainures d’angle, bossage, arbre, connecteur', async () => {
    await sketchOn(page, 'Plan XY', [-24, -24, 24, 24]); await rect(page, [-21, -21], [21, 21]); await extrude(page, 40); await feats(page, 1);
    await sketchOn(page, 'Plan XY', [-24, -24, 24, 24]); for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) await rect(page, [x * 21, y * 21], [x * 17, y * 17]);
    await extrude(page, 34, { op: cut, dir: 'Un côté' }); await feats(page, 2);
    await cylinder(page, 14, 2, [0, 0, 40]); await cylinder(page, 2.5, 12, [0, 0, 42]); await feats(page, 4);
    await sketchOn(page, 'Plan XZ', [-24, -4, 24, 44]); await rect(page, [-4, 2], [4, 10]); await extrude(page, 23); await feats(page, 5);
    await near([-21, -23, 0, 21, 21, 54]); await shot(page, 'ch7-e1-moteur');
  });
  await step('manchon', async () => {
    await component(page, 'manchon', 'moteur'); await cylinder(page, 5.5, 12); await cylinder(page, 12.5, 20, [0, 0, 11]);
    await cylinder(page, 2.75, 11.5, [0, 0, -1], cut); await cylinder(page, 8.2, 16, [0, 0, 16], cut); await feats(page, 4); await near([-12.5, -12.5, 0, 12.5, 12.5, 31]); await finishComponent(page);
  });
  await step('arbre étagé : profil tourné', async () => {
    await component(page, 'arbre'); await sketchOn(page, 'Plan XZ', [-4, -2, 20, 55]);
    await contour(page, [[0, 0], [8, 0], [8, 14], [14, 14], [14, 17], [9, 17], [9, 21], [7, 21], [7, 39], [4, 39], [4, 53], [0, 53], [0, 0]]);
    await page.locator('#sketch-revolve').click(); await expect(page.locator('#dialog')).toContainText('RÉVOLUTION'); await ok(page); await feats(page, 1); await near([-14, -14, 0, 14, 14, 53]); await finishComponent(page);
  });
  await step('étrier : semelle à pans coupés, deux bras arrondis', async () => {
    await component(page, 'étrier'); await sketchOn(page, 'Plan XY', [-32, -32, 32, 32]);
    await contour(page, [[16, -29], [24, -21], [24, 21], [16, 29], [-16, 29], [-24, 21], [-24, -21], [-16, -29], [16, -29]]); await extrude(page, 11);
    await cylinder(page, 17, 9, [0, 0, 3], cut); await cylinder(page, 13, 5, [0, 0, -1], cut);
    const p = await offsetPlane(page, 'Plan XZ', 22); await sketchOn(page, p, [-20, 5, 20, 60]);
    await contour(page, [[-14, 41], [-14, 10], [14, 10], [14, 41]]);
    await page.keyboard.press('a'); for (const [x, y] of [[0, 41], [14, 41], [0, 55]]) await humanSketch(page, x, y); for (const [x, y] of [[0, 41], [0, 55], [-14, 41]]) await humanSketch(page, x, y); await page.keyboard.press('Escape');
    await circle(page, 0, 41, 16); await shot(page, 'ch7-e1-bras'); await extrude(page, 7); await feats(page, 4);
    await page.locator('#timeline .feat').last().click(); await cmd(page, 'Symétrie'); await sel(page, 'Plan').selectOption({ label: 'Plan XZ' }); await ok(page); await feats(page, 5);
    await near([-24, -29, 0, 24, 29, 55]); await shot(page, 'ch7-e1-etrier'); await finishComponent(page);
  });
  await etape(page, 'ch7_moteur_1');
});
