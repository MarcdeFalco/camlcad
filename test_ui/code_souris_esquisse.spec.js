// Une esquisse écrite ou retouchée à la main se modifie à la souris, sans perdre ce que la
// personne a écrit : noms, expressions, commentaires, mise en forme.
import { test, expect } from './fixtures.js';
import { open, shot, code, circle, box, dblclickDim, sketchPoint, clickAt } from './lib7.js';
import { put, evaluated, reopen, dims, formula, changed } from './code_souris.js';

const PATTE = `open Cad

(* Patte, écrite à la main. *)
let model : Shape.t Doc.t =
  let%param longueur = 60. [@range 20., 120.] in
  let marge = 8. in
  let%sketch patte =
    let open Sketch.Syntax in
    (* les quatre coins *)
    let* bas_g = Sketch.point ~fixed:true 0. 0.
    and* bas_d = Sketch.point longueur 0. in
    let* haut_d = Sketch.point longueur 30. and* haut_g = Sketch.point 0. 30. in
    let* bas = Sketch.line bas_g bas_d and* droite = Sketch.line bas_d haut_d
    and* haut = Sketch.line haut_d haut_g and* gauche = Sketch.line haut_g bas_g in
    let* trou = Sketch.point marge marge in
    let* percage = Sketch.circle trou 3. in
    let+ () =
      Sketch.constrain Sketch.[
        horizontal bas; horizontal haut; vertical droite; vertical gauche;
        length bas longueur;  (* suit le paramètre *)
        length gauche 30.;
        hdistance bas_g trou marge; vdistance bas_g trou marge;
        radius percage 3. ]
    in
    Sketch.(loop [ bas_g; bas_d; haut_d; haut_g ] - disk percage)
  in
  let%feat corps = Shape.extrude ~h:5. patte in
  corps |> Doc.return
`;
const size = async (page) => (await box(page)).map((v) => Math.round(v * 10) / 10);
const leave = async (page) => { await page.locator('#sketch-finish').click(); await expect(page.locator('#palette')).toBeHidden(); await evaluated(page); };

test('esquisse écrite à la main : cote et trou à la souris', async ({ page }) => {
  await open(page, 'nouveau'); await put(page, PATTE);
  await reopen(page, 'patte');
  await expect(formula(page, 'longueur')).toHaveCount(1); // la cote dit l'expression du code
  await shot(page, 'code-souris-rouverte');
  await dblclickDim(dims(page, /^30$/)); await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.type('36'); await page.keyboard.press('Enter');
  await expect(dims(page, /^36$/)).toHaveCount(1);
  await circle(page, 40, 18, 10);
  await shot(page, 'code-souris-retouchee');
  await leave(page);
  await expect.poll(() => size(page)).toEqual([0, 0, 0, 60, 36, 5]);
  const c = await code(page), d = changed(PATTE, c);
  // Partis : la cote changée, et les lignes auxquelles une suite s'accroche.
  for (const l of ['(* les quatre coins *)', 'and* bas_d = Sketch.point longueur 0. in', 'length bas longueur;  (* suit le paramètre *)', 'hdistance bas_g trou marge; vdistance bas_g trou marge;', 'let marge = 8. in']) expect(c).toContain(l);
  expect(c).toContain('length gauche 36.;');
  expect(c).toMatch(/- disk percage - disk c\d+\)/);
  expect(d.out.length, d.out.join('\n')).toBeLessThanOrEqual(5);
  // Une seule étape d'annulation : tout revient au caractère près.
  await page.locator('.cm-content').click(); await page.keyboard.press('ControlOrMeta+Z');
  expect(await code(page)).toBe(PATTE);
});

const RANGEE = `open Cad
let model : Shape.t Doc.t =
  let n = 3 in
  let%sketch plaque =
    let open Sketch.Syntax in
    let* a = Sketch.point ~fixed:true 0. 0. and* b = Sketch.point 60. 0. and* c = Sketch.point 60. 20. and* d = Sketch.point 0. 20. in
    let rec trous i =
      if i = n then Sketch.return []
      else
        let* o = Sketch.point ~fixed:true (10. +. (20. *. float i)) 10. in
        let* t = Sketch.circle o 3. in
        let* suite = trous (i + 1) in
        Sketch.return (t :: suite)
    in
    let* trous = trous 0 in
    Sketch.return (List.fold_left (fun r t -> Sketch.(r - disk t)) (Sketch.loop [ a; b; c; d ]) trous)
  in
  let%feat corps = Shape.extrude ~h:5. plaque in
  Doc.return corps
`;

test('trous fabriqués par une fonction : refus motivé, le reste se modifie', async ({ page }) => {
  await open(page, 'nouveau'); await put(page, RANGEE);
  await reopen(page, 'plaque');
  expect(await page.evaluate(() => window.camlcadSketch.circles.length)).toBe(3);
  await page.keyboard.press('Escape');
  await clickAt(page, await sketchPoint(page, 33, 10)); await page.keyboard.press('Delete');
  await expect(page.locator('#sketch-status')).toContainText('trous 0'); // l'extrait du code qui l'a fait
  expect(await page.evaluate(() => window.camlcadSketch.circles.length)).toBe(3);
  await shot(page, 'code-souris-refus');
  await circle(page, 20, 10, 4);
  await leave(page);
  const c = await code(page);
  for (const l of RANGEE.split('\n').filter((l) => /trous|let n/.test(l) && !/fold_left/.test(l))) expect(c).toContain(l);
  await expect.poll(() => page.evaluate(() => window.camlcadSketch.active)).toBe(false);
  await expect(page.locator('#status')).not.toHaveClass(/err/);
  await reopen(page, 'plaque');
  expect(await page.evaluate(() => window.camlcadSketch.circles.length)).toBe(4);
});
