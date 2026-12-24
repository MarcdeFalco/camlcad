// La première pièce de quelqu'un qui découvre l'éditeur : ce qui l'arrêtait (décembre 2026).
// Chaque test a d'abord échoué sur l'interface d'avant la correction.
import { test, expect } from './fixtures.js';
import { open, shot, clickSketch, sketchPoint, worldPoint, clickAt, code, cmd } from './lib.js';

const inWindow = async (page, sel) => {
  const b = await page.locator(sel).boundingBox(), w = page.viewportSize().width;
  return b.x >= 0 && b.x + b.width <= w;
};

test('la première cote tapée remplace la valeur proposée, et la pièce entière est à l’écran', async ({ page }) => {
  await open(page, 'nouveau');
  await cmd(page, 'Boîte');
  await page.keyboard.type('80'); await page.keyboard.press('Tab'); // donnait 2080
  await page.keyboard.type('50'); await page.keyboard.press('Tab');
  await page.keyboard.type('30'); await page.keyboard.press('Enter');
  await expect.poll(() => code(page)).toContain('Geom.V3.v 80. 50. 30.');
  await expect(page.locator('#status')).toHaveText('80 × 50 × 30 mm · 12 triangles');
  const v = await page.locator('#view').boundingBox();
  for (const p of [[0, 0, 0], [80, 0, 0], [80, 50, 30], [0, 50, 30]]) {
    const [x, y] = await worldPoint(page, p);
    expect(x).toBeGreaterThan(v.x); expect(x).toBeLessThan(v.x + v.width);
    expect(y).toBeGreaterThan(v.y); expect(y).toBeLessThan(v.y + v.height);
  }
  await shot(page, 'debutant-boite');
});

test('une vue rapprochée exprès n’est pas recadrée', async ({ page }) => {
  await open(page, 'nouveau');
  await cmd(page, 'Boîte'); await page.keyboard.press('Enter');
  await expect(page.locator('#status')).toContainText('20 × 20 × 10 mm');
  const [x, y] = await worldPoint(page, [0, 0, 10]);
  await page.mouse.move(x, y);
  const out = async () => { const v = await page.locator('#view').boundingBox(), p = await worldPoint(page, [20, 20, 0]); return p[0] > v.x + v.width || p[1] > v.y + v.height || p[1] < v.y || p[0] < v.x; };
  await expect.poll(async () => { await page.mouse.wheel(0, -300); return out(); }).toBe(true);
  await page.waitForTimeout(500);
  const before = await worldPoint(page, [0, 0, 10]);
  await cmd(page, 'Boîte'); await page.keyboard.type('40'); await page.keyboard.press('Enter');
  await expect(page.locator('#status')).toContainText('40 × 20 × 10 mm');
  const after = await worldPoint(page, [0, 0, 10]);
  expect(Math.hypot(after[0] - before[0], after[1] - before[1])).toBeLessThan(2);
});

for (const width of [1440, 1280, 1100]) test(`esquisse : « Terminer » reste à l’écran dans une fenêtre de ${width} px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 760 });
  await open(page, 'nouveau');
  await cmd(page, 'Esquisse');
  await clickAt(page, await worldPoint(page, [30, 30, 0]));
  await clickSketch(page, 0, 0); await clickSketch(page, 20, 10);
  for (const id of ['finish', 'extrude', 'cancel']) expect(await inWindow(page, `#sketch-${id}`)).toBe(true);
  expect(await inWindow(page, '[data-tool=dim]')).toBe(true);
  // Le menu ▾ du bout (Révolution, Tuyau…) s'ouvre entier dans la fenêtre.
  await page.locator('.group.ends .more-toggle').click(); await expect(page.locator('.more-menu:not([hidden])')).toHaveCount(1);
  expect(await inWindow(page, '#sketch-revolve')).toBe(true); await page.keyboard.press('Escape');
  // Une ligne choisie : ses contraintes aussi sont à l'écran, à gauche de « Terminer ».
  await page.keyboard.press('s');
  await clickSketch(page, 10, 0);
  const c = await page.locator('#sketch-constraints').boundingBox(), f = await page.locator('.group.ends').boundingBox();
  expect(c.x).toBeGreaterThanOrEqual(0); expect(c.x + c.width).toBeLessThanOrEqual(f.x + 1);
  await shot(page, `debutant-esquisse-${width}`);
  const b = await page.locator('#sketch-finish').boundingBox(); // au clic, là où on le voit
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  await expect(page.locator('#notice')).toContainText('Extrusion (E)'); // la suite est dite
  await page.keyboard.press('e');
  await expect(page.locator('#dialog')).toContainText('EXTRUSION');
});

test('Échap ferme un menu ▾ sans quitter l’esquisse', async ({ page }) => {
  await open(page, 'nouveau');
  await cmd(page, 'Esquisse');
  await clickAt(page, await worldPoint(page, [30, 30, 0]));
  await clickSketch(page, 0, 0);
  await page.mouse.move(...await sketchPoint(page, 20, 10));
  await page.locator('[data-panel=sketch] .more-toggle').first().click();
  await expect(page.locator('.more-menu:not([hidden])')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(page.locator('.more-menu:not([hidden])')).toHaveCount(0);
  await clickSketch(page, 20, 10); // le rectangle commencé est toujours là
  await expect(page.locator('#sketch-list li')).toHaveCount(4);
});

test('support de téléphone sur un plan vertical : dessin et aperçu entiers, hors du dialogue', async ({ page }) => {
  await open(page, 'nouveau');
  await cmd(page, 'Esquisse');
  await expect(page.locator('#hint')).toContainText('YZ de côté');
  await page.getByText('Plan YZ').click();
  await cmd(page, 'Contour');
  const profil = [[0, 0], [40, 0], [40, 2.5], [35, 2.5], [20, 40], [17, 39], [31, 2.5], [6, 2.5], [6, 7.5], [0, 7.5]];
  for (const [x, y] of [...profil, profil[0]]) await clickSketch(page, x, y);
  await cmd(page, 'Extruder');
  await expect(page.locator('#dialog')).toBeVisible();
  await page.waitForTimeout(400); // animation de caméra
  await shot(page, 'support-telephone-apercu');
  const view = await page.locator('#view').boundingBox(), dialog = await page.locator('#dialog').boundingBox();
  for (const [y, z] of profil) for (const x of [0, 10]) {
    const [px, py] = await worldPoint(page, [x, y, z]);
    expect(px).toBeGreaterThan(view.x); expect(px).toBeLessThan(dialog.x);
    expect(py).toBeGreaterThan(view.y); expect(py).toBeLessThan(view.y + view.height);
  }
  await page.keyboard.type('40'); await page.keyboard.press('Enter');
  await expect(page.locator('#status')).toContainText('40 × 40 × 40 mm');
});
