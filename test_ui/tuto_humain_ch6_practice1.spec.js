// Black Book ch. 6, Practice 1 (bielle) au clic humain, d'après les seules cotes de la figure
// (captures « p61-* ») : deux plaques de 7 écartées de 28 (oreilles R13 raccordées par cinq R72),
// corps entre Ø63 et Ø35 (R83, R35, bords à 1,5° de l'axe), dessus et dessous en R78 puis 1,25°,
// rainure de 12 × 150 à âme de 5, alésages Ø52 et Ø24. Angles de la figure (3° et 2,5°) lus
// comme l'angle entre les deux bords. Volumes contrôlés contre un calcul indépendant par grille.
import { test, expect } from './fixtures.js';
import { cmd, open, shot, sketchPoint, worldPoint, code, humanClick, humanSketch, dblclickDim } from './lib.js';
const row = (page, l) => page.locator('#dialog .drow', { hasText: l });
test('ch. 6 Practice 1 : bielle, au clic humain', async ({ page }) => {
  test.setTimeout(300000);
  const fit = async () => { await page.keyboard.press('f'); await page.waitForTimeout(400); };
  const back = async () => { await page.mouse.move(576, 497); await page.mouse.wheel(0, 240); await page.waitForTimeout(500); }; // un cran de molette : le dessin déborde à gauche de l'axe
  const S = (x, y) => humanSketch(page, x, y);
  const line = async (x, y, dx, dy, len, ang) => { await page.keyboard.press('l'); await S(x, y); await page.mouse.move(...await sketchPoint(page, x + dx, y + dy), { steps: 3 }); await page.keyboard.type(String(len)); await page.keyboard.press('Tab'); await page.keyboard.type(String(ang)); await page.keyboard.press('Enter'); await page.keyboard.press('Escape'); await page.waitForTimeout(200); };
  const circle = async (x, y, d) => { await page.keyboard.press('c'); await S(x, y); await page.mouse.move(...await sketchPoint(page, x + d / 4, y + 1), { steps: 3 }); await page.keyboard.type(String(d)); await page.keyboard.press('Enter'); await page.waitForTimeout(200); };
  await open(page);
  await page.locator('#tree .row', { hasText: 'Plan XY' }).click(); await expect(page.locator('#palette')).toBeVisible(); await page.waitForTimeout(400);
  await line(0, 0, 20, 1, 250, 0); await fit(); await back();
  const pick = async (...pts) => { await page.keyboard.press('Escape'); await page.locator('[data-tool=select]').click(); await S(...pts[0]); await page.keyboard.down('Shift'); for (const p of pts.slice(1)) await S(...p); await page.keyboard.up('Shift'); };
  // Le solveur a répondu : les points lus ensuite sont à leur place définitive (CI lente).
  const solved = () => expect.poll(() => page.evaluate(() => window.camlcadSketch.solving ?? 0)).toBe(0);
  const button = async (name) => { await page.getByRole('button', { name, exact: name !== 'Construction' }).click(); await page.waitForTimeout(300); await solved(); };
  const val = async (v) => { await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.type(String(v)); await page.keyboard.press('Enter'); await page.waitForTimeout(400); await solved(); };
  const gap = async (axis, a, b, v) => { await pick(a, b); await button(`Écart ${axis}`); await val(v); };
  const fillet = async (a, b, r) => { await page.locator('[data-tool=fillet]').click(); await S(...a); await S(...b); await val(r); };
  const st = async (t) => { await solved(); await expect(page.locator('#sketch-status')).toContainText(t); };
  await pick([120, 0]); await button('Construction');
  // Deux oreilles, d'un côté de l'axe : cercles R13, placés par leurs écarts à l'origine.
  for (const [x, y, u, v] of [[18, 46, 15, 43], [-37, 29, -40, 26]]) {
    await circle(x, y, 26); await gap('x', [0, 0], [x, y], u); await gap('y', [0, 0], [u, y], v); await circle(u, v, 10);
  }
  await st('Entièrement contrainte'); await shot(page, 'p61-1-oreilles');
  await line(110, 12, 30, -1, 120, -1.5); await pick([170, 0], [170, 10.5]); await button('Angle'); await val(1.5); await st('2 degrés'); await shot(page, 'p61-2-bras');
  await fillet([7, 53.4], [-39, 39], 72); await st('2 degrés'); await shot(page, 'p61-3-a');
  await fillet([26.5, 49.1], [180, 9.5], 72); await st('2 degrés'); await shot(page, 'p61-4-b');
 
  const T = await page.evaluate(() => { const k = window.camlcadSketch, p = k.pts[k.arcs[1].b], q = k.pts[k.arcs[1].a]; return p.x > q.x ? [p.x, p.y] : [q.x, q.y]; });
  await gap('x', [0, 0], T, 88); await st('1 degré'); await shot(page, 'p61-5-88');
  // Bout du bras à l'aplomb du petit axe, puis symétrie de l'ensemble.
  const at = (e) => page.evaluate(e);
  const arm = (x) => at(`(() => { const k = window.camlcadSketch, [a, b] = k.lines[1].map((i) => k.pts[i]); return a.y + (${x} - a.x) / (b.x - a.x) * (b.y - a.y); })()`);
  const items = [[2, 43], [10, 43], [-53, 26], [-45, 26]];
  const mids = await at(() => { const k = window.camlcadSketch; return k.arcs.map((a) => { const C = k.pts[a.c], P = k.pts[a.a], Q = k.pts[a.b], m = [P.x + Q.x - 2 * C.x, P.y + Q.y - 2 * C.y], n = Math.hypot(...m); return [C.x + 72 * m[0] / n, C.y + 72 * m[1] / n]; }); });
  await pick(...items, ...mids, [170, await arm(170)], [120, 0]); await shot(page, 'p61-6-choix'); await button('Symétrie / L1'); await st('1 degré');
  await fillet([-52, 22], [-52, -22], 72); await st('1 degré'); await shot(page, 'p61-7-sym');
  await page.keyboard.press('l'); await S(88, 11.24); await S(88, -11.24); await page.keyboard.press('Escape'); await st('1 degré');
  await page.getByRole('button', { name: "Terminer l'esquisse" }).click(); await page.waitForTimeout(500); await page.keyboard.press('e');
  await expect(page.locator('#dialog')).toContainText('EXTRUSION'); await shot(page, 'p61-8-regions');
  const feats = async (n) => { await expect(page.locator('#timeline .feat')).toHaveCount(n); await page.waitForTimeout(500); };
  const home = async () => { await page.locator('#home').click(); await page.waitForTimeout(600); await fit(); };
  const vol = async (v, tol) => { await cmd(page, 'Propriétés'); const x = Number((await page.locator('#props-volume').textContent()).match(/([\d.]+) cm³/)[1]); await page.getByRole('button', { name: 'Fermer' }).click(); expect(Math.abs(x - v)).toBeLessThan(tol); };
  // Dialogue d'extrusion ouvert : opération, symétrique, distance.
  const sym = async (d, op, n) => { if (op) await row(page, 'Opération').locator('select').selectOption({ label: op }); await row(page, 'Direction').locator('select').selectOption({ label: 'Symétrique' }); await page.locator('#gizmo-field').click(); await val(d); await feats(n); };
  const again = async (name) => { await page.keyboard.press('e'); await page.locator('#tree .row', { hasText: name }).click(); await expect(page.locator('#dialog')).toContainText('EXTRUSION'); };
  const finish = async () => { await page.getByRole('button', { name: "Terminer l'esquisse" }).click(); await page.waitForTimeout(500); await page.keyboard.press('e'); await expect(page.locator('#dialog')).toContainText('EXTRUSION'); };
  const plane = async (n) => { await page.locator('#tree .row', { hasText: `Plan ${n}` }).click(); await expect(page.locator('#palette')).toBeVisible(); await page.waitForTimeout(400); await fit(); };
  await sym(42, null, 1); await again('esquisse1'); await sym(28, 'Couper', 2); await home(); await shot(page, 'p61-9-plaques'); await vol(132.1, 0.7);
  // Corps : Ø63, Ø35, bords du bras repris sur le coin des plaques, raccords R83 et R35.
  await plane('XY');
  await line(0, 0, 20, 1, 250, 0); await fit(); await back(); await pick([120, 0]); await button('Construction');
  await circle(0, 0, 63); await circle(250, 0, 35);
  await line(88, 11.24, 30, -1, 120, -1.5); await pick([120, 0], [150, 9.6]); await button('Angle'); await val(1.5);
  await shot(page, 'p61-10-corps');
  await fillet([17.9, 25.9], [100, 10.9], 83); await fillet([240.1, 14.4], [195, 8.4], 35); await st('Entièrement contrainte'); await shot(page, 'p61-11-corps');
  await pick([40, 14.9], [228.5, 9], [150, 9.6], [120, 0]); await button('Symétrie / L1'); await st('Entièrement contrainte');
  await finish(); await shot(page, 'p61-12-regions'); await sym(42, 'Joindre', 3); await home(); await shot(page, 'p61-13-corps');  await vol(419.6, 1.2);
  // Côté : R78 depuis le bout des plaques, puis pente de 1,25° depuis une demi-hauteur de 12.
  await plane('XZ');
  await line(0, 0, 20, 1, 270, 0); await fit(); await pick([200, 0]); await button('Construction');
  await line(125, 13, 30, -1, 150, -1.25); await pick([150, 0], [170, 12]); await button('Angle'); await val(1.25);
  await shot(page, 'p61-14-cote');
  const P3 = await at(() => { const k = window.camlcadSketch; return k.lines[1].map((i) => [k.pts[i].x, k.pts[i].y]); });
  await gap('y', [0, 0], P3[0], 12); P3[0] = await at(() => { const k = window.camlcadSketch, p = k.pts[k.lines[1][0]]; return [p.x, p.y]; });
  // Trait posé de travers et haut, puis mis à la verticale et coté : à (88, 21), un coin de la pièce l'accrocherait.
  const foot = () => at(() => { const k = window.camlcadSketch, p = k.pts[k.lines[2][1]]; return [p.x, p.y]; });
  await page.keyboard.press('l'); await S(88, 60); await S(96, 32); await page.keyboard.press('Escape'); await pick([92, 46]); await button('Verticale'); await solved();
  await gap('x', [0, 0], await foot(), 88);
  await gap('y', [0, 0], await foot(), 21);
  await cmd(page, 'Arc 3 points'); await S(88, 21); await S(...P3[0]); await S(104.5, 15); await page.waitForTimeout(300);
  const mid = () => at(() => { const k = window.camlcadSketch, a = k.arcs[0], C = k.pts[a.c], P = k.pts[a.a], Q = k.pts[a.b], r = Math.hypot(P.x - C.x, P.y - C.y), m = [P.x + Q.x - 2 * C.x, P.y + Q.y - 2 * C.y], n = Math.hypot(...m); return [C.x + r * m[0] / n, C.y + r * m[1] / n]; });
  await pick([180, 11.3], await mid()); await button('Tangente'); await pick(await mid()); await button('Rayon'); await val(78); await st('1 degré');
  const E = await at(() => { const k = window.camlcadSketch, p = k.pts[k.lines[1][1]]; return [p.x, p.y]; });
  // Reste libre : la hauteur du haut du profil, hors de la pièce.
  await page.keyboard.press('l'); await S(...E); await S(E[0], 60); await S(...await at(() => { const k = window.camlcadSketch, p = k.pts[k.lines[2][0]]; return [p.x, p.y]; })); await page.keyboard.press('Escape'); await st('1 degré'); await shot(page, 'p61-15-profil');
  await pick([88, 45], await mid(), [180, 11.3], [E[0], 35], [180, 60], [200, 0]); await button('Symétrie / L1'); await st('1 degré');
  await finish(); await shot(page, 'p61-16-regions'); await sym(100, 'Couper', 4); await home(); await shot(page, 'p61-17-bras'); await vol(347.3, 1.2);
  await again('esquisse4'); await humanClick(page, await worldPoint(page, [255, 5, 0])); await shot(page, 'p61-18-petit'); await sym(42, 'Joindre', 5);
  await again('esquisse4'); await humanClick(page, await worldPoint(page, [-10, 5, 0])); await shot(page, 'p61-19-grand'); await sym(70, 'Joindre', 6); await vol(457, 1.2);
  // Rainure : oblong de 12 × 150, son bout à 30 du petit axe ; l'âme de 5 est rendue ensuite.
  await plane('XY'); await line(0, 0, 20, 1, 70, 0); await line(70, 0, 20, 1, 150, 180); await pick([40, 0]); await button('Construction'); await pick([150, 0]); await button('Construction');
  await page.locator('[data-tool=slot]').click(); await S(70, 0); await S(220, 0); await page.waitForTimeout(300); await st('Entièrement contrainte'); await shot(page, 'p61-20-rainure');
  await dblclickDim(page.locator('#sketch-dims .dim', { hasText: /^R/ })); await val(6); await shot(page, 'p61-21-oblong');
  await finish(); await sym(60, 'Couper', 7); await vol(406.7, 1.2);
  await again('esquisse' + (await at(() => [...document.querySelectorAll('#tree .row')].map((r) => r.textContent.match(/esquisse(\d+)/)?.[1]).filter(Boolean).at(-1)))); await sym(5, 'Joindre', 8); await home(); await shot(page, 'p61-22-ame'); await vol(416, 1.2);
  for (const [p, d, n] of [[[1.5, 1.5, 35], 52, 9], [[250.5, 0.5, 21], 24, 10]]) {
    await page.getByRole('button', { name: 'Perçage' }).click(); await humanClick(page, await worldPoint(page, p)); await shot(page, `p61-23-percage-${d}`); await expect(page.locator('#dialog')).toContainText('centre du bord rond');
    await row(page, 'Diamètre').locator('input').fill(String(d)); await page.getByRole('button', { name: 'OK' }).click(); await feats(n);
  }
  await home(); await shot(page, 'p61-24-piece'); await vol(248.5, 1.2);
  // Longueur totale 320, largeur 112, hauteur 70 ; les quatre trous Ø10 à leur place.
  const box = await at(() => { const b = window.camlcadView.part.geometry; b.computeBoundingBox(); return [...b.boundingBox.min.toArray(), ...b.boundingBox.max.toArray()]; });
  [-53, -56, -35, 267.5, 56, 35].forEach((x, i) => expect(Math.abs(box[i] - x)).toBeLessThan(0.05));
  expect(await at(() => { const p = window.camlcadView.part.geometry.attributes.position; return [[15, 43], [-40, 26], [-40, -26], [15, -43]].map(([x, y]) => { let n = 0; for (let i = 0; i < p.count; i++) if (Math.abs(Math.hypot(p.getX(i) - x, p.getY(i) - y) - 5) < 0.02) n++; return n > 40; }); })).toEqual([true, true, true, true]);
});
