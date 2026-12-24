(* Came à rainure et suiveur : le doigt du suiveur est tenu des deux côtés de la rainure, donc
   ramené sans ressort. Montée douce (loi cycloïdale), palier haut, descente, palier bas. *)
open Cad
open Geom
open Cad_mech
open Cad_parts

let model : Assembly.t Doc.t =
  let%param levee = 10. [@range 3., 25.] [@unit "mm"] in
  let%param rayon = 20. [@range 14., 50.] [@unit "mm"] in
  let%param montee = 110. [@range 60., 160.] [@unit "°"] in
  let%param palier = 60. [@range 0., 120.] [@unit "°"] in
  let%param doigt = 3. [@range 2., 5.] [@unit "mm"] in
  let%param axe = 3. [@range 2., 5.] [@unit "mm"] in
  let%param jeu = 0.3 [@range 0.15, 0.5] [@unit "mm"] in
  if (2. *. montee) +. palier > 360. then Doc.fail "montée, palier et descente dépassent un tour"
  else
    let loi = Cam.rest_to_rest ~lift:levee ~rise:montee ~high:palier ~fall:montee in
    let fond = 2.5 and creux = 4. in
    let e = fond +. creux in
    let r_disque = rayon +. levee +. doigt +. jeu +. 3. in
    let w = Slide.width ~clearance:jeu () +. 4. and h_barre = 6. in
    let l_guide = 24. +. levee in
    let y_guide = r_disque +. 1. +. jeu in
    let h_guide = e +. jeu in
    let%feat came =
      let bord offset = Cam.profile ~base:rayon ~offset loi in
      Shape.(
        cylinder ~r:r_disque ~h:e ()
        - (extrude ~h:(creux +. 1.) (Profile.difference (bord (doigt +. jeu)) (bord (-.doigt -. jeu))) |> translate (V3.v 0. 0. fond))
        - Pivot.bore ~clearance:jeu ~r:axe ~e ())
    in
    let le_long_de_y s = Shape.rotate ~axis:V3.ez ~deg:90. s in
    let%feat socle =
      Shape.(
        (cube (V3.v (2. *. (axe +. 6.)) (y_guide +. l_guide +. axe +. 6.) 3.) |> translate (V3.v (-.axe -. 6.) (-.axe -. 6.) (-3.)))
        + Pivot.axle ~clearance:jeu ~r:axe ~e ()
        + (cube (V3.v w l_guide h_guide) |> translate (V3.v (-.w /. 2.) y_guide 0.))
        + (le_long_de_y (Slide.rail l_guide) |> translate (V3.v 0. y_guide h_guide)))
    in
    (* Repère du suiveur : doigt en (0, 0), face du dessous à z = 0. S'imprime retourné. *)
    let%feat suiveur =
      let y0 = -.doigt -. 2. in
      let long = y_guide +. l_guide -. rayon -. y0 in
      Shape.(
        (cube (V3.v w long h_barre) |> translate (V3.v (-.w /. 2.) y0 0.))
        + (cylinder ~r:doigt ~h:(creux +. 1.) () |> translate (V3.v 0. 0. (-.creux)))
        - (le_long_de_y (Slide.groove ~clearance:jeu long) |> translate (V3.v 0. (doigt +. 1.) 0.)))
    in
    if rayon < Pivot.head_radius ~clearance:jeu axe +. doigt +. jeu +. 1.5 then Doc.fail "came trop petite pour son axe : augmentez le rayon"
    else if Cam.min_curvature ~base:rayon loi < doigt +. jeu +. 0.5 then Doc.fail "came trop cassante pour ce doigt : augmentez le rayon ou la montée"
    else if Cam.max_pressure_angle ~base:rayon loi > 35. then Doc.fail "le suiveur coincerait : augmentez le rayon ou la montée, ou réduisez la levée"
    else
      let glissiere y z = Frame.make ~origin:(V3.v 0. y z) ~x:V3.ex ~z:V3.ey in
      let bati =
        Part.make "socle" ~color:(90, 90, 90) socle ~ports:[ ("axe", Frame.at 0. 0. jeu); ("guide", glissiere rayon (h_guide +. jeu)) ]
      in
      let c = Part.make "came" ~color:(220, 120, 40) came ~ports:[ ("axe", Frame.world) ] in
      let s = Part.make "suiveur" ~color:(60, 130, 210) suiveur ~ports:[ ("guide", glissiere 0. 0.) ] in
      Doc.return
        (Assembly.make ~ground:bati
           [ Joint.revolute ~name:"came" ~limits:(0., 360.) Part.(bati @: "axe") Part.(c @: "axe");
             Joint.prismatic ~name:"suiveur" ~limits:(0., levee) Part.(bati @: "guide") Part.(s @: "guide") ]
           ~laws:[ { input = "came"; output = "suiveur"; f = loi } ])
