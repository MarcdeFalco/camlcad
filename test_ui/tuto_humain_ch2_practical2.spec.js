// Black Book ch. 2, Practical 2 comme un utilisateur (captures « c2p2-* ») : lignes à longueurs
// tapées, Arc tangent de rayon 13 tapé dont la fin s'accroche à l'axe y, congé R3 dans le tracé
// ouvert, axe en construction, symétrie de tout le côté droit sélectionné par une fenêtre,
// cercle Ø13 au centre de l'arc, ligne de 9 depuis l'axe, ajuster, symétrie, écart de 40 entre
// deux lignes parallèles : esquisse entièrement contrainte (fig. 121), trois régions à extruder.
import { test, expect } from './fixtures.js';
import { cmd, open, shot, sketchPoint, worldPoint, humanClick, humanSketch } from './lib.js';
const step = async (name, f) => f();
const status = (page) => page.locator('#sketch-status');
test('ch. 2 Practical 2 : arc tangent, fenêtre, symétrie', async ({ page }) => {
  test.setTimeout(240000);
  await open(page);
  await page.getByRole('button', { name: 'Esquisse' }).click(); await humanClick(page, await worldPoint(page, [25, 25, 0]));
  await page.mouse.move(...await sketchPoint(page, 10, -10)); for (let i = 0; i < 7; i++) { await page.mouse.wheel(0, 200); await page.waitForTimeout(60); }
  await page.mouse.move(...await sketchPoint(page, 10, -40), { steps: 3 }); await page.mouse.wheel(0, 200); await page.waitForTimeout(60);
  await step('fig. 112 lignes', async () => {
    await page.keyboard.press('l'); await humanSketch(page, 0, 0);
    let x = 0, y = 0;
    for (const [dx, dy] of [[25, 0], [0, -6], [-12, 0], [0, -50]]) {
      await page.mouse.move(...await sketchPoint(page, x + dx * 0.6 + (dy ? Math.abs(dy) * 0.04 : 0), y + dy * 0.6 + (dx ? Math.abs(dx) * 0.04 : 0)), { steps: 3 });
      await page.keyboard.type(String(Math.abs(dx || dy))); await page.keyboard.press('Enter'); x += dx; y += dy;
    }
    await page.keyboard.press('Escape');
    await expect(status(page)).toContainText('Entièrement contrainte');
    await shot(page, 'c2p2-112');
  });
  await step('fig. 113 arc tangent R13, fin sur l axe', async () => {
    await cmd(page, 'Arc tangent');
    await humanSketch(page, 13, -56); await page.mouse.move(...await sketchPoint(page, 0.6, -68), { steps: 4 });
    await expect(page.locator('#sketch-live')).toContainText('R ');
    await page.keyboard.type('13'); await page.keyboard.press('Enter');
    const end = await page.evaluate(() => window.camlcadSketch.pts[5]);
    expect(end.x).toBeCloseTo(0, 6); expect(end.y).toBeCloseTo(-69, 6);
    await expect(status(page)).toContainText('Entièrement contrainte');
    await shot(page, 'c2p2-113');
  });
  await step('fig. 114 congé R3', async () => {
    await page.getByRole('button', { name: 'Congé' }).click(); await humanSketch(page, 13, -6);
    await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.type('3'); await page.keyboard.press('Enter');
    await expect.poll(() => page.evaluate(() => window.camlcadSketch.arcs.length)).toBe(2);
    await expect(status(page)).toContainText('Entièrement contrainte');
    await shot(page, 'c2p2-114');
  });
  await step('fig. 115 axe, fenêtre, symétrie', async () => {
    await page.keyboard.press('l'); await humanSketch(page, 0, 0); await humanSketch(page, 0, -69); await page.keyboard.press('Escape');
    await page.keyboard.press('s'); await humanSketch(page, 0, -30); await page.keyboard.press('x');
    await humanSketch(page, -20, 20);
    // Fenêtre de droite à gauche : tout ce qu'elle touche à droite de l'axe ; puis Maj-clic sur l'axe.
    const a = await sketchPoint(page, 30, 4), b = await sketchPoint(page, 2, -74);
    await page.mouse.move(...a); await page.mouse.down(); await page.mouse.move(...b, { steps: 8 });
    await expect(page.locator('#sketch-box')).toHaveClass(/cross/);
    await shot(page, 'c2p2-115a'); await page.mouse.up();
    await page.keyboard.down('Shift'); await humanSketch(page, 0, -30); await page.keyboard.up('Shift');
    const sel = await page.evaluate(() => window.camlcadSketch.sel);
    expect(sel.filter((s) => s.kind === 'a')).toHaveLength(2); expect(sel.at(-1)).toEqual({ kind: 'l', i: 6 });
    await page.getByRole('button', { name: /Symétrie/ }).first().click();
    await expect.poll(() => page.evaluate(() => window.camlcadSketch.arcs.length)).toBe(4);
    await shot(page, 'c2p2-115');
  });
  await step('fig. 116-119 cercle, lignes, ajuster, symétrie', async () => {
    await page.keyboard.press('c'); await humanSketch(page, 0, -56); await page.mouse.move(...await sketchPoint(page, 4, -56), { steps: 3 });
    await page.keyboard.type('13'); await page.keyboard.press('Enter');
    expect(await page.evaluate(() => window.camlcadSketch.circles[0].c)).toBe(6); // au centre de l'arc
    await page.keyboard.press('l'); await humanSketch(page, 0, -40);
    await page.mouse.move(...await sketchPoint(page, 6, -40.2), { steps: 3 }); await page.keyboard.type('9'); await page.keyboard.press('Enter');
    await humanSketch(page, 9, -70); await page.keyboard.press('Escape');
    await page.keyboard.press('t'); await humanSketch(page, 9, -68.5);
    await page.keyboard.press('s'); await humanSketch(page, -20, 20);
    await page.keyboard.down('Shift'); await humanSketch(page, 4.5, -40); await humanSketch(page, 9, -50); await humanSketch(page, 0, -30); await page.keyboard.up('Shift');
    await page.getByRole('button', { name: /Symétrie/ }).first().click();
    await shot(page, 'c2p2-119');
  });
  await step('fig. 120-121 écart de 40 entre deux parallèles', async () => {
    await page.keyboard.press('d'); await humanSketch(page, -10, 0); await humanSketch(page, -4.5, -40);
    await expect(page.locator('#sketch-ask')).toContainText('Écart');
    await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.type('40'); await page.keyboard.press('Enter');
    await expect(status(page)).toContainText('Entièrement contrainte');
    await page.keyboard.press('f'); await page.waitForTimeout(300);
    await shot(page, 'c2p2-121');
  });
  await page.locator('#sketch-extrude').click();
  await expect(page.locator('#dialog')).toContainText('2 contours, 1 cercle');
});
