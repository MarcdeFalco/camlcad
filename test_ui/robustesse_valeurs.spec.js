// Relecture du 24 décembre : valeurs tapées arrondies, fichiers et feuilles écrasés. Chaque test a
// d'abord échoué sur l'interface d'avant la correction.
import { test, expect } from './fixtures.js';
import { viewGeom } from '../web/site/drawing_geom.js';
import { open, dblclickDim, clickSketch, worldPoint, clickAt, code, cmd } from './lib.js';

const dialogField = (page, label) => page.locator('#dialog .drow', { hasText: label }).locator('input').first();

test('un paramètre garde tous ses chiffres, et le dialogue aussi', async ({ page }) => {
  await open(page, 'support');
  const row = (n) => page.locator('#dialog .prow', { hasText: n }).locator('input[type=number]');
  await page.getByRole('button', { name: 'Paramètres' }).click();
  await row('longueur').fill('123.5'); await row('diametre').fill('5.1234');
  await page.getByRole('button', { name: 'OK' }).click();
  await expect.poll(() => code(page)).toContain('let%param longueur = 123.5 [@range');
  expect(await code(page)).toContain('let%param diametre = 5.1234 [@range');
  await expect(page.locator('#status')).toContainText('triangles');
  await page.getByRole('button', { name: 'Paramètres' }).click();
  await expect(row('longueur')).toHaveValue('123.5');
  await expect(row('diametre')).toHaveValue('5.1234');
});

test('rouvrir une cote d’esquisse et la valider ne la change pas', async ({ page }) => {
  await open(page, 'nouveau');
  await page.getByRole('button', { name: 'Esquisse' }).click();
  await clickAt(page, await worldPoint(page, [30, 30, 0]));
  await page.locator('[data-tool=circle]').click();
  await clickSketch(page, 0, 0);
  await page.keyboard.type('12.345'); await page.keyboard.press('Enter');
  const dim = page.locator('#sketch-dims .dim');
  await expect(dim).toHaveCount(1);
  await dblclickDim(dim);
  await expect(page.locator('.dim-edit')).toHaveValue('12.345');
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Terminer' }).first().click();
  await expect.poll(() => code(page)).toContain('6.1725');
});

test('Suppr dans la mise en plan n’efface pas l’étape choisie dans le modèle', async ({ page }) => {
  await open(page, 'support');
  await page.locator('#timeline .feat', { hasText: 'trous_semelle' }).click();
  const before = await code(page);
  await page.locator('#drawing').click();
  await page.getByRole('button', { name: 'Plan automatique' }).click();
  await page.locator('.dws-main').click({ position: { x: 5, y: 5 } }); // rien de choisi
  await page.keyboard.press('Delete'); await page.keyboard.press('s'); await page.keyboard.press('h');
  await page.getByRole('button', { name: 'Fermer la mise en plan' }).click();
  await page.waitForTimeout(500);
  expect(await code(page)).toBe(before);
  await expect(page.locator('#dialog')).toBeHidden();
  await expect(page.locator('#palette')).toBeHidden();
});

test('cote de diamètre en expression : rouverte puis validée, elle reste liée au paramètre', async ({ page }) => {
  await open(page, 'nouveau');
  await page.getByRole('button', { name: 'Paramètres' }).click();
  await page.locator('#param-new-name').fill('diametre'); await page.locator('#param-new-value').fill('8');
  await page.getByRole('button', { name: '+ Ajouter' }).click();
  await expect.poll(() => code(page)).toContain('let%param diametre = 8.');
  await page.getByRole('button', { name: 'OK' }).click();
  await page.getByRole('button', { name: 'Esquisse' }).click();
  await clickAt(page, await worldPoint(page, [30, 30, 0]));
  await page.locator('[data-tool=circle]').click();
  await clickSketch(page, 0, 0);
  await page.keyboard.type('2*diametre'); await page.keyboard.press('Enter');
  const dim = page.locator('#sketch-dims .dim.fx');
  await expect(dim).toHaveCount(1);
  await dblclickDim(dim);
  await expect(page.locator('.dim-edit')).toHaveValue('2. * diametre');
  await page.keyboard.press('Enter');
  await expect(dim).toHaveCount(1);
});

