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
  let bati = Part.make ~color:(140, 154, 168) "bâti" resultat6 in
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
  let semelle = Part.make ~color:(220, 120, 40) "semelle" resultat10 in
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
  let vilebrequin = Part.make ~at:(Geom.Frame.at 159. 0. 0.) ~color:(60, 130, 210) "vilebrequin" resultat28 in
  Doc.return
    (Assembly.assemble
       [ bati; semelle; vilebrequin ]
       [])