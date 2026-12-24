// Tutoriel public « How I Designed a Simple Threaded Container With Autodesk Fusion 360 »
// (https://www.instructables.com/How-I-Designed-a-Simple-Threaded-Container-With-Au/) au clic
// humain : esquisse, extrusion et filetage M55 × 4, pot et couvercle dans le même document. Les
// cotes du pot ne sont que dans la vidéo : corps Ø60 × 60, col Ø55 × 15 fileté, intérieur Ø47
// (fond de 3), couvercle Ø66 × 18 percé Ø55 sur 15 et taraudé M55 × 4. Le trou est coté au
// nominal, comme dans Fusion : le filetage le resserre au Ø intérieur, avec le jeu d'impression.
import { test, expect } from './fixtures.js';
import { cmd, open, shot, sketchPoint, worldPoint, code, triangles, humanClick, humanSketch } from './lib.js';
import { exportStl, rayHits } from './geometry.js';
const row = (page, l) => page.locator('#dialog .drow', { hasText: l });

test('pot fileté M55 × 4 et son couvercle', async ({ page }) => {
  test.setTimeout(240000);
  await open(page);
  const feats = (n) => expect(page.locator('#timeline .feat')).toHaveCount(n);
  const fit = async () => { await page.keyboard.press('f'); await page.waitForTimeout(400); };
  const home = async () => { await page.locator('#home').click(); await page.waitForTimeout(600); await fit(); };
  const circle = async (x, y, d) => { await page.keyboard.press('c'); await humanSketch(page, x, y); await page.mouse.move(...await sketchPoint(page, x + d / 4, y + 1), { steps: 3 }); await page.keyboard.type(String(d)); await page.keyboard.press('Enter'); await page.waitForTimeout(200); };
  const onFace = async (at) => { await page.getByRole('button', { name: 'Esquisse' }).click(); await humanClick(page, await worldPoint(page, at)); await expect(page.locator('#palette')).toBeVisible(); await page.waitForTimeout(500); };
  const extrude = async (d, n, op) => {
    await page.getByRole('button', { name: "Terminer l'esquisse" }).click(); await page.keyboard.press('e');
    await expect(page.locator('#dialog')).toContainText('EXTRUSION');
    if (op) await row(page, 'Opération').locator('select').selectOption({ label: op });
    await page.locator('#gizmo-field').click(); await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.type(String(d)); await page.keyboard.press('Enter');
    await feats(n); await page.waitForTimeout(500);
  };
  const thread = async (at, label, pitch, n) => {
    await cmd(page, 'Filetage'); await humanClick(page, await worldPoint(page, at));
    await expect(page.locator('#dialog')).toContainText(label);
    await row(page, 'Pas').locator('input').fill(String(pitch)); await page.keyboard.press('Enter');
    await feats(n); await expect.poll(() => triangles(page), { timeout: 60000 }).toBeGreaterThan(3000); await page.waitForTimeout(500);
  };
  // Pot : corps, col, intérieur.
  await page.keyboard.press('s'); await page.locator('#tree .row', { hasText: 'Plan XY' }).click(); await expect(page.locator('#palette')).toBeVisible();
  await circle(0, 0, 60); await extrude(60, 1); await home();
  await onFace([5, 5, 60]); await circle(0, 0, 55); await extrude(15, 2);
  await onFace([5, 5, 75]); await circle(0, 0, 47); await extrude(-72, 3, 'Couper'); await home();
  await shot(page, 'web-pot-1-pot');
  // Filetage du col : la face cylindrique cliquée, M55 × 4.
  const a = await page.evaluate(() => { const c = window.camlcadView.camera.position; return Math.atan2(c.y, c.x); });
  await thread([27.5 * Math.cos(a), 27.5 * Math.sin(a), 68], 'arbre Ø55, long de 15 mm', 4, 4);
  await shot(page, 'web-pot-2-col');
  // Couvercle : nouveau corps à côté (un composant ouvert, sa frise à lui), percé Ø55 sur 15 depuis le dessous.
  await page.keyboard.press('s'); await page.locator('#tree .row', { hasText: 'Plan XY' }).click(); await expect(page.locator('#palette')).toBeVisible();
  const back = async () => { await page.mouse.move(576, 497); await page.mouse.wheel(0, 500); await page.waitForTimeout(500); }; // molette : la place du couvercle
  await back(); await circle(90, 0, 66); await extrude(18, 1, 'Nouveau corps'); await home();
  const lidX = Number((await code(page)).match(/point ~fixed:true ([\d.]+) 0\.\s+in\s+let\* c0 = Sketch\.circle p0 33\./)[1]);
  // Dessous du couvercle : vue par le cube (Avant, puis la flèche du bas), esquisse sur la face,
  // cercle centré sur son bord circulaire (accroche), Ø55 tapé, coupe de 15 dans la pièce.
  const settle = () => page.waitForTimeout(600);
  await page.locator('#home').click(); await settle(); await page.locator('.cubeface', { hasText: 'Avant' }).click(); await settle(); await page.locator('.cubearrow.down').click(); await settle(); await fit();
  await page.getByRole('button', { name: 'Esquisse' }).click(); await humanClick(page, await worldPoint(page, [110, 8, 0])); await expect(page.locator('#palette')).toBeVisible(); await page.waitForTimeout(500);
  await page.keyboard.press('c'); await humanClick(page, await worldPoint(page, [90.6, 0.5, 0])); await page.mouse.move(...await worldPoint(page, [100, 2, 0]), { steps: 3 }); await page.keyboard.type('55'); await page.keyboard.press('Enter'); await page.waitForTimeout(200);
  expect(await page.evaluate(() => { const k = window.camlcadSketch, f = k.plane, c = k.pts[k.circles[0].c]; return [f.origin.x + c.x * f.x.x + c.y * f.y.x, f.origin.y + c.x * f.x.y + c.y * f.y.y].map((v) => Math.round(v * 100) / 100); })).toEqual([lidX, 0]); // centre du couvercle, cliqué à main levée sur XY
  await shot(page, 'web-pot-3-dessous'); await extrude(-15, 2); // vers l'intérieur : coupe, comme Fusion
  // Taraudage : la paroi du trou, vue par-dessous ; le Ø55 est lu comme le nominal.
  const b = await page.evaluate((x0) => { const c = window.camlcadView.camera.position; return Math.atan2(c.y, c.x - x0) + Math.PI; }, lidX);
  await thread([lidX + 27.5 * Math.cos(b), 27.5 * Math.sin(b), 8], 'trou Ø55, long de 15 mm', 4, 3);
  await expect(page.locator('#dialog')).toBeHidden();
  expect(await code(page)).toMatch(/cylinder ~r:27\.51 ~h:15\. \(\) - Cad_parts\.Thread\.tap ~d:55\. ~pitch:4\./);
  await page.getByRole('button', { name: 'Terminer le composant' }).click();
  await home(); await shot(page, 'web-pot-3-pot-couvercle');
  // Le couvercle se visse : filet extérieur du col et filet intérieur du couvercle de même
  // nominal, jeu de 0,15 au rayon ; crêtes du couvercle au Ø intérieur.
  const s = await exportStl(page);
  expect(s.closed).toBe(true);
  // Le long de l'axe, le premier rayon touché passe de la crête au fond du filet.
  const span = (o, z0, z1, pick) => { const r = []; for (let z = z0; z <= z1; z += 0.25) r.push(pick(rayHits(s.tris, [o, 0.07, z], [1, 0, 0]))); return [Math.min(...r), Math.max(...r)]; };
  const [lc, lr] = span(lidX, 2, 13, (h) => h[0]); // couvercle : crêtes au Ø intérieur + jeu, fonds au nominal + jeu
  expect(lc).toBeGreaterThan(24.9); expect(lc).toBeLessThan(25.5); expect(lr).toBeGreaterThan(27.3); expect(lr).toBeLessThan(27.8);
  const [nr, nc] = span(0, 62, 73, (h) => h.at(-1)); // col : fonds au Ø intérieur, crêtes au nominal
  expect(nr).toBeGreaterThan(24.8); expect(nr).toBeLessThan(25.4); expect(nc).toBeGreaterThan(27.2); expect(nc).toBeLessThan(27.55);
  expect(nc).toBeLessThan(lr); expect(nr).toBeLessThan(lc); // il se visse
});
