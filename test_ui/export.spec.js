// Scénario 4 : export STL par le bouton ; le fichier téléchargé est un STL binaire valide.
import { test, expect } from './fixtures.js';
import { open, triangles } from './lib.js';
import { readFile } from 'node:fs/promises';

test('export STL', async ({ page }) => {
  await open(page, 'support');
  const n = await triangles(page);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'STL' }).click()]);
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
