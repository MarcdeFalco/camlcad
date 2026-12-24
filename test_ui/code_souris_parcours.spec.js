// Parcours d'une personne qui programme en OCaml : souris, code, souris, code… depuis un document
// vide ; et fins de modèle écrites autrement que l'éditeur.
import { test, expect } from './fixtures.js';
import { open, shot, code, cmd, sel, ok, sketchOn, rect, circle, box, dblclickDim, clickSketch } from './lib7.js';
import { put, retouch, evaluated, reopen, formula } from './code_souris.js';

const size = async (page) => (await box(page)).map((v) => Math.round(v * 10) / 10);
const leave = async (page) => { await page.locator('#sketch-finish').click(); await expect(page.locator('#palette')).toBeHidden(); await evaluated(page); };

test('souris, code, souris, code, souris', async ({ page }) => {
  await open(page, 'nouveau');
  await sketchOn(page, 'Plan XY', [-10, -10, 70, 50]);
  await rect(page, [0, 0], [60, 40]); await circle(page, 10, 10, 6);
  await page.keyboard.press('e'); await sel(page, 'Distance').fill('5'); await ok(page); await evaluated(page);
  // Code : un paramètre, un nom parlant, un commentaire, une autre indentation.
  let c = await code(page);
  c = c.replace(/(let model[^\n]*\n)/, '$1  let%param cote = 60. [@range 30., 90.] in\n')
    .replaceAll('esquisse1', 'plaque').replace(/(?<![\w'])p0(?![\w'])/g, 'coin')
    .replace('let open Sketch.Syntax in\n', 'let open Sketch.Syntax in\n    (* contour de la plaque *)\n');
  await put(page, c);
  // Souris : l'esquisse retouchée s'ouvre, une cote suit le paramètre, un trou s'ajoute.
  await reopen(page, 'plaque'); await circle(page, 50, 30, 6);
  await page.locator('[data-tool=dim]').click();
  await clickSketch(page, 30, 0); await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.type('cote + 5'); await page.keyboard.press('Enter');
  await expect(formula(page, 'cote')).toHaveCount(1);
  await leave(page);
  await expect.poll(async () => { const b = await size(page); return b[3] - b[0]; }).toBe(65);
  c = await code(page);
  for (const l of ['(* contour de la plaque *)', 'let%sketch plaque', 'coin']) expect(c).toContain(l);
  // Code : une fonction et un List.map, le résultat par « |> Doc.return ».
  await retouch(page, 'let model', 'let plot ~r ~h (x, y) = Shape.(cylinder ~r ~h () |> translate (Geom.V3.v x y 5.))\n\nlet model');
  c = await code(page);
  await put(page, c.replace(/Doc\.return ([\w']+)/, 'Shape.($1 + union (List.map (plot ~r:4. ~h:10.) [ 30., 20.; 45., 12. ])) |> Doc.return'));
  await expect.poll(async () => (await size(page))[5]).toBe(15);
  // Souris : une boîte s'ajoute à la suite, puis l'esquisse se rouvre encore.
  await cmd(page, 'Boîte'); await sel(page, 'Longueur').fill('10'); await sel(page, 'Hauteur').fill('20'); await ok(page); await evaluated(page);
  c = await code(page); expect(c).toContain('List.map (plot ~r:4. ~h:10.)');
  await expect.poll(async () => (await size(page))[5]).toBe(20);
  await reopen(page, 'plaque'); await dblclickDim(formula(page, 'cote')); await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.type('70'); await page.keyboard.press('Enter');
  await leave(page);
  await expect.poll(async () => { const b = await size(page); return b[3] - b[0]; }).toBe(70);
  expect(await code(page)).toContain('(* contour de la plaque *)');
  await shot(page, 'code-souris-parcours');
});

test('fins de modèle et esquisse supprimée', async ({ page }) => {
  await open(page, 'nouveau');
  const model = (end) => `open Cad\nopen Geom\n\nlet model : Shape.t Doc.t =\n  let%feat plaque = Shape.cube (V3.v 60. 40. 5.) in\n${end}\n`;
  for (const [end, kept] of [['  Shape.(plaque - cylinder ~r:3. ~h:20. ()) |> Doc.return', 'plaque - cylinder ~r:3. ~h:20. ()'],
    ['  Doc.return\n    Shape.(plaque\n           - cylinder ~r:3. ~h:20. ()) (* fini *)', '(* fini *)'],
    ['  Doc.feature ~name:"fin" Shape.(plaque - cylinder ~r:3. ~h:20. ())', 'Doc.feature ~name:"fin"']]) {
    await put(page, model(end));
    await cmd(page, 'Boîte'); await sel(page, 'Longueur').fill('10'); await sel(page, 'Hauteur').fill('20'); await ok(page); await evaluated(page);
    await expect.poll(async () => (await size(page))[5], end).toBe(20);
    expect(await code(page)).toContain(kept);
  }
  await put(page, model('  let%sketch rond =\n    let open Sketch.Syntax in\n    let* o = Sketch.point 0. 0. in\n    let+ c = Sketch.circle o 4. in Sketch.disk c in\n  Doc.return plaque'));
  await page.locator('#tree .row', { hasText: 'rond' }).first().click({ button: 'right' }); await page.locator('button', { hasText: /^Supprimer/ }).first().click();
  await expect.poll(() => code(page)).toBe(model('  Doc.return plaque'));
});
