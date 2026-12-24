// Black Book ch. 7, Practice 1 (moteur et renvoi d'angle) comme un utilisateur, depuis un
// document vide : dix pièces modelées, puis assemblées au clic. L'arbre du moteur entraîne deux
// galets par trois engrenages coniques. Cotes inventées (les pièces du livre viennent d'un
// fichier fourni ; proportions relevées sur les figures 105 à 107) : moteur de 42 mm, module 1,25,
// 16 dents, montage 20 et 13 mm. Le manchon, soudé au moteur dans le livre, est ici une pièce à
// part : c'est lui qui tourne. Jeux d'impression : 0,2 mm au rayon entre pièces emmanchées.
import { test, expect } from './fixtures.js';
import { cmd, open, shot, code, where, inter, box, contour, sel, step, ok, feats, sketchOn, circle, rect, cylinder, extrude, offsetPlane, component, finishComponent, joint, turn, load, humanSketch } from './lib7.js';

test('ch. 7 Practice 1 : moteur et renvoi d’angle au clic humain', async ({ page }) => {
  test.setTimeout(900000);
  await open(page); const D = process.env.CH7_DIR;
  const cut = 'Couper', gear = async (o) => { await cmd(page, 'Engrenage'); await sel(page, 'Type').selectOption({ label: 'Conique (axes à 90°)' }); for (const [k, v] of Object.entries(o)) await sel(page, k).fill(String(v)); await ok(page); };
  const near = (b) => expect.poll(() => box(page)).toEqual(b.map((v) => expect.closeTo(v, 1)));
  if (!process.env.CH7_LOAD) {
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
  await step('roulement (deux bagues) et chapeau', async () => {
    await component(page, 'bague ext'); await cylinder(page, 16.8, 8); await cylinder(page, 12.3, 10, [0, 0, -1], cut); await feats(page, 2); await finishComponent(page);
    await component(page, 'bague int'); await cylinder(page, 12, 8); await cylinder(page, 7.2, 10, [0, 0, -1], cut); await feats(page, 2); await finishComponent(page);
    await component(page, 'chapeau'); await cylinder(page, 20, 12); await cylinder(page, 18, 11, [0, 0, -1], cut); await cylinder(page, 8, 14, [0, 0, -1], cut); await feats(page, 3); await finishComponent(page);
  });
  await step('pignon, roue conique, palier, axe, galet', async () => {
    await component(page, 'pignon'); await gear({ Module: 1.25, 'Nombre de dents': 16, 'Dents de l’autre': 16, Largeur: 5, Alésage: 8.4, Jeu: 0.45, 'Diamètre du moyeu': 14, Montage: 20 }); await feats(page, 1); await finishComponent(page);
    await component(page, 'palier'); await cylinder(page, 7.8, 8); await cylinder(page, 10, 2, [0, 0, 7]); await cylinder(page, 3.75, 11, [0, 0, -1], cut); await feats(page, 3); await finishComponent(page);
    await component(page, 'axe'); await cylinder(page, 3.5, 25); await finishComponent(page);
    await component(page, 'roue'); await gear({ Module: 1.25, 'Nombre de dents': 16, 'Dents de l’autre': 16, Largeur: 5, Alésage: 7.2, Jeu: 0.45, 'Diamètre du moyeu': 14, Montage: 13 }); await feats(page, 1); await finishComponent(page);
    await component(page, 'galet'); await cylinder(page, 17, 5); await cylinder(page, 13, 3, [0, 0, 4]); await cylinder(page, 3.6, 9, [0, 0, -1], cut); await feats(page, 3); await finishComponent(page);
    await turn(page, 'iso'); await page.keyboard.press('f'); await page.waitForTimeout(500); await shot(page, 'ch7-e1-pieces');
  });
  if (D) await (await import('node:fs/promises')).writeFile(`${D}/e1.ml`, await code(page));
  } else await load(page, process.env.CH7_LOAD);
  const R = Math.SQRT1_2, rim = (part, r, z, view, k = 1) => ({ part, at: [k * r * R, -r * R, z], view }), at = (n, z, p) => expect.poll(() => where(page, n, p)).toEqual(z);
  const joints = (n) => expect(page.locator('#tree')).toContainText(`Liaisons (${n})`), fix = 'Encastrement', dump = async (n) => { if (D) await (await import('node:fs/promises')).writeFile(`${D}/${n}.ml`, await code(page)); };
  await step('manchon en pivot sur le moteur, arbre dans le manchon, étrier au-dessus', async () => {
    await joint(page, 'Pivot (rotation)', rim('moteur', 14, 42, 'Dessus'), rim('manchon', 5.5, 0, 'Dessous'), { offset: 2, look: 'ch7-e1-liaison1' }); await joints(1); await at('manchon', [0, 0, 44]);
    await joint(page, fix, rim('manchon', 12.5, 31, 'Dessus'), rim('arbre', 14, 14, 'Dessous')); await joints(2); await at('arbre', [0, 0, 61]);
    await joint(page, fix, rim('moteur', 14, 42, 'iso'), rim('étrier', 13, 0, 'Dessous'), { offset: 37 }); await joints(3); await at('étrier', [0, 0, 79]);
  });
  await step('roulement, chapeau, pignon', async () => {
    await joint(page, fix, rim('étrier', 14.6, 3, 'Dessus'), rim('bague ext', 16.8, 0, 'Dessous')); await joints(4); await at('bague ext', [0, 0, 82]);
    await joint(page, fix, rim('arbre', 9, 21, 'Dessus'), rim('bague int', 12, 0, 'Dessous')); await joints(5); await at('bague int', [0, 0, 82]);
    await joint(page, fix, rim('étrier', 17, 11, 'Dessus'), rim('chapeau', 20, 0, 'Dessous')); await joints(6); await at('chapeau', [0, 0, 90]);
    await joint(page, fix, rim('arbre', 7, 39, 'Dessus'), rim('pignon', 7, 0, 'Dessous')); await joints(7); await at('pignon', [0, 0, 120], [0, 0, 20]);
    await turn(page, 'iso'); await shot(page, 'ch7-e1-moteur-monte'); await dump('e2');
  });
  await step('palier, axe, roue conique et galet d’un côté', async () => {
    await joint(page, fix, { part: 'étrier', at: [8 * R, -29, 41 + 8 * R], view: 'Avant' }, rim('palier', 10, 7, 'Dessous')); await joints(8); await at('palier', [0, -31, 120], [0, 0, 9]);
    await joint(page, 'Pivot (rotation)', rim('palier', 3.75, 9, 'Avant'), rim('axe', 3.5, 25, 'Dessus'), { look: 'ch7-e1-axe', flip: true }); await joints(9); await at('axe', [0, -31, 120], [0, 0, 25]);
    await joint(page, fix, rim('axe', 1.5, 25, 'Avant'), rim('roue', 7, 0, 'Dessous'), { offset: -18, angle: 11.25, flip: true, look: 'ch7-e1-roue' }); await joints(10); await at('roue', [0, 0, 120], [0, 0, 13]);
    await joint(page, fix, rim('axe', 1.5, 25, 'Avant'), rim('galet', 13, 7, 'Dessus'), { offset: -11, flip: true }); await joints(11); await at('galet', [0, -20, 120], [0, 0, 7]);
    await turn(page, 'iso'); await shot(page, 'ch7-e1-un-cote'); await dump('e3');
  });
  await step('l’autre côté : copie des quatre pièces', async () => {
    const row = (n) => page.locator('#tree .row', { hasText: new RegExp(`${n}`) }).first();
    await row('palier').click(); for (const n of ['axe', 'roue', 'galet']) await row(n).click({ modifiers: ['ControlOrMeta'] });
    await page.getByRole('button', { name: 'Copier' }).click(); await ok(page); await expect(page.locator('#tree')).toContainText('Composants (16)'); await joints(14); await page.waitForTimeout(1500); await shot(page, 'ch7-e1-copie');
    await joint(page, fix, { part: 'étrier', at: [8 * R, 29, 41 + 8 * R], view: 'Arrière' }, { part: 'palier 2', at: [6, 8, 7], view: 'Dessus' }, { look: 'ch7-e1-palier2' }); await joints(15); await at('palier 2', [0, 31, 120], [0, 0, 9]); await at('roue 2', [0, 0, 120], [0, 0, 13]); await at('galet 2', [0, 13, 120]); await expect.poll(() => inter(page)).toEqual([]); // les trois sommets des cônes au même point, dents dans les creux
    await turn(page, 'iso'); await shot(page, 'ch7-e1-assemble'); await turn(page, 'Droite'); await shot(page, 'ch7-e1-droite'); await dump('e4');
  });
  await step('engrènement : le manchon mène les deux roues', async () => {
    for (const [n, ratio] of [['pivot_axe', 1], ['pivot_axe_2', 1]]) { await page.getByRole('button', { name: 'Lien' }).click(); await sel(page, 'Menante').selectOption('pivot_manchon'); await sel(page, 'Menée').selectOption(n); await sel(page, 'Rapport').fill(String(ratio)); await ok(page); await expect(page.locator('#dialog')).toBeHidden(); await page.waitForTimeout(1500); }
    await dump('e5'); await page.getByRole('button', { name: 'Mouvement' }).click(); const s = page.locator('#dialog input[data-name=pivot_manchon]'); await s.focus();
    for (let k = 0; k < 90; k++) await page.keyboard.press('ArrowRight'); // un quart de tour
    const quarter = async () => { const [p, a, b] = [await where(page, 'pignon', [8, 0, 0]), await where(page, 'roue', [8, 0, 0]), await where(page, 'roue 2', [8, 0, 0])].map((v) => v.map((x) => Math.round(x * 10) / 10 + 0)); return [p, a, b]; };
    const c = 7.8, t = 1.6; // 8 mm à 11,25° (un demi-pas de denture)
    await expect.poll(quarter).toEqual([[0, 8, 100], [expect.closeTo(-t, 0), -13, expect.closeTo(120 + c, 0)], [expect.closeTo(t, 0), 13, expect.closeTo(120 + c, 0)]]);
    await expect.poll(() => inter(page)).toEqual([]); await shot(page, 'ch7-e1-mouvement'); await page.getByRole('button', { name: 'Fermer' }).click();
  });
  await step('aucune collision sur un tour, jeux, export', async () => {
    await page.getByRole('button', { name: 'Interférences' }).click(); await sel(page, 'Articulation').selectOption('pivot_manchon'); await page.locator('#inter-course').click();
    await expect(page.locator('#course-list li')).toHaveText([/^Aucune interférence de /], { timeout: 120000 }); await page.getByRole('button', { name: 'Fermer' }).click();
    await page.getByRole('button', { name: 'Jeux' }).click(); await expect(page.locator('#gap-list')).toContainText('pignon et roue 2', { timeout: 30000 }); await shot(page, 'ch7-e1-jeux');
    console.log(await page.locator('#gap-list').innerText()); await expect(page.locator('#gap-list li.bad')).toHaveCount(0); await page.getByRole('button', { name: 'Fermer' }).click();
    const file = page.waitForEvent('download'); await page.getByRole('button', { name: '3MF' }).click(); expect((await file).suggestedFilename()).toMatch(/\.3mf$/);
  });
});
