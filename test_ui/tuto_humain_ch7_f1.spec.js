// Black Book ch. 7, Practical 2 (répartiteur de freinage de F1) comme un utilisateur, depuis un
// document vide : support, barre filetée, rotule, vérin, coude, tige, puis les liaisons cliquées
// et la copie du second vérin. Cotes inventées (le livre part d'un fichier fourni), vrai filet
// M14 au lieu d'un pivot simple : la barre avance de 2 mm par tour et déplace les vérins.
import { test, expect } from './fixtures.js';
import { cmd, open, shot, code, view, humanClick, partPoint, worldPoint, where, inter, box, approach, contour, sel, step, ok, feats, sketchOn, circle, rect, cylinder, extrude, offsetPlane, drill, component, finishComponent, hexagon as humanSketchHex, joint, turn, humanSketch } from './lib7.js';

test('ch. 7 Practical 2 : répartiteur de freinage au clic humain', async ({ page }) => {
  test.setTimeout(900000);
  await open(page);
  await step('support : bagues, équerre creuse, alésages', async () => {
    await sketchOn(page, 'Plan XY', [-35, -35, 35, 35]); await circle(page, 0, 0, 60); await extrude(page, 50); await feats(page, 1);
    const p15 = await offsetPlane(page, null, 15);
    await sketchOn(page, p15, [-38, -38, 38, 38]); await circle(page, 0, 0, 50); await circle(page, 0, 0, 70); await extrude(page, 20, { op: 'Couper', dir: 'Un côté' }); await feats(page, 2);
    await sketchOn(page, 'Plan XZ', [-100, -5, 5, 55]); await contour(page, [[-20, 0], [-95, 0], [-95, 6], [-32, 50], [-20, 50], [-20, 0]]); await extrude(page, 44, { op: 'Joindre', dir: 'Symétrique' }); await feats(page, 3);
    await sketchOn(page, 'Plan XZ', [-100, -5, 5, 60]); await rect(page, [-88, 6], [-36, 58]); await extrude(page, 34, { op: 'Couper', dir: 'Symétrique' }); await feats(page, 4);
    await shot(page, 'ch7-p2-equerre');
    await sketchOn(page, 'Plan XY', [-40, -40, 40, 40]); await circle(page, 0, 0, 36); await extrude(page, 51.5, { op: 'Joindre', dir: 'Un côté' }); await feats(page, 5);
    await sketchOn(page, 'Plan XZ', [-30, 0, 30, 50]); await circle(page, 0, 25, 20); await extrude(page, 54, { op: 'Joindre', dir: 'Symétrique' }); await feats(page, 6);
    await sketchOn(page, 'Plan XY', [-95, -30, 25, 30]); await circle(page, 0, 0, 30); await extrude(page, 60, { op: 'Couper', dir: 'Un côté' }); await feats(page, 7);
    await sketchOn(page, 'Plan XY', [-95, -30, 25, 30]); await circle(page, -72, 0, 16); await circle(page, -48, 0, 10); await extrude(page, 10, { op: 'Couper', dir: 'Un côté' }); await feats(page, 8);
    await cmd(page, 'Filetage'); await sel(page, 'Taille').selectOption({ label: 'M14' }); await sel(page, 'Longueur').fill('64'); await sel(page, 'Axe').selectOption({ label: 'Y' });
    const xyz = page.locator('#dialog .drow', { hasText: 'Position' }).locator('input'); await xyz.nth(1).fill('-32'); await xyz.nth(2).fill('25');
    await sel(page, 'Opération').selectOption({ label: 'Couper' }); await sel(page, 'Jeu').fill('0.4'); await ok(page); await feats(page, 9);
    await page.locator('#home').click(); await page.waitForTimeout(400); await page.keyboard.press('f'); await page.waitForTimeout(400); await shot(page, 'ch7-p2-support');
    expect(await box(page)).toEqual([-95, expect.closeTo(-30, 1), 0, 30, expect.closeTo(30, 1), 51.5]);
  });
  await step('barre : arbre étagé, filet M14', async () => {
    await component(page, 'barre', 'support');
    await cylinder(page, 3, 108, [0, 0, -54]); await feats(page, 1); await cylinder(page, 5, 82, [0, 0, -41]); await feats(page, 2);
    await cmd(page, 'Filetage'); await sel(page, 'Taille').selectOption({ label: 'M14' }); await sel(page, 'Longueur').fill('64'); await page.locator('#dialog .drow', { hasText: 'Position' }).locator('input').nth(2).fill('-32'); await ok(page); await feats(page, 3);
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
    await cmd(page, 'Filetage'); await sel(page, 'Taille').selectOption({ label: 'M10' }); await sel(page, 'Longueur').fill('25'); await page.locator('#dialog .drow', { hasText: 'Position' }).locator('input').nth(2).fill('99'); await ok(page); await feats(page, 2);
    expect((await box(page)).map((v) => Math.round(v))).toEqual([-5, -5, 0, 5, 5, 124]); await finishComponent(page); await turn(page, 'iso'); await page.keyboard.press('f'); await page.waitForTimeout(300); await shot(page, 'ch7-p2-pieces');
  });
  const joints = (n) => expect(page.locator('#tree')).toContainText(`Liaisons (${n})`);
  await step('rotule tirée à la souris hors de l’alésage du support', async () => {
    await turn(page, 'Dessus'); const a = await partPoint(page, 'rotule', [4, 0, 5]), b = await partPoint(page, 'rotule', [4, -70, 5]);
    await page.mouse.move(...a); await page.mouse.down(); await page.mouse.move(...b, { steps: 12 }); await page.mouse.up();
    await expect.poll(async () => (await where(page, 'rotule'))[1]).toBeLessThan(-60); await expect.poll(() => code(page)).toMatch(/Part\.make ~at:\(Geom\.Frame\.at [^)]*\(-[67]\d[^)]*\) 0\.\)[^\n]*"rotule"/);
    await shot(page, 'ch7-p2-tiree');
  });
  await step('pivot : barre entre les deux faces du support', async () => {
    await joint(page, 'Pivot (rotation)', { part: 'support', at: Object.assign([8.5, -27, 25], { view: 'Avant' }), between: Object.assign([8.5, 27, 25], { view: 'Arrière' }) },
      { part: 'barre', at: Object.assign([1, 0, 54], { view: 'Dessus' }), between: Object.assign([1, 0, -54], { view: 'Dessous' }) }, { look: 'ch7-p2-liaison1' });
    await joints(1);
    await expect.poll(() => where(page, 'barre')).toEqual([0, 0, 25]); await expect.poll(() => inter(page)).toEqual([]); // le filet M14 tient dans son taraudage
  });
  await step('encastrement : rotule contre l’épaulement', async () => {
    await joint(page, 'Encastrement', { part: 'barre', at: [4, 0, -41], view: 'Avant' }, { part: 'rotule', at: [4, 0, 5], view: 'Dessus' }, { look: 'ch7-p2-liaison2' }); await joints(2);
    await expect.poll(() => where(page, 'rotule')).toEqual([0, -46, 25]);
  });
  await step('pivot : chape du vérin sur la rotule', async () => {
    await joint(page, 'Pivot (rotation)', { part: 'rotule', at: [4, 0, -5], view: 'Avant' }, { part: 'vérin', at: [7.3, -4, 0], view: 'Avant' }, { look: 'ch7-p2-liaison3', offset: -1, flip: true }); await joints(3); await expect.poll(() => where(page, 'vérin', [0, 0, 32])).toEqual([0, -46, 57]); // chape centrée sur la rotule, raccords vers le haut
  });
  await step('encastrement : coude dans son raccord', async () => {
    await joint(page, 'Encastrement', { part: 'vérin', at: [92.2, 0, 32], view: 'Dessus' }, { part: 'coude', at: [3.5, 0, -8], view: 'Dessous' }, { look: 'ch7-p2-liaison4', offset: -8 }); await joints(4); await expect.poll(() => where(page, 'coude')).toEqual([88, -46, 57]);
  });
  await step('glissière : tige dans le vérin', async () => {
    await joint(page, 'Glissière (translation)', { part: 'vérin', at: [113, 5.3, 0], view: 'Droite' }, { part: 'tige', at: [5, 0, 0], view: 'Dessous' }, { look: 'ch7-p2-liaison5', limits: [-85, -15], init: -60 }); await joints(5); await expect.poll(() => where(page, 'tige')).toEqual([53, -46, 25]); await expect.poll(() => inter(page)).toEqual([]); // 60 mm dans l'alésage, vers l'avant
    await turn(page, 'iso'); await shot(page, 'ch7-p2-un-cote');
  });
  await step('copie de l’autre vérin et pivot de sa rotule', async () => {
    const row = (n) => page.locator('#tree .row', { hasText: new RegExp(`${n}`) }).first();
    await row('rotule').click(); for (const n of ['vérin', 'coude', 'tige']) await row(n).click({ modifiers: ['ControlOrMeta'] });
    await page.getByRole('button', { name: 'Copier' }).click(); await ok(page); await joints(8); await expect(page.locator('#tree')).toContainText('Composants (10)'); await page.waitForTimeout(1500); await shot(page, 'ch7-p2-copie');
    await joint(page, 'Pivot (rotation)', { part: 'barre', at: [4, 0, 41], view: 'Arrière' }, { part: 'rotule 2', at: [4, 0, -5], view: 'Avant' }, { look: 'ch7-p2-liaison6', limits: [-540, 540] }); await joints(9);
    await expect.poll(() => where(page, 'rotule 2')).toEqual([0, 46, 25]); await expect.poll(() => where(page, 'vérin 2', [0, 0, 32])).toEqual([0, 46, 57]); await expect.poll(() => inter(page)).toEqual([]); await turn(page, 'iso'); await shot(page, 'ch7-p2-deux-cotes');
  });
  await step('la barre devient une vis de pas 2 ; liens qui gardent les vérins droits', async () => {
    await page.locator('#tree .row', { hasText: 'pivot_barre' }).dblclick(); await sel(page, 'Type').selectOption({ label: 'Vis (rotation et avance)' });
    await page.locator('#joint-pitch').fill('2'); await page.locator('#joint-lo').fill('-540'); await page.locator('#joint-hi').fill('540'); await shot(page, 'ch7-p2-vis'); await ok(page); await expect(page.locator('#dialog')).toBeHidden();
    for (const [n, ratio] of [['pivot_vérin', -1], ['pivot_rotule 2', 1]]) { await page.getByRole('button', { name: 'Lien' }).click(); await sel(page, 'Menante').selectOption('pivot_barre'); await sel(page, 'Menée').selectOption(n); await sel(page, 'Rapport').fill(String(ratio)); await ok(page); await expect(page.locator('#dialog')).toBeHidden(); await page.waitForTimeout(1500); }
    await page.getByRole('button', { name: 'Mouvement' }).click(); const s = page.locator('#dialog input[data-name=pivot_barre]'); await s.focus(); for (let k = 0; k < 120; k++) await page.keyboard.press('ArrowRight');
    // Un tour : la barre avance de 2 mm et emporte les deux vérins, qui restent droits.
    await expect.poll(() => where(page, 'barre')).toEqual([0, -2, 25]); await expect.poll(() => where(page, 'vérin')).toEqual([0, -48, 25]); await expect.poll(() => where(page, 'vérin 2')).toEqual([0, 44, 25]);
    for (let k = 0; k < 30; k++) await page.keyboard.press('ArrowRight'); // un quart de tour de plus
    await expect.poll(() => where(page, 'barre')).toEqual([0, -2.5, 25]);
    for (const n of ['vérin', 'vérin 2']) { const a = await where(page, n), b = await where(page, n, [0, 0, 32]); expect(b).toEqual([a[0], a[1], 57]); } // raccords toujours vers le haut
    await expect.poll(() => inter(page)).toEqual([]); await shot(page, 'ch7-p2-mouvement');
    await page.getByRole('button', { name: 'Fermer' }).click();
  });
  await step('tige tirée à la souris, entre ses butées', async () => {
    await turn(page, 'iso'); await page.keyboard.press('f'); await page.waitForTimeout(500);
    const pull = async (dx) => { const a = await partPoint(page, 'tige', [0, 5, 85]), b = await worldPoint(page, (await where(page, 'tige', [0, 5, 85])).map((v, k) => v + (k ? 0 : dx))); await page.mouse.move(...a); await page.mouse.down(); await page.mouse.move(...b, { steps: 15 }); await page.mouse.up(); await page.waitForTimeout(800); };
    await pull(20); const x = (await where(page, 'tige'))[0]; expect(x).toBeGreaterThan(68); expect(x).toBeLessThan(78);
    await pull(60); expect((await where(page, 'tige'))[0]).toBeCloseTo(98, 1); // butée : 15 mm de tige restent guidés
    expect((await where(page, 'tige 2'))[0]).toBeCloseTo(53, 1); await shot(page, 'ch7-p2-tige-tiree');
  });
  await step('collisions sur toute la course, jeux, export', async () => {
    await page.getByRole('button', { name: 'Interférences' }).click(); await sel(page, 'Articulation').selectOption('pivot_barre'); await page.locator('#inter-course').click();
    await expect(page.locator('#course-list')).toContainText('Aucune', { timeout: 120000 }); await expect(page.locator('#course-list li')).toHaveText(['Aucune interférence de -540 à 540 °.']); await shot(page, 'ch7-p2-course'); await page.getByRole('button', { name: 'Fermer' }).click();
    await page.getByRole('button', { name: 'Jeux' }).click(); await expect(page.locator('#gap-list')).toContainText('support et barre', { timeout: 30000 }); await expect(page.locator('#gap-list')).toContainText('support et barre : 0.23 mm'); // filet au jeu 0,4 : il tourne une fois imprimé
    await expect(page.locator('#gap-list li.bad')).toHaveText([/^barre et rotule 2 : contact/]); // la rotule 2 s'appuie sur l'épaulement qui la porte
    await shot(page, 'ch7-p2-jeux'); await page.getByRole('button', { name: 'Fermer' }).click();
    const file = page.waitForEvent('download'); await page.getByRole('button', { name: '3MF' }).click(); expect((await file).suggestedFilename()).toMatch(/\.3mf$/);
  });
});
