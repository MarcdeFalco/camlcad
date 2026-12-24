(* Croix de Malte : un tour continu du plateau donne à la croix un pas de 1/n tour, puis la
   verrouille jusqu'au pas suivant. *)
open Cad
open Geom
open Cad_mech
open Cad_parts

(* Angle de la croix (degrés) quand le plateau a tourné de t ; à t = 0 le doigt est au fond d'une
   rainure. [a] : entraxe, [r] : rayon du doigt, [n] rainures. *)
let loi ~a ~r ~n t =
  let pas = 360. /. float n in
  let tours = Float.round (t /. 360.) in
  let u = (t -. (360. *. tours)) *. Float.pi /. 180. in
  let prise = Float.pi *. (0.5 -. (1. /. float n)) in
  let d = if Float.abs u >= prise then Float.copy_sign (pas /. 2.) u else atan2 (r *. sin u) (a -. (r *. cos u)) *. 180. /. Float.pi in
  -.(pas *. tours) -. d

let model : Assembly.t Doc.t =
  let%param rainures = 4. [@range 4., 8.] in
  let%param entraxe = 45. [@range 35., 90.] [@unit "mm"] in
  let%param doigt = 3. [@range 2., 5.] [@unit "mm"] in
  let%param epaisseur = 5. [@range 3., 10.] [@unit "mm"] in
  let%param axe = 3. [@range 2., 5.] [@unit "mm"] in
  let%param jeu = 0.25 [@range 0.15, 0.4] [@unit "mm"] in
  let n = Float.to_int (Float.round rainures) and a = entraxe and e = epaisseur in
  let pas = 360. /. float n in
  let r = a *. sin (Float.pi /. float n) and r_croix = a *. cos (Float.pi /. float n) in
  let verrou = r -. doigt -. 2.5 in
  let e_plateau = 3. in
  let etage = e_plateau +. jeu in
  let en x s = Shape.translate (V3.v x 0. 0.) s in
  let%feat plateau =
    let r_plateau = r +. doigt +. 2. in
    Shape.(
      cylinder ~r:r_plateau ~h:e_plateau ()
      + (cylinder ~r:doigt ~h:(jeu +. e) () |> translate (V3.v r 0. e_plateau))
      (* disque de verrouillage, échancré pour laisser passer les branches *)
      + (cylinder ~r:verrou ~h:(jeu +. e) () - en a (cylinder ~r:(r_croix +. (2. *. jeu)) ~h:(jeu +. e) ()) |> translate (V3.v 0. 0. e_plateau))
      - Pivot.bore ~clearance:jeu ~r:axe ~e:(e_plateau +. jeu +. e) ())
  in
  let fond = a -. r in
  let%feat croix =
    let l = doigt +. jeu in
    let branche i s = Shape.rotate ~axis:V3.ez ~deg:(180. +. (pas *. i)) s in
    let rainure = Shape.(en fond (cylinder ~r:l ~h:e ()) + (cube (V3.v (r_croix +. l) (2. *. l) e) |> translate (V3.v fond (-.l) 0.))) in
    let arc = en a (Shape.cylinder ~r:(verrou +. jeu) ~h:e ()) in
    Shape.(
      cylinder ~r:r_croix ~h:e ()
      - union (List.init n (fun i -> branche (float i) rainure))
      - union (List.init n (fun i -> branche (float i +. 0.5) arc))
      - Pivot.bore ~clearance:jeu ~r:axe ~e ())
  in
  let r_pied = axe +. 1.5 in
  let%feat socle =
    let pivot e = Pivot.axle ~clearance:jeu ~r:axe ~e () in
    Shape.(
      (Pivot.link ~l:a ~w:(2. *. (axe +. 6.)) ~h:3. |> translate (V3.v 0. 0. (-3.)))
      + pivot (e_plateau +. jeu +. e)
      + en a (cylinder ~r:r_pied ~h:etage () + (pivot e |> translate (V3.v 0. 0. etage))))
  in
  let tete = Pivot.head_radius ~clearance:jeu axe in
  if fond -. doigt -. jeu < tete +. 1.2 then Doc.fail "les rainures entament l'axe de la croix : augmentez l'entraxe ou réduisez l'axe"
  else if a -. verrou -. jeu < tete +. 1.2 then Doc.fail "les arcs de verrouillage entament l'axe de la croix"
  else if verrou < tete +. 1.2 || r_croix +. (2. *. jeu) +. tete +. 1. > a then Doc.fail "disque de verrouillage trop petit pour son axe : augmentez l'entraxe"
  else if fond < doigt +. 2. +. r_pied +. jeu then Doc.fail "le plateau touche le pied de la croix : augmentez l'entraxe"
  else
    let bati = Part.make "socle" ~color:(90, 90, 90) socle ~ports:[ ("plateau", Frame.at 0. 0. jeu); ("croix", Frame.at a 0. (etage +. jeu)) ] in
    let p = Part.make "plateau" ~color:(220, 120, 40) plateau ~ports:[ ("axe", Frame.world) ] in
    let c = Part.make "croix" ~color:(60, 130, 210) croix ~ports:[ ("axe", Frame.world) ] in
    Doc.return
      (Assembly.make ~ground:bati
         [ Joint.revolute ~name:"plateau" ~limits:(-180., 540.) Part.(bati @: "plateau") Part.(p @: "axe");
           Joint.revolute ~name:"croix" Part.(bati @: "croix") Part.(c @: "axe") ]
         ~laws:[ { input = "plateau"; output = "croix"; f = loi ~a ~r ~n } ])
