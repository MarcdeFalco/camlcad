// Scénario 4 : export STL par le bouton ; le fichier téléchargé est un STL binaire valide.
import { test, expect } from './fixtures.js';
import { open, triangles, shot } from './lib.js';
import { stlOf } from './geometry.js';
import { readFile } from 'node:fs/promises';

test('export STL', async ({ page }) => {
  await open(page, 'support');
  const n = await triangles(page);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#export-stl').click()]);
  expect(dl.suggestedFilename()).toBe('support.stl');
  const buf = await readFile(await dl.path());
  const count = buf.readUInt32LE(80);
  expect(count).toBe(n);
  expect(buf.length).toBe(84 + 50 * count);
  // Toutes les coordonnées finies, boîte englobante plausible (équerre 60 × 25 × 30 mm).
  let max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < count; i++) for (let k = 0; k < 3; k++) for (let c = 0; c < 3; c++) {
    const x = buf.readFloatLE(84 + 50 * i + 12 + 12 * k + 4 * c);
    expect(Number.isFinite(x)).toBe(true);
    max[c] = Math.max(max[c], x);
  }
  expect(max.map(Math.round)).toEqual([60, 25, 30]);
});

// Une boîte à vis creuse (vide fermé) et son bouchon posé à côté : deux corps séparés.
test('pièce en deux corps : un STL par corps, 3MF en place ou à plat', async ({ page }) => {
  await open(page, 'nouveau');
  await page.locator('.cm-content').click(); await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.insertText(`open Cad
let model : Shape.t Doc.t =
  let at x y z s = Shape.translate (Geom.V3.v x y z) s in
  let%feat boite = Shape.(cube (Geom.V3.v 20. 20. 20.) - (cube (Geom.V3.v 16. 16. 16.) |> at 2. 2. 2.)) in
  let%feat bouchon = Shape.cylinder ~r:5. ~h:8. () |> at 40. 10. 0. in
  Doc.return Shape.(bouchon + boite)
`);
  await expect(page.locator('#timeline .feat')).toHaveCount(2);
  await expect(page.locator('#status')).not.toHaveClass(/err/);
  const got = []; page.on('download', (d) => got.push(d));
  await page.locator('#export-stl').click();
  await expect(page.locator('#export-bodies li')).toHaveCount(2);
  await expect(page.locator('#export-bodies li').first()).toContainText('20 × 20 × 20 mm, 3.9 cm³'); // vide compté
  await page.locator('#export-bodies li').nth(1).hover(); await shot(page, '430-export-corps');
  await page.getByRole('button', { name: 'Exporter' }).click();
  await expect.poll(() => got.length).toBe(2);
  expect(got.map((d) => d.suggestedFilename())).toEqual(['sans titre-corps1.stl', 'sans titre-corps2.stl']);
  const [a, b] = await Promise.all(got.map(async (d) => stlOf(await readFile(await d.path()))));
  expect([a.closed, b.closed]).toEqual([true, true]);
  expect(a.volume).toBeCloseTo(8000 - 4096, 1); expect(a.max[0]).toBeCloseTo(20, 3);
  expect(b.min[0]).toBeCloseTo(35, 2); expect(b.max[2]).toBeCloseTo(8, 3);
  // Un seul fichier : les deux corps, comme avant.
  await page.locator('#export-stl').click(); await page.locator('#export-files').selectOption('one');
  await page.getByRole('button', { name: 'Exporter' }).click(); await expect.poll(() => got.length).toBe(3);
  expect(got[2].suggestedFilename()).toBe('sans titre.stl');
  expect(stlOf(await readFile(await got[2].path())).volume).toBeCloseTo(a.volume + b.volume, 1);
  // 3MF : les corps à leur place dans un seul objet (un trancheur repose chaque objet sur le plateau)…
  const threemf = async (n) => { await page.getByRole('button', { name: 'Exporter' }).click(); await expect.poll(() => got.length).toBe(n); return (await readFile(await got[n - 1].path())).toString('latin1'); };
  await page.locator('#export-3mf').click(); await expect(page.locator('#dialog')).toContainText('EXPORT 3MF');
  const place = await threemf(4);
  expect(place.match(/<item /g)).toHaveLength(1); expect(place.match(/<volume /g)).toHaveLength(2);
  // … ou un objet par corps, côte à côte.
  await page.locator('#export-3mf').click(); await page.locator('#export-layout').selectOption('flat');
  const flat = await threemf(5);
  expect(flat.match(/<object [^>]*type="model"/g)).toHaveLength(2); expect(flat.match(/<item /g)).toHaveLength(2);
});

// PrusaSlicer cherche un octet > 127 dans les 128 premiers après le nombre de triangles : sans
// normales, une pièce aux cotes rondes passait pour un STL texte et ne s'ouvrait pas.
test('STL d’une pièce aux cotes rondes : normales écrites, reconnu binaire', async ({ page }) => {
  await open(page, 'nouveau');
  await page.locator('.cm-content').click(); await page.keyboard.press('ControlOrMeta+A');
  await page.evaluate(() => { const d = new DataTransfer(); d.setData('text/plain', 'open Cad\nlet model : Shape.t Doc.t =\n  let%feat bloc = Shape.cube (Geom.V3.v 32. 8. 2.) in\n  Doc.return bloc\n'); document.querySelector('.cm-content').dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); });
  await expect.poll(() => triangles(page)).toBe(12);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'STL' }).click()]);
  const buf = await readFile(await dl.path());
  if (process.env.CAMLCAD_KEEP) await dl.saveAs(process.env.CAMLCAD_KEEP);
  expect(buf.subarray(84, 212).some((b) => b > 127)).toBe(true);
  for (let i = 0; i < 12; i++) expect(Math.hypot(...[0, 1, 2].map((k) => buf.readFloatLE(84 + 50 * i + 4 * k)))).toBeCloseTo(1, 6);
});
