// Une esquisse posée sur un flanc reste sur ce flanc quand l'esquisse d'en dessous change : un
// congé ajoute des facettes avant lui, une suppression renumérote les points. Avec un numéro de
// face, le bossage sautait en silence sur une facette du congé. Une face disparue est signalée.
import { test, expect } from './fixtures.js';
import { open, shot, clickSketch, sketchPoint, worldPoint, clickAt, code, triangles } from './lib.js';

const bbox = (page) => page.evaluate(() => {
  const g = window.camlcadView.part.geometry; g.computeBoundingBox();
  const r = (v) => v.toArray().map((c) => Math.round(c) + 0);
  return [r(g.boundingBox.min), r(g.boundingBox.max)];
});
const circle = async (page, x, y, d) => {
  await page.keyboard.press('c'); await clickSketch(page, x, y); await page.mouse.move(...await sketchPoint(page, x + 1.5, y + 1.5), { steps: 3 });
  await page.keyboard.type(String(d)); await page.keyboard.press('Enter');
};
const extrude = async (page, h) => {
  await page.keyboard.press('e'); await expect(page.locator('#dialog')).toContainText('EXTRUSION');
  await page.keyboard.type(String(h)); await page.keyboard.press('Enter'); await expect(page.locator('#dialog')).toBeHidden();
};

test('le bossage reste sur son flanc quand le profil change', async ({ page }) => {
  await open(page, 'nouveau');
  // Un trou dessiné d'abord (point 0), puis un rectangle 40 × 20 (points 1 à 4).
  await page.getByRole('button', { name: 'Esquisse' }).click(); await clickAt(page, await worldPoint(page, [30, 30, 0]));
  await circle(page, 0, 0, 6);
  await page.locator('[data-tool=rect]').click(); await clickSketch(page, -20, -10); await clickSketch(page, 20, 10);
  await extrude(page, 20);
  await expect.poll(() => bbox(page)).toEqual([[-20, -10, 0], [20, 10, 20]]);

  // Bossage Ø6 de 5 sur le flanc droit.
  await clickAt(page, await worldPoint(page, [20, 2, 8])); await page.keyboard.press('s'); await expect(page.locator('#palette')).toBeVisible();
  await circle(page, 0, 10, 6); await extrude(page, 5);
  await expect.poll(() => bbox(page)).toEqual([[-20, -10, 0], [25, 10, 20]]);
  expect(await code(page)).toMatch(/Face\.on extrusion1 "p\d-p\d"/);
  await shot(page, '420-bossage-flanc');

  // Esquisse du dessous rouverte : trou supprimé, congé de 4 au coin qui précède le flanc.
  await page.locator('#tree .row', { hasText: 'esquisse1' }).dblclick(); await expect(page.locator('#palette')).toBeVisible();
  await clickSketch(page, 3, 0); await page.keyboard.press('Delete');
  await expect.poll(() => page.evaluate(() => window.camlcadSketch.circles.length)).toBe(0);
  await page.getByRole('button', { name: 'Congé' }).click(); await clickSketch(page, 20, -10); await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.type('4'); await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => window.camlcadSketch.arcs.length)).toBe(1);
  const before = await triangles(page);
  await page.getByRole('button', { name: "Terminer l'esquisse" }).click();
  await expect.poll(() => code(page)).toMatch(/Sketch\.arc /);
  await expect.poll(() => triangles(page)).not.toBe(before); // pièce recalculée, pas celle d'avant
  await expect.poll(() => bbox(page)).toEqual([[-20, -10, 0], [25, 10, 20]]);
  await expect(page.locator('#notice')).not.toContainText('pas de face');
  await shot(page, '421-bossage-apres-conge');

  // L'esquisse du bossage se rouvre sur le même flanc.
  await page.locator('#tree .row', { hasText: /esquisse[2-9]/ }).dblclick(); await expect(page.locator('#palette')).toBeVisible();
  expect(await page.evaluate(() => { const f = window.camlcadSketch.plane; return [f.z.x, f.origin.x].map((v) => Math.round(v * 1e6) / 1e6); })).toEqual([1, 20]);
  await page.locator('#sketch-cancel').click(); await expect.poll(() => bbox(page)).toEqual([[-20, -10, 0], [25, 10, 20]]);
});

