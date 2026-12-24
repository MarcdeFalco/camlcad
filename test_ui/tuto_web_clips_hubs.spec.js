// Tutoriel public Hubs « CAD modeling #3 – Snap fits » (https://hubs.com/blog/cad-modeling-3-snap-fits)
// au clic humain : boîtier en deux moitiés (60 × 40, parois de 2), fente de 6 × 2,5 esquissée sur la
// face intérieure de la paroi du bas et coupée à travers, plan milieu entre les flancs de la fente,
// crochet esquissé dessus et extrudé symétrique de 5 dans la moitié haute (jeu de 0,5 tout autour
// de la dent), puis fente et crochet répétés et mis en symétrie de l'autre côté.
import { test, expect } from './fixtures.js';
import { open, shot, cmd, triangles, waitEval, code, humanClick, worldPoint, sketchPoint } from './lib.js';
import { approach, partPoint, turn, settle } from './lib7.js';
import { exportStl, rayHits } from './geometry.js';

const field = (page, l) => page.locator('#dialog .drow', { hasText: l }).locator('input, select').first();
const ok = (page) => page.getByRole('button', { name: 'OK' }).click();

test('clips : fente dans la paroi, crochet sur le plan milieu, répétés', async ({ page }) => {
  test.setTimeout(400000);
  await open(page);
  const feats = () => page.locator('#timeline .feat').count();
  const prim = async (dims, xyz) => {
    const t = await triangles(page); await cmd(page, 'Boîte');
    for (const [l, v] of Object.entries(dims)) await field(page, l).fill(String(v));
    const pos = page.locator('#dialog .xyz input'); for (const [i, v] of xyz.entries()) await pos.nth(i).fill(String(v));
    await ok(page); await expect(page.locator('#dialog')).toBeHidden(); await waitEval(page, t); await settle(page);
  };
  const component = async (name) => { await cmd(page, 'Composant'); await page.locator('#comp-name').fill(name); await ok(page); await expect(page.locator('#compbar')).toContainText(name); };
  const finish = async () => { await page.getByRole('button', { name: 'Terminer le composant' }).click(); await expect(page.locator('#compbar')).toBeHidden(); await page.waitForTimeout(800); };
  const shell = async (at) => {
    await cmd(page, 'Coque'); await page.locator('#dialog .drow input:not([type=checkbox])').fill('2');
    await humanClick(page, await worldPoint(page, at)); await expect(page.locator('#shell-faces li button')).toHaveCount(1);
    const t = await triangles(page); await ok(page); await expect.poll(() => triangles(page), { timeout: 60000 }).not.toBe(t); await settle(page);
  };
  // Point du monde → coordonnées de l'esquisse ouverte.
  const local = (p) => page.evaluate((p) => { const f = window.camlcadSketch.plane, d = { x: p[0] - f.origin.x, y: p[1] - f.origin.y, z: p[2] - f.origin.z }; const dot = (a) => d.x * a.x + d.y * a.y + d.z * a.z; return [dot(f.x), dot(f.y)]; }, p);

  // 1. Les deux moitiés, en coque (repris du tutoriel n° 1, en plus petit).
  await component('bas');
  await prim({ 'Longueur': 60, 'Largeur': 40, 'Hauteur': 15 }, [0, 0, 0]);
  await page.getByRole('button', { name: 'Ajuster' }).click(); await settle(page);
  await shell([30, 20, 15]);
  // 2. Fente : esquisse sur la face intérieure de la paroi du fond (y = 38), rectangle de 6 × 2,5.
  await page.keyboard.press('s');
  await approach(page, () => worldPoint(page, [30, 38, 8]), 8); await humanClick(page, await worldPoint(page, [30, 38, 8]));
  await expect(page.locator('#palette')).toBeVisible();
  const rect = async ([x0, y0], w, h) => {
    await page.keyboard.press('r'); await humanClick(page, await sketchPoint(page, x0, y0)); await page.mouse.move(...await sketchPoint(page, x0 + w / 2, y0 + h / 2), { steps: 3 });
    await page.keyboard.type(String(Math.abs(w))); await page.keyboard.press('Tab'); await page.keyboard.type(String(Math.abs(h))); await page.keyboard.press('Enter'); await page.waitForTimeout(300);
  };
  const extrude = async (d, { op, sym } = {}) => {
    const n = await feats();
    await page.getByRole('button', { name: "Terminer l'esquisse" }).click(); await page.keyboard.press('e'); await expect(page.locator('#dialog')).toContainText('EXTRUSION');
    if (sym) await field(page, 'Direction').selectOption({ label: 'Symétrique' });
    await page.locator('#gizmo-field').click(); await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.type(String(d));
    if (op) await expect(field(page, 'Opération').locator('option:checked')).toHaveText(op);
    await page.keyboard.press('Enter'); await expect(page.locator('#dialog')).toBeHidden(); await expect.poll(feats).toBe(n + 1); await settle(page);
  };
  await page.getByLabel('Accrocher à la grille (1 mm)').check();
  // Coin à x = 27, z = 12 (le haut de la fente à 0,5 sous le bord) : 6 de large, 2,5 de haut.
  await rect([27, 12], 6, 2.5); await shot(page, 'web-clips-1-fente-esquisse');
  // Tirée dans la paroi (vers +y) : la coupe se choisit d'elle-même, comme dans Fusion.
  await extrude(-2, { op: 'Couper' });
  const m1 = await exportStl(page);
  const across = (m, x, z) => rayHits(m.tris, [x + 0.013, -5, z + 0.007], [0, 1, 0]).map((t) => Math.round((t - 5) * 100) / 100);
  expect(across(m1, 30, 13)).toEqual([0, 2, 38, 40].slice(0, 2));
  expect(across(m1, 30, 8)).toEqual([0, 2, 38, 40]);
  await shot(page, 'web-clips-2-fente');
  // 3. Plan milieu entre les deux flancs de la fente : celui de gauche se voit de la vue de départ,
  // celui de droite après avoir tourné la vue à la souris.
  await page.locator('#home').click(); await settle(page);
  await cmd(page, 'Plan milieu');
  await approach(page, () => worldPoint(page, [27, 39, 12.75]), 10); await humanClick(page, await worldPoint(page, [27, 39, 12.75]));
  await page.locator('#home').click(); await settle(page);
  await page.mouse.move(450, 650); await page.mouse.down(); await page.mouse.move(850, 650, { steps: 16 }); await page.mouse.up(); await settle(page);
  await approach(page, () => worldPoint(page, [33, 39, 12.75]), 10); await humanClick(page, await worldPoint(page, [33, 39, 12.75]));
  await expect.poll(() => code(page)).toMatch(/let plan\d+ = \(\* construction \*\) Geom\.Frame\.make ~origin:\(Geom\.V3\.v 30\. /);
  await shot(page, 'web-clips-3-plan-milieu');
  await finish();

  // 4. Moitié haute posée dessus, ouverte par le dessous.
  await component('haut');
  await prim({ 'Longueur': 60, 'Largeur': 40, 'Hauteur': 10 }, [0, 0, 15]);
  await turn(page, 'Dessous'); await page.keyboard.press('f'); await settle(page);
  await shell([30, 20, 15]);
  await turn(page, 'iso');
  // 5. Crochet sur le plan milieu (x = 30) : lame de 2 qui descend du plafond le long de la paroi
  // (1 de jeu), dent de 2,5 × 1,5 qui entre dans la fente avec 0,5 de jeu dessus et dessous.
  await page.keyboard.press('s'); await page.locator('#tree .row', { hasText: 'plan5' }).click();
  await expect(page.locator('#palette')).toBeVisible(); await page.keyboard.press('f'); await settle(page);
  // Le plan milieu a son origine au centre de la fente (y = 39, z = 13,25), x vers +y, y vers +z.
  // Sans la grille : les coins s'accrochent à l'origine et aux sommets déjà tracés.
  await page.getByLabel('Accrocher à la grille (1 mm)').uncheck();
  await rect([0, 0], -2, 0.75); await rect([0, 0], -2, -0.75); // dent : y 37..39, z 12,5..14
  await rect([-2, -0.75], -2, 10.5); // lame : y 35..37, z 12,5..23 (jusqu'au plafond)
  await expect(page.locator('#sketch-status')).not.toContainText('⚠');
  await shot(page, 'web-clips-4-crochet-esquisse');
  // Symétrique de 5 (x 27,5..32,5 dans la fente de 6) : les trois régions cliquées dans la vue.
  const n = await feats();
  await page.getByRole('button', { name: "Terminer l'esquisse" }).click(); await page.keyboard.press('e'); await expect(page.locator('#dialog')).toContainText('EXTRUSION');
  await field(page, 'Direction').selectOption({ label: 'Symétrique' });
  await page.locator('#gizmo-field').click(); await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.type('5');
  await shot(page, 'web-clips-5-extrusion');
  await page.keyboard.press('Enter'); await expect(page.locator('#dialog')).toBeHidden(); await expect.poll(feats).toBe(n + 1); await settle(page);
  await finish();
  await expect.poll(() => page.evaluate(() => window.camlcadMech?.state?.inter?.length ?? -1)).toBe(0);
  const m2 = await exportStl(page);
  // De face, au milieu de la fente : paroi avant, puis lame et dent d'un seul tenant (35 à 39).
  expect(across(m2, 30, 13.25)).toEqual([0, 2, 35, 39]);
  // Le long de la paroi du fond, dans l'épaisseur : la dent (27,5 à 32,5) dans la fente (27 à 33).
  const along = (m, y, z) => rayHits(m.tris, [-5, y + 0.013, z + 0.007], [1, 0, 0]).map((t) => Math.round((t - 5) * 100) / 100);
  expect(along(m2, 38.5, 13.25)).toEqual([0, 27, 27.5, 32.5, 33, 60]);
  // Verticalement dans l'épaisseur de la paroi : moitié haute jusqu'à 15, fente de 12 à 14,5 et dent de
  // 12,5 à 14 : 0,5 de jeu dessous et dessus.
  const down = (m, x, y) => rayHits(m.tris, [x + 0.013, y + 0.007, 40], [0, 0, -1]).map((t) => Math.round((40 - t) * 100) / 100);
  expect(down(m2, 30, 38.5)).toEqual([25, 15, 14.5, 14, 12.5, 12, 0]);
  await shot(page, 'web-clips-6-crochet');

  // 6. Répéter (trois clips à 18 l'un de l'autre, centrés) puis symétrie de l'autre côté, dans
  // chaque moitié : la fente dans « bas », le crochet dans « haut ». Le plan de symétrie (y = 20) est
  // un plan décalé de XZ, fait dans « bas » et vu depuis « haut ».
  const open_ = async (name) => { await page.locator('#tree .row', { hasText: name }).first().dblclick(); await expect(page.locator('#compbar')).toContainText(name); await settle(page); };
  const repeat = async (feat) => {
    const t = await triangles(page);
    await page.locator('#timeline .feat', { hasText: feat }).click(); await cmd(page, 'Réseau');
    await field(page, 'Nombre 1').fill('3'); await field(page, 'Pas 1').fill('18'); await page.locator('#pattern-sym').check();
    await ok(page); await expect(page.locator('#dialog')).toBeHidden(); await waitEval(page, t); await settle(page);
    return (await page.locator('#timeline .feat').last().textContent()).trim();
  };
  const mirror = async (feat, plane) => {
    const t = await triangles(page);
    await page.locator('#timeline .feat', { hasText: feat }).click(); await cmd(page, 'Symétrie');
    await page.locator('#browser').getByText(plane, { exact: true }).click();
    await ok(page); await expect(page.locator('#dialog')).toBeHidden(); await waitEval(page, t); await settle(page);
  };
  await open_('bas');
  const r1 = await repeat('poche4');
  await cmd(page, 'Plan décalé'); await page.locator('#browser').getByText('XZ', { exact: false }).first().click();
  await field(page, 'Distance').fill('-20'); await ok(page); await page.keyboard.press('Escape');
  const plane = (await code(page)).match(/let (plan\d+) = Geom\.Plane\.offset \(?-20\.?\)?/)[1];
  await mirror(r1, plane);
  await finish();
  await open_('haut');
  const hook = (await page.locator('#timeline .feat').last().textContent()).trim();
  const r2 = await repeat(hook);
  await mirror(r2, plane);
  await finish();
  await expect.poll(() => page.evaluate(() => window.camlcadMech?.state?.inter?.length ?? -1)).toBe(0);
  await page.locator('#home').click(); await settle(page);
  await shot(page, 'web-clips-7-six-clips');
  const m3 = await exportStl(page);
  const six = [0, 9, 9.5, 14.5, 15, 27, 27.5, 32.5, 33, 45, 45.5, 50.5, 51, 60];
  expect(along(m3, 38.5, 13.25)).toEqual(six);
  expect(along(m3, 1.5, 13.25)).toEqual(six);
});
