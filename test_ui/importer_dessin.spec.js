// Black Book, chapitre 2 (Insert SVG, Insert DXF) : dessin inséré dans l'esquisse à sa taille réelle, lignes,
// arcs et cercles gardés, contours fermés reconnus, puis extrudé au clic (volumes calculés à la main).
import { test, expect } from './fixtures.js';
import { open, code, shot, cmd } from './lib.js';
import { writeFile } from 'node:fs/promises';

async function sketchWith(page, info, name, text) {
  await open(page, 'nouveau');
  await page.locator('[data-cmd=sketch]').click();
  await page.locator('#tree').getByText('Plan XY').click();
  const file = info.outputPath(name);
  await writeFile(file, text);
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), cmd(page, 'Insérer SVG')]);
  await chooser.setFiles(file);
}
async function extrude(page, h) {
  await page.locator('#sketch-extrude').click();
  await expect(page.locator('#dialog')).toContainText('EXTRUSION');
  await page.locator('#dialog .drow', { hasText: 'Distance' }).locator('input').first().fill(String(h));
  await page.locator('#dialog').getByRole('button', { name: 'OK' }).click();
}
async function volume(page) {
  await expect(page.locator('#status')).toContainText(/[1-9]\d* triangles/);
  await cmd(page, 'Propriétés');
  return Number((await page.locator('#props-volume').textContent()).match(/([\d.]+) cm³/)[1]) * 1000;
}

test('SVG inséré dans l’esquisse et extrudé', async ({ page }, info) => {
  // Plaque de 60 × 40 mm à coins R5 (dessinée à l'échelle 2), trou Ø10, lumière en Béziers.
  await sketchWith(page, info, 'plaque.svg', `<svg xmlns="http://www.w3.org/2000/svg" width="80mm" height="50mm" viewBox="0 0 160 100">
    <g transform="translate(20 10)"><rect width="120" height="80" rx="10"/><circle cx="30" cy="40" r="10"/>
    <path d="M70,40 c0,-10 40,-10 40,0 s-40,10 -40,0z"/></g><text x="0" y="9">REF</text></svg>`);
  await expect(page.locator('#notice')).toContainText('Dessin inséré : 60 × 40 mm, 3 contours fermés. Ignoré : texte');
  await expect(page.locator('#sketch-status')).toContainText('Entièrement contrainte');
  await shot(page, '206-svg-esquisse');
  await extrude(page, 5);
  // 2400 − (4 − π)·25 − 25π, moins la lumière : 6/5 · 20 · 5 / 2 · … calculée par la formule de Green ci-dessous.
  const B = (t, a, b, c, d) => (1 - t) ** 3 * a + 3 * t * (1 - t) ** 2 * b + 3 * t * t * (1 - t) * c + t ** 3 * d;
  let lens = 0; for (let k = 0; k < 2000; k++) { const x = (t) => B(t, 0, 0, 20, 20), y = (t) => B(t, 0, 5, 5, 0), t = k / 2000, u = (k + 1) / 2000; lens += (x(u) - x(t)) * (y(u) + y(t)); }
  const v = await volume(page);
  expect(Math.abs(v - 5 * (2400 - (4 - Math.PI) * 25 - 25 * Math.PI - lens))).toBeLessThan(15); // affiché au centième de cm³
  expect(await code(page)).toContain('Sketch.arc');
  await shot(page, '207-svg-extrude');
});

test('dessins placés : largeur, centre et rotation, deux dans la même esquisse', async ({ page }, info) => {
  const fleche = '<svg xmlns="http://www.w3.org/2000/svg" width="20mm" height="10mm" viewBox="0 0 20 10"><path d="M0 0H20L10 10Z"/></svg>';
  await sketchWith(page, info, 'fleche.svg', fleche);
  const champ = (t) => page.locator('#sketch-place label', { hasText: t }).locator('input');
  await champ('Largeur').fill('40'); await champ('Centre x').fill('30'); await champ('Rotation').fill('90');
  await shot(page, '210-dessin-place');
  await champ('Rotation').press('Enter');
  await expect(page.locator('#sketch-place')).toHaveCount(0);
  const file = info.outputPath('second.svg'); await writeFile(file, fleche);
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), cmd(page, 'Insérer SVG')]);
  await chooser.setFiles(file);
  await champ('Centre x').fill('-20'); await champ('Centre y').fill('5');
  await extrude(page, 5); // le second panneau se ferme de lui-même
  await expect(page.locator('#sketch-place')).toHaveCount(0);
  // Première : 40 × 20 couchée, donc x de 20 à 40 et y de -20 à 20 ; seconde : x de -30 à -10.
  await expect(page.locator('#status')).toContainText('70 × 40 × 5 mm');
  expect(Math.abs(await volume(page) - 5 * (400 + 100))).toBeLessThan(15);
});

