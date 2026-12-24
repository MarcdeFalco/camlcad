(* Black Book ch. 5, Practical 4 (support de palier) : pièce telle que la construit le scénario tuto_humain_practical4.spec.js au clic. *)
open Cad

(* Commencez par « Esquisse » ou « Boîte » dans la barre d'outils. *)
let model : Shape.t Doc.t =
  let plan1 = Geom.Plane.xy in
  let%sketch esquisse1 =
    let open Sketch.Syntax in
    let* p0 = Sketch.point ~fixed:true 0. 0.
    and* p1 = Sketch.point (-50.58) 0.
    and* p2 = Sketch.point 50.2 0.
    and* p3 = Sketch.point 0. (-50.02)
    and* p4 = Sketch.point (-50.57) 19.96
    and* p5 = Sketch.point (-64.61) (-14.2)
    and* p6 = Sketch.point (-14.25) (-64.38)
    and* p7 = Sketch.point 14.09 (-64.53)
    and* p8 = Sketch.point 63.65 (-14.37)
    and* p9 = Sketch.point 49.9 19.68
    and* p10 = Sketch.point (-41.61) 19.33
    and* p11 = Sketch.point 41.59 19.68
    and* p12 = Sketch.point (-41.17) 11.57
    and* p13 = Sketch.point (-33.61) 9.77
    and* p14 = Sketch.point 40.82 12.11
    and* p15 = Sketch.point 33.72 9.38
    and* p16 = Sketch.point 33.38 10.52
    in
    let* l0 = Sketch.line p5 p6
    and* l1 = Sketch.line p7 p8
    and* l2 = Sketch.line p4 p10
    and* l3 = Sketch.line p11 p9
    in
    let* c0 = Sketch.circle p0 20.
    and* c1 = Sketch.circle p1 10.
    and* c2 = Sketch.circle p2 10.
    and* c3 = Sketch.circle p3 10.
    in
    let* a0 = Sketch.arc p1 p4 p5
    and* a1 = Sketch.arc p3 p6 p7
    and* a2 = Sketch.arc p2 p8 p9
    and* a3 = Sketch.arc p12 p13 p10
    and* a4 = Sketch.arc p14 p11 p16
    and* a5 = Sketch.arc p0 p15 p16
    and* a6 = Sketch.arc p0 p16 p13
    and* a7 = Sketch.arc p0 p13 p15
    and* a8 = Sketch.arc p14 p16 p15
    in
    let+ () =
      Sketch.constrain
        Sketch.[ arc_radius a5 35.;
                 radius c0 20.;
                 vdistance p0 p1 0.;
                 radius c1 10.;
                 vdistance p0 p2 0.;
                 radius c2 10.;
                 hdistance p0 p3 0.;
                 radius c3 10.;
                 horizontal l3 ]
    in
    Sketch.(path [ pt p5; along a1; pt p7; along a2; pt p9; along a4; back a5; back a7; along a3; pt p10; along a0 ] + path [ along a5; along a8 ] + path [ along a6; along a7; back a8 ] - disk c0 - disk c1 - disk c2 - disk c3)
  in
  let%feat extrusion1 =
    Shape.(extrude ~h:12. (Profile.region 0 esquisse1) |> place plan1)
  in
  let plan2 = Geom.Plane.xy in
  let%feat extrusion2 =
    Shape.(extrude ~h:50. (Profile.region 2 esquisse1) |> place plan2)
  in
  let%feat resultat2 = Shape.(extrusion1 + extrusion2) in
  let plan3 = Geom.Plane.offset 24.5 Geom.Plane.yz in
  let plan4 = plan3 in
  let%sketch esquisse4 =
    let open Sketch.Syntax in
    let* p0 = Sketch.point ~fixed:true 55.03 25.37
    and* p1 = Sketch.point 55.03 10.37
    and* p2 = Sketch.point 25.45 10.37
    and* p3 = Sketch.point 25.45 40.37
    and* p4 = Sketch.point 55.03 40.37
    in
    let* l0 = Sketch.line p1 p2
    and* l1 = Sketch.line p2 p3
    and* l2 = Sketch.line p3 p4
    in
    let* c0 = Sketch.circle p0 7.5
    in
    let* a0 = Sketch.arc p0 p1 p4
    and* a1 = Sketch.arc p0 p4 p1
    in
    let+ () =
      Sketch.constrain
        Sketch.[ arc_radius a0 15.;
                 radius c0 7.5;
                 hdistance p1 p0 0.;
                 horizontal l0;
                 vertical l1;
                 hdistance p4 p0 0.;
                 horizontal l2 ]
    in
    Sketch.(path [ pt p2; back a1; pt p4; pt p3 ] + path [ along a0; along a1 ] - disk c0)
  in
  let%feat extrusion5 =
    let h = 14. in
    Shape.(extrude ~h:h esquisse4 |> translate (Geom.V3.v 0. 0. (-. h)) |> place plan4)
  in
  let%feat resultat5 = Shape.(resultat2 + extrusion5) in
  let%feat symetrie6 = Shape.(mirror ~normal:Geom.V3.ex extrusion5) in
  let%feat resultat6 = Shape.(resultat5 + symetrie6) in
  Doc.return resultat6