// Un point accroché à un coin de la face du dessus : un congé sur un autre coin décale les numéros
// des sommets ; le point reste sur le sien, désigné par le point de l'esquisse.
test('le point accroché à un coin y reste quand un autre coin est arrondi', async ({ page }) => {
  await open(page, 'nouveau');
  await page.getByRole('button', { name: 'Esquisse' }).click(); await clickAt(page, await worldPoint(page, [30, 30, 0]));
  await page.locator('[data-tool=rect]').click(); await clickSketch(page, -20, -10); await clickSketch(page, 20, 10);
  await extrude(page, 5); await expect.poll(() => bbox(page)).toEqual([[-20, -10, 0], [20, 10, 5]]);
  await clickAt(page, await worldPoint(page, [0, 0, 5])); await page.keyboard.press('s'); await expect(page.locator('#palette')).toBeVisible(); await page.waitForTimeout(600);
  await page.locator('[data-tool=rect]').click(); await clickSketch(page, 19.8, 9.8); await page.mouse.move(...await sketchPoint(page, 14, 6), { steps: 3 });
  await page.keyboard.type('8'); await page.keyboard.press('Tab'); await page.keyboard.type('6'); await page.keyboard.press('Enter');
  await extrude(page, 5);
  const boss = () => page.evaluate(() => { const p = window.camlcadView.part.geometry.attributes.position, b = [Infinity, -Infinity, Infinity, -Infinity]; for (let i = 0; i < p.count; i++) if (p.getZ(i) > 9.9) { b[0] = Math.min(b[0], p.getX(i)); b[1] = Math.max(b[1], p.getX(i)); b[2] = Math.min(b[2], p.getY(i)); b[3] = Math.max(b[3], p.getY(i)); } return b.map((v) => Math.round(v * 100) / 100 + 0); });
  await expect.poll(boss).toEqual([12, 20, 4, 10]);
  expect(await code(page)).toMatch(/Face\.point_x extrusion1 "haut" "p\d"/);

  await page.locator('#tree .row', { hasText: 'esquisse1' }).dblclick(); await expect(page.locator('#palette')).toBeVisible();
  await page.getByRole('button', { name: 'Congé' }).click(); await clickSketch(page, 20, -10); await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.type('4'); await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => window.camlcadSketch.arcs.length)).toBe(1);
  const before = await triangles(page);
  await page.getByRole('button', { name: "Terminer l'esquisse" }).click();
  await expect.poll(() => code(page)).toMatch(/Sketch\.arc /);
  await expect.poll(() => triangles(page)).not.toBe(before); // pièce recalculée, pas celle d'avant
  await expect(page.locator('#status')).not.toHaveClass(/err/);
  await expect.poll(boss).toEqual([12, 20, 4, 10]);
  await shot(page, '422-coin-apres-conge');
});

test('une face disparue est signalée par son nom', async ({ page }) => {
  await open(page, 'nouveau');
  await page.locator('.cm-content').click(); await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.insertText(`open Cad
let model : Shape.t Doc.t =
  let%feat a = Shape.cube (Geom.V3.v 10. 10. 10.) in
  let p = Face.on a "p3-p7" in
  Doc.return Shape.(a + (cylinder ~r:2. ~h:3. () |> place p))
`);
  await expect(page.locator('#notice')).toContainText('pas de face « p3-p7 » (faces : arriere, avant, bas');
});

test('E en esquisse ouvre l’extrusion sans s’écrire dans le champ de distance', async ({ page }) => {
  await open(page, 'nouveau');
  await page.getByRole('button', { name: 'Esquisse' }).click(); await clickAt(page, await worldPoint(page, [30, 30, 0]));
  await page.locator('[data-tool=rect]').click(); await clickSketch(page, -20, -10); await clickSketch(page, 20, 10);
  // Le dialogue s'ouvre parfois pendant la touche même : elle ne doit plus rien écrire ensuite.
  expect(await page.evaluate(() => { const e = new KeyboardEvent('keydown', { key: 'e', bubbles: true, cancelable: true }); document.body.dispatchEvent(e); return e.defaultPrevented; })).toBe(true);
  await expect(page.locator('#dialog')).toContainText('EXTRUSION');
});

