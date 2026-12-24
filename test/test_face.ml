open Cad

let pp_frame f =
  let p (v : Geom.V3.t) = Printf.sprintf "(%g %g %g)" (Float.round (v.x *. 100.) /. 100. +. 0.) (Float.round (v.y *. 100.) /. 100. +. 0.) (Float.round (v.z *. 100.) /. 100. +. 0.) in
  Printf.printf "origine %s x %s z %s\n" (p (Geom.Frame.origin f)) (p (Geom.Frame.x_axis f)) (p (Geom.Frame.z_axis f))

let plaque h = Shape.(extrude ~h (Profile.polygon Geom.V2.[ v 0. 0.; v 50. 0.; v 50. 30.; v 0. 30. ]))

let%expect_test "extrusion : bas, haut, quatre flancs" =
  List.iter (fun (p : Face.plane) -> Printf.printf "n (%g %g %g)\n" p.normal.x p.normal.y p.normal.z) (Face.planes (plaque 10.));
  [%expect {|
    n (-0 -0 -1)
    n (0 0 1)
    n (0 -1 0)
    n (1 -0 0)
    n (0 1 0)
    n (-1 -0 0)
    |}]

let%expect_test "la face du dessus suit la hauteur ; repère comme celui de l'éditeur" =
  pp_frame (Face.frame (plaque 10.) 1);
  pp_frame (Face.frame (plaque 25.) 1);
  (* flanc avant (y = 0), debout : y du repère = verticale du monde *)
  pp_frame (Face.frame (plaque 10.) 2);
  [%expect {|
    origine (0 0 10) x (1 0 0) z (0 0 1)
    origine (0 0 25) x (1 0 0) z (0 0 1)
    origine (0 0 0) x (1 0 0) z (0 -1 0)
    |}]

let%expect_test "placée, unie, percée : faces transformées, outil retourné" =
  let s = Shape.(place (Geom.Frame.at 0. 0. 5.) (plaque 10.) - cylinder ~r:3. ~h:40. ()) in
  Printf.printf "%d faces\n" (List.length (Face.planes s));
  pp_frame (Face.frame s 1);
  (match Face.find s { normal = Geom.V3.ez; point = Geom.V3.v 7. 7. 15. } with Some k -> Printf.printf "dessus : %d\n" k | None -> print_endline "?");
  (match Face.find s { normal = Geom.V3.neg Geom.V3.ez; point = Geom.V3.v 0. 0. 40. } with Some k -> Printf.printf "haut du trou retourné : %d\n" k | None -> print_endline "?");
  (try ignore (Face.frame s 99) with Invalid_argument m -> print_endline m);
  [%expect {|
    8 faces
    origine (0 0 15) x (1 0 0) z (0 0 1)
    dessus : 1
    haut du trou retourné : 7
    Face.frame : pas de face 99
    |}]

let%expect_test "distance à une face : suit la hauteur, signée selon le repère" =
  Printf.printf "%g %g %g\n" (Face.distance Geom.Frame.world (plaque 10.) 1) (Face.distance Geom.Frame.world (plaque 25.) 1)
    (Face.distance (Geom.Frame.at 0. 0. 30.) (plaque 10.) 1);
  (try ignore (Face.distance Geom.Frame.world (plaque 10.) 99) with Invalid_argument m -> print_endline m);
  [%expect {|
    10 25 -20
    Face.distance : pas de face 99
    |}]

let%expect_test "révolution : fond et dessus plats, bouts si l'angle est partiel" =
  (* demi-profil d'un gobelet : fond de rayon 14, dessus de rayon 9 à la hauteur h *)
  let gobelet ?deg h = Shape.revolve ?deg (Profile.polygon Geom.V2.[ v 0. 0.; v 14. 0.; v 14. 40.; v 9. h; v 0. h ]) in
  let r x = Float.round x +. 0. in
  let pp s = List.iter (fun (p : Face.plane) -> Printf.printf "n (%g %g %g) z %g\n" (r p.normal.x) (r p.normal.y) (r p.normal.z) p.point.z) (Face.planes s) in
  pp (gobelet 73.);
  pp_frame (Face.frame (gobelet 80.) 1);
  pp (gobelet ~deg:180. 73.);
  [%expect {|
    n (0 0 -1) z 0
    n (0 0 1) z 73
    origine (0 0 80) x (1 0 0) z (0 0 1)
    n (0 0 -1) z 0
    n (0 0 1) z 73
    n (0 -1 0) z 0
    n (0 -1 0) z 0
    |}]

let%expect_test "sommets d'une face, dans son repère : ils suivent la largeur" =
  let p w = Shape.(extrude ~h:10. (Profile.polygon Geom.V2.[ v 0. 0.; v w 0.; v w 30.; v 0. 30. ])) in
  let show s k = List.iteri (fun i _ -> Printf.printf "(%g %g) " (Face.corner_x s k i) (Face.corner_y s k i)) (Face.corners s k); print_newline () in
  show (p 50.) 1; show (p 80.) 1;
  (* flanc avant (y = 0), debout : x le long de la plaque, y vers le haut *)
  show (p 50.) 2;
  show Shape.(cube (Geom.V3.v 20. 20. 10.)) 1;
  (try ignore (Face.corner_x (p 50.) 1 9) with Invalid_argument m -> print_endline m);
  [%expect {|
    (0 0) (50 0) (50 30) (0 30)
    (0 0) (80 0) (80 30) (0 30)
    (0 0) (50 0) (50 10) (0 10)
    (0 0) (20 0) (20 20) (0 20)
    Face.corner : pas de sommet 9 sur la face 1
    |}]

let%expect_test "solide vide (étape supprimée temporairement) : repère du monde, distance nulle" =
  pp_frame (Face.frame Shape.empty 1);
  Printf.printf "%g\n" (Face.distance (Geom.Frame.at 0. 0. 5.) Shape.empty 3);
  [%expect {|
    origine (0 0 0) x (1 0 0) z (0 0 1)
    0
    |}]
