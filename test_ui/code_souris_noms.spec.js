// Noms choisis par la personne et repris par un module que l'éditeur ouvre : « let%feat cube = … »
// sous « Shape.( … ) », « let%param distance = … » sous « Sketch.[ … ] ». Le code écrit doit compiler.
import { readFile } from 'node:fs/promises';
import { test, expect } from './fixtures.js';
import { open, code, cmd, sel, ok, box, dblclickDim } from './lib7.js';
import { put, evaluated, reopen, dims } from './code_souris.js';
import { SHAPE } from '../web/site/open_names.js';

const good = async (page) => { await evaluated(page); await expect(page.locator('#status')).not.toHaveClass(/err/); };
const size = async (page) => (await box(page)).slice(3).map((v) => Math.round(v * 10) / 10);
const block = async (page, l, h) => { await cmd(page, 'Boîte'); await sel(page, 'Longueur').fill(l); await sel(page, 'Hauteur').fill(h); await ok(page); await good(page); };

test('les noms de Shape sont tous connus', async () => {
  const mli = await readFile(new URL('../src/core/shape.mli', import.meta.url), 'utf8');
  expect([...mli.matchAll(/^val ([a-z_]\w*)/gm)].map((m) => m[1]).filter((n) => !SHAPE.includes(n))).toEqual([]);
});

test('étape « cube », paramètre « scale » : les commandes suivantes compilent', async ({ page }) => {
  await open(page, 'nouveau');
  await put(page, `open Cad
let model =
  let%param scale = 20. in
  let%feat cube = Shape.cube (Geom.V3.v scale 20. 10.) in
  Doc.return cube
`);
  await block(page, '6', '15');
  expect(await code(page)).toContain('  let cube_ = cube in\n');
  await block(page, 'scale / 2', '25');
  await cmd(page, 'Échelle'); await ok(page); await good(page);
  expect((await size(page))[2]).toBeGreaterThan(25);
  // Renommer une étape ainsi casserait ce qui la cite : refusé.
  await page.locator('#timeline .feat').nth(1).dblclick();
  const name = page.locator('#dialog input.noenter').first(); await name.fill('union'); await name.press('Tab');
  await expect(page.locator('#notice')).toContainText('fonction de Shape');
});

test('modèle sur une ligne : deux commandes de suite', async ({ page }) => {
  await open(page, 'nouveau');
  await put(page, 'open Cad\nlet model = let%feat cube = Shape.cube (Geom.V3.v 20. 20. 10.) in Doc.return cube\n');
  await block(page, '6', '15'); await block(page, '4', '25');
  expect(await size(page)).toEqual([20, 20, 25]);
});

test('cote d’esquisse : paramètre « distance », et « a » qui est aussi un point', async ({ page }) => {
  await open(page, 'nouveau');
  const src = `open Cad
let model =
  let%param distance = 30. in
  let%param a = 12. in
  let%sketch plaque =
    let open Sketch.Syntax in
    let* a = Sketch.point ~fixed:true 0. 0. and* b = Sketch.point 40. 0. and* c = Sketch.point 40. 20. and* d = Sketch.point 0. 20. in
    let* ab = Sketch.line a b and* bc = Sketch.line b c and* cd = Sketch.line c d and* da = Sketch.line d a in
    let+ () = Sketch.constrain [ Sketch.horizontal ab; Sketch.vertical bc; Sketch.horizontal cd; Sketch.vertical da; Sketch.length ab 40.; Sketch.length bc 20. ] in
    Sketch.loop [ a; b; c; d ]
  in
  let%feat s = Shape.extrude ~h:(a /. 4.) plaque in
  Doc.return s
`;
  await put(page, src);
  const type = async (t) => { await dblclickDim(dims(page, /^40$/)); await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.type(t); await page.keyboard.press('Enter'); };
  await reopen(page, 'plaque');
  await type('a * 2'); // « a » est le point ici : refus motivé, l'esquisse reste comme elle était
  await expect(page.locator('#sketch-status')).toContainText('« a »');
  await expect(dims(page, /^40$/)).toHaveCount(1);
  await page.keyboard.press('Escape');
  await type('distance');
  await expect(dims(page, /^ƒ 30$/)).toHaveCount(1);
  await page.locator('#sketch-finish').click(); await expect(page.locator('#palette')).toBeHidden(); await good(page);
  expect(await code(page)).toContain('Sketch.length ab distance;');
  await expect.poll(() => size(page)).toEqual([30, 20, 3]);
  await page.locator('.cm-content').click(); await page.keyboard.press('ControlOrMeta+Z');
  expect(await code(page)).toBe(src);
});
