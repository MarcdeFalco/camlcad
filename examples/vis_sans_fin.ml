(* Vis sans fin et sa roue : la vis se clipse dans deux paliers ouverts vers le haut, la roue
   sur un axe fendu. La roue ne peut pas entraîner la vis (filet peu incliné). *)
open Cad
open Geom
open Cad_mech
open Cad_parts

let model : Assembly.t Doc.t =
  let%param module_ = 2. [@range 1.5, 3.] [@unit "mm"] in
  let%param filets = 1. [@range 1., 3.] in
  let%param dents = 24. [@range 18., 60.] in
  let%param diametre_vis = 18. [@range 15., 30.] [@unit "mm"] in
  let%param epaisseur = 8. [@range 5., 12.] [@unit "mm"] in
  let%param axe = 3. [@range 2., 6.] [@unit "mm"] in
  let%param jeu = 0.3 [@range 0.2, 0.6] [@unit "mm"] in
  let starts = Float.to_int (Float.round filets) and teeth = Float.to_int (Float.round dents) in
  let d = diametre_vis in
  let a = Worm.center_distance ~module_ ~d ~teeth in
  let r_ext = (d /. 2.) +. module_ and r_arbre = Float.min 5. ((d /. 2.) -. (1.25 *. module_) -. 0.5) in
  let pas = Float.pi *. module_ in
  (* Longueur filetée : assez pour toutes les dents en prise, et un filet en face de la roue. *)
  let l = 2. *. pas *. Float.ceil (Float.sqrt (2. *. module_ *. Gear.tip_radius ~module_ ~teeth) /. pas) in
  let palier = 5. and bout = 10. in
  let h_axe = r_ext +. 1. in
  let h_pied = Float.max 0. (h_axe -. (epaisseur /. 2.) -. jeu) in
  let arbre = l +. (2. *. (palier +. (2. *. jeu))) in
  let%feat vis =
    Shape.(
      Worm.shape ~backlash:jeu ~module_ ~starts ~d ~h:l ()
      + (cylinder ~r:r_arbre ~h:(arbre +. bout) () |> translate (V3.v 0. 0. ((l -. arbre) /. 2.)))
      + (cube ~center:true (V3.v (1.2 *. r_arbre) (1.2 *. r_arbre) 8.) |> translate (V3.v 0. 0. (((l +. arbre) /. 2.) +. bout +. 3.9))))
  in
  let%feat roue =
    Shape.(
      (Worm.wheel ~backlash:jeu ~module_ ~starts ~d ~teeth ~h:epaisseur () |> translate (V3.v 0. 0. (epaisseur /. 2.)))
      - Pivot.bore ~clearance:jeu ~r:axe ~e:epaisseur ())
  in
  (* Palier en C : l'arbre s'y clipse par le haut, ouverture à 85 % de son diamètre. *)
  let%feat palier_ouvert =
    let r = r_arbre +. jeu in
    Shape.(
      cube (V3.v palier (2. *. (r +. 2.5)) (h_axe +. (0.75 *. r_arbre)))
      |> translate (V3.v 0. (-.r -. 2.5) 0.)
      |> fun bloc ->
      bloc
      - (cylinder ~r ~h:(palier +. 2.) () |> rotate ~axis:V3.ey ~deg:90. |> translate (V3.v (-1.) 0. h_axe))
      - (cube (V3.v (palier +. 2.) (1.7 *. r_arbre) r_ext) |> translate (V3.v (-1.) (-0.85 *. r_arbre) h_axe)))
  in
  let%feat socle =
    let x = (l /. 2.) +. jeu in
    let y0 = -.a -. r_ext -. 2. in
    Shape.(
      (cube (V3.v (2. *. (x +. palier)) (axe +. 6. -. y0) 3.) |> translate (V3.v (-.x -. palier) y0 (-3.)))
      + (palier_ouvert |> translate (V3.v x (-.a) 0.))
      + (palier_ouvert |> translate (V3.v (-.x -. palier) (-.a) 0.))
      + cylinder ~r:(axe +. 3.) ~h:h_pied ()
      + (Pivot.axle ~clearance:jeu ~r:axe ~e:epaisseur () |> translate (V3.v 0. 0. h_pied)))
  in
  if r_arbre < 2. then Doc.fail "vis trop fine : augmentez son diamètre ou réduisez le module"
  else if Gear.root_radius ~module_ ~teeth < Pivot.head_radius ~clearance:jeu axe +. 1. then
    Doc.fail "roue trop petite pour cet axe : augmentez les dents ou le module"
  else
    let bati =
      Part.make "socle" ~color:(90, 90, 90) socle
        ~ports:
          [ ("vis", Frame.make ~origin:(V3.v 0. (-.a) h_axe) ~x:V3.ey ~z:V3.ex);
            ("roue", Frame.rotate ~axis:V3.ez ~deg:(Worm.wheel_phase ~teeth ~dir:(-90.)) Frame.world |> Frame.translate (V3.v 0. 0. (h_pied +. jeu))) ]
    in
    let v = Part.make "vis" ~color:(220, 120, 40) vis ~ports:[ ("axe", Frame.at 0. 0. (l /. 2.)) ] in
    let r = Part.make "roue" ~color:(60, 130, 210) roue ~ports:[ ("axe", Frame.world) ] in
    Doc.return
      (Assembly.make ~ground:bati
         [ Joint.revolute ~name:"vis" ~limits:(-1080., 1080.) Part.(bati @: "vis") Part.(v @: "axe");
           Joint.revolute ~name:"roue" Part.(bati @: "roue") Part.(r @: "axe") ]
         ~couplings:[ { driver = "vis"; driven = "roue"; ratio = Worm.ratio ~starts ~teeth } ])
