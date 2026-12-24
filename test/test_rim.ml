open Cad

let r2 x = (Float.round (x *. 100.) /. 100.) +. 0.
let pv (v : Geom.V3.t) = Printf.sprintf "(%g %g %g)" (r2 v.x) (r2 v.y) (r2 v.z)
let show s = List.iteri (fun i (c : Rim.t) -> Printf.printf "%d : r %g centre %s n %s\n" i (r2 c.r) (pv c.center) (pv c.normal)) (Rim.all s)
let v = Geom.V3.v
let plaque h = Shape.extrude ~h (Profile.rect ~w:40. ~h:20. ())

let%expect_test "cylindre placé" =
  show Shape.(cylinder ~r:5. ~h:20. () |> rotate ~axis:Geom.V3.ey ~deg:90. |> translate (v 1. 2. 3.));
  [%expect {|
    0 : r 5 centre (1 2 3) n (-1 0 0)
    1 : r 5 centre (21 2 3) n (1 0 0)
    |}]

let%expect_test "perçage : l'embouchure est dans la face, même si l'outil dépasse ; elle suit l'épaisseur" =
  let percee h = Shape.(plaque h - (cylinder ~r:3. ~h:(h +. 2.) () |> translate (v 10. 10. (-1.)))) in
  show (percee 5.);
  let z h = (Geom.Frame.origin (Rim.frame (percee h) 1)).z in
  Printf.printf "dessus : %g puis %g\n" (z 5.) (z 12.);
  [%expect {|
    0 : r 3 centre (10 10 0) n (0 0 -1)
    1 : r 3 centre (10 10 5) n (0 0 1)
    2 : r 3 centre (10 10 -1) n (0 0 1)
    3 : r 3 centre (10 10 6) n (0 0 -1)
    dessus : 5 puis 12
    |}]

let%expect_test "trou borgne : fond tourné vers l'ouverture" =
  show Shape.(plaque 10. - (cylinder ~r:3. ~h:10. () |> translate (v 10. 10. 4.)));
  [%expect {|
    0 : r 3 centre (10 10 0) n (0 0 -1)
    1 : r 3 centre (10 10 10) n (0 0 1)
    2 : r 3 centre (10 10 4) n (0 0 1)
    3 : r 3 centre (10 10 14) n (0 0 -1)
    |}]

let%expect_test "extrusion : disques du profil, trous compris ; dépouille" =
  let p = Profile.(difference (circle ~r:10.) (translate (Geom.V2.v 4. 0.) (circle ~r:2.))) in
  show (Shape.extrude ~h:6. p);
  show (Shape.extrude ~taper:45. ~h:6. (Profile.circle ~r:10.));
  [%expect {|
    0 : r 10 centre (0 0 0) n (0 0 -1)
    1 : r 10 centre (0 0 6) n (0 0 1)
    2 : r 2 centre (4 0 0) n (0 0 -1)
    3 : r 2 centre (4 0 6) n (0 0 1)
    0 : r 10 centre (0 0 0) n (0 0 -1)
    1 : r 4 centre (0 0 6) n (0 0 1)
    |}]

let%expect_test "révolution : arbre étagé, sommets anguleux seulement" =
  let arbre = Profile.polygon Geom.V2.[ v 0. 0.; v 5. 0.; v 5. 10.; v 3. 10.; v 3. 20.; v 0. 20. ] in
  show (Shape.revolve arbre);
  [%expect {|
    0 : r 5 centre (0 0 0) n (0 0 -1)
    1 : r 5 centre (0 0 10) n (0 0 1)
    2 : r 3 centre (0 0 10) n (0 0 1)
    3 : r 3 centre (0 0 20) n (0 0 1)
    |}]

