// Second passage d'un débutant : le prénom d'un porte-clés (accent, lettres séparées, aperçu
// fidèle), l'aide de l'outil d'esquisse, un double-clic au lieu de deux clics, Réseau sans sélection.
import { test, expect } from './fixtures.js';
import { open, shot, cmd, code, clickAt, worldPoint, triangles, sketchPoint } from './lib.js';
import { exportStl } from './geometry.js';

const fill = (page, label, v) => page.locator('#dialog .drow', { hasText: label }).locator('input').first().fill(String(v));
const ok = async (page) => { await page.getByRole('button', { name: 'OK', exact: true }).click(); await expect(page.locator('#dialog')).toBeHidden(); };
const plaque = async (page) => {
  await open(page, 'nouveau');
  await cmd(page, 'Boîte'); await fill(page, 'Longueur', 50); await fill(page, 'Largeur', 20); await fill(page, 'Hauteur', 3); await ok(page);
  await expect.poll(() => triangles(page)).toBe(12);
  await cmd(page, 'Ajuster');
};

test('prénom accentué : aperçu en forme de lettres, lettres imprimables', async ({ page }) => {
  await plaque(page);
  await cmd(page, 'Texte'); await clickAt(page, await worldPoint(page, [25, 10, 3]));
  await page.locator('#text-value').fill('LÉA'); await fill(page, 'Hauteur', 10);
  await shot(page, 'debutant-porte-cles-apercu');
  // L'aperçu est la forme même du texte : bien plus qu'un pavé, avec l'accent au-dessus des 10 mm.
  const box = await page.evaluate(() => { const g = window.camlcadDialogs.preview.geometry; g.computeBoundingBox(); const b = g.boundingBox; return { n: g.index.count / 3, h: b.max.y - b.min.y, w: b.max.x - b.min.x }; });
  expect(box.n).toBeGreaterThan(60); expect(box.h).toBeGreaterThan(13.5);
  await ok(page); await expect.poll(() => triangles(page)).toBeGreaterThan(40);
  await shot(page, 'debutant-porte-cles');
  const s = await exportStl(page); expect(s.closed).toBe(true);
  const top = s.tris.flat().filter((p) => p[2] > 3.5), xs = top.map((p) => p[0]), ys = top.map((p) => p[1]);
  expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(box.w, 0); expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(box.h, 0);
  // Au moins 1,5 mm de vide entre deux lettres (0,2 mm avant : elles se soudaient à l'impression).
  const spans = s.tris.filter((t) => t.every((p) => p[2] > 3.5)).map((t) => [Math.min(...t.map((p) => p[0])), Math.max(...t.map((p) => p[0]))]).sort((a, b) => a[0] - b[0]);
  const gaps = []; let end = spans[0][1];
  for (const [a, b] of spans) { if (a > end + 0.01) gaps.push(a - end); end = Math.max(end, b); }
  expect(gaps.length).toBe(2); expect(Math.min(...gaps)).toBeGreaterThan(1.5);
});

test('esquisse : mode d’emploi de l’outil, double-clic sans forme minuscule', async ({ page }) => {
  await open(page, 'nouveau');
  await cmd(page, 'Esquisse'); await clickAt(page, await worldPoint(page, [30, 30, 0]));
  await page.locator('[data-tool=circle]').click();
  await expect(page.locator('#tool-help')).toContainText('cliquez le centre');
  await page.locator('[data-tool=rect]').click();
  await expect(page.locator('#tool-help')).toContainText('deux coins opposés');
  const p = await sketchPoint(page, 5, 5);
  await page.mouse.click(...p); await page.mouse.click(p[0] + 1, p[1] + 1); // double-clic, la main bouge d'un pixel
  const lines = () => page.evaluate(() => window.camlcadSketch.lines.length);
  expect(await lines()).toBe(0);
  const q = await sketchPoint(page, 25, 15); await page.mouse.click(...q);
  await expect.poll(lines).toBe(4);
  await expect(page.locator('#tool-help')).toContainText('s’extrude aussi sans');
  await shot(page, 'debutant-aide-outil');
});

test('Réseau sans rien choisir : la dernière étape', async ({ page }) => {
  await plaque(page);
  await cmd(page, 'Réseau');
  await expect(page.locator('#dialog')).toContainText('RÉSEAU · boite1');
  await ok(page); await expect.poll(() => code(page)).toContain('boite1 |> translate');
});
