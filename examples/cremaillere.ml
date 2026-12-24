(* Pignon et crémaillère : la crémaillère coulisse sur un rail en queue d'aronde, le pignon
   se clipse sur son axe. Trois pièces, imprimées à plat sans support. *)
open Cad
open Geom
open Cad_mech
open Cad_parts

let model : Assembly.t Doc.t =
  let%param module_ = 1.5 [@range 1., 3.] [@unit "mm"] in
  let%param dents_pignon = 18. [@range 12., 40.] in
  let%param dents_cremaillere = 16. [@range 10., 40.] in
  let%param epaisseur = 7. [@range 6., 15.] [@unit "mm"] in
  let%param axe = 3. [@range 2., 5.] [@unit "mm"] in
  let%param jeu = 0.25 [@range 0.1, 0.5] [@unit "mm"] in
  let z = Float.to_int (Float.round dents_pignon) and n = Float.to_int (Float.round dents_cremaillere) in
  let pas = Float.pi *. module_ in
  let rp = Gear.pitch_radius ~module_ ~teeth:z in
  let rail_h = 3. and talon = 10. in
  let y_rail = -.(1.25 *. module_) -. (talon /. 2.) in
  let long = float n *. pas in
  (* Rail : 4 mm au pied, 45° de chaque côté ; [d] l'élargit pour creuser la rainure. *)
  let queue d l =
    let p = Profile.polygon V2.[ v (-2. -. d) 0.; v (2. +. d) 0.; v (4. +. d) rail_h; v (4. +. d) (rail_h +. d); v (-4. -. d) (rail_h +. d); v (-4. -. d) rail_h ] in
    Shape.(extrude ~h:l p |> place (Frame.make ~origin:(V3.v 0. y_rail 0.) ~x:V3.ey ~z:V3.ex))
  in
  let%feat socle =
    Shape.(
      cube (V3.v long (rp +. talon +. (1.25 *. module_) +. axe +. 9.) 3.)
      |> translate (V3.v (-.long /. 2.) (y_rail -. (talon /. 2.) -. 2.) (-3.)))
  in
  let%feat rail = Shape.(queue 0. long |> translate (V3.v (-.long /. 2.) 0. 0.)) in
  let%feat pivot = Shape.(Pivot.axle ~clearance:jeu ~r:axe ~e:epaisseur () |> translate (V3.v 0. rp 0.)) in
  let%feat pignon =
    Shape.(
      extrude ~h:epaisseur (Gear.spur ~backlash:jeu ~module_ ~teeth:z ())
      - Pivot.bore ~clearance:jeu ~r:axe ~e:epaisseur ())
  in
  (* Dent du milieu en x = 0 dans le repère de la pièce. *)
  let milieu = float (n / 2) *. pas in
  let%feat cremaillere =
    Shape.(
      (extrude ~h:epaisseur (Gearing.rack ~backlash:jeu ~module_ ~teeth:n ~base:talon ()) |> translate (V3.v (-.milieu) 0. 0.))
      (* la rainure est taillée dans le repère du socle, la pièce posée à z = jeu *)
      - (queue (jeu *. Float.sqrt 2.) (long +. (2. *. pas)) |> translate (V3.v (-.milieu -. pas) 0. (-.jeu))))
  in
  if rp -. (1.25 *. module_) < Pivot.head_radius ~clearance:jeu axe +. 1. then
    Doc.fail "pignon trop petit pour cet axe : augmentez les dents ou le module"
  else
    let bati =
      Part.make "socle" ~color:(90, 90, 90)
        Shape.(socle + rail + pivot)
        ~ports:
          [ ("axe", Frame.at 0. rp jeu);
            ("rail", Frame.make ~origin:(V3.v 0. 0. jeu) ~x:V3.ey ~z:V3.ex) ]
    in
    let roue =
      Part.make "pignon" ~color:(220, 120, 40) pignon
        ~ports:[ ("axe", Frame.rotate ~axis:V3.ez ~deg:(-.Gearing.rack_phase z) Frame.world) ]
    in
    let barre =
      Part.make "cremaillere" ~color:(60, 130, 210) cremaillere
        ~ports:[ ("rail", Frame.make ~origin:V3.zero ~x:V3.ey ~z:V3.ex) ]
    in
    let avance = Gearing.rack_travel ~module_ ~teeth:z in
    let course = float ((n / 2) - 2) *. pas in
    Doc.return
      (Assembly.make ~ground:bati
         [ Joint.revolute ~name:"pignon" ~limits:(-.course /. avance, course /. avance) Part.(bati @: "axe") Part.(roue @: "axe");
           Joint.prismatic ~name:"cremaillere" ~limits:(-.course, course) Part.(bati @: "rail") Part.(barre @: "rail") ]
         ~couplings:[ { driver = "pignon"; driven = "cremaillere"; ratio = avance } ])
