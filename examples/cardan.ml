(* Joint de cardan : deux arbres qui se coupent sous un angle. Les pointes du croisillon se
   clipsent entre les bras des fourches ; chaque arbre traverse son palier et s'accouple à sa
   fourche par un tenon. Six pièces, toutes imprimées debout, sans support. *)
open Cad
open Geom
open Cad_mech
open Cad_parts

let model : Assembly.t Doc.t =
  let%param angle = 25. [@range 0., 40.] [@unit "°"] in
  let%param largeur = 10. [@range 8., 20.] [@unit "mm"] in
  let%param bras = 3. [@range 2.5, 6.] [@unit "mm"] in
  let%param axe = 3. [@range 2.5, 5.] [@unit "mm"] in
  let%param jeu = 0.25 [@range 0.15, 0.4] [@unit "mm"] in
  let w = largeur in
  let gi = (w /. 2.) +. jeu +. 1.5 (* demi-écart entre les bras *) in
  let go = gi +. bras in
  let pointe = Float.min (w /. 2. -. 1.5) (bras -. 0.4) in
  let e_disque = 6. and tenon = 1.5 and palier = 6. in
  let beta = angle *. Float.pi /. 180. in
  (* Du disque au centre : la fourche d'en face, inclinée, ne doit pas le toucher. *)
  let l = (go *. sin beta) +. (w /. 2.) +. 2. in
  let zc = e_disque +. l in
  let r_disque = Float.hypot go (w /. 2.) in
  let arbre_r = axe +. 1.5 in
  let long_arbre = palier +. (2. *. jeu) in
  let empreinte s = Shape.(Pivot.socket ~clearance:jeu ~r:pointe () |> translate (V3.v 0. 0. (gi -. jeu)) |> rotate ~axis:V3.ex ~deg:(-90. *. s) |> translate (V3.v 0. 0. zc)) in
  let creux_tenon d = Shape.(cube ~center:true (V3.v 2.4 (4. *. arbre_r) (2. *. (tenon +. d))) |> scale (V3.v (1. +. (2. *. d /. 2.4)) 1. 1.)) in
  let%feat fourche =
    let un_bras s =
      Shape.(
        (cube (V3.v w bras (zc -. 1.)) |> translate (V3.v (-.w /. 2.) (if s > 0. then gi else -.go) 1.))
        + (cylinder ~r:(w /. 2.) ~h:bras () |> rotate ~axis:V3.ex ~deg:(-90.) |> translate (V3.v 0. (if s > 0. then gi else -.go) zc)))
    in
    Shape.(
      cylinder ~r:r_disque ~h:e_disque () + un_bras 1. + un_bras (-1.)
      - empreinte 1. - empreinte (-1.)
      - Pivot.bore ~clearance:jeu ~r:axe ~e:e_disque ()
      - creux_tenon jeu)
  in
  let%feat arbre =
    (* tête à six pans, arbre lisse dans le palier, tenon, puis l'axe clipsé dans la fourche *)
    let six_pans = Profile.polygon (List.init 6 (fun i -> V2.rotate ~deg:(60. *. float i) (V2.v (arbre_r +. 2.5) 0.))) in
    Shape.(
      (extrude ~h:5. six_pans |> translate (V3.v 0. 0. (-5.)))
      + cylinder ~r:arbre_r ~h:long_arbre ()
      + (Pivot.axle ~clearance:jeu ~r:axe ~e:e_disque ()
        + (creux_tenon 0. * cylinder ~r:arbre_r ~h:(jeu +. tenon) () - (cylinder ~r:axe ~h:(jeu +. tenon) ()))
        |> translate (V3.v 0. 0. long_arbre)))
  in
  let%feat croisillon =
    let b = gi -. jeu in
    let deux_pointes = Shape.(Pivot.cone ~r:pointe |> translate (V3.v 0. 0. b) |> fun p -> p + mirror ~normal:V3.ez p + cylinder ~center:true ~r:pointe ~h:(2. *. b) ()) in
    Shape.(rotate ~axis:V3.ey ~deg:90. deux_pointes + rotate ~axis:V3.ex ~deg:90. deux_pointes)
  in
  (* Axes des arbres, dirigés vers le centre du joint. *)
  let u1 = V3.ex and u2 = V3.v (-.cos beta) (-.sin beta) 0. in
  let recul = long_arbre +. jeu +. zc in
  let h = r_disque +. 3. in
  let repere u = Frame.make ~origin:(V3.scale (-.recul) u) ~x:(V3.cross V3.ez u) ~z:u in
  let%feat socle =
    let cote u =
      Shape.(
        (cube (V3.v (2. *. (arbre_r +. 3.)) (h +. arbre_r +. 6.) palier)
         |> translate (V3.v (-.arbre_r -. 3.) (-.h -. 3.) jeu))
        - (cylinder ~r:(arbre_r +. jeu) ~h:(palier +. 2.) () |> translate (V3.v 0. 0. (jeu -. 1.)))
        + (cube (V3.v (2. *. (arbre_r +. 3.)) 3. recul) |> translate (V3.v (-.arbre_r -. 3.) (-.h -. 3.) jeu))
        |> place (repere u))
    in
    Shape.(cote u1 + cote u2 + (cylinder ~r:(arbre_r +. 3.) ~h:3. () |> translate (V3.v 0. 0. (-.h -. 3.))))
  in
  let tourne_x = Frame.rotate ~axis:V3.ez ~deg:90. in
  let bati =
    Part.make "socle" ~color:(90, 90, 90) socle
      ~ports:[ ("entree", Frame.compose (repere u1) (tourne_x Frame.world)); ("sortie", repere u2) ]
  in
  let port_pivot = Frame.make ~origin:(V3.v 0. 0. zc) ~x:V3.ex ~z:V3.ey in
  let une_fourche nom color = Part.make nom ~color fourche ~ports:[ ("arbre", Frame.world); ("pivot", port_pivot) ] in
  let un_arbre nom = Part.make nom ~color:(200, 200, 200) arbre ~ports:[ ("axe", Frame.world); ("fourche", Frame.at 0. 0. (long_arbre +. jeu)) ] in
  let a1 = un_arbre "arbre1" and a2 = un_arbre "arbre2" in
  let f1 = une_fourche "fourche1" (220, 120, 40) and f2 = une_fourche "fourche2" (60, 130, 210) in
  let x =
    Part.make "croisillon" ~color:(80, 170, 90) croisillon
      ~ports:[ ("a", Frame.make ~origin:V3.zero ~x:V3.ey ~z:V3.ex); ("b", Frame.make ~origin:V3.zero ~x:V3.ex ~z:V3.ey) ]
  in
  Doc.return
    (Assembly.make ~ground:bati
       [ Joint.revolute ~name:"entree" Part.(bati @: "entree") Part.(a1 @: "axe");
         Joint.fixed ~name:"tenon1" Part.(a1 @: "fourche") Part.(f1 @: "arbre");
         Joint.revolute ~name:"croisillon" Part.(f1 @: "pivot") Part.(x @: "a");
         Joint.revolute ~name:"sortie" Part.(bati @: "sortie") Part.(a2 @: "axe");
         Joint.fixed ~name:"tenon2" Part.(a2 @: "fourche") Part.(f2 @: "arbre") ]
       ~loops:[ Joint.revolute ~name:"pivot2" Part.(f2 @: "pivot") Part.(x @: "b") ])
