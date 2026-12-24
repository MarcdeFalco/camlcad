// Relecture : fichiers venus d'ailleurs (SVG et DXF piégés, police homonyme d'une police du site) et cotes liées à un
// paramètre appelé h, comme la hauteur que les dialogues écrivent dans le code.
import { test, expect } from './fixtures.js';
import { open, code, cmd, clickSketch, worldPoint, clickAt, triangles } from './lib.js';
import { writeFile, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const BOLD = fileURLToPath(new URL('../web/site/fonts/FiraCode-Bold.ttf', import.meta.url));
const field = (page, t) => page.locator('#dialog .drow', { hasText: t }).locator('input, select, textarea').first();
const ok = (page) => page.locator('#dialog').getByRole('button', { name: 'OK', exact: true }).click();
const extent = (page, axis) => page.evaluate((k) => { const g = window.camlcadView.part?.geometry; if (!g) return null; g.computeBoundingBox(); return [g.boundingBox.min[k], g.boundingBox.max[k]].map((x) => Math.round(x * 10) / 10 + 0); }, axis);

async function param(page, name, value) {
  await cmd(page, 'Paramètres');
  await page.locator('#param-new-name').fill(name); await page.locator('#param-new-value').fill(value);
  await page.getByRole('button', { name: '+ Ajouter' }).click();
  await expect.poll(() => code(page)).toContain(`let%param ${name} `);
  await ok(page);
}
async function insert(page, info, name, text) {
  await page.locator('[data-cmd=sketch]').click();
  await page.locator('#tree').getByText('Plan XY').click();
  const file = info.outputPath(name); await writeFile(file, text);
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), cmd(page, 'Insérer SVG')]);
  await chooser.setFiles(file);
}
async function plate(page) {
  await page.locator('[data-cmd=sketch]').click();
  await clickAt(page, await worldPoint(page, [30, 30, 0]));
  await page.locator('[data-tool=rect]').click();
  await clickSketch(page, -30, -15); await clickSketch(page, 30, 15);
  await page.locator('#sketch-extrude').click();
}

test('gros dessin placé et dimensionné par des paramètres, dont un appelé h', async ({ page }, info) => {
  await open(page, 'nouveau'); await param(page, 'h', '30');
  const P = Array.from({ length: 360 }, (_, k) => `${50 + 40 * Math.cos((Math.PI * k) / 180)},${50 + 40 * Math.sin((Math.PI * k) / 180)}`).join(' ');
  await insert(page, info, 'disque.svg', `<svg xmlns="http://www.w3.org/2000/svg" width="100mm" viewBox="0 0 100 100"><polygon points="${P}"/></svg>`);
  await expect(page.locator('#dialog')).toContainText('trop de traits pour une esquisse');
  await field(page, 'Largeur').fill('2*h'); await field(page, 'Hauteur').fill('3'); await field(page, 'Centre').fill('h');
  await ok(page);
  await expect.poll(() => extent(page, 'x')).toEqual([0, 60]); // 60 de large, centré en 30
  expect(await extent(page, 'z')).toEqual([0, 3]);
  // Le paramètre change : la largeur et la place suivent.
  await cmd(page, 'Paramètres'); await page.locator('#dialog .prow', { hasText: 'h' }).locator('input[type=number]').first().fill('20'); await ok(page);
  await expect.poll(() => extent(page, 'x')).toEqual([0, 40]);
  expect(await extent(page, 'z')).toEqual([0, 3]);
});

test('extrusion avec une dépouille liée à un paramètre appelé h', async ({ page }) => {
  await open(page, 'nouveau'); await param(page, 'h', '20');
  await plate(page);
  await page.locator('#dialog .drow', { hasText: 'Direction' }).locator('select').selectOption('flip');
  await field(page, 'Distance').fill('5'); await field(page, 'Dépouille').fill('h/2'); await ok(page);
  await expect.poll(() => triangles(page)).toBe(12);
  // Dessus réduit de 5·tan 10° = 0,88 de chaque côté (0,22 si la dépouille lisait la hauteur).
  const top = await page.evaluate(() => { const g = window.camlcadView.part.geometry.attributes.position; let m = 0; for (let i = 0; i < g.count; i++) if (g.getZ(i) > -0.01) m = Math.max(m, g.getX(i)); return m; });
  expect(top).toBeCloseTo(30 - 5 * Math.tan(Math.PI / 18), 1);
});

test('SVG et DXF dont les copies s’emboîtent : refusés, l’éditeur répond toujours', async ({ page }, info) => {
  await open(page, 'nouveau');
  const g = Array.from({ length: 12 }, (_, k) => `<g id="g${k + 1}">${`<use href="#g${k}"/>`.repeat(10)}</g>`).join('');
  await insert(page, info, 'piege.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><defs><path id="g0" d="M0 0L5 5"/>${g}</defs><use href="#g12"/></svg>`);
  await expect(page.locator('#notice')).toContainText('trop de copies', { timeout: 15000 });
  const block = (k) => [0, 'BLOCK', 2, `B${k}`, 10, 0, 20, 0, ...Array.from({ length: 12 }, () => (k ? [0, 'INSERT', 2, `B${k - 1}`] : [0, 'LINE', 10, 0, 20, 0, 11, 5, 21, 5])).flat(), 0, 'ENDBLK'];
  const file = info.outputPath('piege.dxf');
  await writeFile(file, [0, 'SECTION', 2, 'BLOCKS', ...Array.from({ length: 9 }, (_, k) => block(k)).flat(), 0, 'ENDSEC', 0, 'SECTION', 2, 'ENTITIES', 0, 'INSERT', 2, 'B8', 0, 'ENDSEC', 0, 'EOF'].join('\n'));
  await page.locator('[data-tool=poly]').click(); // l'esquisse répond toujours
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), cmd(page, 'Insérer SVG')]); await chooser.setFiles(file);
  await expect(page.locator('#notice')).toContainText('piege.dxf', { timeout: 15000 });
  await expect(page.locator('#notice')).toContainText('trop de copies');
});

test('police homonyme d’une police du site gardée à part, incrustation au nom coupé dans un emoji', async ({ page }) => {
  await open(page, 'nouveau'); await plate(page);
  await field(page, 'Distance').fill('4'); await ok(page); await expect.poll(() => triangles(page)).toBe(12);
  await cmd(page, 'Texte'); await clickAt(page, await worldPoint(page, [0, 0, 4]));
  const [ch] = await Promise.all([page.waitForEvent('filechooser'), page.locator('#text-font').selectOption('+')]);
  await ch.setFiles({ name: 'FiraCode-Regular.ttf', mimeType: 'font/ttf', buffer: await readFile(BOLD) });
  await expect(page.locator('#text-font')).toHaveValue('FiraCode-Regular_2.ttf');
  await page.locator('#text-font').selectOption('');
  await page.locator('#text-value').fill('abcdefghijklmn😀op'); await field(page, 'Hauteur').fill('2');
  await field(page, 'Opération').selectOption('inlay'); await ok(page);
  await expect(page.locator('.tree .row', { hasText: 'texte abcdefghijklmn' })).toBeVisible({ timeout: 20000 });
  await expect(page.locator('#status')).not.toHaveClass(/err/);
});
