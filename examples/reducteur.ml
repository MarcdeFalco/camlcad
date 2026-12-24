(* Réducteur à deux étages : la roue 1 entraîne une roue double, qui entraîne la sortie.
   Chaque roue se clipse sur son axe ; tout s'imprime à plat, sans support. *)
open Cad
open Geom
open Cad_mech
open Cad_parts

let model : Assembly.t Doc.t =
  let%param module_ = 1.5 [@range 1., 3.] [@unit "mm"] in
  let%param z1 = 14. [@range 12., 30.] in
  let%param z2 = 28. [@range 16., 60.] in
  let%param z3 = 14. [@range 12., 30.] in
  let%param z4 = 35. [@range 16., 60.] in
  let%param epaisseur = 5. [@range 3., 12.] [@unit "mm"] in
  let%param axe = 3. [@range 2., 6.] [@unit "mm"] in
  let%param jeu = 0.2 [@range 0.1, 0.5] [@unit "mm"] in
  let entier x = Float.to_int (Float.round x) in
  let z1 = entier z1 and z2 = entier z2 and z3 = entier z3 and z4 = entier z4 in
  let a12 = Gear.center_distance ~module_ z1 z2 and a34 = Gear.center_distance ~module_ z3 z4 in
  let x2 = a12 and x3 = a12 +. a34 in
  let r_pied = axe +. 3. in
  let denture z = Shape.extrude ~h:epaisseur (Gear.spur ~backlash:jeu ~module_ ~teeth:z ()) in
  let alesage e = Pivot.bore ~clearance:jeu ~r:axe ~e () and pivot e = Pivot.axle ~clearance:jeu ~r:axe ~e () in
  let etage = epaisseur +. jeu in
  let%feat roue1 = Shape.(denture z1 - alesage epaisseur) in
  let%feat roue_double =
    Shape.(denture z2 + (denture z3 |> translate (V3.v 0. 0. epaisseur)) - alesage (2. *. epaisseur))
  in
  let%feat roue4 = Shape.(denture z4 - alesage epaisseur) in
  let%feat socle =
    Shape.(
      (Pivot.link ~l:x3 ~w:(2. *. (r_pied +. 3.)) ~h:3. |> translate (V3.v 0. 0. (-3.)))
      + pivot epaisseur
      + (pivot (2. *. epaisseur) |> translate (V3.v x2 0. 0.))
      + (cylinder ~r:r_pied ~h:etage () + (pivot epaisseur |> translate (V3.v 0. 0. etage)) |> translate (V3.v x3 0. 0.)))
  in
  let creux z = Gear.root_radius ~module_ ~teeth:z in
  if Float.min (creux z1) (Float.min (creux z3) (creux z4)) < Pivot.head_radius ~clearance:jeu axe +. 1. then
    Doc.fail "roue trop petite pour cet axe : augmentez ses dents ou le module"
  else if a34 < Gear.tip_radius ~module_ ~teeth:z2 +. r_pied +. jeu then
    Doc.fail "la roue 2 touche le pied de la roue 4 : augmentez z3 + z4 ou réduisez z2"
  else
    let tourne deg = Frame.rotate ~axis:V3.ez ~deg Frame.world in
    let bati =
      Part.make "socle" ~color:(90, 90, 90) socle
        ~ports:
          [ ("a1", Frame.at 0. 0. jeu);
            ("a2", tourne (Gearing.phase ~dir:0. z1 z2) |> Frame.translate (V3.v x2 0. jeu));
            ("a4", Frame.at x3 0. (etage +. jeu)) ]
    in
    let r1 = Part.make "roue1" ~color:(220, 120, 40) roue1 ~ports:[ ("axe", Frame.world) ] in
    let r2 = Part.make "roue_double" ~color:(60, 130, 210) roue_double ~ports:[ ("axe", Frame.world) ] in
    let phase4 = Gearing.phase ~from:(Gearing.phase ~dir:0. z1 z2) ~dir:0. z3 z4 in
    let r4 = Part.make "sortie" ~color:(80, 170, 90) roue4 ~ports:[ ("axe", tourne (-.phase4)) ] in
    let rapport a b = -.float a /. float b in
    Doc.return
      (Assembly.make ~ground:bati
         [ Joint.revolute ~name:"entree" Part.(bati @: "a1") Part.(r1 @: "axe");
           Joint.revolute ~name:"intermediaire" Part.(bati @: "a2") Part.(r2 @: "axe");
           Joint.revolute ~name:"sortie" Part.(bati @: "a4") Part.(r4 @: "axe") ]
         ~couplings:
           [ { driver = "entree"; driven = "intermediaire"; ratio = rapport z1 z2 };
             { driver = "intermediaire"; driven = "sortie"; ratio = rapport z3 z4 } ])
