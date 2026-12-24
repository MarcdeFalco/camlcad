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
  let support = Part.make ~color:(140, 154, 168) "support" resultat10 in
  let%feat cylindre11 = Shape.(cylinder ~r:3. ~h:108. () |> translate (Geom.V3.v 0. 0. (-54.))) in
  let%feat cylindre12 = Shape.(cylinder ~r:5. ~h:82. () |> translate (Geom.V3.v 0. 0. (-41.))) in
  let%feat resultat12 = Shape.(cylindre11 + cylindre12) in
  let%feat filetage13 = Shape.(Cad_parts.Thread.rod ~d:14. ~pitch:2. ~h:64. () |> translate (Geom.V3.v 0. 0. (-32.))) in
  let%feat resultat13 = Shape.(resultat12 + filetage13) in
  let barre = Part.make ~color:(220, 120, 40) "barre" resultat13 in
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
  let rotule = Part.make ~at:(Geom.Frame.at 47. 0. 0.) ~color:(60, 130, 210) "rotule" resultat16 in
  Doc.return
    (Assembly.assemble
       [ support; barre; rotule ]
       [])