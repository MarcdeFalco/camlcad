(* Black Book ch. 5, Practical 1 (bague à trou de serrure) : pièce telle que la construit le scénario tuto_humain_practical1.spec.js au clic. *)
open Cad

(* Commencez par « Esquisse » ou « Boîte » dans la barre d'outils. *)
let model : Shape.t Doc.t =
  let plan1 = Geom.Plane.xy in
  let%sketch esquisse1 =
    let open Sketch.Syntax in
    let* p0 = Sketch.point ~fixed:true 0. 0.
    and* p1 = Sketch.point (-2.5) (-12.5)
    and* p2 = Sketch.point 2.5 (-12.5)
    and* p3 = Sketch.point 2.5 12.5
    and* p4 = Sketch.point (-2.5) 12.5
    and* p5 = Sketch.point (-2.5) 9.68
    and* p6 = Sketch.point 2.5 9.68
    and* p7 = Sketch.point (-2.5) (-9.68)
    and* p8 = Sketch.point 2.5 (-9.68)
    in
    let* l0 = Sketch.line p1 p2
    and* l1 = Sketch.line p2 p8
    and* l2 = Sketch.line p3 p4
    and* l3 = Sketch.line p4 p5
    and* l4 = Sketch.line p1 p3
    and* l5 = Sketch.line p6 p3
    and* l6 = Sketch.line p7 p1
    in
    let* c0 = Sketch.circle p0 25.
    in
    let* a0 = Sketch.arc p0 p5 p7
    and* a1 = Sketch.arc p0 p8 p6
    in
    let+ () =
      Sketch.constrain
        Sketch.[ radius c0 25.;
                 horizontal l0;
                 vertical l1;
                 horizontal l2;
                 vertical l3;
                 midpoint p0 l4;
                 length l0 5.;
                 vertical l5;
                 arc_radius a0 10.;
                 vertical l6;
                 arc_radius a1 10. ]
    in
    Sketch.(disk c0 - path [ pt p1; pt p2; along a1; pt p6; pt p3; pt p4; along a0; pt p7 ])
  in
  let%feat extrusion2 =
    Shape.(extrude ~h:25. esquisse1 |> place plan1)
  in
  Doc.return extrusion2