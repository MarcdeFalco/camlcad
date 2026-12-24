// Texte dans une vraie police : deux lignes gravées, puis une lettre incrustée d'une autre couleur,
// et le tout exporté en 3MF à deux filaments. Police ouverte par l'utilisateur, police manquante.
import { test, expect } from './fixtures.js';
import { open, shot, clickSketch, worldPoint, clickAt, triangles, code, cmd } from './lib.js';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const FONT = fileURLToPath(new URL('../web/site/fonts/FiraCode-Bold.ttf', import.meta.url));
const field = (page, label) => page.locator('#dialog .drow', { hasText: label }).locator('input, select, textarea').first();
const box = (page) => page.evaluate(() => { const p = window.camlcadDialogs?.preview ?? window.camlcadView.scene.children.find((o) => o.material?.opacity === 0.45); if (!p) return null; const b = p.geometry.boundingBox ?? (p.geometry.computeBoundingBox(), p.geometry.boundingBox); return [b.max.x - b.min.x, b.max.y - b.min.y, b.min.z, b.max.z].map((x) => Math.round(x * 10) / 10 + 0); });

async function plate(page) {
  await open(page, 'nouveau');
  await page.getByRole('button', { name: 'Esquisse' }).click();
  await clickAt(page, await worldPoint(page, [30, 30, 0]));
  await page.locator('[data-tool=rect]').click();
  await clickSketch(page, -30, -15); await clickSketch(page, 30, 15);
  await page.locator('#sketch-extrude').click();
  await field(page, 'Distance').fill('4'); await page.getByRole('button', { name: 'OK' }).click();
  await expect.poll(() => triangles(page)).toBe(12);
  await page.getByRole('button', { name: 'Ajuster' }).click();
}

test('texte dans une police, sur deux lignes, et lettre incrustée d’une autre couleur', async ({ page }) => {
  await plate(page);
  await cmd(page, 'Texte'); await clickAt(page, await worldPoint(page, [12, 5, 4]));
  await page.locator('#text-value').fill('let x =\n  42 in'); await page.locator('#text-font').selectOption('FiraCode-Regular.ttf');
  await field(page, 'Hauteur').fill('4'); await field(page, 'Alignement').selectOption('left'); await field(page, 'Opération').selectOption('cut');
  await expect.poll(async () => (await box(page))?.[1]).toBeGreaterThan(9); await shot(page, '433-texte-police');
  await page.getByRole('button', { name: 'OK' }).click();
  await expect.poll(() => triangles(page)).toBeGreaterThan(200);
  expect(await code(page)).toContain('Cad_parts.Font.(profile ~center:true ~align:Left ~size:4. (of_file "FiraCode-Regular.ttf") "let x =\\n  42 in")');

  // Une lettre incrustée : la plaque devient la première pièce d'un assemblage, la lettre la seconde.
  await cmd(page, 'Texte'); await clickAt(page, await worldPoint(page, [-20, 5, 4]));
  await page.locator('#text-value').fill('B'); await page.locator('#text-font').selectOption('FiraCode-Bold.ttf');
  await field(page, 'Hauteur').fill('15'); await field(page, 'Épaisseur').fill('0,9');
  await page.locator('#dialog .xyz input').nth(0).fill('-20'); await page.locator('#dialog .xyz input').nth(1).fill('0');
  await field(page, 'Opération').selectOption('inlay'); await page.locator('.inlay-color').fill('#c81e1e');
  await expect.poll(() => box(page)).toEqual([11.1, 15, -0.9, 0]); await shot(page, '434-incrustation');
  await page.getByRole('button', { name: 'OK' }).click();
  await expect(page.locator('.tree .row', { hasText: 'texte B' })).toBeVisible({ timeout: 20000 });
  await expect(page.locator('#status')).not.toHaveClass(/err/);
  await page.getByRole('button', { name: 'Terminer le composant' }).click(); await page.locator('#home').click(); await page.waitForTimeout(400); await shot(page, '435-incrustation-faite');
  const c = await code(page);
  expect(c).toContain('Part.make ~color:(200, 30, 30) ~ports:[ ("repere", Geom.Frame.world) ] "texte B" Shape.(texte');
  expect(c).toContain('Joint.fixed ~name:"incrustation_texte_b"');
  // À fleur, sans recouvrement : la lettre va de 3,1 à 4.
  const z = await page.evaluate(() => { const s = window.camlcadMech.state, o = s.meshes[1]; o.geometry.computeBoundingBox(); return [o.geometry.boundingBox.min.z, o.geometry.boundingBox.max.z, s.inter.length]; });
  expect(z[0]).toBeCloseTo(3.1, 4); expect(z[1]).toBeCloseTo(4, 4); expect(z[2]).toBe(0);
  await page.locator('#export-3mf').click(); await expect(page.locator('#export-filaments span')).toHaveText(['1', '2']);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Exporter' }).click()]);
  const x = (await readFile(await dl.path())).toString('latin1');
  expect([...x.matchAll(/key="extruder" value="(\d+)"/g)].map((m) => m[1])).toEqual(['1', '1', '2']);

  // Rechargement : la police du site est redemandée toute seule.
  await page.reload(); await expect(page.locator('.tree .row', { hasText: 'texte B' })).toBeVisible({ timeout: 40000 });
  await expect(page.locator('#status')).not.toHaveClass(/err/);
});

test('police ouverte par l’utilisateur, refusée si elle est illisible, redemandée si elle manque', async ({ page }) => {
  await plate(page);
  await cmd(page, 'Texte'); await clickAt(page, await worldPoint(page, [0, 0, 4]));
  const pick = async (file) => { const [ch] = await Promise.all([page.waitForEvent('filechooser'), page.locator('#text-font').selectOption('+')]); await ch.setFiles(file); };
  await pick({ name: 'faux.ttf', mimeType: 'font/ttf', buffer: Buffer.from('pas une police') });
  await expect(page.locator('#notice')).toContainText('ce n’est pas un fichier .ttf'.replace('’', "'"));
  await pick({ name: 'Ma Police.ttf', mimeType: 'font/ttf', buffer: await readFile(FONT) });
  await expect(page.locator('#text-font')).toHaveValue('Ma_Police.ttf');
  await page.locator('#text-value').fill('Été'); await page.getByRole('button', { name: 'OK' }).click();
  await expect.poll(() => triangles(page)).toBeGreaterThan(100);
  expect(await code(page)).toContain('(of_file "Ma_Police.ttf") "Été"');
  // Autre navigateur : la police n'y est pas.
  await page.evaluate(() => new Promise((ok) => { const r = indexedDB.open('camlcad', 1); r.onsuccess = () => { const t = r.result.transaction('fichiers', 'readwrite'); t.objectStore('fichiers').clear(); t.oncomplete = ok; }; }));
  await page.reload(); await expect(page.locator('#import-manquant')).toContainText('Ma_Police.ttf', { timeout: 40000 });
  const [ch] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Choisir le fichier…' }).click()]); await ch.setFiles(FONT);
  await expect.poll(() => triangles(page)).toBeGreaterThan(100); await expect(page.locator('#status')).not.toHaveClass(/err/);
});
