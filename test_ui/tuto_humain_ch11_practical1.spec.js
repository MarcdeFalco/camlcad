// Black Book, ch. 11, Practical 1 (fig. 153 à 166) : mise en plan de la bague à ergot, au clic
// humain. Fichier du kit refait (kit/ch11_bague.ml) ; vue de dessus à 1:1 avec arêtes cachées,
// vue projetée à droite, repères de centre (cercle primitif Ø35), cotes Ø64, Ø35, 2× Ø6, 2× Ø10,
// 14 et 10, vue isométrique ; en plus du livre : coupe A-A, cartouche, SVG et PDF, et les cotes
// qui suivent le paramètre « diametre ». Écart : tolérances, repères et cadres de tolérance.
import { test, expect } from './fixtures.js';
import { open, shot, humanSheet, sheetPoint } from './lib.js';
import { readFile } from 'node:fs/promises';

const KIT = new URL('./kit/', import.meta.url).pathname;
const dims = (page) => page.locator('.dws-main .dim text').allTextContents();
const tool = (page, name) => page.locator('.dws-tool', { hasText: name }).click();
// Les vues posées au clic sont décalées de la main : on vise ce qu'on voit, relativement à elles.
const anchors = (page) => page.evaluate(() => window.camlcadDrawing.sheet.views.map((v) => [v.x, v.y]));

test('ch. 11 Practical 1 : bague à ergot', async ({ page }) => {
  await open(page, 'nouveau');
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Ouvrir…' }).click()]);
  await chooser.setFiles(KIT + 'ch11_bague.ml');
  await expect(page.locator('#docname')).toHaveValue('ch11_bague');
  await expect(page.locator('#status')).toContainText('triangles', { timeout: 60_000 });
  // Nouvelle mise en plan : l'outil « Vue de base » est prêt (fig. 156).
  await page.locator('#drawing').click();
  await expect(page.locator('#drawing-ws')).toBeVisible();
  await expect(page.locator('.dws-tool.on')).toHaveText(/Vue de base/);
  await page.locator('#dws-orient').selectOption({ label: 'Dessus' });
  await page.locator('#dws-style').selectOption({ label: 'Arêtes visibles et cachées' });
  await page.locator('#dws-scale').selectOption({ label: '1:1' });
  // Le centre de la pièce (x 0, y 2) se pose en (70, 70) mm de feuille (fig. 157).
  await humanSheet(page, 70, 70);
  await expect(page.locator('.dws-main .view')).toHaveCount(1);
  // Vue projetée à droite (fig. 158) : la vue de gauche, alignée, traits cachés des trous.
  await tool(page, 'Vue projetée');
  await humanSheet(page, 70, 70);
  await humanSheet(page, 140, 72);
  await page.keyboard.press('Escape');
  const side = page.locator('.dws-main .view').nth(1);
  await expect(side).toHaveAttribute('data-orient', 'projetee');
  await expect(side.locator('.hidden')).toHaveCount(1);
  // Repères de centre (fig. 159) : croix et cercle primitif du réseau de trous.
  await tool(page, 'Repères de centre');
  await humanSheet(page, 70, 80);
  await expect(page.locator('.dws-main .marks .pitch')).toHaveCount(1);
  // Cotes (fig. 160) : cercle puis position du texte ; deux arêtes puis position.
  await tool(page, 'Cote');
  const [[bx, by], [sx]] = await anchors(page), at = (x, y) => humanSheet(page, x < 120 ? x - 70 + bx : x - 140 + sx, y - 70 + by);
  for (const pts of [[[92.6, 94.6], [55, 110]], [[82.4, 59.6], [40, 50]], [[73, 54.5], [95, 45]], [[92.5, 72], [110, 95]], [[63, 38], [77, 38], [70, 28]], [[135, 80], [145, 80], [140, 28]]])
    for (const [x, y] of pts) await at(x, y);
  await expect.poll(() => dims(page)).toEqual(['Ø64', 'Ø35', '2× Ø6', '2× Ø10', '14', '10']);
  await shot(page, 'c11p1-160');
  // Vue isométrique (fig. 166) : une seconde vue de base, arêtes visibles.
  await tool(page, 'Vue de base');
  await page.locator('#dws-orient').selectOption({ label: 'Isométrique' });
  await humanSheet(page, 215, 75);
  await expect(page.locator('.dws-main .view[data-orient=iso]')).toHaveCount(1);
  // Coupe A-A par le centre (au-delà du livre) : trait horizontal sur la vue de dessus, coupe dessous.
  await tool(page, 'Coupe');
  await humanSheet(page, 48, 72);
  await humanSheet(page, 70, 140);
  await expect(page.locator('.dws-main .view[data-orient=coupe] .hatch')).toHaveCount(1);
  await expect(page.locator('.dws-main')).toContainText('COUPE A-A');
  // Cartouche.
  await page.locator('#dws-author').fill('Atelier');
  await expect(page.locator('.dws-main .tb-auteur')).toHaveText('Atelier');
  await shot(page, 'c11p1-166');
  // Exports à l'échelle : SVG en mm, PDF vectoriel A4.
  const [svgDl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'SVG', exact: true }).click()]);
  expect(svgDl.suggestedFilename()).toBe('ch11_bague-plan.svg');
  const svg = await readFile(await svgDl.path(), 'utf8');
  expect(svg).toContain('width="297mm" height="210mm" viewBox="0 0 297 210"');
  for (const t of ['>Ø64<', '>2× Ø6<', '>14<', 'COUPE A-A', '>Atelier<']) expect(svg).toContain(t);
  const [pdfDl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'PDF', exact: true }).click()]);
  expect(pdfDl.suggestedFilename()).toBe('ch11_bague-plan.pdf');
  const pdf = await readFile(await pdfDl.path(), 'latin1');
  expect(pdf.startsWith('%PDF-1.4')).toBe(true);
  expect(pdf).toContain('/MediaBox [0 0 841.89 595.276]'); // A4 paysage en points
  expect(pdf).toContain('(\\33064) Tj'); // « Ø64 » en WinAnsi
  // Le diamètre passe à 70 : les cotes suivent à la réouverture.
  await page.getByRole('button', { name: 'Fermer la mise en plan' }).click();
  await page.getByRole('button', { name: 'Paramètres' }).click();
  await page.locator('#dialog .prow', { hasText: 'diametre' }).locator('input[type=number]').fill('70');
  await page.getByRole('button', { name: 'OK' }).click();
  await expect(page.locator('#status')).toContainText('triangles');
  await expect.poll(() => page.evaluate(() => { const g = window.camlcadView.part.geometry; g.computeBoundingBox(); return Math.round(g.boundingBox.max.x); })).toBe(35);
  await page.locator('#drawing').click();
  await expect.poll(() => dims(page)).toEqual(['Ø70', 'Ø35', '2× Ø6', '2× Ø10', '14', '10']);
  await shot(page, 'c11p1-70');
  // Une vue se déplace en glissant ; sa vue projetée la suit (alignement).
  await tool(page, 'Sélection');
  const [x0, y0] = await sheetPoint(page, 92, 82), [x1, y1] = await sheetPoint(page, 92, 92);
  await page.mouse.move(x0, y0); await page.mouse.down(); await page.mouse.move(x1, y1, { steps: 5 }); await page.mouse.up();
  const ys = await page.evaluate(() => [...document.querySelectorAll('.dws-main .view .vbox')].slice(0, 2).map((r) => Math.round(+r.getAttribute('y') + +r.getAttribute('height') / 2)));
  expect(ys[0]).toBe(ys[1]);
});
