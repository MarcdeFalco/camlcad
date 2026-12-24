// Tutoriel public Hubs « CAD modeling #1 – Enclosures » (https://hubs.com/blog/cad-modeling-1-enclosures)
// au clic humain : moitié haute extrudée de 8, congés des arêtes verticales (10 devant, 5 derrière),
// chanfrein de 3 sur tout le bord du dessus, moitié basse extrudée de 8 vers le bas en nouveau
// corps depuis la face du dessous, chanfrein de 1 en bas, coque de 2,4 (six largeurs de buse de
// 0,4) pour chaque moitié. Le contour exact n'est que dans les figures : rectangle 100 × 60.
import { test, expect } from './fixtures.js';
import { cmd, open, shot, sketchPoint, worldPoint, code, triangles, humanClick, humanSketch } from './lib.js';
import { exportStl, rayHits } from './geometry.js';
// Abscisses mesurées au centième près (bords projetés arrondis au centième).
const near = (got, want) => { expect(got.length).toBeGreaterThanOrEqual(want.length); want.forEach((w, k) => expect(Math.abs(got[k] - w)).toBeLessThanOrEqual(0.02)); };
const row = (page, l) => page.locator('#dialog .drow', { hasText: l });

test('boîtier Hubs : deux moitiés aux coins arrondis, chanfreinées, en coque', async ({ page }) => {
  test.setTimeout(240000);
  await open(page);
  const feats = (n) => expect(page.locator('#timeline .feat')).toHaveCount(n);
  const fit = async () => { await page.keyboard.press('f'); await page.waitForTimeout(400); };
  const home = async () => { await page.locator('#home').click(); await page.waitForTimeout(600); await fit(); };
  const settle = () => page.waitForTimeout(600);
  const edge = async (kind, at, v, n) => {
    await cmd(page, kind); await humanClick(page, await worldPoint(page, at));
    await expect(page.locator('#dialog')).toContainText(kind === 'Congé' ? 'CONGÉ' : 'CHANFREIN');
    await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.type(String(v)); await page.keyboard.press('Enter'); await feats(n); await settle();
  };
  // 1-2. Moitié haute : rectangle par le centre 100 × 60, extrudé de 8.
  await page.keyboard.press('s'); await page.locator('#tree .row', { hasText: 'Plan XY' }).click(); await expect(page.locator('#palette')).toBeVisible();
  await page.locator('[data-tool=crect]').click(); await humanSketch(page, 0, 0); await page.mouse.move(...await sketchPoint(page, 30, 20), { steps: 3 });
  await page.keyboard.type('100'); await page.keyboard.press('Tab'); await page.keyboard.type('60'); await page.keyboard.press('Enter'); await page.waitForTimeout(300);
  await page.getByRole('button', { name: "Terminer l'esquisse" }).click(); await page.keyboard.press('e'); await expect(page.locator('#dialog')).toContainText('EXTRUSION');
  await page.locator('#gizmo-field').click(); await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.type('8'); await page.keyboard.press('Enter'); await feats(1); await home();
  // 3. Congés des arêtes verticales, puis chanfrein du bord du dessus (devenu lisse) : un clic.
  await edge('Congé', [50, -30, 4], 10, 2); await edge('Congé', [-50, -30, 4], 10, 3);
  await edge('Congé', [50, 30, 4], 5, 4);
  // L'arête arrière gauche est cachée : vue de derrière par le cube (Avant, puis deux flèches).
  await page.locator('#home').click(); await settle(); await page.locator('.cubeface', { hasText: 'Avant' }).click(); await settle();
  for (let i = 0; i < 2; i++) { await page.locator('.cubearrow.right').click(); await settle(); }
  await edge('Congé', [-50, 30, 4], 5, 5); await home();
  await shot(page, 'web-hubs-1-conges');
  await cmd(page, 'Chanfrein'); await humanClick(page, await worldPoint(page, [0, -30, 8]));
  await expect(page.locator('#dialog')).toContainText('bord entier de la face');
  await shot(page, 'web-hubs-2-chanfrein');
  await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.type('3'); await page.keyboard.press('Enter'); await feats(6); await settle();
  expect(await code(page)).toContain('Cad_parts.Edge_band.chamfer ~d:3.');
  await home(); await shot(page, 'web-hubs-3-haut');
  const top = await exportStl(page);
  expect(top.closed).toBe(true);
  // Le chanfrein : 3 de moins sur le dessus, sur tout le tour (devant, derrière, côtés, coins).
  expect(rayHits(top.tris, [0, -40, 7.99], [0, 1, 0])[0]).toBeCloseTo(10 + 2.99, 1);
  expect(rayHits(top.tris, [0, -40, 4], [0, 1, 0])[0]).toBeCloseTo(10, 2);
  // 4. Moitié basse : la face du dessous cliquée (vue par le cube), Extrusion de 8 vers le bas en
  // nouveau corps ; puis chanfrein de 1 sur tout son bord du bas.
  await page.locator('#home').click(); await settle(); await page.locator('.cubeface', { hasText: 'Avant' }).click(); await settle(); await page.locator('.cubearrow.down').click(); await settle(); await fit();
  await humanClick(page, await worldPoint(page, [10, 5, 0])); await page.keyboard.press('e');
  await expect(page.locator('#dialog')).toContainText('EXTRUSION');
  await row(page, 'Opération').locator('select').selectOption({ label: 'Nouveau corps' });
  await page.locator('#dialog .drow input:not([type=checkbox])').first().fill('8'); await page.keyboard.press('Enter'); await settle();
  await expect(page.locator('#tree')).toContainText('corps 2'); await fit(); await shot(page, 'web-hubs-4-bas');
  await cmd(page, 'Chanfrein'); await humanClick(page, await worldPoint(page, [0, -30, -8]));
  await expect(page.locator('#dialog')).toContainText('bord entier de la face');
  await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.type('1'); await page.keyboard.press('Enter'); await settle();
  await home(); await shot(page, 'web-hubs-5-deux-moities');
  // 5. Coque de 2,4 : moitié basse ouverte par le haut (la moitié haute, transparente, laisse cliquer).
  const shell = async (at) => {
    await cmd(page, 'Coque'); await page.locator('#dialog .drow input:not([type=checkbox])').fill('2.4');
    await humanClick(page, await worldPoint(page, at)); await expect(page.locator('#shell-faces li button')).toHaveCount(1);
    const t = await triangles(page); await page.getByRole('button', { name: 'OK' }).click(); await expect.poll(() => triangles(page), { timeout: 60000 }).not.toBe(t); await settle();
  };
  await shell([10, 5, 0]); await shot(page, 'web-hubs-6-coque-bas');
  await page.getByRole('button', { name: 'Terminer le composant' }).click(); await settle();
  // Moitié haute ouverte par le bas : son composant ouvert (double-clic), la basse en transparence.
  await page.locator('#tree .row', { hasText: /^⏚corps 1/ }).dblclick(); await settle();
  await expect(page.getByRole('button', { name: 'Terminer le composant' })).toBeVisible();
  await page.locator('#home').click(); await settle(); await page.locator('.cubeface', { hasText: 'Avant' }).click(); await settle(); await page.locator('.cubearrow.down').click(); await settle(); await fit();
  await shell([10, 5, 0]); await shot(page, 'web-hubs-7-coque-haut');
  // 6. Rebord d'emboîtement (Hubs : décalages du bord projeté). Rainure dans la moitié haute : sur
  // le chant du dessous, bord projeté, contour extérieur décalé de 1,2 vers l'intérieur, la bande
  // jusqu'au bord intérieur coupée sur 3.
  const rim = async (off, at) => {
    await page.getByRole('button', { name: 'Esquisse' }).click(); await humanClick(page, await worldPoint(page, at[0]));
    await expect(page.locator('#palette')).toBeVisible(); await page.waitForTimeout(500);
    await page.getByRole('button', { name: 'Projeter' }).click(); await page.waitForTimeout(300);
    await page.locator('[data-tool=offset]').click(); await humanClick(page, await worldPoint(page, at[1]));
    await expect(page.locator('#sketch-ask input')).toBeFocused();
    await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.type(String(off)); await page.keyboard.press('Enter'); await page.waitForTimeout(400);
    await expect(page.locator('#sketch-status')).not.toContainText('⚠');
  };
  await rim(1.2, [[0, -28.8, 0], [0, -30, 0]]); await shot(page, 'web-hubs-8-rainure-esquisse');
  // Extrusion : la bande cliquée dans la vue (comme on clique un profil dans Fusion), coupée sur 3.
  const band = async (at, d, op, n) => {
    await page.getByRole('button', { name: "Terminer l'esquisse" }).click(); await page.keyboard.press('e');
    await expect(page.locator('#dialog')).toContainText('EXTRUSION');
    await humanClick(page, await worldPoint(page, at));
    await row(page, 'Opération').locator('select').selectOption({ label: op });
    await page.locator('#gizmo-field').click(); await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.type(String(d)); await page.keyboard.press('Enter');
    await expect(page.locator('#dialog')).toBeHidden(); await settle();
  };
  await band([0, -28.2, 0], -3, 'Couper'); await home(); await shot(page, 'web-hubs-9-rainure');
  // Lèvre de la moitié basse : sur son chant du dessus, contour extérieur décalé de 1,4 (0,2 de jeu
  // dans la rainure), la bande jusqu'au bord intérieur montée de 2.
  await page.getByRole('button', { name: 'Terminer le composant' }).click(); await settle();
  await page.locator('#tree .row', { hasText: /^.corps 2/ }).dblclick(); await settle();
  await page.locator('#home').click(); await settle(); await page.locator('.cubeface', { hasText: 'Dessus' }).click(); await settle(); await fit();
  await rim(1.4, [[0, -28.8, 0], [0, -30, 0]]);
  await band([0, -28.1, 0], 2, 'Joindre'); await home(); await shot(page, 'web-hubs-10-levre');
  // Deux coques de 2,4 qui se referment : fond à -8 et -5,6, dessus à 5,6 et 8 ; parois de 2,4 sur le côté.
  await page.getByRole('button', { name: 'Terminer le composant' }).click(); await settle();
  const all = await exportStl(page);
  const z = rayHits(all.tris, [0, 0, -20], [0, 0, 1]).map((t) => Math.round((t - 20) * 100) / 100);
  expect(z).toEqual([-8, -5.6, 5.6, 8]);
  const y = rayHits(all.tris, [0, -40, 4], [0, 1, 0]).map((t) => Math.round((t - 40) * 100) / 100);
  expect(y.slice(0, 2)).toEqual([-30, -27.6]);
  // Rainure : de y = -28,8 à -27,6 sur 3 de haut dans la moitié haute.
  const g = rayHits(all.tris, [0, -40, 2.5], [0, 1, 0]).map((t) => Math.round((t - 40) * 100) / 100);
  near(g, [-30, -28.8]);
  // Lèvre de 1 dans la rainure de 1,2 : 0,2 de jeu côté extérieur.
  const lv = rayHits(all.tris, [0, -40, 1], [0, 1, 0]).map((t) => Math.round((t - 40) * 100) / 100);
  near(lv, [-30, -28.8, -28.6, -27.6]);
});