test('petit dessin : sommets à quelques centièmes, contour gardé tel quel', async ({ page }, info) => {
  // Carré de 10 mm dont un coin est arrondi à R 0,1 par cinq points distants de 0,03 mm.
  const coin = Array.from({ length: 6 }, (_, k) => { const a = (Math.PI / 10) * k; return `L${9.9 + 0.1 * Math.sin(a)} ${0.1 - 0.1 * Math.cos(a)}`; }).join('');
  await sketchWith(page, info, 'coin.svg', `<svg xmlns="http://www.w3.org/2000/svg" width="10mm" height="10mm" viewBox="0 0 10 10"><path d="M0 0${coin}L10 10L0 10Z"/></svg>`);
  await expect(page.locator('#notice')).toContainText('1 contour fermé');
  await extrude(page, 5);
  await expect(page.locator('#status')).toContainText('10 × 10 × 5 mm');
  expect(await code(page)).not.toContain('parallel');
  expect(Math.abs(await volume(page) - 500)).toBeLessThan(1);
});

test('DXF : polyligne à arcs, bloc, spline, pouces', async ({ page }, info) => {
  const e = (...p) => p.join('\n');
  // Oblong de 2 × 1 pouces (deux demi-cercles, « bulge » 1), trou d'un quart de pouce dans un bloc inséré deux fois.
  await sketchWith(page, info, 'oblong.dxf', e(0, 'SECTION', 2, 'HEADER', 9, '$INSUNITS', 70, 1, 0, 'ENDSEC',
    0, 'SECTION', 2, 'BLOCKS', 0, 'BLOCK', 2, 'TROU', 10, 1, 20, 1, 0, 'CIRCLE', 10, 1, 20, 1, 40, 0.125, 0, 'ENDBLK', 0, 'ENDSEC',
    0, 'SECTION', 2, 'ENTITIES',
    0, 'LWPOLYLINE', 90, 4, 70, 1, 10, 0, 20, 0, 10, 1, 20, 0, 42, 1, 10, 1, 20, 1, 10, 0, 20, 1, 42, 1,
    0, 'INSERT', 2, 'TROU', 10, 0, 20, 0.5, 0, 'INSERT', 2, 'TROU', 10, 1, 20, 0.5, 0, 'ENDSEC', 0, 'EOF'));
  await expect(page.locator('#notice')).toContainText('Dessin inséré : 50.8 × 25.4 mm, 3 contours fermés.');
  await shot(page, '208-dxf-esquisse');
  await extrude(page, 10);
  const r = 12.7, v = await volume(page);
  expect(Math.abs(v - 10 * (25.4 * 25.4 + Math.PI * r * r - 2 * Math.PI * 3.175 ** 2))).toBeLessThan(15);
});

test('dessin illisible ou sans trait : dit clairement', async ({ page }, info) => {
  await sketchWith(page, info, 'texte.svg', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><text>a</text></svg>');
  await expect(page.locator('#notice')).toContainText('aucun trait à reprendre (texte');
});

test('gros dessin : extrudé d’un bloc', async ({ page }, info) => {
  // Napperon : disque Ø80 (polygone de 720 côtés) percé de 40 trous carrés de 2 mm.
  const P = (r, n) => Array.from({ length: n }, (_, k) => `${50 + r * Math.cos((2 * Math.PI * k) / n)},${50 + r * Math.sin((2 * Math.PI * k) / n)}`).join(' ');
  const holes = Array.from({ length: 40 }, (_, k) => `<rect x="${49 + 30 * Math.cos((Math.PI * k) / 20)}" y="${49 + 30 * Math.sin((Math.PI * k) / 20)}" width="2" height="2"/>`).join('');
  await sketchWith(page, info, 'napperon.svg', `<svg xmlns="http://www.w3.org/2000/svg" width="100mm" viewBox="0 0 100 100"><polygon points="${P(40, 720)}"/>${holes}</svg>`);
  await expect(page.locator('#dialog')).toContainText('41 contours, trop de traits pour une esquisse');
  const field = (t) => page.locator('#dialog .drow', { hasText: t }).locator('input');
  await field('Largeur').fill('40'); // moitié de la taille
  await field('Hauteur').fill('3');
  await field('Centre').first().fill('25');
  await shot(page, '209-dessin-bloc');
  await page.locator('#dialog').getByRole('button', { name: 'OK' }).click();
  const src = await code(page); expect(src).toContain('Profile.path');
  await expect.poll(() => page.evaluate(() => { const g = window.camlcadView.part.geometry; g.computeBoundingBox(); return [g.boundingBox.min.x, g.boundingBox.max.x].map(Math.round); })).toEqual([5, 45]);
  const v = await volume(page);
  expect(Math.abs(v - 3 * (Math.PI * 400 - 40))).toBeLessThan(15);
});