// Désactiver la boîte du dessous renvoyait le bossage au plan z = 0 : il reste à sa place.
test('un bossage reste en place quand l’étape qui le porte est désactivée', async ({ page }) => {
  await open(page, 'nouveau');
  await page.getByRole('button', { name: 'Boîte' }).click(); await page.getByRole('button', { name: 'OK' }).click();
  await expect.poll(() => triangles(page)).toBe(12);
  const [, [, , top]] = await bbox(page);
  await clickAt(page, await worldPoint(page, [10, 10, top])); await page.keyboard.press('s'); await expect(page.locator('#palette')).toBeVisible();
  await circle(page, 10, 10, 6); await extrude(page, 5);
  await expect.poll(async () => (await bbox(page))[1][2]).toBe(top + 5);
  expect(await code(page)).toContain('Face.on boite1 "haut"');
  await page.locator('#timeline .feat', { hasText: 'boite1' }).click({ button: 'right' });
  await page.locator('#ctxmenu').getByRole('button', { name: 'Désactiver' }).click();
  await expect.poll(() => bbox(page)).toEqual([[7, 7, top], [13, 13, top + 5]]);
  await expect(page.locator('#status')).not.toHaveClass(/err/);
  await shot(page, '423-bossage-etape-desactivee');
});

// Face en pente : passée de 20° à 35°, elle devient « debout » et son repère tournait de 90° ;
// l'éditeur écrit la face qui l'oriente (« c2^bas »), le bossage reste à sa place sur la pente.
test('un bossage sur une rampe garde son orientation quand la pente change', async ({ page }) => {
  await open(page, 'nouveau');
  const model = (deg) => `open Cad\nlet model : Shape.t Doc.t =\n  let%param pente = ${deg}. [@range 5., 60.] in\n  let h = 40. *. Float.tan (pente *. Float.pi /. 180.) in\n  let%feat rampe = Shape.(extrude ~h:30. (Profile.polygon Geom.[ V2.v 0. 0.; V2.v 40. 0.; V2.v 40. h ]) |> rotate ~axis:Geom.V3.ex ~deg:90.) in\n  Doc.return rampe\n`;
  await page.locator('.cm-content').click(); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.insertText(model(20));
  await expect.poll(() => triangles(page)).toBe(8);
  await page.getByRole('button', { name: 'Ajuster' }).click();
  const slope = (deg, d) => { const a = deg * Math.PI / 180; return [d * Math.cos(a), d * Math.sin(a)]; };
  // Centre de ce qui dépasse de la pente, le long de la pente et en largeur.
  const boss = (deg) => page.evaluate((a) => {
    const p = window.camlcadView.part.geometry.attributes.position, up = [];
    for (let i = 0; i < p.count; i++) if (-Math.sin(a) * p.getX(i) + Math.cos(a) * p.getZ(i) > 1) up.push([Math.cos(a) * p.getX(i) + Math.sin(a) * p.getZ(i), p.getY(i)]);
    return [0, 1].map((k) => { const v = up.map((q) => q[k]); return up.length ? Math.round((Math.min(...v) + Math.max(...v)) / 2) : null; });
  }, deg * Math.PI / 180);
  const [x, z] = slope(20, 20);
  await clickAt(page, await worldPoint(page, [x, -8, z])); await page.keyboard.press('s'); await expect(page.locator('#palette')).toBeVisible();
  await circle(page, 20, -8, 6); await extrude(page, 5);
  await expect.poll(() => boss(20)).toEqual([20, -8]);
  expect(await code(page)).toContain('Face.on rampe "c2^bas"');
  await page.getByRole('button', { name: 'Paramètres' }).click();
  await page.locator('#dialog .prow', { hasText: 'pente' }).locator('input[type=number]').fill('35');
  await page.getByRole('button', { name: 'OK' }).click();
  await expect.poll(() => boss(35)).toEqual([20, -8]);
  await shot(page, '424-bossage-rampe-35');
  // L'esquisse se rouvre dans le même repère : y vers l'arrière.
  await page.locator('#tree .row', { hasText: /esquisse\d/ }).dblclick(); await expect(page.locator('#palette')).toBeVisible();
  expect(await page.evaluate(() => window.camlcadSketch.plane.y.toArray().map((v) => Math.round(v) + 0))).toEqual([0, 1, 0]);
});
