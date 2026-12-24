// Practical 4 (Black Book ch. 5, support de palier) suivi à la lettre, geste pour geste
// (captures « cmp4-* ») : cercles tapés, Horizontaux/Verticaux sur deux cercles, cotes 50, arcs
// par trois points rendus concentriques et cotés R20, lignes tangentes, congés R8 par trois
// points tangents au Ø70 (Tangents arc-cercle), Ajuster jusqu'au départ d'un congé ; bride
// (12), Répéter l'extrusion au clic droit, anneau (50) ; plan décalé YZ 24,5, oreille Ø30/Ø15,
// Coupe de la pièce et Intersecter, lignes posées sur la section, section en construction ;
// -14 sur l'anneau, Répéter -14 sur le bas, Répéter -4 en coupe, symétrie du corps par YZ.
import { test, expect } from './fixtures.js';
import { cmd, open, shot, sketchPoint, worldPoint, triangles, humanClick, humanSketch } from './lib.js';
const boxes = (page) => page.evaluate(() => [...document.querySelectorAll('#dialog .profiles input')].map((b) => +b.checked).join(''));
const volume = async (page) => {
  await cmd(page, 'Propriétés');
  const v = Number((await page.locator('#props-volume').textContent()).match(/([\d.]+) cm³/)[1]);
  await page.getByRole('button', { name: 'Fermer' }).click();
  return v;
};
test('Practical 4 à la lettre du livre', async ({ page }) => {
  test.setTimeout(300000);
  await open(page);
  await page.getByRole('button', { name: 'Esquisse' }).click(); await humanClick(page, await worldPoint(page, [25, 25, 0]));
  await expect(page.locator('#palette')).toBeVisible();
  const circle = async (x, y, d) => { await page.keyboard.press('c'); await humanSketch(page, x, y); await page.mouse.move(...await sketchPoint(page, x + d / 4, y + 1), { steps: 3 }); await page.keyboard.type(String(d)); await page.keyboard.press('Enter'); };
  await circle(0, 0, 70); await circle(0, 0, 40);
  await page.mouse.move(...await sketchPoint(page, 0, 0)); for (let i = 0; i < 8; i++) { await page.mouse.wheel(0, 200); await page.waitForTimeout(60); }
  await circle(-50, 1.5, 20); await circle(50, -1.5, 20); await circle(1.5, -50, 20);
  await page.keyboard.press('Escape');
 
  // H/V : sélection de deux cercles
  const pick = async (...pts) => { await page.keyboard.press('Escape'); await page.keyboard.press('s'); await humanSketch(page, 0, 46); for (const [i, p] of pts.entries()) { if (i) await page.keyboard.down('Shift'); await humanSketch(page, ...p); if (i) await page.keyboard.up('Shift'); } await page.waitForTimeout(200); };
  const btn = async (name) => { await page.locator('#toolbar button').filter({ hasText: new RegExp('^\\s*' + name) }).first().click(); await page.waitForTimeout(300); };
  // fig. 37 : alignements
  await pick([60, -1.5], [0, 0]); await btn('Horizontaux');
  await pick([-60, 1.5], [0, 0]); await btn('Horizontaux');
  await pick([1.5, -60], [0, 0]); await btn('Verticaux');
 
  // cotes 50
  const P = async (i) => page.evaluate((i) => { const p = window.camlcadSketch.pts[i]; return [p.x, p.y]; }, i);
  for (const i of [1, 2, 3]) { await page.keyboard.press('Escape'); await page.keyboard.press('d'); await humanSketch(page, ...(await P(i))); await humanSketch(page, 0, 0); await page.waitForTimeout(200); const v = i === 3 ? '-50' : i === 1 ? '-50' : '50'; await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.type(String(Math.abs(+v))); await page.keyboard.press('Enter'); await page.waitForTimeout(300); }
  await shot(page, 'cmp4-37');
  // fig. 38 : arcs par trois points, à peu près R20, puis concentriques
  const arc3 = async (a, b, m) => { await page.keyboard.press('Escape'); await cmd(page, 'Arc 3 points'); await humanSketch(page, ...a); await humanSketch(page, ...b); await humanSketch(page, ...m); };
  await arc3([-50, 21], [-64, -15], [-70, 2]);
  await arc3([-15, -64], [15, -64], [0, -71]);
  await arc3([64, -15], [50, 21], [70, 2]);
 
  await pick([-70.5, 2], [-50, 10]); await btn('Concentriques');
  await pick([0, -71], [0, -40]); await btn('Concentriques');
  await pick([70.5, 2], [50, 10]); await btn('Concentriques');
  await shot(page, 'cmp4-38');
  // rayons 20
  for (const p of [[-70.5, 2], [0, -71], [70.5, 2]]) { await page.keyboard.press('Escape'); await page.keyboard.press('d'); await humanSketch(page, ...p); await page.waitForTimeout(200); await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.type('20'); await page.keyboard.press('Enter'); await page.waitForTimeout(300); }
  await shot(page, 'cmp4-38');
  // fig. 39 : lignes, puis tangentes
  const line = async (a, b) => { await page.keyboard.press('Escape'); await page.keyboard.press('l'); await humanSketch(page, ...a); await humanSketch(page, ...b); await page.keyboard.press('Escape'); };
  await line([-64.1, -14.1], [-14.1, -64.1]); await line([14.1, -64.1], [64.1, -14.1]); await line([-50, 20], [50, 20]);
 
  await pick([-39, -39], [-70.5, 2]); await btn('Tangente');
  await pick([-39, -39], [0, -71]); await btn('Tangente');
  await pick([39, -39], [70.5, 2]); await btn('Tangente');
  await pick([39, -39], [0, -71]); await btn('Tangente');
  await pick([-45, 20], [-70.5, 2]); await btn('Tangente');
  await pick([45, 20], [70.5, 2]); await btn('Tangente');
  await shot(page, 'cmp4-39');
  // fig. 40 : congés R8 par trois points, tangents
  const mid = (k, f = 0.5) => page.evaluate(([k, f]) => { const s = window.camlcadSketch, a = s.arcs[k], C = s.pts[a.c], A = s.pts[a.a], B = s.pts[a.b], r = Math.hypot(A.x - C.x, A.y - C.y); let t0 = Math.atan2(A.y - C.y, A.x - C.x), t1 = Math.atan2(B.y - C.y, B.x - C.x); if (t1 < t0) t1 += 2 * Math.PI; const t = t0 + f * (t1 - t0); return [C.x + r * Math.cos(t), C.y + r * Math.sin(t)]; }, [k, f]);
  const zoom = async (x, y, n) => { await page.mouse.move(...await sketchPoint(page, x, y)); for (let i = 0; i < Math.abs(n); i++) { await page.mouse.wheel(0, n > 0 ? 200 : -200); await page.waitForTimeout(60); } };
  await zoom(0, 25, -6);
  await arc3([-33, 20], [-26.5, 22.8], [-29.3, 21]);
  await arc3([26.5, 22.8], [33, 20], [29.3, 21]);
 
  for (const k of [3, 4]) { const p = await mid(k); await page.keyboard.press('Escape'); await page.keyboard.press('d'); await humanSketch(page, ...p); await page.waitForTimeout(200); await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.type('8'); await page.keyboard.press('Enter'); await page.waitForTimeout(300); }
 
  await pick(await mid(3, 0.85), [-42, 20]); await btn('Tangente');
  await pick(await mid(3, 0.6), [-20, -29]); await btn('Tangents');
  await pick(await mid(4, 0.15), [42, 20]); await btn('Tangente');
  await pick(await mid(4, 0.4), [20, -29]); await btn('Tangents');
  await zoom(0, 25, 6);
  await shot(page, 'cmp4-40');
  // fig. 41 : ajuster
  await page.keyboard.press('Escape'); await page.keyboard.press('t'); await humanSketch(page, 0, 20);
  await zoom(0, 25, -6); await humanSketch(page, -29.5, 19.8); await humanSketch(page, 29.5, 19.8); await zoom(0, 25, 6);
  await shot(page, 'cmp4-42');
  await page.keyboard.press('Escape');
  await expect(page.locator('#sketch-status')).toContainText('Entièrement contrainte');
  await page.getByRole('button', { name: "Terminer l'esquisse" }).click();
  await page.keyboard.press('e');
  await expect(page.locator('#dialog')).toBeVisible(); await page.waitForTimeout(1200); // vue de trois quarts arrivée
  await humanClick(page, await worldPoint(page, [-45, -25, 0]));
  await page.waitForTimeout(500); await shot(page, 'cmp4-43');
  await page.keyboard.type('12'); await page.keyboard.press('Enter');
  await page.waitForTimeout(3000); await shot(page, 'cmp4-44');
  expect(await volume(page)).toBeCloseTo(52.87, 1); // bride : la région cliquée, 12
  // fig. 45-46 : clic droit, Répéter l'extrusion, l'anneau, 50
  const c0 = await worldPoint(page, [0, 0, 6]);
  await page.mouse.move(c0[0] + 150, c0[1] - 120); await page.mouse.down({ button: 'right' }); await page.mouse.up({ button: 'right' });
  await page.waitForTimeout(300);
  await page.locator('#marking button', { hasText: 'Répéter' }).click();
  await page.waitForTimeout(800);
  await humanClick(page, await worldPoint(page, [-27, -3, 0]));
  await page.waitForTimeout(500);
  await page.keyboard.type('50'); await page.keyboard.press('Enter');
  await page.waitForTimeout(3000);
  expect(await volume(page)).toBeCloseTo(182, 0); // + anneau Ø70/Ø40 de 50
  // fig. 47 : plan décalé
  await page.getByRole('button', { name: 'Plan décalé' }).click();
  await page.locator('#tree .row', { hasText: 'Plan YZ' }).click();
  await page.locator('#dialog .drow', { hasText: 'Distance' }).locator('input').fill('24.5');
  await page.getByRole('button', { name: 'OK' }).click(); await page.waitForTimeout(1500);
  // fig. 48 : esquisse sur le plan, deux cercles
  await page.locator('#tree .row', { hasText: /plan\d/ }).last().click();
  await expect(page.locator('#palette')).toBeVisible(); await page.waitForTimeout(500);
 
  await circle(55, 25, 30); await circle(55, 25, 15);
  await shot(page, 'cmp4-48');
  // fig. 49-51 : Intersecter
  await page.locator('#sketch-slice').check(); await page.waitForTimeout(300);
  await page.keyboard.press('Escape'); await page.locator('#sketch-intersect').click(); await page.waitForTimeout(500);
  await shot(page, 'cmp4-51');
  // fig. 52 : lignes du cercle à la section
  await zoom(40, 25, -3);
  await line([55, 40], [25, 40]); await line([55, 10], [25, 10]);
  await shot(page, 'cmp4-52');
  // fig. 53 : la section passe en construction (Ctrl+clic, puis Construction)
  await page.keyboard.press('Escape'); await page.keyboard.press('s');
  const sec = await page.evaluate(() => { const s = window.camlcadSketch, mid = (l) => [(s.pts[l[0]].x + s.pts[l[1]].x) / 2, (s.pts[l[0]].y + s.pts[l[1]].y) / 2]; const k = (a, b) => (a < b ? `${a},${b}` : `${b},${a}`); return s.lines.filter((l) => s.refKeys?.has(k(l[0], l[1])) && !(Math.abs(s.pts[l[0]].x - 25) < 0.1 && Math.abs(s.pts[l[1]].x - 25) < 0.1 && Math.max(s.pts[l[0]].y, s.pts[l[1]].y) < 41 && Math.min(s.pts[l[0]].y, s.pts[l[1]].y) > 9)).map(mid); });
  for (const [k, p] of sec.entries()) { if (k) await page.keyboard.down('Shift'); await humanSketch(page, ...p); if (k) await page.keyboard.up('Shift'); }
 
  await page.getByRole('button', { name: 'Construction' }).click();
  await shot(page, 'cmp4-53');
  await page.getByRole('button', { name: "Terminer l'esquisse" }).click();
  await page.locator('#home').click(); await page.waitForTimeout(600);
  await page.waitForTimeout(400);
  await page.keyboard.press('e'); await page.waitForTimeout(800);
 
  // fig. 54 : l'anneau, -14
  await humanClick(page, await worldPoint(page, [24.5, 55 + 11, 25])); expect(await boxes(page)).toBe('010');
  await page.keyboard.type('-14'); await shot(page, 'cmp4-54'); await page.keyboard.press('Enter'); await page.waitForTimeout(2500);
  expect(await volume(page)).toBeCloseTo(190, 0);
  // fig. 55 : répéter, le bas de l'oreille, -14
  const rmb = async () => { const c = await worldPoint(page, [0, 0, 6]); await page.mouse.move(c[0] + 150, c[1] - 140); await page.mouse.down({ button: 'right' }); await page.mouse.up({ button: 'right' }); await page.locator('#marking button', { hasText: 'Répéter' }).click(); await page.waitForTimeout(800); };
  await rmb(); await humanClick(page, await worldPoint(page, [24.5, 30, 14])); expect(await boxes(page)).toBe('100');
  await page.keyboard.type('-14'); await shot(page, 'cmp4-55'); await page.keyboard.press('Enter'); await page.waitForTimeout(2500);
  expect(await volume(page)).toBeCloseTo(196, 0); // le bas se fond dans le moyeu
  // fig. 56-57 : répéter, -4, Couper
  await rmb(); await humanClick(page, await worldPoint(page, [24.5, 30, 14])); expect(await boxes(page)).toBe('100');
  await page.keyboard.type('-4'); await page.locator('#dialog .drow', { hasText: 'Opération' }).locator('select').selectOption({ label: 'Couper' });
  await shot(page, 'cmp4-57'); await page.keyboard.press('Enter'); await page.waitForTimeout(2500);
  expect(await volume(page)).toBeCloseTo(193, 0);
  // fig. 58-59 : symétrie du corps par le plan YZ
  await page.locator('#tree li', { hasText: 'Corps 1' }).last().click(); await cmd(page, 'Symétrie'); await page.waitForTimeout(500);
  await expect(page.locator('#dialog')).toContainText('Plan YZ'); await shot(page, 'cmp4-58');
  const t0 = await triangles(page); await page.keyboard.press('Enter'); await expect.poll(() => triangles(page), { timeout: 20000 }).not.toBe(t0);
  expect(await volume(page)).toBeCloseTo(205, 0); // + l'oreille symétrique
  await page.locator('#home').click(); await page.waitForTimeout(500); await shot(page, 'cmp4-59');
});
