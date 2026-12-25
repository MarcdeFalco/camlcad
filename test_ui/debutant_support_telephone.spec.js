// Habitué de Fusion, troisième parcours : un support de téléphone imprimable. Profil de côté au
// contour, à main levée sur la grille ; extrusion symétrique ; congés sur deux arêtes d'un coup ;
// texte en relief sur la face penchée (commande trouvée par « / ») ; préparation de l'impression.
// Gênes corrigées : un sommet posé un peu de travers faisait bouger le précédent (la contrainte
// horizontale ou verticale coupait l'écart en deux, 5 devenait 5.5) ; l'aperçu du texte sur la face
// penchée restait caché derrière la pièce (dessiné avant elle).
import { test, expect } from './fixtures.js';
import { open, shot, cmd, code, humanClick, humanSketch, sel, ok, worldPoint, settle, triangles, sketchOn } from './lib7.js';

const PROFIL = [[0, 0], [80, 0], [80, 5], [65, 5], [40, 70], [35, 68], [58, 5], [8, 5], [8, 15], [0, 15]];
// Sommets de l'esquisse ouverte, au centième.
const points = (page) => page.evaluate(() => window.camlcadSketch.pts.map((p) => [p.x, p.y].map((v) => Math.round(v * 100) / 100 + 0)));

test('support de téléphone : profil à main levée, extrusion, congés, texte sur la face penchée, impression', async ({ page }) => {
  test.setTimeout(240000);
  await open(page, 'nouveau');
  await sketchOn(page, 'Plan YZ', [-10, -10, 90, 80]);
  await page.keyboard.press('l');
  for (const [x, y] of PROFIL) await humanSketch(page, x, y);
  await humanSketch(page, 0, 0);
  await shot(page, 'debutant-telephone-profil');
  // Les paliers horizontaux et verticaux restent sur des millimètres ronds : le sommet qui vient
  // d'être posé s'aligne, celui d'avant ne bouge pas.
  const pts = await points(page);
  expect(pts).toHaveLength(10);
  for (const p of pts) for (const v of p) expect(Number.isInteger(v)).toBe(true);
  expect(pts[2][1]).toBe(pts[3][1]); expect(pts[6][1]).toBe(pts[7][1]); expect(pts[7][0]).toBe(pts[8][0]);

  await page.keyboard.press('e');
  await expect(page.locator('#dialog')).toContainText('EXTRUSION');
  await sel(page, 'Direction').selectOption({ label: 'Symétrique' }); await sel(page, 'Distance').fill('70');
  await ok(page); await expect(page.locator('#dialog')).toBeHidden();
  await expect.poll(() => triangles(page), { timeout: 60000 }).toBeGreaterThan(0);
  await cmd(page, 'Ajuster'); await settle(page);

  // Congés : le bout du socle et le haut de la butée, d'un coup.
  await cmd(page, 'Congé'); await humanClick(page, await worldPoint(page, [10, 80, 5]));
  await expect(page.locator('#dialog')).toContainText('CONGÉ');
  await humanClick(page, await worldPoint(page, [10, 0, 15]));
  await expect(page.locator('#dialog')).toContainText('2 arêtes');
  await sel(page, 'Rayon').fill('2');
  await ok(page); await expect(page.locator('#dialog')).toBeHidden(); await settle(page);

  // Texte, cherché sous son nom de Fusion, posé sur la face penchée qui regarde la butée.
  await page.keyboard.press('/'); await page.keyboard.type('text'); await page.keyboard.press('Enter');
  await humanClick(page, await worldPoint(page, [0, 46.5, 36.5]));
  await expect(page.locator('#dialog')).toContainText('TEXTE');
  // L'aperçu se dessine après la pièce : visible devant la face, pas recouvert par elle.
  await expect.poll(() => page.evaluate(() => { const r = []; window.camlcadDialogs.preview?.traverse((o) => { if (o.isMesh) r.push(o.renderOrder); }); return r; })).toEqual([1]);
  await page.locator('.cubeface', { hasText: 'Avant' }).click(); await settle(page);
  await shot(page, 'debutant-telephone-texte-apercu');
  const t0 = await triangles(page);
  await ok(page); await expect(page.locator('#dialog')).toBeHidden();
  await expect.poll(() => triangles(page), { timeout: 60000 }).toBeGreaterThan(t0);
  await expect.poll(() => code(page)).toContain('Cad_parts.Text.profile ~center:true ~size:6. "CAMLCAD"');
  await shot(page, 'debutant-telephone-texte');

  // Impression : posé sur son socle, il tient sur le plateau, sans surplomb à soutenir.
  await page.getByRole('button', { name: /Impression 3D/ }).click();
  await expect(page.locator('#dialog')).toContainText('tient dans le volume');
  await expect(page.locator('#dialog')).toContainText('(0 % de la surface)');
  await shot(page, 'debutant-telephone-impression');
});
