// Un assemblage écrit à la main se modifie à la souris : liaisons (sans perdre leurs expressions), couleur, copie,
// suppression, pièce rendue par une fonction. Seul ce qui change est récrit.
import { test, expect } from './fixtures.js';
import { open, shot, code, cmd, sel, ok } from './lib7.js';
import { put, evaluated, changed } from './code_souris.js';

const MAIN = `open Cad
open Cad_mech
open Geom

let model : Assembly.t Doc.t =
  let%param course = 90. [@range 20., 170.] in
  let ep = 5. in
  let%feat socle = Shape.cube (V3.v 60. 40. ep) in
  let%feat bras = Shape.cube (V3.v 40. 10. ep) in
  (* des plots tous pareils *)
  let plot nom x = Part.make nom ~ports:[ ("bas", Frame.at 0. 0. 0.) ] (Shape.cylinder ~r:3. ~h:x ()) in
  let fixe = Part.make "socle" ~color:(90, 90, 90) ~ports:[ ("pivot", Frame.at 10. 20. ep); ("coin", Frame.at 50. 30. ep) ] socle
  and mobile = bras |> Part.make ~ports:[ ("axe", Frame.at 5. 5. 0.) ] "bras" in
  let p = plot "plot" 12. in
  let charniere =
    Joint.revolute ~name:"charniere" ~limits:(0., course /. 2.) (* butée *) Part.(fixe @: "pivot") Part.(mobile @: "axe")
  in
  Doc.return
    (Assembly.assemble [ fixe; mobile; p ]
       [ charniere; Joint.fixed ~name:"colle" Part.(fixe @: "coin") Part.(p @: "bas") ])
`;
const row = (page, t) => page.locator('#tree .row', { hasText: t }).first();
const menu = async (page, t, item) => { await row(page, t).click({ button: 'right' }); await page.locator('button', { hasText: item }).last().click(); };
const lines = async (page, before) => changed(before, await code(page));

test('liaison, couleur, copie et suppression sur un assemblage écrit à la main', async ({ page }) => {
  await open(page, 'nouveau'); await put(page, MAIN);
  // La liaison nommée par un let : sa limite en expression se lit, et reste quand on change l'autre.
  await row(page, 'charniere').dblclick();
  await expect(page.locator('#joint-hi')).toHaveValue('45');
  await page.locator('#joint-lo').fill('-10'); await shot(page, 'code-souris-liaison'); await ok(page); await evaluated(page);
  let d = await lines(page, MAIN);
  expect(d.in).toEqual(['Joint.revolute ~name:"charniere" ~limits:((-10.), course /. 2.) (* butée *) Part.(fixe @: "pivot") Part.(mobile @: "axe")']);
  // Couleur d'une pièce rendue par une fonction, copie, puis suppression : le reste ne bouge pas.
  let before = await code(page);
  await menu(page, '⬢plot', /^Couleur/); await page.locator('#dialog input[type=color]').fill('#dc7828'); await ok(page); await evaluated(page);
  d = await lines(page, before); expect(d.in).toEqual(['let p = Part.copy ~color:(220, 120, 40) "plot" (plot "plot" 12.) in']);
  before = await code(page);
  await row(page, '⬢bras').click(); await menu(page, '⬢bras', /^Copier/); await ok(page); await evaluated(page);
  await expect(page.locator('#status')).toContainText('4 pièces');
  expect((await lines(page, before)).out).toEqual(['(Assembly.assemble [ fixe; mobile; p ]']);
  before = await code(page);
  await menu(page, '⬢plot', /^Supprimer/); await evaluated(page);
  await expect(page.locator('#status')).toContainText('3 pièces');
  d = await lines(page, before);
  expect(d.out).toHaveLength(3); expect(await code(page)).toContain('(* des plots tous pareils *)');
  // Forme d'une pièce : elle s'ouvre, une boîte s'y ajoute.
  await row(page, '⬢bras').dblclick(); await expect(page.locator('#compbar')).toBeVisible();
  await cmd(page, 'Boîte'); await sel(page, 'Longueur').fill('6'); await sel(page, 'Hauteur').fill('15'); await ok(page); await evaluated(page);
  await expect(page.locator('#status')).not.toHaveClass(/err/);
  await page.getByRole('button', { name: 'Terminer le composant' }).click(); await evaluated(page);
  expect(await code(page)).toMatch(/and mobile = resultat\d+ \|> Part\.make/);
  await shot(page, 'code-souris-assemblage');
});

test('Assembly.make : une pièce s’ajoute ; pièce d’une fonction : dit où elle est écrite', async ({ page }) => {
  await open(page, 'nouveau');
  const src = MAIN.replace('Assembly.assemble [ fixe; mobile; p ]', 'Assembly.make ~ground:fixe'); await put(page, src);
  await row(page, '⬢plot').dblclick();
  await expect(page.locator('#notice')).toContainText('fonction « plot » (ligne 11)');
  await cmd(page, 'Composant'); await page.locator('#comp-name').fill('capot'); await ok(page); await evaluated(page);
  const c = await code(page);
  expect(c).toContain('(Assembly.assemble ~ground:fixe'); expect(c).toContain('[ fixe; mobile; p; capot ] [ charniere;');
  await cmd(page, 'Boîte'); await sel(page, 'Longueur').fill('6'); await ok(page); await evaluated(page);
  await expect(page.locator('#status')).toContainText('4 pièces');
});