test('perçage : le diamètre tapé survit au passage par Taraudé, un lamage trop petit est dit', async ({ page }) => {
  await open(page, 'nouveau');
  await page.getByRole('button', { name: 'Boîte' }).click();
  await page.getByRole('button', { name: 'OK' }).click();
  await expect(page.locator('#status')).toContainText('12 triangles');
  await cmd(page, 'Perçage');
  await clickAt(page, await worldPoint(page, [10, 10, 10]));
  await expect(page.locator('#dialog')).toContainText('PERÇAGE');
  const type = page.locator('#dialog .drow', { hasText: 'Type' }).locator('select');
  await dialogField(page, 'Diamètre').fill('4.125');
  await type.selectOption('tap'); await type.selectOption('cb');
  await dialogField(page, 'Ø lamage').fill('4');
  await page.getByRole('button', { name: 'OK' }).click();
  await expect(page.locator('#notice')).toContainText('doit dépasser celui du trou (4.125 mm)');
  await type.selectOption('simple');
  await page.getByRole('button', { name: 'OK' }).click();
  await expect.poll(() => code(page)).toContain('cylinder ~r:2.0625');
});

test('déplacement au millième : écrit tel qu’il est tapé', async ({ page }) => {
  await open(page, 'nouveau');
  await page.getByRole('button', { name: 'Boîte' }).click();
  await page.getByRole('button', { name: 'OK' }).click();
  await expect(page.locator('#status')).toContainText('12 triangles');
  await cmd(page, 'Déplacer');
  await page.locator('#dialog input[type=number]').first().fill('12.345');
  await page.getByRole('button', { name: 'OK' }).click();
  await expect.poll(() => code(page)).toContain('Geom.V3.v 12.345 0. 0.');
});

test('échelle d’esquisse : une cote en expression est mise à l’échelle elle aussi', async ({ page }) => {
  await open(page, 'nouveau');
  await page.getByRole('button', { name: 'Paramètres' }).click();
  await page.locator('#param-new-name').fill('diametre'); await page.locator('#param-new-value').fill('8');
  await page.getByRole('button', { name: '+ Ajouter' }).click();
  await expect.poll(() => code(page)).toContain('let%param diametre = 8.');
  await page.getByRole('button', { name: 'OK' }).click();
  await page.getByRole('button', { name: 'Esquisse' }).click();
  await clickAt(page, await worldPoint(page, [30, 30, 0]));
  await page.locator('[data-tool=circle]').click();
  await clickSketch(page, 0, 0);
  await page.keyboard.type('1*diametre'); await page.keyboard.press('Enter');
  await expect(page.locator('#sketch-dims .dim.fx')).toHaveText('ƒ Ø8');
  await page.locator('#sketch-scale').click();
  await page.locator('#sketch-ask input').fill('2'); await page.keyboard.press('Enter');
  await expect(page.locator('#sketch-dims .dim.fx')).toHaveText('ƒ Ø16');
  await page.locator('#sketch-finish').click();
  await expect.poll(() => code(page)).toMatch(/radius c0 \(\(\(1\. \*\. diametre\) \/\. 2\.\) \*\. 2\.\)/);
  await expect(page.locator('#status')).not.toHaveClass(/err/);
});

test('aperçu des couches rouvert : la hauteur affichée est celle du contrôle', async ({ page }) => {
  await open(page, 'support');
  const h = page.locator('#dialog .drow', { hasText: 'Couches' }).locator('select');
  await page.locator('#print3d').click();
  await h.selectOption('0.3');
  await page.getByRole('button', { name: 'Fermer' }).click();
  await page.locator('#print3d').click();
  await expect(page.locator('#print-layer-info')).toContainText('/ 100'); // 30 mm par 0,3 mm
  await expect(h).toHaveValue('0.3');
});

test('mise en plan d’un gros maillage : ses arêtes cachées le restent', () => {
  // Cube de 10 mm dont chaque face est quadrillée 60 × 60 : 43 200 triangles.
  const N = 60, V = [], T = [], face = (o, u, v) => {
    const at = V.length / 3;
    for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) V.push(...o.map((x, k) => x + (10 * (u[k] * i + v[k] * j)) / N));
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const a = at + i * (N + 1) + j, b = a + N + 1; T.push(a, b, b + 1, a, b + 1, a + 1); }
  };
  const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
  face([0, 0, 0], Y, X); face([0, 0, 10], X, Y); face([0, 0, 0], X, Z); face([0, 10, 0], Z, X); face([0, 0, 0], Z, Y); face([10, 0, 0], Y, Z);
  const g = viewGeom({ vertices: Float32Array.from(V), triangles: Uint32Array.from(T) }, [1, -1, 1], [0, 0, 1]);
  expect([g.vis.length, g.hid.length]).toEqual([9 * N, 3 * N]);
});
