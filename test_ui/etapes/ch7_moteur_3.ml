open Cad
open Cad_mech

let model : Cad_mech.Assembly.t Doc.t =
  let plan1 = Geom.Plane.xy in
  let%sketch esquisse1 =
    let open Sketch.Syntax in
    let* p0 = Sketch.point ~fixed:true (-21.) (-21.)
    and* p1 = Sketch.point 21. 21.
    and* p2 = Sketch.point 21. (-21.)
    and* p3 = Sketch.point (-21.) 21.
    in
    let* l0 = Sketch.line p0 p2
    and* l1 = Sketch.line p2 p1
    and* l2 = Sketch.line p1 p3
    and* l3 = Sketch.line p3 p0
    in
    let+ () =
      Sketch.constrain
        Sketch.[ horizontal l0;
                 vertical l1;
                 horizontal l2;
                 vertical l3 ]
    in
    Sketch.(loop [ p0; p2; p1; p3 ])
  in
  let%feat extrusion1 =
    Shape.(extrude ~h:40. esquisse1 |> place plan1)
  in
  let plan2 = Geom.Plane.xy in
  let%sketch esquisse2 =
    let open Sketch.Syntax in
    let* p0 = Sketch.point ~fixed:true (-21.) (-21.)
    and* p1 = Sketch.point (-17.) (-17.)
    and* p2 = Sketch.point (-17.) (-21.)
    and* p3 = Sketch.point (-21.) (-17.)
    and* p4 = Sketch.point ~fixed:true 21. (-21.)
    and* p5 = Sketch.point 17. (-17.)
    and* p6 = Sketch.point 17. (-21.)
    and* p7 = Sketch.point 21. (-17.)
    and* p8 = Sketch.point ~fixed:true 21. 21.
    and* p9 = Sketch.point 17. 17.
    and* p10 = Sketch.point 17. 21.
    and* p11 = Sketch.point 21. 17.
    and* p12 = Sketch.point ~fixed:true (-21.) 21.
    and* p13 = Sketch.point (-17.) 17.
    and* p14 = Sketch.point (-17.) 21.
    and* p15 = Sketch.point (-21.) 17.
    in
    let* l0 = Sketch.line p0 p2
    and* l1 = Sketch.line p2 p1
    and* l2 = Sketch.line p1 p3
    and* l3 = Sketch.line p3 p0
    and* l4 = Sketch.line p4 p6
    and* l5 = Sketch.line p6 p5
    and* l6 = Sketch.line p5 p7
    and* l7 = Sketch.line p7 p4
    and* l8 = Sketch.line p8 p10
    and* l9 = Sketch.line p10 p9
    and* l10 = Sketch.line p9 p11
    and* l11 = Sketch.line p11 p8
    and* l12 = Sketch.line p12 p14
    and* l13 = Sketch.line p14 p13
    and* l14 = Sketch.line p13 p15
    and* l15 = Sketch.line p15 p12
    in
    let+ () =
      Sketch.constrain
        Sketch.[ horizontal l0;
                 vertical l1;
                 horizontal l2;
                 vertical l3;
                 horizontal l4;
                 vertical l5;
                 horizontal l6;
                 vertical l7;
                 horizontal l8;
                 vertical l9;
                 horizontal l10;
                 vertical l11;
                 horizontal l12;
                 vertical l13;
                 horizontal l14;
                 vertical l15 ]
    in
    Sketch.(loop [ p0; p2; p1; p3 ] + loop [ p6; p4; p7; p5 ] + loop [ p8; p10; p9; p11 ] + loop [ p14; p12; p15; p13 ])
  in
  let%feat poche2 =
    let h = 34. in
    Shape.(extrude ~h:(h +. 0.01) esquisse2 |> translate (Geom.V3.v 0. 0. (-0.01)) |> place plan2)
  in
  let%feat resultat2 = Shape.(extrusion1 - poche2) in
  let%feat cylindre3 = Shape.(cylinder ~r:14. ~h:2. () |> translate (Geom.V3.v 0. 0. 40.)) in
  let%feat resultat3 = Shape.(resultat2 + cylindre3) in
  let%feat cylindre4 = Shape.(cylinder ~r:2.5 ~h:12. () |> translate (Geom.V3.v 0. 0. 42.)) in
  let%feat resultat4 = Shape.(resultat3 + cylindre4) in
  let plan5 = Geom.Plane.xz in
  let%sketch esquisse5 =
    let open Sketch.Syntax in
    let* p0 = Sketch.point ~fixed:true (-4.) 2.
    and* p1 = Sketch.point 4. 10.
    and* p2 = Sketch.point 4. 2.
    and* p3 = Sketch.point (-4.) 10.
    in
    let* l0 = Sketch.line p0 p2
    and* l1 = Sketch.line p2 p1
    and* l2 = Sketch.line p1 p3
    and* l3 = Sketch.line p3 p0
    in
    let+ () =
      Sketch.constrain
        Sketch.[ horizontal l0;
                 vertical l1;
                 horizontal l2;
                 vertical l3 ]
    in
    Sketch.(loop [ p0; p2; p1; p3 ])
  in
  let%feat extrusion5 =
    Shape.(extrude ~h:23. esquisse5 |> place plan5)
  in
  let%feat resultat5 = Shape.(resultat4 + extrusion5) in
  let moteur = Part.make ~color:(140, 154, 168) "moteur" resultat5
      ~ports:[ ("pivot_manchon", Rim.frame cylindre3 1 |> Geom.Frame.shift ~z:2.);
        ("encastrement_etrier", Rim.frame cylindre3 1 |> Geom.Frame.shift ~z:37.) ] in
  let%feat cylindre6 = Shape.(cylinder ~r:5.5 ~h:12. ()) in
  let%feat cylindre7 = Shape.(cylinder ~r:12.5 ~h:20. () |> translate (Geom.V3.v 0. 0. 11.)) in
  let%feat resultat7 = Shape.(cylindre6 + cylindre7) in
  let%feat cylindre8 = Shape.(cylinder ~r:2.75 ~h:11.5 () |> translate (Geom.V3.v 0. 0. (-1.))) in
  let%feat resultat8 = Shape.(resultat7 - cylindre8) in
  let%feat cylindre9 = Shape.(cylinder ~r:8.2 ~h:16. () |> translate (Geom.V3.v 0. 0. 16.)) in
  let%feat resultat9 = Shape.(resultat8 - cylindre9) in
  let manchon = Part.make ~at:(Geom.Frame.at 44. 0. 0.) ~color:(220, 120, 40) "manchon" resultat9
      ~ports:[ ("pivot_manchon", Geom.Frame.flip (Rim.frame cylindre6 0));
        ("encastrement_arbre", Rim.frame cylindre7 1) ] in
  let plan10 = Geom.Plane.xz in
  let%sketch esquisse10 =
    let open Sketch.Syntax in
    let* p0 = Sketch.point ~fixed:true 0. 0.
    and* p1 = Sketch.point 8. 0.
    and* p2 = Sketch.point 8. 14.
    and* p3 = Sketch.point 14. 14.
    and* p4 = Sketch.point 14. 17.
    and* p5 = Sketch.point 9. 17.
    and* p6 = Sketch.point 9. 21.
    and* p7 = Sketch.point 7. 21.
    and* p8 = Sketch.point 7. 39.
    and* p9 = Sketch.point 4. 39.
    and* p10 = Sketch.point 4. 53.
    and* p11 = Sketch.point 0. 53.
    in
    let* l0 = Sketch.line p0 p1
    and* l1 = Sketch.line p1 p2
    and* l2 = Sketch.line p2 p3
    and* l3 = Sketch.line p3 p4
    and* l4 = Sketch.line p4 p5
    and* l5 = Sketch.line p5 p6
    and* l6 = Sketch.line p6 p7
    and* l7 = Sketch.line p7 p8
    and* l8 = Sketch.line p8 p9
    and* l9 = Sketch.line p9 p10
    and* l10 = Sketch.line p10 p11
    and* l11 = Sketch.line p11 p0
    in
    let+ () =
      Sketch.constrain
        Sketch.[ vdistance p1 p0 0.;
                 vertical l1;
                 horizontal l2;
                 vertical l3;
                 horizontal l4;
                 vertical l5;
                 horizontal l6;
                 vertical l7;
                 horizontal l8;
                 vertical l9;
                 hdistance p11 p0 0.;
                 horizontal l10 ]
    in
    Sketch.(loop [ p0; p1; p2; p3; p4; p5; p6; p7; p8; p9; p10; p11 ])
  in
  let%feat revolution10 =
    Shape.(revolve (esquisse10) |> rotate ~axis:Geom.V3.ex ~deg:(-90.) |> place plan10)
  in
  let arbre = Part.make ~at:(Geom.Frame.at 81. 0. 0.) ~color:(60, 130, 210) "arbre" revolution10
      ~ports:[ ("encastrement_arbre", Geom.Frame.flip (Rim.frame revolution10 2));
        ("encastrement_bague_int", Rim.frame revolution10 5);
        ("encastrement_pignon", Rim.frame revolution10 7) ] in
  let plan11 = Geom.Plane.xy in
  let%sketch esquisse11 =
    let open Sketch.Syntax in
    let* p0 = Sketch.point ~fixed:true 16. (-29.)
    and* p1 = Sketch.point 24. (-21.)
    and* p2 = Sketch.point 24. 21.
    and* p3 = Sketch.point 16. 29.
    and* p4 = Sketch.point (-16.) 29.
    and* p5 = Sketch.point (-24.) 21.
    and* p6 = Sketch.point (-24.) (-21.)
    and* p7 = Sketch.point (-16.) (-29.)
    in
    let* l0 = Sketch.line p0 p1
    and* l1 = Sketch.line p1 p2
    and* l2 = Sketch.line p2 p3
    and* l3 = Sketch.line p3 p4
    and* l4 = Sketch.line p4 p5
    and* l5 = Sketch.line p5 p6
    and* l6 = Sketch.line p6 p7
    and* l7 = Sketch.line p7 p0
    in
    let+ () =
      Sketch.constrain
        Sketch.[ vertical l1;
                 horizontal l3;
                 vertical l5;
                 horizontal l7 ]
    in
    Sketch.(loop [ p0; p1; p2; p3; p4; p5; p6; p7 ])
  in
  let%feat extrusion11 =
    Shape.(extrude ~h:11. esquisse11 |> place plan11)
  in
  let%feat cylindre12 = Shape.(cylinder ~r:17. ~h:9. () |> translate (Geom.V3.v 0. 0. 3.)) in
  let%feat resultat12 = Shape.(extrusion11 - cylindre12) in
  let%feat cylindre13 = Shape.(cylinder ~r:13. ~h:5. () |> translate (Geom.V3.v 0. 0. (-1.))) in
  let%feat resultat13 = Shape.(resultat12 - cylindre13) in
  let plan14 = Geom.Plane.offset 22. Geom.Plane.xz in
  let%sketch esquisse15 =
    let open Sketch.Syntax in
    let* p0 = Sketch.point ~fixed:true (-14.) 41.
    and* p1 = Sketch.point (-14.) 10.
    and* p2 = Sketch.point 14. 10.
    and* p3 = Sketch.point 14. 41.
    and* p4 = Sketch.point 0. 41.
    and* p5 = Sketch.point 0.19 55.
    in
    let* l0 = Sketch.line p0 p1
    and* l1 = Sketch.line p1 p2
    and* l2 = Sketch.line p2 p3
    in
    let* c0 = Sketch.circle p4 8.
    in
    let* a0 = Sketch.arc p4 p3 p5
    and* a1 = Sketch.arc p4 p5 p0
    in
    let+ () =
      Sketch.constrain
        Sketch.[ vertical l0;
                 horizontal l1;
                 vertical l2;
                 radius c0 8. ]
    in
    Sketch.(path [ pt p0; pt p1; pt p2; along a0; along a1 ] - disk c0)
  in
  let%feat extrusion15 =
    Shape.(extrude ~h:7. esquisse15 |> place plan14)
  in
  let%feat resultat15 = Shape.(resultat13 + extrusion15) in
  let%feat symetrie16 = Shape.(mirror ~normal:Geom.V3.ey extrusion15) in
  let%feat resultat16 = Shape.(resultat15 + symetrie16) in
  let etrier = Part.make ~at:(Geom.Frame.at 129. 0. 0.) ~color:(80, 170, 90) "étrier" resultat16
      ~ports:[ ("encastrement_etrier", Geom.Frame.flip (Rim.frame resultat13 4));
        ("encastrement_bague_ext", Rim.frame resultat13 6);
        ("encastrement_chapeau", Rim.frame resultat12 1);
        ("encastrement_palier", Rim.frame extrusion15 1) ] in
  let%feat cylindre17 = Shape.(cylinder ~r:16.8 ~h:8. ()) in
  let%feat cylindre18 = Shape.(cylinder ~r:12.3 ~h:10. () |> translate (Geom.V3.v 0. 0. (-1.))) in
  let%feat resultat18 = Shape.(cylindre17 - cylindre18) in
  let bague_ext = Part.make ~at:(Geom.Frame.at 180. 0. 0.) ~color:(200, 70, 70) "bague ext" resultat18
      ~ports:[ ("encastrement_bague_ext", Geom.Frame.flip (Rim.frame cylindre17 0)) ] in
  let%feat cylindre19 = Shape.(cylinder ~r:12. ~h:8. ()) in
  let%feat cylindre20 = Shape.(cylinder ~r:7.2 ~h:10. () |> translate (Geom.V3.v 0. 0. (-1.))) in
  let%feat resultat20 = Shape.(cylindre19 - cylindre20) in
  let bague_int = Part.make ~at:(Geom.Frame.at 219. 0. 0.) ~color:(150, 100, 190) "bague int" resultat20
      ~ports:[ ("encastrement_bague_int", Geom.Frame.flip (Rim.frame cylindre19 0)) ] in
  let%feat cylindre21 = Shape.(cylinder ~r:20. ~h:12. ()) in
  let%feat cylindre22 = Shape.(cylinder ~r:18. ~h:11. () |> translate (Geom.V3.v 0. 0. (-1.))) in
  let%feat resultat22 = Shape.(cylindre21 - cylindre22) in
  let%feat cylindre23 = Shape.(cylinder ~r:8. ~h:14. () |> translate (Geom.V3.v 0. 0. (-1.))) in
  let%feat resultat23 = Shape.(resultat22 - cylindre23) in
  let chapeau = Part.make ~at:(Geom.Frame.at 261. 0. 0.) ~color:(210, 170, 50) "chapeau" resultat23
      ~ports:[ ("encastrement_chapeau", Geom.Frame.flip (Rim.frame cylindre21 0)) ] in
  let%feat engrenage24 = Shape.(Cad_parts.Gear.bevel ~module_:1.25 ~teeth:16 ~mate:16 ~width:5. ~backlash:0.45 ~bore:8.4 ~hub:14. ~mount:20. ()) in
  let pignon = Part.make ~at:(Geom.Frame.at 302. 0. 0.) ~color:(70, 170, 170) "pignon" engrenage24
      ~ports:[ ("encastrement_pignon", Geom.Frame.flip (Rim.frame engrenage24 0)) ] in
  let%feat cylindre25 = Shape.(cylinder ~r:7.8 ~h:8. ()) in
  let%feat cylindre26 = Shape.(cylinder ~r:10. ~h:2. () |> translate (Geom.V3.v 0. 0. 7.)) in
  let%feat resultat26 = Shape.(cylindre25 + cylindre26) in
  let%feat cylindre27 = Shape.(cylinder ~r:3.75 ~h:11. () |> translate (Geom.V3.v 0. 0. (-1.))) in
  let%feat resultat27 = Shape.(resultat26 - cylindre27) in
  let palier = Part.make ~at:(Geom.Frame.at 333. 0. 0.) ~color:(140, 154, 168) "palier" resultat27
      ~ports:[ ("encastrement_palier", Geom.Frame.flip (Rim.frame cylindre26 0));
        ("pivot_axe", Rim.frame resultat27 7) ] in
  let%feat cylindre28 = Shape.(cylinder ~r:3.5 ~h:25. ()) in
  let axe = Part.make ~at:(Geom.Frame.at 357. 0. 0.) ~color:(220, 120, 40) "axe" cylindre28
      ~ports:[ ("pivot_axe", Rim.frame cylindre28 1);
        ("encastrement_roue", Rim.frame cylindre28 1 |> Geom.Frame.shift ~z:(-18.) ~deg:11.25);
        ("encastrement_galet", Rim.frame cylindre28 1 |> Geom.Frame.shift ~z:(-11.)) ] in
  let%feat engrenage29 = Shape.(Cad_parts.Gear.bevel ~module_:1.25 ~teeth:16 ~mate:16 ~width:5. ~backlash:0.45 ~bore:7.2 ~hub:14. ~mount:13. ()) in
  let roue = Part.make ~at:(Geom.Frame.at 382. 0. 0.) ~color:(60, 130, 210) "roue" engrenage29
      ~ports:[ ("encastrement_roue", Rim.frame engrenage29 0) ] in
  let%feat cylindre30 = Shape.(cylinder ~r:17. ~h:5. ()) in
  let%feat cylindre31 = Shape.(cylinder ~r:13. ~h:3. () |> translate (Geom.V3.v 0. 0. 4.)) in
  let%feat resultat31 = Shape.(cylindre30 + cylindre31) in
  let%feat cylindre32 = Shape.(cylinder ~r:3.6 ~h:9. () |> translate (Geom.V3.v 0. 0. (-1.))) in
  let%feat resultat32 = Shape.(resultat31 - cylindre32) in
  let galet = Part.make ~at:(Geom.Frame.at 420. 0. 0.) ~color:(80, 170, 90) "galet" resultat32
      ~ports:[ ("encastrement_galet", Rim.frame cylindre31 1) ] in
  Doc.return
    (Assembly.assemble
       [ moteur; manchon; arbre; etrier; bague_ext; bague_int; chapeau; pignon; palier; axe; roue; galet ]
       [ Joint.revolute ~name:"pivot_manchon" Part.(moteur @: "pivot_manchon") Part.(manchon @: "pivot_manchon");
         Joint.fixed ~name:"encastrement_arbre" Part.(manchon @: "encastrement_arbre") Part.(arbre @: "encastrement_arbre");
         Joint.fixed ~name:"encastrement_étrier" Part.(moteur @: "encastrement_etrier") Part.(etrier @: "encastrement_etrier");
         Joint.fixed ~name:"encastrement_bague ext" Part.(etrier @: "encastrement_bague_ext") Part.(bague_ext @: "encastrement_bague_ext");
         Joint.fixed ~name:"encastrement_bague int" Part.(arbre @: "encastrement_bague_int") Part.(bague_int @: "encastrement_bague_int");
         Joint.fixed ~name:"encastrement_chapeau" Part.(etrier @: "encastrement_chapeau") Part.(chapeau @: "encastrement_chapeau");
         Joint.fixed ~name:"encastrement_pignon" Part.(arbre @: "encastrement_pignon") Part.(pignon @: "encastrement_pignon");
         Joint.fixed ~name:"encastrement_palier" Part.(etrier @: "encastrement_palier") Part.(palier @: "encastrement_palier");
         Joint.revolute ~name:"pivot_axe" Part.(palier @: "pivot_axe") Part.(axe @: "pivot_axe");
         Joint.fixed ~name:"encastrement_roue" Part.(axe @: "encastrement_roue") Part.(roue @: "encastrement_roue");
         Joint.fixed ~name:"encastrement_galet" Part.(axe @: "encastrement_galet") Part.(galet @: "encastrement_galet") ])