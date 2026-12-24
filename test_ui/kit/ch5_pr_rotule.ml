(* Black Book ch. 5, Practice (rotule) : pièce telle que la construit le scénario tuto_rotule.spec.js au clic. *)
open Cad

(* Commencez par « Esquisse » ou « Boîte » dans la barre d'outils. *)
let model : Shape.t Doc.t =
  let plan1 = Geom.Plane.xy in
  let%sketch esquisse1 =
    let open Sketch.Syntax in
    let* p0 = Sketch.point ~fixed:true 0. 0.
    in
    let* c0 = Sketch.circle p0 10.
    in
    let+ () =
      Sketch.constrain
        Sketch.[ radius c0 10. ]
    in
    Sketch.(disk c0)
  in
  let%feat extrusion1 =
    Shape.(extrude ~h:60. esquisse1 |> place plan1)
  in
  let plan2 = Face.frame extrusion1 1 in
  let%sketch esquisse2 =
    let open Sketch.Syntax in
    let* p0 = Sketch.point ~fixed:true 0. 0.
    and* p1 = Sketch.point 12.7 (-7.33)
    and* p2 = Sketch.point 12.7 7.33
    and* p3 = Sketch.point 0. 14.66
    and* p4 = Sketch.point (-12.7) 7.33
    and* p5 = Sketch.point (-12.7) (-7.33)
    and* p6 = Sketch.point 0. (-14.66)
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
                 point_line_distance p0 l0 12.7 ]
    in
    Sketch.(loop [ p1; p2; p3; p4; p5; p6 ])
  in
  let%feat extrusion2 =
    Shape.(extrude ~h:15. esquisse2 |> place plan2)
  in
  let%feat resultat2 = Shape.(extrusion1 + extrusion2) in
  let plan3 = Face.frame extrusion2 1 in
  let%sketch esquisse3 =
    let open Sketch.Syntax in
    let* p0 = Sketch.point ~fixed:true 0. 0.
    in
    let* c0 = Sketch.circle p0 8.5
    in
    let+ () =
      Sketch.constrain
        Sketch.[ radius c0 8.5 ]
    in
    Sketch.(disk c0)
  in
  let%feat extrusion3 =
    Shape.(extrude ~h:3. esquisse3 |> place plan3)
  in
  let%feat resultat3 = Shape.(resultat2 + extrusion3) in
  let%feat sphere4 = Shape.(sphere ~r:18.75 |> translate (Geom.V3.v 0. 0. 94.7)) in
  let%feat resultat4 = Shape.(resultat3 + sphere4) in
  Doc.return resultat4