let%expect_test "trou dans une révolution ; symétrie ; échelle" =
  let disque = Shape.revolve (Profile.polygon Geom.V2.[ v 0. 0.; v 10. 0.; v 10. 4.; v 0. 4. ]) in
  show Shape.(disque - cylinder ~r:2. ~h:4. ());
  show Shape.(cylinder ~r:1. ~h:2. () |> translate (v 5. 0. 0.) |> mirror ~normal:Geom.V3.ex |> scale (v 2. 2. 2.));
  (try ignore (Rim.frame disque 9) with Invalid_argument m -> print_endline m);
  [%expect {|
    0 : r 10 centre (0 0 0) n (0 0 -1)
    1 : r 10 centre (0 0 4) n (0 0 1)
    2 : r 2 centre (0 0 0) n (0 0 -1)
    3 : r 2 centre (0 0 4) n (0 0 1)
    4 : r 2 centre (0 0 0) n (0 0 1)
    5 : r 2 centre (0 0 4) n (0 0 -1)
    0 : r 2 centre (-10 0 0) n (0 0 -1)
    1 : r 2 centre (-10 0 4) n (0 0 1)
    Rim.frame : pas de cercle 9
    |}]

let%expect_test "repères : retourner, décaler, plan milieu" =
  let open Geom in
  let p f = Printf.printf "o %s x %s z %s\n" (pv (Frame.origin f)) (pv (Frame.x_axis f)) (pv (Frame.z_axis f)) in
  let f = Rim.frame (Shape.cylinder ~r:5. ~h:20. ()) 1 in
  p f;
  p (Frame.flip f);
  p (Frame.shift ~x:1. ~z:2. ~deg:90. f);
  p (Frame.between f (Rim.frame (Shape.cylinder ~r:5. ~h:20. ()) 0));
  [%expect {|
    o (0 0 20) x (1 0 0) z (0 0 1)
    o (0 0 20) x (1 0 0) z (0 0 -1)
    o (1 0 22) x (0 1 0) z (0 0 1)
    o (0 0 10) x (1 0 0) z (0 0 1)
    |}]

let%expect_test "réunion : bord d'un cylindre enfoncé dans une face" =
  show Shape.(cube (v 10. 10. 5.) + (cylinder ~r:2. ~h:10. () |> translate (v 5. 5. 3.)));
  [%expect {|
    0 : r 2 centre (5 5 3) n (0 0 -1)
    1 : r 2 centre (5 5 13) n (0 0 1)
    2 : r 2 centre (5 5 5) n (0 0 1)
    |}]

let%expect_test "réunion puis perçage : le bord né de la réunion reste numéroté en dernier" =
  show Shape.(cube (v 10. 10. 5.) + (cylinder ~r:2. ~h:10. () |> translate (v 5. 5. 3.)) - (cylinder ~r:1. ~h:20. () |> translate (v 5. 5. (-1.))));
  [%expect {|
    0 : r 2 centre (5 5 3) n (0 0 -1)
    1 : r 2 centre (5 5 13) n (0 0 1)
    2 : r 1 centre (5 5 0) n (0 0 -1)
    3 : r 1 centre (5 5 5) n (0 0 1)
    4 : r 1 centre (5 5 3) n (0 0 -1)
    5 : r 1 centre (5 5 13) n (0 0 1)
    6 : r 1 centre (5 5 -1) n (0 0 1)
    7 : r 1 centre (5 5 19) n (0 0 -1)
    8 : r 2 centre (5 5 5) n (0 0 1)
    |}]

let%expect_test "sphères : boule et logement, centre et axe suivis" =
  let s = Shape.(cube (v 20. 20. 10.) - (sphere ~r:6. |> translate (v 10. 10. 10.)) + (sphere ~r:2. |> rotate ~axis:Geom.V3.ex ~deg:90. |> translate (v 0. 0. 5.))) in
  List.iteri (fun k (c : Rim.t) -> Printf.printf "%d : r %g centre %s axe %s\n" k c.r (pv c.center) (pv c.normal)) (Rim.balls s);
  print_endline (pv (Geom.Frame.origin (Rim.ball s 1)));
  (match Rim.ball s 2 with _ -> () | exception Invalid_argument e -> print_endline e);
  [%expect {|
    0 : r 6 centre (10 10 10) axe (0 0 1)
    1 : r 2 centre (0 0 5) axe (0 -1 0)
    (0 0 5)
    Rim.ball : pas de sphère 2
    |}]
