open Cad
open Cad_mech

let model : Cad_mech.Assembly.t Doc.t =
  let%feat boite1 = Shape.(cube (Geom.V3.v 136. 34. 33.) |> translate (Geom.V3.v (-4.) (-17.) 30.)) in
  let%feat cylindre2 = Shape.(cylinder ~r:13.3 ~h:37. () |> translate (Geom.V3.v 16. 0. 28.)) in
  let%feat resultat2 = Shape.(boite1 - cylindre2) in
  let%feat reseau3 =
    Shape.(union (List.concat (List.init 4 (fun i -> List.init 1 (fun j ->
      cylindre2 |> translate (Geom.V3.v (float i *. 32.) (float j *. 10.) (0.)))))))
  in
  let%feat resultat3 = Shape.(resultat2 - reseau3) in
  let%feat boite4 = Shape.(cube (Geom.V3.v 8. 34. 31.) |> translate (Geom.V3.v (-4.) (-17.) 0.)) in
  let%feat resultat4 = Shape.(resultat3 + boite4) in
  let%feat reseau5 =
    Shape.(union (List.concat (List.init 5 (fun i -> List.init 1 (fun j ->
      boite4 |> translate (Geom.V3.v (float i *. 32.) (float j *. 10.) (0.)))))))
  in
  let%feat resultat5 = Shape.(resultat4 + reseau5) in
  let%feat cylindre6 = Shape.(cylinder ~r:9.5 ~h:150. () |> rotate ~axis:Geom.V3.ey ~deg:90. |> translate (Geom.V3.v (-11.) 0. 0.)) in
  let%feat resultat6 = Shape.(resultat5 - cylindre6) in
  let bati = Part.make ~color:(140, 154, 168) "bâti" resultat6
      ~ports:[ ("encastrement_coussinet", Rim.frame resultat6 28);
        ("encastrement_coussinet_2", Rim.frame resultat6 34);
        ("encastrement_coussinet_3", Rim.frame resultat6 36);
        ("encastrement_coussinet_4", Rim.frame resultat6 38);
        ("encastrement_coussinet_5", Rim.frame resultat6 40);
        ("glissiere_piston", Rim.frame resultat2 1 |> Geom.Frame.shift ~z:(-1.) ~deg:180.);
        ("glissiere_piston_2", Rim.frame resultat3 9 |> Geom.Frame.shift ~z:(-21.) ~deg:180.);
        ("glissiere_piston_3", Rim.frame resultat3 13 |> Geom.Frame.shift ~z:(-21.) ~deg:180.);
        ("glissiere_piston_4", Rim.frame resultat3 17 |> Geom.Frame.shift ~z:(-4.) ~deg:180.);
        ("encastrement_semelle", Face.on boite4 "bas" |> Geom.Frame.shift ~x:(-4.) ~y:17.) ] in
  let%feat boite7 = Shape.(cube (Geom.V3.v 136. 34. 6.) |> translate (Geom.V3.v (-4.) (-17.) (-33.))) in
  let%feat boite8 = Shape.(cube (Geom.V3.v 8. 34. 28.) |> translate (Geom.V3.v (-4.) (-17.) (-28.))) in
  let%feat resultat8 = Shape.(boite7 + boite8) in
  let%feat reseau9 =
    Shape.(union (List.concat (List.init 5 (fun i -> List.init 1 (fun j ->
      boite8 |> translate (Geom.V3.v (float i *. 32.) (float j *. 10.) (0.)))))))
  in
  let%feat resultat9 = Shape.(resultat8 + reseau9) in
  let%feat cylindre10 = Shape.(cylinder ~r:9.5 ~h:150. () |> rotate ~axis:Geom.V3.ey ~deg:90. |> translate (Geom.V3.v (-11.) 0. 0.)) in
  let%feat resultat10 = Shape.(resultat9 - cylindre10) in
  let semelle = Part.make ~at:(Geom.Frame.at 0. 80. 0.) ~color:(220, 120, 40) "semelle" resultat10
      ~ports:[ ("encastrement_semelle", Geom.Frame.flip (Face.on boite8 "haut" |> Geom.Frame.shift ~x:(-4.) ~y:(-17.))) ] in
  let%feat cylindre11 = Shape.(cylinder ~r:7. ~h:12. () |> translate (Geom.V3.v 0. 0. (-6.))) in
  let%feat reseau12 =
    Shape.(union (List.concat (List.init 5 (fun i -> List.init 1 (fun j ->
      cylindre11 |> translate (Geom.V3.v (0.) (float j *. 10.) (float i *. 32.)))))))
  in
  let%feat resultat12 = Shape.(cylindre11 + reseau12) in
  let%feat cylindre13 = Shape.(cylinder ~r:6. ~h:12. () |> translate (Geom.V3.v 0. 10. 10.)) in
  let%feat resultat13 = Shape.(resultat12 + cylindre13) in
  let%feat reseau14 =
    Shape.(union (List.concat (List.init 2 (fun i -> List.init 1 (fun j ->
      cylindre13 |> translate (Geom.V3.v (0.) (float j *. 10.) (float i *. 96.)))))))
  in
  let%feat resultat14 = Shape.(resultat13 + reseau14) in
  let%feat cylindre15 = Shape.(cylinder ~r:6. ~h:12. () |> translate (Geom.V3.v 0. (-10.) 42.)) in
  let%feat resultat15 = Shape.(resultat14 + cylindre15) in
  let%feat reseau16 =
    Shape.(union (List.concat (List.init 2 (fun i -> List.init 1 (fun j ->
      cylindre15 |> translate (Geom.V3.v (0.) (float j *. 10.) (float i *. 32.)))))))
  in
  let%feat resultat16 = Shape.(resultat15 + reseau16) in
  let plan17 = Geom.Plane.offset 5.5 Geom.Plane.xy in
  let%sketch esquisse18 =
    let open Sketch.Syntax in
    let* p0 = Sketch.point ~fixed:true (-7.) 16.
    and* p1 = Sketch.point (-4.) 18.
    and* p2 = Sketch.point 4. 18.
    and* p3 = Sketch.point 7. 16.
    and* p4 = Sketch.point 9. 0.
    and* p5 = Sketch.point 14. (-4.)
    and* p6 = Sketch.point 12. (-11.)
    and* p7 = Sketch.point 6. (-16.)
    and* p8 = Sketch.point (-6.) (-16.)
    and* p9 = Sketch.point (-12.) (-11.)
    and* p10 = Sketch.point (-14.) (-4.)
    and* p11 = Sketch.point (-9.) 0.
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
        Sketch.[ horizontal l1;
                 horizontal l7 ]
    in
    Sketch.(loop [ p1; p0; p11; p10; p9; p8; p7; p6; p5; p4; p3; p2 ])
  in
  let%feat extrusion18 =
    Shape.(extrude ~h:5. esquisse18 |> place plan17)
  in
  let%feat resultat18 = Shape.(resultat16 + extrusion18) in
  let%feat reseau19 =
    Shape.(union (List.concat (List.init 2 (fun i -> List.init 2 (fun j ->
      extrusion18 |> translate (Geom.V3.v (0.) (0.) (float i *. 16. +. float j *. 96.)))))))
  in
  let%feat resultat19 = Shape.(resultat18 + reseau19) in
  let plan20 = Geom.Plane.offset 37.5 Geom.Plane.xy in
  let%sketch esquisse21 =
    let open Sketch.Syntax in
    let* p0 = Sketch.point ~fixed:true (-7.) (-16.)
    and* p1 = Sketch.point (-4.) (-18.)
    and* p2 = Sketch.point 4. (-18.)
    and* p3 = Sketch.point ~fixed:true 6. (-16.)
    and* p4 = Sketch.point ~fixed:true 9. 0.
    and* p5 = Sketch.point 14. 4.
    and* p6 = Sketch.point 12. 11.
    and* p7 = Sketch.point ~fixed:true 7. 16.
    and* p8 = Sketch.point ~fixed:true (-7.) 16.
    and* p9 = Sketch.point (-12.) 11.
    and* p10 = Sketch.point (-14.) 4.
    and* p11 = Sketch.point ~fixed:true (-9.) 0.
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
        Sketch.[ horizontal l1 ]
    in
    Sketch.(loop [ p0; p1; p2; p3; p4; p5; p6; p7; p8; p9; p10; p11 ])
  in
  let%feat extrusion21 =
    Shape.(extrude ~h:5. esquisse21 |> place plan20)
  in
  let%feat resultat21 = Shape.(resultat19 + extrusion21) in
  let%feat reseau22 =
    Shape.(union (List.concat (List.init 4 (fun i -> List.init 1 (fun j ->
      extrusion21 |> translate (Geom.V3.v (0.) (float j *. 10.) (float i *. 16.)))))))
  in
  let%feat resultat22 = Shape.(resultat21 + reseau22) in
  let%feat cylindre23 = Shape.(cylinder ~r:7. ~h:4. () |> translate (Geom.V3.v 0. 0. (-9.))) in
  let%feat resultat23 = Shape.(resultat22 + cylindre23) in
  let%feat cylindre24 = Shape.(cylinder ~r:17. ~h:5. () |> translate (Geom.V3.v 0. 0. (-13.))) in
  let%feat resultat24 = Shape.(resultat23 + cylindre24) in
  let%feat cylindre25 = Shape.(cylinder ~r:1.6 ~h:7. () |> translate (Geom.V3.v 12. 0. (-14.))) in
  let%feat resultat25 = Shape.(resultat24 - cylindre25) in
  let%feat reseau26 =
    Shape.(union (List.init 8 (fun i -> cylindre25 |> rotate ~axis:Geom.V3.ez ~deg:(float i *. 45.))))
  in
  let%feat resultat26 = Shape.(resultat25 - reseau26) in
  let%feat cylindre27 = Shape.(cylinder ~r:5. ~h:20. () |> translate (Geom.V3.v 0. 0. 128.)) in
  let%feat resultat27 = Shape.(resultat26 + cylindre27) in
  let%feat cylindre28 = Shape.(cylinder ~r:4. ~h:28. () |> translate (Geom.V3.v 0. 0. 128.)) in
  let%feat resultat28 = Shape.(resultat27 + cylindre28) in
  let vilebrequin = Part.make ~at:(Geom.Frame.at 159. 0. 0.) ~color:(60, 130, 210) "vilebrequin" resultat28
      ~ports:[ ("pivot_bielle", Rim.frame resultat18 26 |> Geom.Frame.shift ~z:2.);
        ("pivot_bielle_2", Rim.frame resultat21 40 |> Geom.Frame.shift ~z:2.);
        ("pivot_bielle_3", Rim.frame resultat22 50 |> Geom.Frame.shift ~z:2.);
        ("pivot_bielle_4", Rim.frame resultat19 37 |> Geom.Frame.shift ~z:2.);
        ("pivot_vilebrequin", Rim.frame cylindre24 0) ] in
  let%feat cylindre29 = Shape.(cylinder ~r:9.4 ~h:8. ()) in
  let%feat cylindre30 = Shape.(cylinder ~r:7.25 ~h:10. () |> translate (Geom.V3.v 0. 0. (-1.))) in
  let%feat resultat30 = Shape.(cylindre29 - cylindre30) in
  let%feat boite31 = Shape.(cube (Geom.V3.v 20. 0.4 10.) |> translate (Geom.V3.v (-10.) (-0.2) (-1.))) in
  let%feat resultat31 = Shape.(resultat30 - boite31) in
  let coussinet = Part.make ~at:(Geom.Frame.at 196. 0. 0.) ~color:(80, 170, 90) "coussinet" resultat31
      ~ports:[ ("encastrement_coussinet", Rim.frame cylindre29 0);
        ("pivot_vilebrequin", Rim.frame cylindre29 0 |> Geom.Frame.shift ~z:9. ~deg:180.) ] in
  let plan32 = Geom.Plane.xy in
  let%sketch esquisse32 =
    let open Sketch.Syntax in
    let* p0 = Sketch.point ~fixed:true (-4.) 40.
    and* p1 = Sketch.point (-6.) 5.
    and* p2 = Sketch.point (-13.) 5.
    and* p3 = Sketch.point (-13.) (-5.)
    and* p4 = Sketch.point 13. (-5.)
    and* p5 = Sketch.point 13. 5.
    and* p6 = Sketch.point 6. 5.
    and* p7 = Sketch.point 4. 40.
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
        Sketch.[ horizontal l1;
                 vertical l2;
                 horizontal l3;
                 vertical l4;
                 horizontal l5;
                 horizontal l7 ]
    in
    Sketch.(loop [ p0; p1; p2; p3; p4; p5; p6; p7 ])
  in
  let%feat extrusion32 =
    Shape.(extrude ~h:7. esquisse32 |> place plan32)
  in
  let%feat cylindre33 = Shape.(cylinder ~r:10. ~h:7. ()) in
  let%feat resultat33 = Shape.(extrusion32 + cylindre33) in
  let%feat cylindre34 = Shape.(cylinder ~r:6. ~h:7. () |> translate (Geom.V3.v 0. 40. 0.)) in
  let%feat resultat34 = Shape.(resultat33 + cylindre34) in
  let%feat cylindre35 = Shape.(cylinder ~r:6.25 ~h:9. () |> translate (Geom.V3.v 0. 0. (-1.))) in
  let%feat resultat35 = Shape.(resultat34 - cylindre35) in
  let%feat cylindre36 = Shape.(cylinder ~r:3.25 ~h:9. () |> translate (Geom.V3.v 0. 40. (-1.))) in
  let%feat resultat36 = Shape.(resultat35 - cylindre36) in
  let%feat cylindre37 = Shape.(cylinder ~r:1.1 ~h:12. () |> rotate ~axis:Geom.V3.ex ~deg:(-90.) |> translate (Geom.V3.v 10. (-6.) 3.5)) in
  let%feat resultat37 = Shape.(resultat36 - cylindre37) in
  let%feat cylindre38 = Shape.(cylinder ~r:1.1 ~h:12. () |> rotate ~axis:Geom.V3.ex ~deg:(-90.) |> translate (Geom.V3.v (-10.) (-6.) 3.5)) in
  let%feat resultat38 = Shape.(resultat37 - cylindre38) in
  let%feat boite39 = Shape.(cube (Geom.V3.v 28. 0.4 9.) |> translate (Geom.V3.v (-14.) (-0.2) (-1.))) in
  let%feat resultat39 = Shape.(resultat38 - boite39) in
  let bielle = Part.make ~at:(Geom.Frame.at 229. 0. 0.) ~color:(200, 70, 70) "bielle" resultat39
      ~ports:[ ("pivot_axe", Rim.frame resultat36 13 |> Geom.Frame.shift ~z:5.);
        ("pivot_bielle", Geom.Frame.flip (Rim.frame resultat35 4));
        ("pivot_bielle_4", Geom.Frame.flip (Rim.frame cylindre33 0)) ] in
  let plan40 = Geom.Plane.xz in
  let%sketch esquisse40 =
    let open Sketch.Syntax in
    let* p0 = Sketch.point ~fixed:true 0. (-8.)
    and* p1 = Sketch.point 13. (-8.)
    and* p2 = Sketch.point 13. 3.
    and* p3 = Sketch.point 12. 3.
    and* p4 = Sketch.point 12. 4.
    and* p5 = Sketch.point 13. 4.
    and* p6 = Sketch.point 13. 6.
    and* p7 = Sketch.point 12. 6.
    and* p8 = Sketch.point 12. 7.
    and* p9 = Sketch.point 13. 7.
    and* p10 = Sketch.point 13. 9.
    and* p11 = Sketch.point 12. 9.
    and* p12 = Sketch.point 12. 10.
    and* p13 = Sketch.point 13. 10.
    and* p14 = Sketch.point 13. 12.
    and* p15 = Sketch.point 0. 12.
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
    and* l11 = Sketch.line p11 p12
    and* l12 = Sketch.line p12 p13
    and* l13 = Sketch.line p13 p14
    and* l14 = Sketch.line p14 p15
    and* l15 = Sketch.line p15 p0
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
    Sketch.(loop [ p0; p1; p2; p3; p4; p5; p6; p7; p8; p9; p10; p11; p12; p13; p14; p15 ])
  in
  let%feat revolution40 =
    Shape.(revolve (esquisse40) |> rotate ~axis:Geom.V3.ex ~deg:(-90.) |> place plan40)
  in
  let%feat sphere41 = Shape.(sphere ~r:30. |> translate (Geom.V3.v 0. 0. 40.)) in
  let%feat resultat41 = Shape.(revolution40 - sphere41) in
  let%feat boite42 = Shape.(cube (Geom.V3.v 8. 20. 16.) |> translate (Geom.V3.v (-4.) (-10.) (-9.))) in
  let%feat resultat42 = Shape.(resultat41 - boite42) in
  let%feat boite43 = Shape.(cube (Geom.V3.v 6. 28. 11.) |> translate (Geom.V3.v 9. (-14.) (-9.))) in
  let%feat resultat43 = Shape.(resultat42 - boite43) in
  let%feat boite44 = Shape.(cube (Geom.V3.v 6. 28. 11.) |> translate (Geom.V3.v (-15.) (-14.) (-9.))) in
  let%feat resultat44 = Shape.(resultat43 - boite44) in
  let%feat cylindre45 = Shape.(cylinder ~r:3.1 ~h:30. () |> rotate ~axis:Geom.V3.ey ~deg:90. |> translate (Geom.V3.v (-15.) 0. 0.)) in
  let%feat resultat45 = Shape.(resultat44 - cylindre45) in
  let piston = Part.make ~at:(Geom.Frame.at 265. 0. 0.) ~color:(150, 100, 190) "piston" resultat45
      ~ports:[ ("encastrement_axe", Rim.frame resultat45 16 |> Geom.Frame.shift ~z:(-0.5) ~deg:180.);
        ("glissiere_piston", Rim.frame revolution40 13);
        ("glissiere_piston_4", Rim.frame revolution40 9) ] in
  let%feat cylindre46 = Shape.(cylinder ~r:3. ~h:17. ()) in
  let%feat cylindre47 = Shape.(cylinder ~r:1.5 ~h:19. () |> translate (Geom.V3.v 0. 0. (-1.))) in
  let%feat resultat47 = Shape.(cylindre46 - cylindre47) in
  let axe = Part.make ~at:(Geom.Frame.at 291. 0. 0.) ~color:(210, 170, 50) "axe" resultat47
      ~ports:[ ("pivot_axe", Rim.frame cylindre46 1);
        ("encastrement_axe", Rim.frame resultat47 2) ] in
  let bielle_2 = Part.copy ~at:(Geom.Frame.at 265. 0. 0.) "bielle 2" bielle in
  let piston_2 = Part.copy "piston 2" piston in
  let axe_2 = Part.copy "axe 2" axe in
  let bielle_3 = Part.copy ~at:(Geom.Frame.at 301. 0. 0.) "bielle 3" bielle in
  let piston_3 = Part.copy "piston 3" piston in
  let axe_3 = Part.copy "axe 3" axe in
  let bielle_4 = Part.copy ~at:(Geom.Frame.at 337. 0. 0.) "bielle 4" bielle in
  let piston_4 = Part.copy "piston 4" piston in
  let axe_4 = Part.copy "axe 4" axe in
  let coussinet_2 = Part.copy ~at:(Geom.Frame.at 225. 0. 0.) "coussinet 2" coussinet in
  let coussinet_3 = Part.copy ~at:(Geom.Frame.at 254. 0. 0.) "coussinet 3" coussinet in
  let coussinet_4 = Part.copy ~at:(Geom.Frame.at 283. 0. 0.) "coussinet 4" coussinet in
  let coussinet_5 = Part.copy ~at:(Geom.Frame.at 312. 0. 0.) "coussinet 5" coussinet in
  Doc.return
    (Assembly.assemble
       [ bati; semelle; vilebrequin; coussinet; bielle; piston; axe; bielle_2; piston_2; axe_2; bielle_3; piston_3; axe_3; bielle_4; piston_4; axe_4; coussinet_2; coussinet_3; coussinet_4; coussinet_5 ]
       [ Joint.revolute ~name:"pivot_axe" Part.(bielle @: "pivot_axe") Part.(axe @: "pivot_axe");
         Joint.fixed ~name:"encastrement_axe" Part.(piston @: "encastrement_axe") Part.(axe @: "encastrement_axe");
         Joint.revolute ~name:"pivot_axe_2" Part.(bielle_2 @: "pivot_axe") Part.(axe_2 @: "pivot_axe");
         Joint.fixed ~name:"encastrement_axe_2" Part.(piston_2 @: "encastrement_axe") Part.(axe_2 @: "encastrement_axe");
         Joint.revolute ~name:"pivot_axe_3" Part.(bielle_3 @: "pivot_axe") Part.(axe_3 @: "pivot_axe");
         Joint.fixed ~name:"encastrement_axe_3" Part.(piston_3 @: "encastrement_axe") Part.(axe_3 @: "encastrement_axe");
         Joint.revolute ~name:"pivot_axe_4" Part.(bielle_4 @: "pivot_axe") Part.(axe_4 @: "pivot_axe");
         Joint.fixed ~name:"encastrement_axe_4" Part.(piston_4 @: "encastrement_axe") Part.(axe_4 @: "encastrement_axe");
         Joint.revolute ~name:"pivot_bielle" Part.(vilebrequin @: "pivot_bielle") Part.(bielle @: "pivot_bielle");
         Joint.revolute ~name:"pivot_bielle 2" Part.(vilebrequin @: "pivot_bielle_2") Part.(bielle_2 @: "pivot_bielle");
         Joint.revolute ~name:"pivot_bielle 3" Part.(vilebrequin @: "pivot_bielle_3") Part.(bielle_3 @: "pivot_bielle");
         Joint.revolute ~name:"pivot_bielle 4" Part.(vilebrequin @: "pivot_bielle_4") Part.(bielle_4 @: "pivot_bielle_4");
         Joint.fixed ~name:"encastrement_coussinet" Part.(bati @: "encastrement_coussinet") Part.(coussinet @: "encastrement_coussinet");
         Joint.fixed ~name:"encastrement_coussinet 2" Part.(bati @: "encastrement_coussinet_2") Part.(coussinet_2 @: "encastrement_coussinet");
         Joint.fixed ~name:"encastrement_coussinet 3" Part.(bati @: "encastrement_coussinet_3") Part.(coussinet_3 @: "encastrement_coussinet");
         Joint.fixed ~name:"encastrement_coussinet 4" Part.(bati @: "encastrement_coussinet_4") Part.(coussinet_4 @: "encastrement_coussinet");
         Joint.fixed ~name:"encastrement_coussinet 5" Part.(bati @: "encastrement_coussinet_5") Part.(coussinet_5 @: "encastrement_coussinet");
         Joint.revolute ~name:"pivot_vilebrequin" Part.(coussinet @: "pivot_vilebrequin") Part.(vilebrequin @: "pivot_vilebrequin");
         Joint.prismatic ~name:"glissiere_piston" ~limits:((-21.), 1.) Part.(bati @: "glissiere_piston") Part.(piston @: "glissiere_piston");
         Joint.prismatic ~name:"glissiere_piston 2" ~limits:((-1.), 21.) Part.(bati @: "glissiere_piston_2") Part.(piston_2 @: "glissiere_piston");
         Joint.prismatic ~name:"glissiere_piston 3" ~limits:((-1.), 21.) Part.(bati @: "glissiere_piston_3") Part.(piston_3 @: "glissiere_piston");
         Joint.prismatic ~name:"glissiere_piston 4" ~limits:((-21.), 1.) Part.(bati @: "glissiere_piston_4") Part.(piston_4 @: "glissiere_piston_4");
         Joint.fixed ~name:"encastrement_semelle" Part.(bati @: "encastrement_semelle") Part.(semelle @: "encastrement_semelle") ])