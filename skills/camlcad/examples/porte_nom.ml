(* Porte-nom en deux couleurs : le texte est incrusté dans la face du dessus, à fleur, dans une vraie
   police. S'imprime à plat, sans support ; un changement de filament sur les dernières couches.
   Export : 3MF, un filament par couleur. *)
open Cad
open Geom
open Cad_parts
open Cad_mech

let texte = "Camille\nAtelier 3"

let model : Assembly.t Doc.t =
  let%param capitales = 9. [@range 5., 25.] [@unit "mm"] in
  let%param marge = 5. [@range 3., 15.] [@unit "mm"] in
  let%param epaisseur = 3. [@range 2., 6.] [@unit "mm"] in
  let%param encre = 0.6 [@range 0.4, 1.] [@unit "mm"] in
  let%param chanfrein = 0.6 [@range 0.3, 1.] [@unit "mm"] in
  let%param trou = 4. [@range 3., 6.] [@unit "mm"] in
  let police = Font.of_file "FiraCode-Bold.ttf" in
  (* La plaque suit le texte ; l'anneau est à gauche. *)
  let l = Font.width ~size:capitales police texte +. (2. *. marge) in
  let h = Font.height ~size:capitales police texte +. (2. *. marge) in
  let oreille = trou +. 4. in
  let%feat fond =
    let r = 3. in
    let coins = Profile.(rect ~center:true ~w:(l +. oreille -. (2. *. r)) ~h:(h -. (2. *. r)) () |> offset r) in
    Shape.(extrude ~h:epaisseur coins |> translate (V3.v (-.oreille /. 2.) 0. 0.))
  in
  let%feat adouci = Shape.(fond - Edges.chamfer ~d:chanfrein (Face.on fond "haut") (Face.outline fond "haut" "r0")) in
  let%feat perce =
    let x = (-.l /. 2.) -. (oreille /. 2.) +. 1. in
    Shape.(adouci - (cylinder ~r:(trou /. 2.) ~h:(epaisseur +. 2.) () |> translate (V3.v x 0. (-1.))))
  in
  (* Le solide à incruster affleure la face : il monte exactement à [epaisseur]. *)
  let%feat lettres =
    let lignes = Font.profile ~center:true ~align:Font.Center ~size:capitales police texte in
    Shape.(extrude ~h:encre lignes |> translate (V3.v 0. 0. (epaisseur -. encre)))
  in
  let%feat plaque = Shape.(perce - lettres) in
  let plaque = Part.make "plaque" ~color:(35, 60, 110) plaque ~ports:[ ("repere", Frame.world) ] in
  let lettres = Part.make "lettres" ~color:(245, 245, 240) lettres in
  Doc.return
    (Assembly.assemble [ plaque; lettres ]
       [ Joint.fixed ~name:"incrustation" Part.(plaque @: "repere") (Part.in_place lettres Part.(plaque @: "repere")) ])
