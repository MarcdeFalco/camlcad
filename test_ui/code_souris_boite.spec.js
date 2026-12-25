// Second parcours d'un programmeur OCaml (décembre 2026) : une boîte paramétrique à couvercle articulé, écrite
// avec des fonctions et une boucle de perçages, toutes les pièces déclarées à la fin du code.
// Gênes corrigées : le couvercle ouvert n'avait « aucune étape » (frise vide, congé écrit en nombres figés) ;
// une étape écrite dans une fonction était citée hors de sa portée ; « ep +. 1. » et « pas » refusés dans une cote.
import { test, expect } from './fixtures.js';
import { open, shot, cmd, code, humanClick, sel, ok, worldPoint, settle, where } from './lib7.js';
import { put, retouch, evaluated, changed } from './code_souris.js';

const BOITE = `open Cad
open Cad_mech
open Geom

(* Boîte de rangement à couvercle articulé *)
let r_noeud = 3.5
let jeu = 0.3

let model : Assembly.t Doc.t =
  let%param longueur = 80. [@range 40., 160.] [@unit "mm"] in
  let%param largeur = 50. [@range 30., 120.] [@unit "mm"] in
  let%param hauteur = 30. [@range 15., 80.] [@unit "mm"] in
  let%param ep = 2. [@range 1.2, 5.] [@unit "mm"] in
  let%param trous = 5 [@range 1, 9] in
  let bloc l w h = Shape.cube (V3.v l w h) in
  let evide ~ep l w h =
    Shape.(bloc l w h - translate (V3.v ep ep ep) (bloc (l -. (2. *. ep)) (w -. (2. *. ep)) h))
  in
  let pas = longueur /. float (trous + 1) in
  let trou i =
    Shape.cylinder ~r:3. ~h:(4. *. ep) ()
    |> Shape.rotate ~axis:V3.ex ~deg:90.
    |> Shape.translate (V3.v (pas *. float (i + 1)) (2. *. ep) (hauteur /. 2.))
  in
  (* noeuds alternés, axe le long de x, derrière la boîte *)
  let lx = longueur /. 5. in
  let y_axe = largeur +. r_noeud +. jeu in
  let tube ?(marge = 0.) r i =
    Shape.cylinder ~r ~h:(lx -. jeu +. marge) ()
    |> Shape.rotate ~axis:V3.ey ~deg:90.
    |> Shape.translate (V3.v ((lx *. float i) +. (jeu /. 2.) -. (marge /. 2.)) y_axe hauteur)
  in
  let noeuds p = List.init 5 Fun.id |> List.filter (fun i -> i mod 2 = p) |> List.map (tube r_noeud) |> Shape.union in
  let%feat coque = evide ~ep longueur largeur hauteur in
  let%feat bac =
    Shape.(List.fold_left (fun s i -> s - trou i) coque (List.init trous Fun.id) + noeuds 0)
  in
  let%feat plaque = Shape.(bloc longueur largeur ep |> translate (V3.v 0. 0. hauteur)) in
  let%feat dessus = Shape.(plaque + noeuds 1) in
  let axe_z = Frame.make ~origin:(V3.v 0. y_axe hauteur) ~x:V3.ey ~z:V3.ex in
  let fond = Part.make "bac" ~ports:[ ("charniere", axe_z) ] bac in
  let couvercle = Part.make "couvercle" ~color:(220, 120, 40) ~ports:[ ("charniere", axe_z) ] dessus in
  Doc.return
    (Assembly.assemble [ fond; couvercle ]
       [ Joint.revolute ~name:"ouverture" ~limits:(-110., 0.) Part.(fond @: "charniere") Part.(couvercle @: "charniere") ])
`;
const closed = (page) => expect(page.locator('#dialog')).toBeHidden();
const feats = (page) => page.locator('#timeline .feat').allInnerTexts().then((l) => l.map((x) => x.split('\n')[1]));
const ouvre = async (page) => { await page.locator('#tree .row', { hasText: 'couvercle' }).first().dblclick(); await expect.poll(() => feats(page)).toEqual(['plaque', 'dessus']); };
const conge = async (page, r) => { await cmd(page, 'Congé'); await settle(page); await humanClick(page, await worldPoint(page, [0, 0, 31])); await sel(page, 'Rayon').fill(r); await ok(page); await closed(page); await evaluated(page); };
const fine = (page) => expect(page.locator('#status')).toContainText('2 pièces');

test('pièces déclarées à la fin : le couvercle ouvert a ses étapes, congé et cylindre suivent les paramètres', async ({ page }) => {
  await open(page, 'nouveau'); await put(page, BOITE); await fine(page);
  await ouvre(page); const before = await code(page);
  await conge(page, 'ep *. 2.');
  await cmd(page, 'Cylindre'); await sel(page, 'Rayon').fill('pas /. 2.'); await sel(page, 'Hauteur').fill('ep + 1');
  const xyz = page.locator('#dialog .drow', { hasText: 'Position' }).locator('input'); await xyz.nth(0).fill('longueur/2'); await xyz.nth(1).fill('y_ax'); await xyz.nth(2).fill('hauteur +. ep');
  await ok(page); await expect(page.locator('#notice')).toContainText('Cote illisible : « y_ax »'); // rien d'écrit
  await xyz.nth(1).fill('largeur'); await ok(page); await closed(page); await evaluated(page); await fine(page);
  const d = changed(before, await code(page)), text = d.in.join('\n');
  expect(d.out).toHaveLength(1); // la seule ligne reprise : la pièce, qui prend le nouveau solide
  for (const l of ['let rayon = (ep *. 2.) in', 'Edge.between plaque "avant" "gauche"', 'cylinder ~r:(pas /. 2.) ~h:(ep +. 1.) ()', 'Geom.V3.v (longueur /. 2.) largeur (hauteur +. ep)']) expect(text).toContain(l);
  // Autre hauteur, dans le code : le congé reste sur l'arête, il ne creuse plus à l'ancienne place.
  await retouch(page, 'hauteur = 30.', 'hauteur = 40.'); await fine(page);
  await page.mouse.move(5, 5); await shot(page, 'code-souris-boite'); expect(await feats(page)).toEqual(['plaque', 'dessus', 'conge1', 'cylindre2']);
  expect((await where(page, 'couvercle'))[2]).toBe(0);
});

test('étape écrite dans une fonction : le congé cite ce que la fonction rend, le code compile', async ({ page }) => {
  const f = BOITE.replace(/ {2}let%feat plaque =(.*)\n {2}let%feat dessus =(.*)\n/, `  let faire_couvercle e =
    let%feat plaque =$1
    let%feat dessus =$2
    Doc.return dessus
  in
  let open Doc.Syntax in
  let* haut = faire_couvercle ep in
`).replace('~ports:[ ("charniere", axe_z) ] dessus', '~ports:[ ("charniere", axe_z) ] haut');
  await open(page, 'nouveau'); await put(page, f); await fine(page);
  await ouvre(page); await conge(page, '3'); await fine(page);
  const c = await code(page); expect(c).toContain('Edge.between haut "g/avant" "g/gauche"'); expect(c).toContain('Shape.(haut - conge1)');
  // Une étape qui ne se lit pas à la fin du modèle : dit où elle est, n'écrit rien.
  await page.locator('#timeline .feat', { hasText: 'plaque' }).click(); await cmd(page, 'Réseau');
  await expect(page.locator('#notice')).toContainText('« plaque » est écrite dans une fonction (ligne'); expect(await code(page)).toBe(c);
});
