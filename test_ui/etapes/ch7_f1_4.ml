open Cad
open Cad_mech

let model : Cad_mech.Assembly.t Doc.t =
  let plan1 = Geom.Plane.xy in
  let%sketch esquisse1 =
    let open Sketch.Syntax in
    let* p0 = Sketch.point ~fixed:true 0. 0.
    in
    let* c0 = Sketch.circle p0 30.
    in
    let+ () =
      Sketch.constrain
        Sketch.[ radius c0 30. ]
    in
    Sketch.(disk c0)
  in
  let%feat extrusion1 =
    Shape.(extrude ~h:50. esquisse1 |> place plan1)
  in
  let plan2 = Geom.Plane.offset 15. Geom.Plane.xy in
  let%sketch esquisse3 =
    let open Sketch.Syntax in
    let* p0 = Sketch.point ~fixed:true 0. 0.
    in
    let* c0 = Sketch.circle p0 25.
    and* c1 = Sketch.circle p0 35.
    in
    let+ () =
      Sketch.constrain
        Sketch.[ radius c0 25.;
                 radius c1 35. ]
    in
    Sketch.(disk c1 - disk c0)
  in
  let%feat poche3 =
    Shape.(extrude ~h:20. esquisse3 |> place plan2)
  in
  let%feat resultat3 = Shape.(extrusion1 - poche3) in
  let plan4 = Geom.Plane.xz in
  let%sketch esquisse4 =
    let open Sketch.Syntax in
    let* p0 = Sketch.point ~fixed:true (-20.) 0.
    and* p1 = Sketch.point (-95.) 0.
    and* p2 = Sketch.point (-95.) 6.
    and* p3 = Sketch.point ~fixed:true (-30.) 50.
    and* p4 = Sketch.point (-20.) 50.
    in
    let* l0 = Sketch.line p0 p1
    and* l1 = Sketch.line p1 p2
    and* l2 = Sketch.line p2 p3
    and* l3 = Sketch.line p3 p4
    and* l4 = Sketch.line p4 p0
    in
    let+ () =
      Sketch.constrain
        Sketch.[ horizontal l0;
                 vertical l1;
                 horizontal l3;
                 vertical l4 ]
    in
    Sketch.(loop [ p1; p0; p4; p3; p2 ])
  in
  let%feat extrusion4 =
    let h = 44. in
    Shape.(extrude ~h:h esquisse4 |> translate (Geom.V3.v 0. 0. (-. h /. 2.)) |> place plan4)
  in
  let%feat resultat4 = Shape.(resultat3 + extrusion4) in
  let plan5 = Geom.Plane.xz in
  let%sketch esquisse5 =
    let open Sketch.Syntax in
    let* p0 = Sketch.point ~fixed:true (-88.) 7.
    and* p1 = Sketch.point (-36.) 58.
    and* p2 = Sketch.point (-36.) 7.
    and* p3 = Sketch.point (-88.) 58.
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
  let%feat poche5 =
    let h = 34. in
    Shape.(extrude ~h:h esquisse5 |> translate (Geom.V3.v 0. 0. (-. h /. 2.)) |> place plan5)
  in
  let%feat resultat5 = Shape.(resultat4 - poche5) in
  let plan6 = Geom.Plane.xy in
  let%sketch esquisse6 =
    let open Sketch.Syntax in
    let* p0 = Sketch.point ~fixed:true 0. 0.
    in
    let* c0 = Sketch.circle p0 18.
    in
    let+ () =
      Sketch.constrain
        Sketch.[ radius c0 18. ]
    in
    Sketch.(disk c0)
  in
  let%feat extrusion6 =
    Shape.(extrude ~h:51.5 esquisse6 |> place plan6)
  in
  let%feat resultat6 = Shape.(resultat5 + extrusion6) in
  let plan7 = Geom.Plane.xz in
  let%sketch esquisse7 =
    let open Sketch.Syntax in
    let* p0 = Sketch.point ~fixed:true 0. 25.
    in
    let* c0 = Sketch.circle p0 10.
    in
    let+ () =
      Sketch.constrain
        Sketch.[ radius c0 10. ]
    in
    Sketch.(disk c0)
  in
  let%feat extrusion7 =
    let h = 54. in
    Shape.(extrude ~h:h esquisse7 |> translate (Geom.V3.v 0. 0. (-. h /. 2.)) |> place plan7)
  in
  let%feat resultat7 = Shape.(resultat6 + extrusion7) in
  let plan8 = Geom.Plane.xy in
  let%sketch esquisse8 =
    let open Sketch.Syntax in
    let* p0 = Sketch.point ~fixed:true 0. 0.
    in
    let* c0 = Sketch.circle p0 15.
    in
    let+ () =
      Sketch.constrain
        Sketch.[ radius c0 15. ]
    in
    Sketch.(disk c0)
  in
  let%feat poche8 =
    let h = 60. in
    Shape.(extrude ~h:(h +. 0.01) esquisse8 |> translate (Geom.V3.v 0. 0. (-0.01)) |> place plan8)
  in
  let%feat resultat8 = Shape.(resultat7 - poche8) in
  let plan9 = Geom.Plane.xy in
  let%sketch esquisse9 =
    let open Sketch.Syntax in
    let* p0 = Sketch.point ~fixed:true (-72.) 0.
    and* p1 = Sketch.point (-47.) 0.
    in
    let* c0 = Sketch.circle p0 8.
    and* c1 = Sketch.circle p1 5.
    in
    let+ () =
      Sketch.constrain
        Sketch.[ radius c0 8.;
                 radius c1 5. ]
    in
    Sketch.(disk c0 + disk c1)
  in
  let%feat poche9 =
    let h = 10. in
    Shape.(extrude ~h:(h +. 0.01) esquisse9 |> translate (Geom.V3.v 0. 0. (-0.01)) |> place plan9)
  in
  let%feat resultat9 = Shape.(resultat8 - poche9) in
  let%feat filetage10 = Shape.(Cad_parts.Thread.tap ~d:14. ~pitch:2. ~h:64. ~clearance:0.4 () |> rotate ~axis:Geom.V3.ex ~deg:(-90.) |> translate (Geom.V3.v 0. (-32.) 25.)) in
  let%feat resultat10 = Shape.(resultat9 - filetage10) in
  let support = Part.make ~color:(140, 154, 168) "support" resultat10
      ~ports:[ ("pivot_barre", Geom.Frame.between (Rim.frame extrusion7 1) (Rim.frame extrusion7 0)) ] in
  let%feat cylindre11 = Shape.(cylinder ~r:3. ~h:108. () |> translate (Geom.V3.v 0. 0. (-54.))) in
  let%feat cylindre12 = Shape.(cylinder ~r:5. ~h:82. () |> translate (Geom.V3.v 0. 0. (-41.))) in
  let%feat resultat12 = Shape.(cylindre11 + cylindre12) in
  let%feat filetage13 = Shape.(Cad_parts.Thread.rod ~d:14. ~pitch:2. ~h:64. () |> translate (Geom.V3.v 0. 0. (-32.))) in
  let%feat resultat13 = Shape.(resultat12 + filetage13) in
  let barre = Part.make ~color:(220, 120, 40) "barre" resultat13
      ~ports:[ ("pivot_barre", Geom.Frame.flip (Geom.Frame.between (Rim.frame cylindre11 1) (Rim.frame cylindre11 0)));
        ("encastrement_rotule", Rim.frame cylindre12 0);
        ("pivot_rotule_2", Rim.frame cylindre12 1) ] in
  let%feat sphere14 = Shape.(sphere ~r:7.) in
  let plan15 = Geom.Plane.xy in
  let%sketch esquisse15 =
    let open Sketch.Syntax in
    let* p0 = Sketch.point ~fixed:true 0. 0.
    in
    let* c0 = Sketch.circle p0 8.
    in
    let+ () =
      Sketch.constrain
        Sketch.[ radius c0 8. ]
    in
    Sketch.(disk c0)
  in
  let%feat extrusion15 =
    let h = 10. in
    Shape.(extrude ~h:h esquisse15 |> translate (Geom.V3.v 0. 0. (-. h /. 2.)) |> place plan15)
  in
  let%feat resultat15 = Shape.(sphere14 * extrusion15) in
  let%feat percage16 =
    let repere = Face.on extrusion15 "haut" in
    Shape.((cylinder ~r:3.2 ~h:1000.01 () |> translate (Geom.V3.v 0. 0. (-1000.))) |> translate (Geom.V3.v 0. 0. 0.) |> place repere)
  in
  let%feat resultat16 = Shape.(resultat15 - percage16) in
  let rotule = Part.make ~at:(Geom.Frame.at 47. (-70.) 0.) ~color:(60, 130, 210) "rotule" resultat16
      ~ports:[ ("encastrement_rotule", Geom.Frame.flip (Rim.frame percage16 1 |> Geom.Frame.shift ~z:(-0.01)));
        ("pivot_verin", Rim.frame resultat16 2 |> Geom.Frame.shift ~z:(-1.));
        ("pivot_rotule_2", Geom.Frame.flip (Rim.frame resultat16 2)) ] in
  let plan17 = Geom.Plane.xz in
  let%sketch esquisse17 =
    let open Sketch.Syntax in
    let* p0 = Sketch.point ~fixed:true 0. 0.
    in
    let* c0 = Sketch.circle p0 11.
    in
    let+ () =
      Sketch.constrain
        Sketch.[ radius c0 11. ]
    in
    Sketch.(disk c0)
  in
  let%feat extrusion17 =
    let h = 8. in
    Shape.(extrude ~h:h esquisse17 |> translate (Geom.V3.v 0. 0. (-. h /. 2.)) |> place plan17)
  in
  let plan18 = Geom.Plane.xz in
  let%sketch esquisse18 =
    let open Sketch.Syntax in
    let* p0 = Sketch.point ~fixed:true 0.47 (-10.99)
    and* p1 = Sketch.point 20. 11.
    and* p2 = Sketch.point 20. (-10.99)
    and* p3 = Sketch.point 0.47 11.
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
  let%feat extrusion18 =
    let h = 8. in
    Shape.(extrude ~h:h esquisse18 |> translate (Geom.V3.v 0. 0. (-. h /. 2.)) |> place plan18)
  in
  let%feat resultat18 = Shape.(extrusion17 + extrusion18) in
  let plan19 = Geom.Plane.offset 18. Geom.Plane.yz in
  let%sketch esquisse20 =
    let open Sketch.Syntax in
    let* p0 = Sketch.point ~fixed:true 0. 0.
    in
    let* c0 = Sketch.circle p0 18.
    in
    let+ () =
      Sketch.constrain
        Sketch.[ radius c0 18. ]
    in
    Sketch.(disk c0)
  in
  let%feat extrusion20 =
    Shape.(extrude ~h:95. esquisse20 |> place plan19)
  in
  let%feat resultat20 = Shape.(resultat18 + extrusion20) in
  let plan21 = Geom.Plane.offset 108. Geom.Plane.yz in
  let%sketch esquisse22 =
    let open Sketch.Syntax in
    let* p0 = Sketch.point ~fixed:true 0. 0.
    in
    let* c0 = Sketch.circle p0 21.
    in
    let+ () =
      Sketch.constrain
        Sketch.[ radius c0 21. ]
    in
    Sketch.(disk c0)
  in
  let%feat extrusion22 =
    Shape.(extrude ~h:5. esquisse22 |> place plan21)
  in
  let%feat resultat22 = Shape.(resultat20 + extrusion22) in
  let plan23 = Geom.Plane.xy in
  let%sketch esquisse23 =
    let open Sketch.Syntax in
    let* p0 = Sketch.point ~fixed:true 40. 0.
    in
    let* c0 = Sketch.circle p0 8.
    in
    let+ () =
      Sketch.constrain
        Sketch.[ radius c0 8. ]
    in
    Sketch.(disk c0)
  in
  let%feat extrusion23 =
    Shape.(extrude ~h:32. esquisse23 |> place plan23)
  in
  let%feat resultat23 = Shape.(resultat22 + extrusion23) in
  let plan24 = Geom.Plane.offset 32. Geom.Plane.xy in
  let%sketch esquisse25 =
    let open Sketch.Syntax in
    let* p0 = Sketch.point ~fixed:true 40. 0.
    and* p1 = Sketch.point 51.39 (-0.04)
    and* p2 = Sketch.point 45.73 9.85
    and* p3 = Sketch.point 34.34 9.89
    and* p4 = Sketch.point 28.61 0.04
    and* p5 = Sketch.point 34.27 (-9.85)
    and* p6 = Sketch.point 45.66 (-9.89)
    in
    let* l0 = Sketch.line p1 p2
    and* l1 = Sketch.line p2 p3
    and* l2 = Sketch.line p3 p4
    and* l3 = Sketch.line p4 p5
    and* l4 = Sketch.line p5 p6
    and* l5 = Sketch.line p6 p1
    and* l6 = Sketch.line p0 p1
    and* l7 = Sketch.line p0 p2
    and* l8 = Sketch.line p0 p3
    and* l9 = Sketch.line p0 p4
    and* l10 = Sketch.line p0 p5
    and* l11 = Sketch.line p0 p6
    in
    let+ () =
      Sketch.constrain
        Sketch.[ equal_length l0 l1;
                 equal_length l6 l7;
                 equal_length l0 l2;
                 equal_length l6 l8;
                 equal_length l0 l3;
                 equal_length l6 l9;
                 equal_length l0 l4;
                 equal_length l6 l10;
                 equal_length l0 l5;
                 equal_length l6 l11;
                 length l6 11.39 ]
    in
    Sketch.(loop [ p1; p2; p3; p4; p5; p6 ])
  in
  let%feat extrusion25 =
    Shape.(extrude ~h:5. esquisse25 |> place plan24)
  in
  let%feat resultat25 = Shape.(resultat23 + extrusion25) in
  let plan26 = Geom.Plane.xy in
  let%sketch esquisse26 =
    let open Sketch.Syntax in
    let* p0 = Sketch.point ~fixed:true 88. 0.
    and* p1 = Sketch.point 101.83 0.63
    and* p2 = Sketch.point 94.37 12.29
    and* p3 = Sketch.point 80.54 11.66
    and* p4 = Sketch.point 74.17 (-0.63)
    and* p5 = Sketch.point 81.63 (-12.29)
    and* p6 = Sketch.point 95.46 (-11.66)
    in
    let* l0 = Sketch.line p1 p2
    and* l1 = Sketch.line p2 p3
    and* l2 = Sketch.line p3 p4
    and* l3 = Sketch.line p4 p5
    and* l4 = Sketch.line p5 p6
    and* l5 = Sketch.line p6 p1
    and* l6 = Sketch.line p0 p1
    and* l7 = Sketch.line p0 p2
    and* l8 = Sketch.line p0 p3
    and* l9 = Sketch.line p0 p4
    and* l10 = Sketch.line p0 p5
    and* l11 = Sketch.line p0 p6
    in
    let+ () =
      Sketch.constrain
        Sketch.[ equal_length l0 l1;
                 equal_length l6 l7;
                 equal_length l0 l2;
                 equal_length l6 l8;
                 equal_length l0 l3;
                 equal_length l6 l9;
                 equal_length l0 l4;
                 equal_length l6 l10;
                 equal_length l0 l5;
                 equal_length l6 l11;
                 length l6 13.84 ]
    in
    Sketch.(loop [ p1; p2; p3; p4; p5; p6 ])
  in
  let%feat extrusion26 =
    Shape.(extrude ~h:32. esquisse26 |> place plan26)
  in
  let%feat resultat26 = Shape.(resultat25 + extrusion26) in
  let%feat percage27 =
    let repere = Face.on extrusion23 "haut" in
    Shape.((cylinder ~r:4.2 ~h:8.01 () |> translate (Geom.V3.v 0. 0. (-8.))) |> translate (Geom.V3.v 88. 0. 0.) |> place repere)
  in
  let%feat resultat27 = Shape.(resultat26 - percage27) in
  let%feat percage28 =
    let repere = Face.on extrusion25 "haut" in
    Shape.((cylinder ~r:4. ~h:25.01 () |> translate (Geom.V3.v 0. 0. (-25.))) |> translate (Geom.V3.v 40. 0. 0.) |> place repere)
  in
  let%feat resultat28 = Shape.(resultat27 - percage28) in
  let%feat percage29 =
    let repere = Face.on extrusion20 "haut" in
    Shape.((cylinder ~r:5.3 ~h:90.01 () |> translate (Geom.V3.v 0. 0. (-90.))) |> translate (Geom.V3.v 0. 0. 0.) |> place repere)
  in
  let%feat resultat29 = Shape.(resultat28 - percage29) in
  let%feat percage30 =
    let repere = Face.on extrusion17 "haut" in
    Shape.((cylinder ~r:7.2 ~h:1000.01 () |> translate (Geom.V3.v 0. 0. (-1000.))) |> translate (Geom.V3.v 0. 0. 0.) |> place repere)
  in
  let%feat resultat30 = Shape.(resultat29 - percage30) in
  let verin = Part.make ~at:(Geom.Frame.at 75. 0. 0.) ~color:(80, 170, 90) "vérin" resultat30
      ~ports:[ ("pivot_verin", Rim.frame percage30 1 |> Geom.Frame.shift ~z:(-0.01));
        ("encastrement_coude", Rim.frame percage27 1 |> Geom.Frame.shift ~z:(-0.01) |> Geom.Frame.shift ~z:(-8.));
        ("glissiere_tige", Rim.frame percage29 1 |> Geom.Frame.shift ~z:(-0.01)) ] in
  let%feat tuyau31 =
    Shape.((sweep (Profile.circle ~r:4.) [ Geom.V3.v 0. (-8.) 0.; Geom.V3.v 0. 5. 0.; Geom.V3.v 0.03 5.61 0.; Geom.V3.v 0.11 6.22 0.; Geom.V3.v 0.24 6.81 0.; Geom.V3.v 0.42 7.39 0.; Geom.V3.v 0.66 7.96 0.; Geom.V3.v 0.94 8.5 0.; Geom.V3.v 1.27 9.02 0.; Geom.V3.v 1.64 9.5 0.; Geom.V3.v 2.05 9.95 0.; Geom.V3.v 2.5 10.36 0.; Geom.V3.v 2.98 10.73 0.; Geom.V3.v 3.5 11.06 0.; Geom.V3.v 4.04 11.34 0.; Geom.V3.v 4.61 11.58 0.; Geom.V3.v 5.19 11.76 0.; Geom.V3.v 5.78 11.89 0.; Geom.V3.v 6.39 11.97 0.; Geom.V3.v 7. 12. 0.; Geom.V3.v 12. 12. 0. ] - sweep (Profile.circle ~r:2.8) [ Geom.V3.v 0. (-8.01) 0.; Geom.V3.v 0. 5. 0.; Geom.V3.v 0.03 5.61 0.; Geom.V3.v 0.11 6.22 0.; Geom.V3.v 0.24 6.81 0.; Geom.V3.v 0.42 7.39 0.; Geom.V3.v 0.66 7.96 0.; Geom.V3.v 0.94 8.5 0.; Geom.V3.v 1.27 9.02 0.; Geom.V3.v 1.64 9.5 0.; Geom.V3.v 2.05 9.95 0.; Geom.V3.v 2.5 10.36 0.; Geom.V3.v 2.98 10.73 0.; Geom.V3.v 3.5 11.06 0.; Geom.V3.v 4.04 11.34 0.; Geom.V3.v 4.61 11.58 0.; Geom.V3.v 5.19 11.76 0.; Geom.V3.v 5.78 11.89 0.; Geom.V3.v 6.39 11.97 0.; Geom.V3.v 7. 12. 0.; Geom.V3.v 12.01 12. 0. ]) |> place (Geom.Plane.xz))
  in
  let coude = Part.make ~at:(Geom.Frame.at 202. 0. 0.) ~color:(200, 70, 70) "coude" tuyau31
      ~ports:[ ("encastrement_coude", Geom.Frame.flip (Geom.Frame.make ~origin:(Geom.V3.v 0. 0. (-8.)) ~x:(Geom.V3.v 1. 0. 0.) ~z:(Geom.V3.v 0. 0. (-1.)))) ] in
  let%feat cylindre32 = Shape.(cylinder ~r:5. ~h:100. ()) in
  let%feat filetage33 = Shape.(Cad_parts.Thread.rod ~d:10. ~pitch:1.5 ~h:25. () |> translate (Geom.V3.v 0. 0. 99.)) in
  let%feat resultat33 = Shape.(cylindre32 + filetage33) in
  let tige = Part.make ~at:(Geom.Frame.at 229. 0. 0.) ~color:(150, 100, 190) "tige" resultat33
      ~ports:[ ("glissiere_tige", Geom.Frame.flip (Rim.frame cylindre32 0)) ] in
  let rotule_2 = Part.copy ~at:(Geom.Frame.make ~origin:(Geom.V3.v 198. (-46.) 25.) ~x:(Geom.V3.v 1. 0. 0.) ~z:(Geom.V3.v 0. 1. 0.)) "rotule 2" rotule in
  let verin_2 = Part.copy "vérin 2" verin in
  let coude_2 = Part.copy "coude 2" coude in
  let tige_2 = Part.copy "tige 2" tige in
  Doc.return
    (Assembly.assemble
       [ support; barre; rotule; verin; coude; tige; rotule_2; verin_2; coude_2; tige_2 ]
       [ Joint.revolute ~name:"pivot_barre" Part.(support @: "pivot_barre") Part.(barre @: "pivot_barre");
         Joint.fixed ~name:"encastrement_rotule" Part.(barre @: "encastrement_rotule") Part.(rotule @: "encastrement_rotule");
         Joint.revolute ~name:"pivot_vérin" Part.(rotule @: "pivot_verin") Part.(verin @: "pivot_verin");
         Joint.fixed ~name:"encastrement_coude" Part.(verin @: "encastrement_coude") Part.(coude @: "encastrement_coude");
         Joint.prismatic ~name:"glissiere_tige" ~limits:((-85.), (-15.)) ~init:(-60.) Part.(verin @: "glissiere_tige") Part.(tige @: "glissiere_tige");
         Joint.revolute ~name:"pivot_vérin_2" Part.(rotule_2 @: "pivot_verin") Part.(verin_2 @: "pivot_verin");
         Joint.fixed ~name:"encastrement_coude_2" Part.(verin_2 @: "encastrement_coude") Part.(coude_2 @: "encastrement_coude");
         Joint.prismatic ~name:"glissiere_tige_2" ~limits:((-85.), (-15.)) ~init:(-60.) Part.(verin_2 @: "glissiere_tige") Part.(tige_2 @: "glissiere_tige");
         Joint.revolute ~name:"pivot_rotule 2" ~limits:((-540.), 540.) Part.(barre @: "pivot_rotule_2") Part.(rotule_2 @: "pivot_rotule_2") ])