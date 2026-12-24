(* Black Book ch. 5, Practice (axe) : pièce telle que la construit le scénario tuto_axe.spec.js au clic. *)
open Cad

(* Commencez par « Esquisse » ou « Boîte » dans la barre d'outils. *)
let model : Shape.t Doc.t =
  let plan1 = Geom.Plane.xz in
  let%sketch esquisse1 =
    let open Sketch.Syntax in
    let* p0 = Sketch.point ~fixed:true 0. 0.
    and* p1 = Sketch.point 12.5 0.
    and* p2 = Sketch.point 30. 15.
    and* p3 = Sketch.point 30. 65.
    and* p4 = Sketch.point 20. 65.
    and* p5 = Sketch.point 20. 95.
    and* p6 = Sketch.point 10. 110.
    and* p7 = Sketch.point 0. 110.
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
        Sketch.[ vdistance p0 p1 0.;
                 vertical l2;
                 horizontal l3;
                 vertical l4;
                 hdistance p0 p7 0.;
                 horizontal l6 ]
    in
    Sketch.(loop [ p0; p1; p2; p3; p4; p5; p6; p7 ])
  in
  let%feat revolution1 =
    Shape.(revolve (esquisse1) |> rotate ~axis:Geom.V3.ex ~deg:(-90.) |> place plan1)
  in
  Doc.return revolution1