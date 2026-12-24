open Cad
open Cad_mech

let model : Cad_mech.Assembly.t Doc.t =
  let%param cote = 30. [@range 7.5, 120.] [@unit "mm"] in
  let%param e = 5. [@range 1.25, 20.] [@unit "mm"] in
  let%param axe = 2. [@range 0.5, 8.] [@unit "mm"] in
  let%param jeu = 0.3 [@range 0.075, 1.2] [@unit "mm"] in
  let%param lang = 5. [@range 1.25, 20.] [@unit "mm"] in
  let%param taquet = 2. [@range 0.5, 8.] [@unit "mm"] in
  let%param prise = 10. [@range 2.5, 40.] [@unit "mm"] in
  let%param aisance = 0.6 [@range 0.15, 2.4] [@unit "mm"] in
  let%feat boite1 = Shape.(cube (Geom.V3.v (cote) (cote) (e)) |> translate (Geom.V3.v (-. (cote /. 2.)) (-. (cote /. 2.)) 0.)) in
  let%feat conge2 =
    let rayon = (e /. 2.) in
    let t = rayon in
    let repere = Edge.between boite1 "haut" "droite" in
    Shape.(extrude ~h:(Edge.length boite1 "haut" "droite" +. 0.02) (Profile.difference (Profile.polygon [ Geom.V2.v (-0.0141) (-0.0141); Geom.V2.v t (-0.01); Geom.V2.v t rayon; Geom.V2.v (-0.01) t ]) (Profile.translate (Geom.V2.v t rayon) (Profile.circle ~r:rayon))) |> translate (Geom.V3.v 0. 0. (-0.01)) |> place repere)
  in
  let%feat resultat2 = Shape.(boite1 - conge2) in
  let%feat conge3 =
    let rayon = (e /. 2.) in
    let t = rayon in
    let repere = Edge.between boite1 "haut" "arriere" in
    Shape.(extrude ~h:(Edge.length boite1 "haut" "arriere" +. 0.02) (Profile.difference (Profile.polygon [ Geom.V2.v (-0.0141) (-0.0141); Geom.V2.v t (-0.01); Geom.V2.v t rayon; Geom.V2.v (-0.01) t ]) (Profile.translate (Geom.V2.v t rayon) (Profile.circle ~r:rayon))) |> translate (Geom.V3.v 0. 0. (-0.01)) |> place repere)
  in
  let%feat resultat3 = Shape.(resultat2 - conge3) in
  let%feat conge4 =
    let rayon = (e /. 2.) in
    let t = rayon in
    let repere = Edge.between boite1 "haut" "gauche" in
    Shape.(extrude ~h:(Edge.length boite1 "haut" "gauche" +. 0.02) (Profile.difference (Profile.polygon [ Geom.V2.v (-0.0141) (-0.0141); Geom.V2.v t (-0.01); Geom.V2.v t rayon; Geom.V2.v (-0.01) t ]) (Profile.translate (Geom.V2.v t rayon) (Profile.circle ~r:rayon))) |> translate (Geom.V3.v 0. 0. (-0.01)) |> place repere)
  in
  let%feat resultat4 = Shape.(resultat3 - conge4) in
  let%feat conge5 =
    let rayon = (e /. 2.) in
    let t = rayon in
    let repere = Edge.between boite1 "avant" "haut" in
    Shape.(extrude ~h:(Edge.length boite1 "avant" "haut" +. 0.02) (Profile.difference (Profile.polygon [ Geom.V2.v (-0.0141) (-0.0141); Geom.V2.v t (-0.01); Geom.V2.v t rayon; Geom.V2.v (-0.01) t ]) (Profile.translate (Geom.V2.v t rayon) (Profile.circle ~r:rayon))) |> translate (Geom.V3.v 0. 0. (-0.01)) |> place repere)
  in
  let%feat resultat5 = Shape.(resultat4 - conge5) in
  let%feat boite6 = Shape.(cube (Geom.V3.v (e +. jeu +. 1.) (lang +. 2. *. jeu) (e +. 2.)) |> translate (Geom.V3.v (cote /. 2. -. e -. jeu) (-. lang /. 2. -. jeu) (-1.))) in
  let%feat resultat6 = Shape.(resultat5 - boite6) in
  let%feat reseau7 =
    Shape.(union (List.init 4 (fun i -> boite6 |> rotate ~axis:Geom.V3.ez ~deg:(float i *. 90.))))
  in
  let%feat resultat7 = Shape.(resultat6 - reseau7) in
  let%feat cylindre8 = Shape.(cylinder ~r:(axe /. 2.) ~h:(lang +. 2. *. jeu +. 1.) () |> rotate ~axis:Geom.V3.ex ~deg:(-90.) |> translate (Geom.V3.v (cote /. 2. -. e /. 2.) (-. lang /. 2. -. jeu -. 0.5) (e /. 2.))) in
  let%feat resultat8 = Shape.(resultat7 + cylindre8) in
  let%feat reseau9 =
    Shape.(union (List.init 4 (fun i -> cylindre8 |> rotate ~axis:Geom.V3.ez ~deg:(float i *. 90.))))
  in
  let%feat resultat9 = Shape.(resultat8 + reseau9) in
  let plan47 = Face.on boite1 "bas" in
  let%feat texte47 =
    Shape.(extrude ~h:(3. *. jeu) (Cad_parts.Font.(profile ~center:true ~size:(cote /. 2.) (of_file "FiraCode-Bold.ttf") "1")) |> translate (Geom.V3.v 0. 0. (-. (3. *. jeu))) |> translate (Geom.V3.v 0. 0. 0.) |> place plan47)
  in
  let%feat resultat47 = Shape.(resultat9 - texte47) in
  let fond = Part.make ~color:(140, 154, 168) "fond" resultat47
      ~ports:[ ("repere", Geom.Frame.world) ] in
  let%feat boite10 = Shape.(cube (Geom.V3.v (cote -. e -. jeu) (cote) (e)) |> translate (Geom.V3.v (cote /. 2. +. jeu) (-. (cote /. 2.)) 0.)) in
  let%feat conge11 =
    let rayon = (e /. 2.) in
    let t = rayon in
    let repere = Edge.between boite10 "droite" "haut" in
    Shape.(extrude ~h:(Edge.length boite10 "droite" "haut" +. 0.02) (Profile.difference (Profile.polygon [ Geom.V2.v (-0.0141) (-0.0141); Geom.V2.v t (-0.01); Geom.V2.v t rayon; Geom.V2.v (-0.01) t ]) (Profile.translate (Geom.V2.v t rayon) (Profile.circle ~r:rayon))) |> translate (Geom.V3.v 0. 0. (-0.01)) |> place repere)
  in
  let%feat resultat11 = Shape.(boite10 - conge11) in
  let%feat boite12 = Shape.(cube (Geom.V3.v (e +. jeu +. 1.) (lang) (e)) |> translate (Geom.V3.v (cote /. 2. -. e) (-. lang /. 2.) 0.)) in
  let%feat resultat12 = Shape.(resultat11 + boite12) in
  let%feat conge13 =
    let rayon = (e /. 2.) in
    let t = rayon in
    let repere = Edge.between boite12 "haut" "gauche" in
    Shape.(extrude ~h:(Edge.length boite12 "haut" "gauche" +. 0.02) (Profile.difference (Profile.polygon [ Geom.V2.v (-0.0141) (-0.0141); Geom.V2.v t (-0.01); Geom.V2.v t rayon; Geom.V2.v (-0.01) t ]) (Profile.translate (Geom.V2.v t rayon) (Profile.circle ~r:rayon))) |> translate (Geom.V3.v 0. 0. (-0.01)) |> place repere)
  in
  let%feat resultat13 = Shape.(resultat12 - conge13) in
  let%feat cylindre14 = Shape.(cylinder ~r:(axe /. 2. +. jeu) ~h:(lang +. 2.) () |> rotate ~axis:Geom.V3.ex ~deg:(-90.) |> translate (Geom.V3.v (cote /. 2. -. e /. 2.) (-. lang /. 2. -. 1.) (e /. 2.))) in
  let%feat resultat14 = Shape.(resultat13 - cylindre14) in
  let%feat boite15 = Shape.(cube (Geom.V3.v (e +. jeu +. 1.) (lang +. 2. *. jeu) (e +. 2.)) |> translate (Geom.V3.v (1.5 *. cote -. e -. e -. jeu) (-. lang /. 2. -. jeu) (-1.))) in
  let%feat resultat15 = Shape.(resultat14 - boite15) in
  let%feat cylindre16 = Shape.(cylinder ~r:(axe /. 2.) ~h:(lang +. 2. *. jeu +. 1.) () |> rotate ~axis:Geom.V3.ex ~deg:(-90.) |> translate (Geom.V3.v (1.5 *. cote -. e -. e /. 2.) (-. lang /. 2. -. jeu -. 0.5) (e /. 2.))) in
  let%feat resultat16 = Shape.(resultat15 + cylindre16) in
  let plan38 = Face.on boite10 "haut" in
  let%sketch esquisse38 =
    let open Sketch.Syntax in
    let* p0 = Sketch.point 25. 12.5
    and* p1 = Sketch.point 20. 11.5
    and* p2 = Sketch.point 30. 11.5
    and* p3 = Sketch.point 30. 13.5
    and* p4 = Sketch.point 20. 13.5
    and* p5 = Sketch.point ~fixed:true 0. 0.
    in
    let* l0 = Sketch.line p1 p2
    and* l1 = Sketch.line p2 p3
    and* l2 = Sketch.line p3 p4
    and* l3 = Sketch.line p4 p1
    and* l4 = Sketch.line p1 p3
    in
    let+ () =
      Sketch.constrain
        Sketch.[ horizontal l0;
                 vertical l1;
                 horizontal l2;
                 vertical l3;
                 midpoint p0 l4;
                 length l0 (prise);
                 length l1 (taquet);
                 point_line_distance p5 l3 (cote -. e -. prise /. 2.);
                 point_line_distance p5 l0 (cote /. 2. -. e /. 2. -. taquet /. 2.) ]
    in
    Sketch.(loop [ p1; p2; p3; p4 ])
  in
  let%feat extrusion39 =
    Shape.(extrude ~taper:3. ~h:(taquet) esquisse38 |> place plan38)
  in
  let%feat resultat39 = Shape.(resultat16 + extrusion39) in
  let%feat symetrie40 = Shape.(mirror ~normal:Geom.V3.ey extrusion39) in
  let%feat resultat40 = Shape.(resultat39 + symetrie40) in
  let plan48 = Face.on boite10 "bas" in
  let%feat texte48 =
    Shape.(extrude ~h:(3. *. jeu) (Cad_parts.Font.(profile ~center:true ~size:(cote /. 2.) (of_file "FiraCode-Bold.ttf") "2")) |> translate (Geom.V3.v 0. 0. (-. (3. *. jeu))) |> translate (Geom.V3.v (cote -. 1.2 *. e) 0. 0.) |> place plan48)
  in
  let%feat resultat48 = Shape.(resultat40 - texte48) in
  let droite = Part.make ~color:(220, 120, 40) "droite" resultat48
      ~ports:[ ("repere", Geom.Frame.world) ] in
  let%feat boite17 = Shape.(cube (Geom.V3.v (cote -. e -. jeu) (cote) (e)) |> translate (Geom.V3.v (1.5 *. cote -. e +. jeu) (-. (cote /. 2.)) 0.)) in
  let%feat boite18 = Shape.(cube (Geom.V3.v (e +. jeu +. 1.) (lang) (e)) |> translate (Geom.V3.v (1.5 *. cote -. e -. e) (-. lang /. 2.) 0.)) in
  let%feat resultat18 = Shape.(boite17 + boite18) in
  let%feat conge19 =
    let rayon = (e /. 2.) in
    let t = rayon in
    let repere = Edge.between boite18 "haut" "gauche" in
    Shape.(extrude ~h:(Edge.length boite18 "haut" "gauche" +. 0.02) (Profile.difference (Profile.polygon [ Geom.V2.v (-0.0141) (-0.0141); Geom.V2.v t (-0.01); Geom.V2.v t rayon; Geom.V2.v (-0.01) t ]) (Profile.translate (Geom.V2.v t rayon) (Profile.circle ~r:rayon))) |> translate (Geom.V3.v 0. 0. (-0.01)) |> place repere)
  in
  let%feat resultat19 = Shape.(resultat18 - conge19) in
  let%feat cylindre20 = Shape.(cylinder ~r:(axe /. 2. +. jeu) ~h:(lang +. 2.) () |> rotate ~axis:Geom.V3.ex ~deg:(-90.) |> translate (Geom.V3.v (1.5 *. cote -. e -. e /. 2.) (-. lang /. 2. -. 1.) (e /. 2.))) in
  let%feat resultat20 = Shape.(resultat19 - cylindre20) in
  let plan41 = Face.on boite17 "haut" in
  let%sketch esquisse41 =
    let open Sketch.Syntax in
    let* p0 = Sketch.point 62.5 0.
    and* p1 = Sketch.point 61.5 (-5.)
    and* p2 = Sketch.point 63.5 (-5.)
    and* p3 = Sketch.point 63.5 5.
    and* p4 = Sketch.point 61.5 5.
    and* p5 = Sketch.point ~fixed:true 0. 0.
    in
    let* l0 = Sketch.line p1 p2
    and* l1 = Sketch.line p2 p3
    and* l2 = Sketch.line p3 p4
    and* l3 = Sketch.line p4 p1
    and* l4 = Sketch.line p1 p3
    in
    let+ () =
      Sketch.constrain
        Sketch.[ horizontal l0;
                 vertical l1;
                 horizontal l2;
                 vertical l3;
                 midpoint p0 l4;
                 length l0 (taquet);
                 length l1 (prise);
                 point_line_distance p5 l3 (2.5 *. cote -. 2.5 *. e -. taquet /. 2.);
                 point_line_distance p5 l0 (prise /. 2.) ]
    in
    Sketch.(loop [ p1; p2; p3; p4 ])
  in
  let%feat extrusion42 =
    Shape.(extrude ~taper:3. ~h:(taquet) esquisse41 |> place plan41)
  in
  let%feat resultat42 = Shape.(resultat20 + extrusion42) in
  let plan49 = Face.on boite17 "bas" in
  let%feat texte49 =
    Shape.(extrude ~h:(3. *. jeu) (Cad_parts.Font.(profile ~center:true ~size:(cote /. 2.) (of_file "FiraCode-Bold.ttf") "3")) |> translate (Geom.V3.v 0. 0. (-. (3. *. jeu))) |> translate (Geom.V3.v (2. *. cote -. 1.4 *. e) 0. 0.) |> place plan49)
  in
  let%feat resultat49 = Shape.(resultat42 - texte49) in
  let couvercle = Part.make ~color:(60, 130, 210) "couvercle" resultat49
      ~ports:[ ("repere", Geom.Frame.world) ] in
  let%feat boite21 = Shape.(cube (Geom.V3.v (cote -. 2. *. e -. 2. *. jeu) (2. *. (cote /. 2. -. e -. jeu)) (e)) |> translate (Geom.V3.v (-. (cote /. 2. +. jeu +. cote -. 2. *. e -. 2. *. jeu)) (-. (-. (cote /. 2. -. e -. jeu) +. 2. *. (cote /. 2. -. e -. jeu))) 0.)) in
  let%feat boite22 = Shape.(cube (Geom.V3.v (e +. jeu +. 1.) (lang) (e)) |> translate (Geom.V3.v (-. (cote /. 2. -. e +. e +. jeu +. 1.)) (-. (-. lang /. 2. +. lang)) 0.)) in
  let%feat resultat22 = Shape.(boite21 + boite22) in
  let%feat conge23 =
    let rayon = (e /. 2.) in
    let t = rayon in
    let repere = Edge.between boite22 "haut" "droite" in
    Shape.(extrude ~h:(Edge.length boite22 "haut" "droite" +. 0.02) (Profile.difference (Profile.polygon [ Geom.V2.v (-0.0141) (-0.0141); Geom.V2.v t (-0.01); Geom.V2.v t rayon; Geom.V2.v (-0.01) t ]) (Profile.translate (Geom.V2.v t rayon) (Profile.circle ~r:rayon))) |> translate (Geom.V3.v 0. 0. (-0.01)) |> place repere)
  in
  let%feat resultat23 = Shape.(resultat22 - conge23) in
  let%feat cylindre24 = Shape.(cylinder ~r:(axe /. 2. +. jeu) ~h:(lang +. 2.) () |> rotate ~axis:Geom.V3.ex ~deg:(-90.) |> translate (Geom.V3.v (-. (cote /. 2. -. e /. 2. +. 0.)) (-. (-. lang /. 2. -. 1. +. lang +. 2.)) (e /. 2.))) in
  let%feat resultat24 = Shape.(resultat23 - cylindre24) in
  let%feat boite25 = Shape.(cube (Geom.V3.v ((prise +. aisance)) (taquet -. jeu +. 0.1 +. 1.) (taquet)) |> translate (Geom.V3.v (-. (cote -. e -. (prise +. aisance) /. 2. +. (prise +. aisance))) (-. (cote /. 2. -. e -. jeu -. (taquet -. jeu +. 0.1) +. taquet -. jeu +. 0.1 +. 1.)) ((e -. taquet) /. 2.))) in
  let%feat resultat25 = Shape.(resultat24 - boite25) in
  let%feat boite26 = Shape.(cube (Geom.V3.v ((prise +. aisance)) (taquet -. jeu +. 0.1 +. 1.) (taquet)) |> translate (Geom.V3.v (-. (cote -. e -. (prise +. aisance) /. 2. +. (prise +. aisance))) (-. (-. (cote /. 2. -. e -. jeu) -. 1. +. taquet -. jeu +. 0.1 +. 1.)) ((e -. taquet) /. 2.))) in
  let%feat resultat26 = Shape.(resultat25 - boite26) in
  let%feat boite27 = Shape.(cube (Geom.V3.v (taquet -. jeu +. 0.1 +. 1.) ((prise +. aisance)) (taquet +. aisance /. 2.)) |> translate (Geom.V3.v (-. (1.5 *. cote -. 2. *. e -. jeu -. (taquet -. jeu +. 0.1) +. taquet -. jeu +. 0.1 +. 1.)) (-. (-. (prise +. aisance) /. 2. +. (prise +. aisance))) ((e -. taquet) /. 2. -. aisance /. 2.))) in
  let%feat resultat27 = Shape.(resultat26 - boite27) in
  let plan50 = Face.on boite21 "bas" in
  let%feat texte50 =
    Shape.(extrude ~h:(3. *. jeu) (Cad_parts.Font.(profile ~center:true ~size:(cote /. 2.) (of_file "FiraCode-Bold.ttf") "4")) |> translate (Geom.V3.v 0. 0. (-. (3. *. jeu))) |> translate (Geom.V3.v (-. (cote -. e /. 2.) +. e /. 2.) 0. 0.) |> place plan50)
  in
  let%feat resultat50 = Shape.(resultat27 - texte50) in
  let gauche = Part.make ~color:(80, 170, 90) "gauche" resultat50
      ~ports:[ ("repere", Geom.Frame.world) ] in
  let%feat boite28 = Shape.(cube (Geom.V3.v (cote /. 2. -. e -. jeu +. cote /. 2.) (cote -. 2. *. e -. 2. *. jeu) (e)) |> translate (Geom.V3.v (-. (-. (cote /. 2. -. e -. jeu) +. cote /. 2. -. e -. jeu +. cote /. 2.)) (cote /. 2. +. jeu) 0.)) in
  let%feat boite29 = Shape.(cube (Geom.V3.v (lang) (e +. jeu +. 1.) (e)) |> translate (Geom.V3.v (-. (-. lang /. 2. +. lang)) (cote /. 2. -. e) 0.)) in
  let%feat resultat29 = Shape.(boite28 + boite29) in
  let%feat conge30 =
    let rayon = (e /. 2.) in
    let t = rayon in
    let repere = Edge.between boite29 "haut" "avant" in
    Shape.(extrude ~h:(Edge.length boite29 "haut" "avant" +. 0.02) (Profile.difference (Profile.polygon [ Geom.V2.v (-0.0141) (-0.0141); Geom.V2.v t (-0.01); Geom.V2.v t rayon; Geom.V2.v (-0.01) t ]) (Profile.translate (Geom.V2.v t rayon) (Profile.circle ~r:rayon))) |> translate (Geom.V3.v 0. 0. (-0.01)) |> place repere)
  in
  let%feat resultat30 = Shape.(resultat29 - conge30) in
  let%feat cylindre31 = Shape.(cylinder ~r:(axe /. 2. +. jeu) ~h:(lang +. 2.) () |> rotate ~axis:Geom.V3.ey ~deg:90. |> translate (Geom.V3.v (-. (-. lang /. 2. -. 1. +. lang +. 2.)) (cote /. 2. -. e /. 2.) (e /. 2.))) in
  let%feat resultat31 = Shape.(resultat30 - cylindre31) in
  let%feat boite32 = Shape.(cube (Geom.V3.v (taquet -. jeu +. 0.1 +. 1.) ((prise +. aisance)) (taquet)) |> translate (Geom.V3.v (-. (-. (cote /. 2. -. e -. jeu) -. 1. +. taquet -. jeu +. 0.1 +. 1.)) (cote -. e -. (prise +. aisance) /. 2.) ((e -. taquet) /. 2.))) in
  let%feat resultat32 = Shape.(resultat31 - boite32) in
  let plan43 = Face.on boite28 "haut" in
  let%sketch esquisse43 =
    let open Sketch.Syntax in
    let* p0 = Sketch.point (-12.5) 25.
    and* p1 = Sketch.point (-13.5) 20.
    and* p2 = Sketch.point (-11.5) 20.
    and* p3 = Sketch.point (-11.5) 30.
    and* p4 = Sketch.point (-13.5) 30.
    and* p5 = Sketch.point ~fixed:true 0. 0.
    in
    let* l0 = Sketch.line p1 p2
    and* l1 = Sketch.line p2 p3
    and* l2 = Sketch.line p3 p4
    and* l3 = Sketch.line p4 p1
    and* l4 = Sketch.line p1 p3
    in
    let+ () =
      Sketch.constrain
        Sketch.[ horizontal l0;
                 vertical l1;
                 horizontal l2;
                 vertical l3;
                 midpoint p0 l4;
                 length l0 (taquet);
                 length l1 (prise);
                 point_line_distance p5 l1 (cote /. 2. -. e /. 2. -. taquet /. 2.);
                 point_line_distance p5 l0 (cote -. e -. prise /. 2.) ]
    in
    Sketch.(loop [ p1; p2; p3; p4 ])
  in
  let%feat extrusion44 =
    Shape.(extrude ~taper:3. ~h:(taquet) esquisse43 |> place plan43)
  in
  let%feat resultat44 = Shape.(resultat32 + extrusion44) in
  let plan51 = Face.on boite28 "bas" in
  let%feat texte51 =
    Shape.(extrude ~h:(3. *. jeu) (Cad_parts.Font.(profile ~center:true ~size:(cote /. 2.) (of_file "FiraCode-Bold.ttf") "5")) |> translate (Geom.V3.v 0. 0. (-. (3. *. jeu))) |> translate (Geom.V3.v (-. jeu) (-. (cote -. e /. 2.) +. e /. 2.) 0.) |> place plan51)
  in
  let%feat resultat51 = Shape.(resultat44 - texte51) in
  let arriere = Part.make ~color:(200, 70, 70) "arriere" resultat51
      ~ports:[ ("repere", Geom.Frame.world) ] in
  let%feat boite33 = Shape.(cube (Geom.V3.v (cote /. 2. -. e -. jeu +. cote /. 2.) (cote -. 2. *. e -. 2. *. jeu) (e)) |> translate (Geom.V3.v (-. (cote /. 2.)) (-. (cote /. 2. +. jeu +. cote -. 2. *. e -. 2. *. jeu)) 0.)) in
  let%feat boite34 = Shape.(cube (Geom.V3.v (lang) (e +. jeu +. 1.) (e)) |> translate (Geom.V3.v (-. lang /. 2.) (-. (cote /. 2. -. e +. e +. jeu +. 1.)) 0.)) in
  let%feat resultat34 = Shape.(boite33 + boite34) in
  let%feat conge35 =
    let rayon = (e /. 2.) in
    let t = rayon in
    let repere = Edge.between boite34 "haut" "arriere" in
    Shape.(extrude ~h:(Edge.length boite34 "haut" "arriere" +. 0.02) (Profile.difference (Profile.polygon [ Geom.V2.v (-0.0141) (-0.0141); Geom.V2.v t (-0.01); Geom.V2.v t rayon; Geom.V2.v (-0.01) t ]) (Profile.translate (Geom.V2.v t rayon) (Profile.circle ~r:rayon))) |> translate (Geom.V3.v 0. 0. (-0.01)) |> place repere)
  in
  let%feat resultat35 = Shape.(resultat34 - conge35) in
  let%feat cylindre36 = Shape.(cylinder ~r:(axe /. 2. +. jeu) ~h:(lang +. 2.) () |> rotate ~axis:Geom.V3.ey ~deg:90. |> translate (Geom.V3.v (-. lang /. 2. -. 1.) (-. (cote /. 2. -. e /. 2. +. 0.)) (e /. 2.))) in
  let%feat resultat36 = Shape.(resultat35 - cylindre36) in
  let%feat boite37 = Shape.(cube (Geom.V3.v (taquet -. jeu +. 0.1 +. 1.) ((prise +. aisance)) (taquet)) |> translate (Geom.V3.v (cote /. 2. -. e -. jeu -. (taquet -. jeu +. 0.1)) (-. (cote -. e -. (prise +. aisance) /. 2. +. (prise +. aisance))) ((e -. taquet) /. 2.))) in
  let%feat resultat37 = Shape.(resultat36 - boite37) in
  let plan45 = Face.on boite33 "haut" in
  let%sketch esquisse45 =
    let open Sketch.Syntax in
    let* p0 = Sketch.point (-12.5) (-25.)
    and* p1 = Sketch.point (-13.5) (-30.)
    and* p2 = Sketch.point (-11.5) (-30.)
    and* p3 = Sketch.point (-11.5) (-20.)
    and* p4 = Sketch.point (-13.5) (-20.)
    and* p5 = Sketch.point ~fixed:true 0. 0.
    in
    let* l0 = Sketch.line p1 p2
    and* l1 = Sketch.line p2 p3
    and* l2 = Sketch.line p3 p4
    and* l3 = Sketch.line p4 p1
    and* l4 = Sketch.line p1 p3
    in
    let+ () =
      Sketch.constrain
        Sketch.[ horizontal l0;
                 vertical l1;
                 horizontal l2;
                 vertical l3;
                 midpoint p0 l4;
                 length l0 (taquet);
                 length l1 (prise);
                 point_line_distance p5 l1 (cote /. 2. -. e /. 2. -. taquet /. 2.);
                 point_line_distance p5 l2 (cote -. e -. prise /. 2.) ]
    in
    Sketch.(loop [ p1; p2; p3; p4 ])
  in
  let%feat extrusion46 =
    Shape.(extrude ~taper:3. ~h:(taquet) esquisse45 |> place plan45)
  in
  let%feat resultat46 = Shape.(resultat37 + extrusion46) in
  let plan52 = Face.on boite33 "bas" in
  let%feat texte52 =
    Shape.(extrude ~h:(3. *. jeu) (Cad_parts.Font.(profile ~center:true ~size:(cote /. 2.) (of_file "FiraCode-Bold.ttf") "6")) |> translate (Geom.V3.v 0. 0. (-. (3. *. jeu))) |> translate (Geom.V3.v (-. jeu) (cote -. e /. 2. -. e /. 2.) 0.) |> place plan52)
  in
  let%feat resultat52 = Shape.(resultat46 - texte52) in
  let avant = Part.make ~color:(150, 100, 190) "avant" resultat52
      ~ports:[ ("repere", Geom.Frame.world) ] in
  let texte_1 = Part.make ~color:(200, 30, 30) ~ports:[ ("repere", Geom.Frame.world) ] "texte 1" Shape.(texte47 * resultat9) in
  let texte_2 = Part.make ~color:(200, 30, 30) ~ports:[ ("repere", Geom.Frame.world) ] "texte 2" Shape.(texte48 * resultat40) in
  let texte_3 = Part.make ~color:(200, 30, 30) ~ports:[ ("repere", Geom.Frame.world) ] "texte 3" Shape.(texte49 * resultat42) in
  let texte_4 = Part.make ~color:(200, 30, 30) ~ports:[ ("repere", Geom.Frame.world) ] "texte 4" Shape.(texte50 * resultat27) in
  let texte_5 = Part.make ~color:(200, 30, 30) ~ports:[ ("repere", Geom.Frame.world) ] "texte 5" Shape.(texte51 * resultat44) in
  let texte_6 = Part.make ~color:(200, 30, 30) ~ports:[ ("repere", Geom.Frame.world) ] "texte 6" Shape.(texte52 * resultat46) in
  Doc.return
    (Assembly.assemble
       [ fond; droite; couvercle; gauche; arriere; avant; texte_1; texte_2; texte_3; texte_4; texte_5; texte_6 ]
       [ Joint.fixed ~name:"incrustation_texte_1" Part.(fond @: "repere") Part.(texte_1 @: "repere");
         Joint.fixed ~name:"incrustation_texte_2" Part.(droite @: "repere") Part.(texte_2 @: "repere");
         Joint.fixed ~name:"incrustation_texte_3" Part.(couvercle @: "repere") Part.(texte_3 @: "repere");
         Joint.fixed ~name:"incrustation_texte_4" Part.(gauche @: "repere") Part.(texte_4 @: "repere");
         Joint.fixed ~name:"incrustation_texte_5" Part.(arriere @: "repere") Part.(texte_5 @: "repere");
         Joint.fixed ~name:"incrustation_texte_6" Part.(avant @: "repere") Part.(texte_6 @: "repere") ])