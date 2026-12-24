(* Black Book ch. 5, Practical 2 (plaque à flasque) : pièce telle que la construit le scénario tuto_humain_practical2.spec.js au clic. *)
open Cad

(* Commencez par « Esquisse » ou « Boîte » dans la barre d'outils. *)
let model : Shape.t Doc.t =
  let plan1 = Geom.Plane.xy in
  let%sketch esquisse1 =
    let open Sketch.Syntax in
    let* p0 = Sketch.point ~fixed:true 0. 0.
    and* p1 = Sketch.point (-25.) (-30.)
    and* p2 = Sketch.point 25. (-30.)
    and* p3 = Sketch.point 25. 30.
    and* p4 = Sketch.point (-25.) 30.
    and* p5 = Sketch.point 93.94 (-17.84)
    and* p6 = Sketch.point 100.4 0.
    and* p7 = Sketch.point 93.94 17.84
    and* p8 = Sketch.point 65.2 0.
    and* p9 = Sketch.point 61.2 0.
    and* p10 = Sketch.point 69.2 0.
    and* p11 = Sketch.point 61.2 7.5
    and* p12 = Sketch.point 61.2 (-7.5)
    and* p13 = Sketch.point 69.2 (-7.5)
    and* p14 = Sketch.point 69.2 7.5
    in
    let* l0 = Sketch.line p1 p2
    and* l1 = Sketch.line p3 p4
    and* l2 = Sketch.line p4 p1
    and* l3 = Sketch.line p1 p3
    and* l4 = Sketch.line p2 p5
    and* l5 = Sketch.line p0 p6
    and* l6 = Sketch.line p3 p7
    and* l7 = Sketch.line p5 p7
    and* l8 = Sketch.line p12 p13
    and* l9 = Sketch.line p14 p11
    and* l10 = Sketch.line p9 p10
    in
    let* a0 = Sketch.arc p9 p11 p12
    and* a1 = Sketch.arc p10 p13 p14
    in
    let+ () =
      Sketch.constrain
        Sketch.[ horizontal l0;
                 horizontal l1;
                 vertical l2;
                 midpoint p0 l3;
                 length l0 50.;
                 length l4 70.;
                 vdistance p0 p6 0.;
                 symmetric p2 p3 l5;
                 symmetric p5 p7 l5;
                 on_line p8 l5;
                 tangent_arc l8 a0;
                 tangent_arc l8 a1;
                 tangent_arc l9 a0;
                 tangent_arc l9 a1;
                 parallel l8 l9;
                 midpoint p8 l10;
                 horizontal l10;
                 distance p9 p10 8.;
                 arc_radius a0 7.5 ]
    in
    Sketch.(loop [ p1; p2; p5; p7; p3; p4 ] - path [ pt p12; along a1; pt p14; along a0 ])
  in
  let%feat extrusion1 =
    Shape.(extrude ~h:10. esquisse1 |> place plan1)
  in
  let plan2 = Face.frame extrusion1 7 in
  let%sketch esquisse2 =
    let open Sketch.Syntax in
    let* p0 = Sketch.point ~fixed:true 0. 0.
    and* p1 = Sketch.point (-30.) 10.
    and* p2 = Sketch.point 30. 35.
    and* p3 = Sketch.point 30. 10.
    and* p4 = Sketch.point (-30.) 35.
    and* p5 = Sketch.point (-20.19) 22.86
    and* p6 = Sketch.point 20.19 22.64
    in
    let* l0 = Sketch.line p1 p3
    and* l1 = Sketch.line p3 p2
    and* l2 = Sketch.line p2 p4
    and* l3 = Sketch.line p4 p1
    in
    let* c0 = Sketch.circle p5 5.
    and* c1 = Sketch.circle p6 5.
    in
    let+ () =
      Sketch.constrain
        Sketch.[ hdistance p0 p1 (Face.corner_x extrusion1 7 3);
                 vdistance p0 p1 (Face.corner_y extrusion1 7 3);
                 horizontal l0;
                 vertical l1;
                 horizontal l2;
                 vertical l3;
                 length l0 60.;
                 length l1 25.;
                 radius c0 5.;
                 radius c1 5. ]
    in
    Sketch.(loop [ p1; p3; p2; p4 ] - disk c0 - disk c1)
  in
  let%feat extrusion3 =
    let h = 5. in
    Shape.(extrude ~h:h esquisse2 |> translate (Geom.V3.v 0. 0. (-. h)) |> place plan2)
  in
  let%feat resultat3 = Shape.(extrusion1 + extrusion3) in
  let plan4 = (* construction *) Geom.Frame.make ~origin:(Geom.V3.v 0. 0. 0.) ~x:(Geom.V3.v 1. 0. 0.) ~z:(Geom.V3.v 0. (-1.) 0.) in
  let%feat nervure5 =
    Shape.(union [ extrude ~h:5. (Profile.polygon [ Geom.V2.v (-20.) 35.; Geom.V2.v (-20.) 10.; Geom.V2.v 25. 10. ]) |> translate (Geom.V3.v 0. 0. (-2.5)) ] |> place plan4)
  in
  let%feat resultat5 = Shape.(resultat3 + nervure5) in
  Doc.return resultat5