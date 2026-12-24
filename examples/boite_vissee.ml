(* Boîte ronde à couvercle vissé. Filet au pas large, à 60°, imprimable debout sans support. *)
open Cad
open Geom
open Cad_mech
open Cad_parts

let model : Assembly.t Doc.t =
  let%param diametre = 40. [@range 20., 100.] [@unit "mm"] in
  let%param hauteur = 35. [@range 15., 120.] [@unit "mm"] in
  let%param paroi = 2. [@range 1.2, 4.] [@unit "mm"] in
  let%param pas = 3. [@range 2., 5.] [@unit "mm"] in
  let%param tours = 2.5 [@range 1., 4.] in
  let%param jeu = 0.3 [@range 0.25, 0.6] [@unit "mm"] in
  let h_filet = tours *. pas in
  let creux = 0.6134 *. pas in
  let r_int = (diametre /. 2.) -. creux -. paroi in
  let r_ext = (diametre /. 2.) +. jeu +. paroi in
  let fond = 2. in
  let h_corps = hauteur -. h_filet in
  let segments = 72 in
  let%feat boite =
    Shape.(
      cylinder ~r:r_ext ~h:h_corps ()
      + (Thread.rod ~segments ~d:diametre ~pitch:pas ~h:(h_filet +. 1.) () |> translate (V3.v 0. 0. (h_corps -. 1.)))
      - (cylinder ~r:r_int ~h:hauteur () |> translate (V3.v 0. 0. fond)))
  in
  let h_couvercle = h_filet +. jeu +. fond in
  (* Dessiné plafond sur le plateau : ouverture vers le bas, il s'imprimerait en pont. *)
  let retourne = Frame.flip (Frame.at 0. 0. h_couvercle) in
  let%feat couvercle =
    (* cannelures pour la prise *)
    let n = 24 in
    let cannelure i = let a = 2. *. Float.pi *. float i /. float n in Shape.(cylinder ~r:1. ~h:h_couvercle () |> translate (V3.v (r_ext *. cos a) (r_ext *. sin a) 0.)) in
    Shape.(
      cylinder ~r:r_ext ~h:h_couvercle () + union (List.init n cannelure)
      - Thread.tap ~clearance:jeu ~segments ~d:diametre ~pitch:pas ~h:(h_filet +. jeu) ()
      |> place retourne)
  in
  if r_int < 5. then Doc.fail "boîte trop étroite pour ce filet : augmentez le diamètre ou réduisez le pas"
  else if h_corps < fond +. 2. then Doc.fail "boîte trop basse pour ce filet : augmentez la hauteur"
  else
    (* Vissé à fond, le couvercle s'arrête à [jeu] de l'épaulement ; le filet du couvercle est
       décalé d'autant autour de l'axe pour rester centré dans l'autre. *)
    let cale = 0.1 in
    let phase = 360. *. ((cale +. 1.) /. pas) in
    let b = Part.make "boite" ~color:(60, 130, 210) boite ~ports:[ ("filet", Frame.at 0. 0. (h_corps +. cale)) ] in
    let c = Part.make "couvercle" ~color:(220, 120, 40) couvercle ~ports:[ ("filet", Frame.(compose retourne (rotate ~axis:V3.ez ~deg:(-.phase) world))) ] in
    Doc.return
      (Assembly.make ~ground:b
         [ Joint.screw ~name:"vissage" ~pitch:pas ~limits:(0., 360. *. (tours +. 1.)) Part.(b @: "filet") Part.(c @: "filet") ])
