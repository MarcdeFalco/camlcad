(* Black Book ch. 5, Practical 3 (roue à rochet) : pièce telle que la construit le scénario tuto_humain_practical3.spec.js au clic. *)
open Cad

(* Commencez par « Esquisse » ou « Boîte » dans la barre d'outils. *)
let model : Shape.t Doc.t =
  let plan1 = Geom.Plane.xy in
  let%sketch esquisse1 =
    let open Sketch.Syntax in
    let* p0 = Sketch.point ~fixed:true 0. 0.
    and* p1 = Sketch.point 0. (-50.)
    and* p2 = Sketch.point 0. (-60.)
    and* p3 = Sketch.point (-29.15) (-40.63)
    and* p4 = Sketch.point 17.2 (-2.52)
    and* p5 = Sketch.point 29.39 (-40.45)
    and* p6 = Sketch.point 35.27 (-48.54)
    and* p7 = Sketch.point 15.39 8.07
    and* p8 = Sketch.point 0.3 (-50.)
    and* p9 = Sketch.point 47.55 (-15.45)
    and* p10 = Sketch.point 57.06 (-18.54)
    and* p11 = Sketch.point 7.71 15.58
    and* p12 = Sketch.point 29.63 (-40.28)
    and* p13 = Sketch.point 47.55 15.45
    and* p14 = Sketch.point 57.06 18.54
    and* p15 = Sketch.point (-2.92) 17.13
    and* p16 = Sketch.point 47.64 (-15.17)
    and* p17 = Sketch.point 29.39 40.45
    and* p18 = Sketch.point 35.27 48.54
    and* p19 = Sketch.point (-12.43) 12.14
    and* p20 = Sketch.point 47.46 15.73
    and* p21 = Sketch.point 0. 50.
    and* p22 = Sketch.point 0. 60.
    and* p23 = Sketch.point (-17.2) 2.52
    and* p24 = Sketch.point 29.15 40.63
    and* p25 = Sketch.point (-29.39) 40.45
    and* p26 = Sketch.point (-35.27) 48.54
    and* p27 = Sketch.point (-15.39) (-8.07)
    and* p28 = Sketch.point (-0.3) 50.
    and* p29 = Sketch.point (-47.55) 15.45
    in
    let* p30 = Sketch.point (-57.06) 18.54
    and* p31 = Sketch.point (-7.71) (-15.58)
    and* p32 = Sketch.point (-29.63) 40.28
    and* p33 = Sketch.point (-47.55) (-15.45)
    and* p34 = Sketch.point (-57.06) (-18.54)
    and* p35 = Sketch.point 2.92 (-17.13)
    and* p36 = Sketch.point (-47.64) 15.17
    and* p37 = Sketch.point (-29.39) (-40.45)
    and* p38 = Sketch.point (-35.27) (-48.54)
    and* p39 = Sketch.point 12.43 (-12.14)
    and* p40 = Sketch.point (-47.46) (-15.73)
    in
    let* l0 = Sketch.line p1 p2
    and* l1 = Sketch.line p0 p1
    and* l2 = Sketch.line p0 p2
    and* l3 = Sketch.line p0 p4
    and* l4 = Sketch.line p0 p3
    and* l5 = Sketch.line p0 p5
    and* l6 = Sketch.line p0 p6
    and* l7 = Sketch.line p0 p7
    and* l8 = Sketch.line p0 p8
    and* l9 = Sketch.line p5 p6
    and* l10 = Sketch.line p0 p9
    and* l11 = Sketch.line p0 p10
    and* l12 = Sketch.line p0 p11
    and* l13 = Sketch.line p0 p12
    and* l14 = Sketch.line p9 p10
    and* l15 = Sketch.line p0 p13
    and* l16 = Sketch.line p0 p14
    and* l17 = Sketch.line p0 p15
    and* l18 = Sketch.line p0 p16
    and* l19 = Sketch.line p13 p14
    and* l20 = Sketch.line p0 p17
    and* l21 = Sketch.line p0 p18
    and* l22 = Sketch.line p0 p19
    and* l23 = Sketch.line p0 p20
    and* l24 = Sketch.line p17 p18
    and* l25 = Sketch.line p0 p21
    and* l26 = Sketch.line p0 p22
    and* l27 = Sketch.line p0 p23
    and* l28 = Sketch.line p0 p24
    and* l29 = Sketch.line p21 p22
    in
    let* l30 = Sketch.line p0 p25
    and* l31 = Sketch.line p0 p26
    and* l32 = Sketch.line p0 p27
    and* l33 = Sketch.line p0 p28
    and* l34 = Sketch.line p25 p26
    and* l35 = Sketch.line p0 p29
    and* l36 = Sketch.line p0 p30
    and* l37 = Sketch.line p0 p31
    and* l38 = Sketch.line p0 p32
    and* l39 = Sketch.line p29 p30
    and* l40 = Sketch.line p0 p33
    and* l41 = Sketch.line p0 p34
    and* l42 = Sketch.line p0 p35
    and* l43 = Sketch.line p0 p36
    and* l44 = Sketch.line p33 p34
    and* l45 = Sketch.line p0 p37
    and* l46 = Sketch.line p0 p38
    and* l47 = Sketch.line p0 p39
    and* l48 = Sketch.line p0 p40
    and* l49 = Sketch.line p37 p38
    in
    let* c0 = Sketch.circle p0 10.
    and* c1 = Sketch.circle p0 4.
    in
    let* a0 = Sketch.arc p4 p3 p2
    and* a1 = Sketch.arc p7 p8 p6
    and* a2 = Sketch.arc p11 p12 p10
    and* a3 = Sketch.arc p15 p16 p14
    and* a4 = Sketch.arc p19 p20 p18
    and* a5 = Sketch.arc p23 p24 p22
    and* a6 = Sketch.arc p27 p28 p26
    and* a7 = Sketch.arc p31 p32 p30
    and* a8 = Sketch.arc p35 p36 p34
    and* a9 = Sketch.arc p39 p40 p38
    and* a10 = Sketch.arc p0 p1 p8
    and* a11 = Sketch.arc p0 p5 p12
    and* a12 = Sketch.arc p0 p9 p16
    and* a13 = Sketch.arc p0 p13 p20
    and* a14 = Sketch.arc p0 p17 p24
    and* a15 = Sketch.arc p0 p21 p28
    and* a16 = Sketch.arc p0 p25 p32
    and* a17 = Sketch.arc p0 p29 p36
    and* a18 = Sketch.arc p0 p33 p40
    and* a19 = Sketch.arc p0 p37 p3
    in
    let* () =
      Sketch.constrain
        Sketch.[ radius c0 10.;
                 radius c1 4.;
                 hdistance p1 p0 0.;
                 vertical l0;
                 length l0 10.;
                 arc_radius a0 60.;
                 distance p3 p2 35.;
                 equal_length l1 l5;
                 angle l1 l5 36.;
                 equal_length l2 l6;
                 angle l2 l6 36.;
                 equal_length l3 l7;
                 angle l3 l7 36.;
                 equal_length l4 l8;
                 angle l4 l8 36.;
                 equal_length l1 l10;
                 angle l1 l10 72.;
                 equal_length l2 l11;
                 angle l2 l11 72.;
                 equal_length l3 l12;
                 angle l3 l12 72.;
                 equal_length l4 l13;
                 angle l4 l13 72.;
                 equal_length l1 l15;
                 angle l1 l15 108.;
                 equal_length l2 l16;
                 angle l2 l16 108.;
                 equal_length l3 l17;
                 angle l3 l17 108.;
                 equal_length l4 l18 ]
    in
    let* () =
      Sketch.constrain
        Sketch.[ angle l4 l18 108.;
                 equal_length l1 l20;
                 angle l1 l20 144.;
                 equal_length l2 l21;
                 angle l2 l21 144.;
                 equal_length l3 l22;
                 angle l3 l22 144.;
                 equal_length l4 l23;
                 angle l4 l23 144.;
                 equal_length l1 l25;
                 angle l1 l25 (-180.);
                 equal_length l2 l26;
                 angle l2 l26 (-180.);
                 equal_length l3 l27;
                 angle l3 l27 (-180.);
                 equal_length l4 l28;
                 angle l4 l28 (-180.);
                 equal_length l1 l30;
                 angle l1 l30 (-144.);
                 equal_length l2 l31;
                 angle l2 l31 (-144.);
                 equal_length l3 l32;
                 angle l3 l32 (-144.);
                 equal_length l4 l33;
                 angle l4 l33 (-144.);
                 equal_length l1 l35;
                 angle l1 l35 (-108.);
                 equal_length l2 l36;
                 angle l2 l36 (-108.);
                 equal_length l3 l37 ]
    in
    let+ () =
      Sketch.constrain
        Sketch.[ angle l3 l37 (-108.);
                 equal_length l4 l38;
                 angle l4 l38 (-108.);
                 equal_length l1 l40;
                 angle l1 l40 (-72.);
                 equal_length l2 l41;
                 angle l2 l41 (-72.);
                 equal_length l3 l42;
                 angle l3 l42 (-72.);
                 equal_length l4 l43;
                 angle l4 l43 (-72.);
                 equal_length l1 l45;
                 angle l1 l45 (-36.);
                 equal_length l2 l46;
                 angle l2 l46 (-36.);
                 equal_length l3 l47;
                 angle l3 l47 (-36.);
                 equal_length l4 l48;
                 angle l4 l48 (-36.);
                 arc_radius a10 50.;
                 arc_radius a11 50.;
                 arc_radius a12 50.;
                 arc_radius a13 50.;
                 arc_radius a14 50.;
                 arc_radius a15 50.;
                 arc_radius a16 50.;
                 arc_radius a17 50.;
                 arc_radius a18 50.;
                 arc_radius a19 50. ]
    in
    Sketch.(path [ pt p2; along a10; along a1; pt p6; along a11; along a2; pt p10; along a12; along a3; pt p14; along a13; along a4; pt p18; along a14; along a5; pt p22; along a15; along a6; pt p26; along a16; along a7; pt p30; along a17; along a8; pt p34; along a18; along a9; pt p38; along a19; along a0 ] - disk c0 + disk c1)
  in
  let%feat extrusion2 =
    let h = 15. in
    Shape.(extrude ~h:h (Profile.region 1 esquisse1) |> translate (Geom.V3.v 0. 0. (-. h /. 2.)) |> place plan1)
  in
  let plan3 = Geom.Plane.xy in
  let%feat extrusion3 =
    let h = 13. in
    Shape.(extrude ~h:h (Profile.region 0 esquisse1) |> translate (Geom.V3.v 0. 0. (-. h /. 2.)) |> place plan3)
  in
  let%feat resultat3 = Shape.(extrusion2 + extrusion3) in
  Doc.return resultat3