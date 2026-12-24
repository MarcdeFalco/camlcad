// Black Book, chapitre 9, Practical 1 (avion jouet) au clic humain, d'un document vide à la
// pièce imprimable. Le livre coud des surfaces ouvertes (Patch, Reverse Normal, Trim) ; ici
// chaque morceau est un solide joint aux autres : nez par révolution d'un quart d'ellipse,
// fuselage extrudé, queue, ailes, empennage et dérive lissés entre deux esquisses, ailes
// copiées par symétrie, pare-brise évidé.
import { test, expect } from './fixtures.js';
import { cmd, open, shot, sketchPoint, worldPoint, code, triangles, humanClick, humanSketch } from './lib.js';
import { exportStl, rayHits } from './geometry.js';

test('Chapitre 9, Practical 1 (avion jouet) au clic humain', async ({ page }) => {
  test.setTimeout(420000);
  await open(page);
  const type = async (t) => { await page.keyboard.type(String(t)); await page.keyboard.press('Enter'); };
  const sketches = (n) => expect.poll(async () => ((await code(page)).match(/let%sketch/g) ?? []).length).toBe(n);
  const keep = async (n) => { await page.keyboard.press('Enter'); await sketches(n); };
  const ok = async () => { const t = await triangles(page); await page.locator('#dialog').getByRole('button', { name: 'OK' }).click(); await expect.poll(() => triangles(page), { timeout: 60000 }).not.toBe(t); };
  const on = async (name) => { await page.keyboard.press('s'); await page.locator('#tree .row', { hasText: name }).click(); };
  let planes = 0;
  const plane = async (dz, from) => { await cmd(page, 'Plan décalé'); await page.locator('#tree .row', { hasText: from }).click(); await type(dz); await expect(page.locator('#tree')).toContainText(`Construction (${++planes})`); await page.keyboard.press('s'); };
  // Molette au-dessus de l'endroit où l'on va dessiner : la vue s'en approche.
  const zoom = async (x, y, n) => { await page.mouse.move(...await sketchPoint(page, x, y)); for (let i = 0; i < n; i++) { await page.mouse.wheel(0, -200); await page.waitForTimeout(60); } };
  // Ellipse : centre cliqué, curseur vers la gauche, grand et petit axes tapés.
  const ellipse = async (x, y, a, b) => { await page.locator('[data-tool=ellipse]').click(); await humanSketch(page, x, y); await page.mouse.move(...await sketchPoint(page, x - a / 3, y + b / 20), { steps: 3 }); await page.keyboard.type(String(a)); await page.keyboard.press('Tab'); await type(b); };
  const circle = async (x, y, d) => { await page.keyboard.press('c'); await humanSketch(page, x, y); await page.mouse.move(...await sketchPoint(page, x + 4, y + 2), { steps: 3 }); await type(d); };
  const line = async (...pts) => { await page.keyboard.press('l'); for (const p of pts) await humanSketch(page, ...p); await page.keyboard.press('Escape'); };
  const dim = async (a, b, v) => { await page.keyboard.press('d'); await humanSketch(page, ...a); await humanSketch(page, ...b); const i = page.locator('#sketch-ask input'); await i.fill(String(v)); await i.press('Enter'); await expect(page.locator('#sketch-dims .dim', { hasText: String(v) }).first()).toBeVisible(); };
  const state = () => page.evaluate(() => { const s = window.camlcadSketch; return { arcs: s.arcs, loops: s.loops.length, dof: s.dof, error: s.error, tangent: s.cons.filter((c) => c.kind === 'tangent_ellipse').length }; });
  const home = async (n) => { await page.locator('#home').click(); await shot(page, n); };
  // start : raccord du premier profil (Takeoff), [étendue, angle].
  const loft = async (start) => {
    await cmd(page, 'Lissage'); await expect(page.locator('#loft-profiles li')).toHaveCount(2);
    if (start) { const r = page.locator('#loft-start'); await r.locator('select').selectOption({ label: 'Tangent' }); for (const i of [0, 1]) await r.locator('input').nth(i).fill(String(start[i])); }
    await ok();
  };
  // Symétrie de la feature cliquée sur la pièce, par rapport au plan XZ (commande lancée aussitôt).
  const mirror = async (p) => { await humanClick(page, await worldPoint(page, p)); await cmd(page, 'Symétrie'); await page.locator('#dialog select').first().selectOption({ label: 'Plan XZ' }); await ok(); };

  // Nez : ellipse 75 × 20, deux lignes, trois quarts retirés ; révolution autour de x.
  await on('Plan XZ'); await ellipse(0, 0, 75, 20);
  await line([-37.5, 0], [0, 0], [0, 10]);
  await page.keyboard.press('t'); await humanSketch(page, 26.5, -7.07);
  await expect.poll(async () => { const s = await state(); return [s.arcs.length, s.arcs[0]?.e, s.loops, s.dof, s.error].join(); }).toBe('1,0,1,0,');
  await shot(page, 'cmp9-avion-1-nez');
  await page.getByRole('button', { name: 'Révolution' }).click();
  await page.locator('#dialog select').first().selectOption({ label: 'Axe x de l’esquisse' }); await ok();
  expect(await code(page)).toContain('Sketch.oval_arc e0');

  // Fuselage Ø20 long de 90, puis queue lissée jusqu'à un cercle Ø4 remonté de 5,3.
  await on('Plan YZ'); await circle(0, 0, 20); await keep(2);
  await page.keyboard.press('e'); await expect(page.locator('#dialog')).toContainText('EXTRUSION'); await type(90);
  await expect(page.locator('#timeline')).toContainText('extrusion');
  await plane(90, 'Plan YZ'); await circle(0, 0, 20); await keep(3);
  await plane(125, 'Plan YZ'); await zoom(0, 0, 4); await circle(0, 5, 4); await dim([0, 0], [0, 5], 5.3); await keep(4);
  await loft([1, 0]); await home('cmp9-avion-2-fuselage'); // tangent au fuselage

  // Aile : ellipse 20 × 4 à 50 de l'origine, deux tangentes menées du bord de fuite, à 17.
  await on('Plan XZ'); await zoom(35, 0, 4); await ellipse(48, 0, 20, 4); await dim([0, 0], [48, 0], 50);
  await zoom(57, 0, 8); await line([66, 0], [56, 1.6]); await line([66, 0], [56, -1.6]); await dim([50, 0], [66, 0], 17);
  expect((await state()).tangent).toBe(2);
  await page.keyboard.press('t'); await humanSketch(page, 60, 0);
  await expect.poll(async () => { const s = await state(); return [s.arcs.length, s.loops, s.error].join(); }).toBe('1,1,');
  await shot(page, 'cmp9-avion-3-profil'); await keep(5);
  await plane(75, 'Plan XZ'); await zoom(40, 0, 4); await ellipse(73, 0, 12, 2); await dim([0, 0], [73, 0], 75); await keep(6);
  await loft(); await home('cmp9-avion-4-aile');
  await mirror([68, -50, 1.2]); expect(await code(page)).toMatch(/mirror ~normal:Geom\.V3\.ey lissage\d+/); // l'aile seule, pas tout le corps

  // Empennage et dérive.
  await on('Plan XZ'); await zoom(110, 0, 8); await ellipse(110, 4.7, 12, 2.5); await keep(7);
  await plane(23, 'Plan XZ'); await zoom(118, 3, 8); await ellipse(119.2, 4.7, 3, 0.5); await keep(8);
  await loft(); await page.locator('#home').click(); await page.waitForTimeout(500);
  await mirror([117, -18, 5.1]);
  await on('Plan XY'); await zoom(90, 0, 6); await ellipse(90, 0, 20, 3); await keep(9);
  await plane(25, 'Plan XY'); await zoom(120, 0, 6); await ellipse(125.7, 0, 15, 3); await keep(10);
  await loft([0.1, 15]); await home('cmp9-avion-5-derive');

  // Pare-brise : rectangle 13 × 3, coupé vers l'avant (30 tapé après Couper : vers la matière).
  await plane(-13, 'Plan YZ'); await zoom(0, 5, 14);
  await page.locator('[data-tool=crect]').click(); await humanSketch(page, 0, 5.2); await page.mouse.move(...await sketchPoint(page, 4, 6.5), { steps: 3 });
  await page.keyboard.type('13'); await page.keyboard.press('Tab'); await type(3); await keep(11);
  await page.keyboard.press('e'); await expect(page.locator('#dialog')).toContainText('EXTRUSION');
  await page.locator('#dialog .drow', { hasText: 'Opération' }).locator('select').selectOption({ label: 'Couper' });
  await page.locator('#gizmo-field').click({ clickCount: 3 }); await page.keyboard.type('30');
  await expect(page.locator('#dialog .drow', { hasText: 'Direction' }).locator('select')).toHaveValue('flip');
  await ok(); await home('cmp9-avion-6-avion');

  // Pièce : fermée, envergure 150, longueur du nez à la dérive, symétrique.
  const s = await exportStl(page);
  expect(s.closed).toBe(true);
  expect(s.min[0]).toBeCloseTo(-37.5, 1); expect(s.max[0]).toBeGreaterThan(131); expect(s.max[0]).toBeLessThan(135.5); // dérive : centre posé à l'œil, comme dans le livre
  expect(s.min[1]).toBeCloseTo(-75, 2); expect(s.max[1]).toBeCloseTo(75, 2);
  expect(s.min[2]).toBeCloseTo(-10, 1); expect(s.max[2]).toBeCloseTo(25, 2);
  // Nez (quart d'ellipse tourné, 2/3 π 37,5 10²) + fuselage + queue + ailes : environ 47,4 cm³
  // (la queue tangente au fuselage a 1,3 cm³ de plus que réglée).
  expect(s.volume).toBeGreaterThan(46400); expect(s.volume).toBeLessThan(48400);
  // Queue : 2 mm après le bout du fuselage, le dessous n'a presque pas bougé (réglé : −9,24).
  expect(-30 + rayHits(s.tris, [92, 0.13, -30], [0, 0, 1])[0]).toBeLessThan(-9.8);
  // Aile à mi-envergure : même épaisseur des deux côtés ; pare-brise : le rayon s'arrête à x = −13.
  const at = (y) => { const h = rayHits(s.tris, [62, y, -20], [0, 0, 1]); expect(h.length).toBe(2); return h[1] - h[0]; };
  expect(at(-40)).toBeGreaterThan(2); expect(at(40)).toBeCloseTo(at(-40), 1);
  expect(rayHits(s.tris, [-60, 0.13, 5.31], [1, 0, 0])[0]).toBeCloseTo(47, 1);
});
