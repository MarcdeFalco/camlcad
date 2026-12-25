// Assemblage dont les listes portent un nom, sont commentées, et dont une pièce vient d'une fonction.
import { test, expect } from './fixtures.js';
import { open, code, cmd, ok } from './lib7.js';
import { put, evaluated, changed } from './code_souris.js';

const row = (page, t) => page.locator('#tree .row').filter({ has: page.getByText(t, { exact: true }) }).first();
const menu = async (page, t, item) => { await row(page, t).click({ button: 'right' }); await page.locator('button', { hasText: item }).last().click(); await evaluated(page); };
const undo = async (page, src) => { await page.locator('.cm-content').click(); await page.keyboard.press('ControlOrMeta+Z'); expect(await code(page)).toBe(src); await evaluated(page); };
const good = (page, n) => expect(page.locator('#status')).toContainText(`${n} pièces`);

const NOMS = `open Cad
open Cad_mech
open Geom

let model =
  let%param l = 60. in
  let faire_socle () = Part.make ~ports:[ ("pivot", Frame.at 10. 20. 5.); ("coin", Frame.at 50. 30. 5.) ] "socle" (Shape.cube (V3.v l 40. 5.)) in
  let fixe = faire_socle () in
  let bras = Part.make "bras" ~ports:[ ("axe", Frame.at 5. 5. 0.) ] (Shape.cube (V3.v 40. 10. 5.)) in
  let vis = Part.make "vis" ~ports:[ ("tete", Frame.at 0. 0. 0.) ] (Shape.cylinder ~r:3. ~h:12. ()) in
  let pieces = [ fixe; bras; vis ] in
  let open Part in
  let liaisons = Joint.[
    revolute ~name:"pivot" ~limits:(0., l) (fixe @: "pivot") (bras @: "axe"); (* le bras *)
    revolute ~name:"vissage" (fixe @: "coin") (vis @: "tete");
  ] in
  Doc.return (Assembly.assemble pieces liaisons ~laws:[ { Assembly.input = "pivot"; output = "vissage"; f = (fun x -> 2. *. x) } ])
`;

test('listes nommées, pièce d’une fonction, loi de transmission', async ({ page }) => {
  await open(page, 'nouveau'); await put(page, NOMS);
  await row(page, 'pivot').dblclick(); await page.locator('#joint-lo').fill('-20'); await ok(page); await evaluated(page); await good(page, 3);
  expect(changed(NOMS, await code(page)).in).toEqual(['revolute ~name:"pivot" ~limits:((-20.), l) (fixe @: "pivot") (bras @: "axe"); (* le bras *)']);
  await undo(page, NOMS);
  await cmd(page, 'Composant'); await page.locator('#comp-name').fill('capot'); await ok(page); await evaluated(page); await good(page, 4);
  expect(await code(page)).toContain('Assembly.assemble (pieces @ [ capot ]) liaisons');
  await undo(page, NOMS);
  await menu(page, 'vis', /^Supprimer/); await good(page, 2); // sa liaison et la loi qui la menait partent avec elle
  const c = await code(page);
  expect(c).toContain('let pieces = [ fixe; bras ] in'); expect(c).toContain('(bras @: "axe"); (* le bras *)\n  ] in'); expect(c).not.toContain('vissage');
});

const NOTES = `open Cad
open Cad_mech
open Geom

let model =
  let a = Part.make "a" ~ports:[ ("p", Frame.at 0. 0. 5.) (* dessus *) ] (Shape.cube (V3.v 20. 20. 5.)) in
  let b = Part.make "b" ~ports:[ ("p", Frame.at 0. 0. 0.) ] (Shape.cube (V3.v 10. 10. 5.)) in
  let c = Part.make "c" ~ports:[ ("p", Frame.at 0. 0. 0.) ] (Shape.cube (V3.v 5. 5. 9.)) in
  Doc.return
    (Assembly.assemble
       [ a (* fixe *); b (* mobile *); c (* témoin *) ]
       [ Joint.revolute ~name:"j" Part.(a @: "p") Part.(b @: "p") (* le pivot *);
         Joint.fixed ~name:"k" Part.(b @: "p") Part.(c @: "p") (* la colle *) ])
`;

test('commentaires dans les listes : chacun reste avec son élément', async ({ page }) => {
  await open(page, 'nouveau'); await put(page, NOTES);
  await menu(page, 'c', /^Supprimer/); await good(page, 2);
  let c = await code(page);
  expect(c).toContain('[ a (* fixe *); b (* mobile *) ]'); expect(c).toContain('Part.(b @: "p") (* le pivot *) ])');
  await undo(page, NOTES);
  await cmd(page, 'Composant'); await page.locator('#comp-name').fill('capot'); await ok(page); await evaluated(page); await good(page, 4);
  c = await code(page);
  expect(c).toContain('c (* témoin *); capot ]');
});
