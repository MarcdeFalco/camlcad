// Relecture du 24 décembre : fichiers insérés et feuilles de mise en plan, gardés par nom, qui
// s'écrasaient d'un document à l'autre. Chaque test a d'abord échoué avant la correction.
import { test, expect } from './fixtures.js';
import { open, code, triangles, cmd } from './lib.js';

const FACES = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
function box(a, b, c) { // STL binaire d'une boîte
  const v = [[0, 0, 0], [a, 0, 0], [a, b, 0], [0, b, 0], [0, 0, c], [a, 0, c], [a, b, c], [0, b, c]], buf = Buffer.alloc(84 + 50 * 12);
  buf.writeUInt32LE(12, 80);
  FACES.forEach((q, k) => q.forEach((i, j) => v[i].forEach((x, d) => buf.writeFloatLE(x, 84 + 50 * k + 12 + 12 * j + 4 * d))));
  return buf;
}
async function insert(page, data) {
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), cmd(page, 'Insérer STL')]);
  await chooser.setFiles({ name: 'piece.stl', mimeType: 'model/stl', buffer: data });
}
const size = (page) => page.evaluate(() => { const g = window.camlcadView.part?.geometry; if (!g) return ''; g.computeBoundingBox(); const b = g.boundingBox; return [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z].map((x) => Math.round(x * 100) / 100).join(' '); });

test('deux fichiers différents du même nom : le premier document garde sa pièce', async ({ page }) => {
  await open(page, 'nouveau');
  await insert(page, box(10, 20, 30));
  await expect.poll(() => size(page)).toBe('10 20 30');
  const first = await code(page);
  await page.locator('#file-new').click();
  await expect.poll(() => triangles(page)).toBe(0);
  await insert(page, box(5, 5, 5));
  await expect.poll(() => size(page)).toBe('5 5 5');
  expect(await code(page)).not.toContain('"piece.stl"');
  // Le premier document, rouvert.
  await page.locator('#open-file').setInputFiles({ name: 'premier.ml', mimeType: 'text/plain', buffer: Buffer.from(first) });
  await expect.poll(() => size(page)).toBe('10 20 30');
  // Le même fichier inséré de nouveau ne crée pas de copie.
  await page.locator('#file-new').click();
  await expect.poll(() => triangles(page)).toBe(0);
  await insert(page, box(10, 20, 30));
  await expect.poll(() => size(page)).toBe('10 20 30');
  expect(await code(page)).toContain('"piece.stl"');
});

test('mise en plan : la feuille suit le nom du document, un nouveau document part d’une feuille vide', async ({ page }) => {
  await open(page, 'nouveau');
  await page.getByRole('button', { name: 'Boîte' }).click(); await page.getByRole('button', { name: 'OK' }).click();
  await expect.poll(() => triangles(page)).toBe(12);
  const views = () => page.evaluate(() => window.camlcadDrawing.sheet.views.length);
  await page.locator('#drawing').click();
  await page.getByRole('button', { name: 'Plan automatique' }).click();
  await expect.poll(views).toBeGreaterThan(0);
  const n = await views();
  await page.getByRole('button', { name: 'Fermer la mise en plan' }).click();
  // Renommé : la feuille reste avec le document.
  await page.locator('#docname').fill('equerre'); await page.locator('#docname').press('Tab');
  await expect.poll(views).toBe(n);
  await page.locator('#file-new').click();
  await expect.poll(() => triangles(page)).toBe(0);
  expect(await views()).toBe(0);
  // Un document sans nom qui a une feuille la garde : le suivant prend un autre nom.
  await page.getByRole('button', { name: 'Boîte' }).click(); await page.getByRole('button', { name: 'OK' }).click();
  await expect.poll(() => triangles(page)).toBe(12);
  await page.locator('#drawing').click();
  await page.getByRole('button', { name: 'Plan automatique' }).click();
  await page.getByRole('button', { name: 'Fermer la mise en plan' }).click();
  await page.locator('#file-new').click();
  await expect(page.locator('#docname')).toHaveValue('sans titre 2');
  expect(await views()).toBe(0);
});
