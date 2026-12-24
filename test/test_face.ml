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

(* ---------- Références par nom ---------- *)

(* Profil : base, flanc droit, dessus, congé de rayon r, flanc gauche ; encoche dans la base. *)
let corps ?(r = 5.) ?(encoche = false) h =
  let m =
    let open Sketch.Syntax in
    let* p0 = Sketch.point ~fixed:true 0. 0. in
    let* p1 = Sketch.point ~fixed:true 40. 0. in
    let* p2 = Sketch.point ~fixed:true 40. 20. in
    let* p3 = Sketch.point ~fixed:true r 20. in
    let* p4 = Sketch.point ~fixed:true r (20. -. r) in
    let* p5 = Sketch.point ~fixed:true 0. (20. -. r) in
    let* a = Sketch.arc p4 p3 p5 in
    let* p6 = Sketch.point ~fixed:true 10. 0. in
    let* p7 = Sketch.point ~fixed:true 10. 4. in
    let* p8 = Sketch.point ~fixed:true 20. 4. in
    let+ p9 = Sketch.point ~fixed:true 20. 0. in
    let base = if encoche then Sketch.[ pt p0; pt p6; pt p7; pt p8; pt p9 ] else Sketch.[ pt p0 ] in
    Sketch.(path (base @ [ pt p1; pt p2; along a ]))
  in
  match Sketch.solve m with Ok s -> Shape.extrude ~h s.profile | Error e -> failwith e

let essai f = try f () with Invalid_argument m -> print_endline m

let%expect_test "nom d'un flanc : ni le rayon, ni la finesse de l'arc, ni une encoche ne le déplacent" =
  List.iter
    (fun s ->
      Printf.printf "%d faces\n" (List.length (Face.planes s));
      List.iter (fun n -> essai (fun () -> pp_frame (Face.on s n))) [ "p0-p5"; "p0-p1"; "haut" ])
    [ corps 10.; corps ~r:12. 10.; corps ~encoche:true 30. ];
  print_endline (String.concat " " (List.filter_map (function Some "" -> None | Some n -> Some n | None -> Some "?") (Face.names (corps ~encoche:true 10.))));
  [%expect {|
    24 faces
    origine (0 0 0) x (0 -1 0) z (-1 0 0)
    origine (0 0 0) x (1 0 0) z (0 -1 0)
    origine (0 0 10) x (1 0 0) z (0 0 1)
    24 faces
    origine (0 0 0) x (0 -1 0) z (-1 0 0)
    origine (0 0 0) x (1 0 0) z (0 -1 0)
    origine (0 0 10) x (1 0 0) z (0 0 1)
    28 faces
    origine (0 0 0) x (0 -1 0) z (-1 0 0)
    origine (0 0 0) x (1 0 0) z (0 -1 0)
    origine (0 0 30) x (1 0 0) z (0 0 1)
    bas haut p0-p6 p6-p7 p7-p8 p8-p9 p1-p9 p1-p2 p2-p3 p0-p5
    |}]

let%expect_test "face disparue ou ambiguë : une erreur qui la nomme, jamais une autre face" =
  let s = corps 10. in
  essai (fun () -> pp_frame (Face.on s "p0-p3"));
  essai (fun () -> pp_frame (Face.on s ""));
  let deux = Shape.(s + (cube (Geom.V3.v 5. 5. 25.) - cylinder ~r:1. ~h:3. ())) in
  essai (fun () -> pp_frame (Face.on deux "haut"));
  essai (fun () -> pp_frame (Face.on deux "d/g/haut"));
  essai (fun () -> pp_frame (Face.on deux "p1-p2"));
  essai (fun () -> Printf.printf "%g\n" (Face.upto Geom.Frame.world deux "d/d/haut"));
  pp_frame (Face.on Shape.empty "haut");
  [%expect {|
    Face.on : pas de face « p0-p3 » (faces : bas, haut, p0-p1, p0-p5, p1-p2, p2-p3)
    Face.on : pas de face «  » (faces : bas, haut, p0-p1, p0-p5, p1-p2, p2-p3)
    Face.on : plusieurs faces « haut » (faces : d/d/bas, d/d/haut, d/g/arriere, d/g/avant, d/g/bas, d/g/droite, d/g/gauche, d/g/haut, g/bas, g/haut, g/p0-p1, g/p0-p5, …)
    origine (0 0 25) x (1 0 0) z (0 0 1)
    origine (40 0 0) x (0 1 0) z (1 0 0)
    3
    origine (0 0 0) x (1 0 0) z (0 0 1)
    |}]

let%expect_test "sommets par nom : ils suivent l'esquisse, pas l'ordre des sommets" =
  let pt s f c = essai (fun () -> Printf.printf "%s %s : (%g %g)\n" f c (Face.point_x s f c) (Face.point_y s f c)) in
  List.iter
    (fun s -> pt s "haut" "p2"; pt s "haut" "p0"; pt s "p1-p2" "p2/haut"; pt s "p0-p5" "p5/bas")
    [ corps 10.; corps ~encoche:true 30. ];
  let cube = Shape.cube (Geom.V3.v 20. 10. 5.) in
  pt cube "haut" "2";
  pt cube "haut" "p2";
  pt Shape.(corps 10. + corps 10.) "haut" "p2";
  pt Shape.(corps 10. + translate (Geom.V3.v 5. 0. 0.) (corps 10.)) "haut" "p2";
  pt Shape.empty "haut" "p2";
  (* Noms et sommets toujours alignés sur les faces. *)
  let ok s = List.map List.length (Face.named_corners s) = List.mapi (fun k _ -> List.length (Face.corners s k)) (Face.planes s) in
  Printf.printf "%b\n" (List.for_all ok [ cube; corps 10.; Shape.(corps ~encoche:true 10. - cylinder ~r:1. ~h:3. ()); Shape.revolve (Profile.rect ~w:5. ~h:5. ()); Shape.empty ]);
  [%expect {|
    haut p2 : (40 20)
    haut p0 : (0 0)
    p1-p2 p2/haut : (20 10)
    p0-p5 p5/bas : (-15 0)
    haut p2 : (40 20)
    haut p0 : (0 0)
    p1-p2 p2/haut : (20 30)
    p0-p5 p5/bas : (-15 0)
    haut 2 : (20 10)
    Face.point_y : pas de sommet « p2 » sur la face « haut » (sommets : 0, 1, 2, 3)
    haut p2 : (40 20)
    Face.point_y : plusieurs sommets « p2 » sur la face « haut » (sommets : 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 4, 5, 6, 7, 8, 9, p0, p1, p2, p3, p5)
    haut p2 : (0 0)
    true
    |}]

let%expect_test "révolution d'angle négatif : les bouts regardent hors de la matière" =
  let p = Profile.(translate (Geom.V2.v 5. 0.) (rect ~w:2. ~h:3. ())) in
  List.iter
    (fun deg ->
      let s = Shape.revolve ~deg p in
      List.iter
        (fun n -> let z = Geom.Frame.z_axis (Face.on s n) in Printf.printf "%g %s : (%.3g %.3g %.3g)\n" deg n (z.x +. 0.) (z.y +. 0.) (z.z +. 0.))
        [ "debut"; "fin" ])
    [ 60.; -60. ];
  [%expect {|
    60 debut : (0 -1 0)
    60 fin : (-0.866 0.5 0)
    -60 debut : (0 1 0)
    -60 fin : (-0.866 -0.5 0)
    |}]

let%expect_test "repère centré sur une face : mêmes axes que on, origine projetée du point donné" =
  let pupitre h =
    Shape.(extrude ~h:100. (Profile.polygon Geom.V2.[ v 0. 0.; v 80. 0.; v 80. h; v 0. 25. ]) |> place Geom.Plane.yz)
  in
  let pv (v : Geom.V3.t) = Printf.sprintf "(%.3g %.3g %.3g)" (v.x +. 0.) (v.y +. 0.) (v.z +. 0.) in
  let show s n p =
    let f = Face.at s n p and g = Face.on s n in
    Printf.printf "%s : origine %s, x %s, y %s, axes de on %b\n" n (pv (Geom.Frame.origin f)) (pv (Geom.Frame.x_axis f))
      (pv (Geom.Frame.y_axis f))
      (Geom.V3.dist (Geom.Frame.x_axis f) (Geom.Frame.x_axis g) +. Geom.V3.dist (Geom.Frame.z_axis f) (Geom.Frame.z_axis g) < 1e-9)
  in
  List.iter (fun h -> show (pupitre h) "c2" (Geom.V3.v 50. 40. ((25. +. h) /. 2.))) [ 55.; 85. ];
  show (pupitre 55.) "c1" (Geom.V3.v 50. 0. 20.);
  show Shape.empty "c1" (Geom.V3.v 1. 2. 3.);
  (match Face.at (pupitre 55.) "haute" Geom.V3.zero with _ -> () | exception Invalid_argument e -> print_endline e);
  [%expect {|
    c2 : origine (50 40 40), x (1 0 0), y (0 0.936 0.351), axes de on true
    c2 : origine (50 40 55), x (1 0 0), y (0 0.8 0.6), axes de on true
    c1 : origine (50 80 20), x (-1 0 0), y (0 0 1), axes de on true
    c1 : origine (1 2 3), x (1 0 0), y (0 1 0), axes de on true
    Face.at : pas de face « haute » (faces : bas, c0, c1, c2, c3, haut) |}]

let%expect_test "profil décalé : flancs nommés, déplacés, numéros des autres faces inchangés" =
  let carre = Profile.polygon [ Geom.V2.v 0. 0.; Geom.V2.v 10. 0.; Geom.V2.v 10. 20.; Geom.V2.v 0. 20. ] in
  let trou = Profile.(difference carre (translate (Geom.V2.v 3. 5.) (rect ~w:2. ~h:4. ()))) in
  let show s =
    List.iter2
      (fun n (p : Face.plane) ->
        Printf.printf "%s : normale (%g %g %g), à %g\n" (Option.value n ~default:"?") (p.normal.x +. 0.) (p.normal.y +. 0.) (p.normal.z +. 0.) (Geom.V3.dot p.normal p.point +. 0.))
      (Face.names s) (Face.planes s)
  in
  show (Shape.extrude ~h:3. (Profile.offset (-0.5) carre));
  [%expect{|
    bas : normale (0 0 -1), à 0
    haut : normale (0 0 1), à 3
    decale:c0 : normale (0 -1 0), à -0.5
    decale:c1 : normale (1 0 0), à 9.5
    decale:c2 : normale (0 1 0), à 19.5
    decale:c3 : normale (-1 0 0), à -0.5 |}];
  (* Un trou se referme quand la matière s'élargit ; les flancs décalés viennent après la boîte. *)
  show Shape.(extrude ~h:3. (Profile.offset 0.5 trou) - cube (Geom.V3.v 1. 1. 1.));
  [%expect{|
    g/bas : normale (0 0 -1), à 0
    g/haut : normale (0 0 1), à 3
    d/bas : normale (0 0 1), à 0
    d/haut : normale (0 0 -1), à -1
    d/avant : normale (0 1 0), à 0
    d/arriere : normale (0 -1 0), à -1
    d/gauche : normale (1 0 0), à 0
    d/droite : normale (-1 0 0), à -1
    ? : normale (0 -1 0), à 0.5
    ? : normale (1 0 0), à 10.5
    ? : normale (0 1 0), à 20.5
    ? : normale (-1 0 0), à 0.5
    ? : normale (0 1 0), à 5.5
    ? : normale (-1 0 0), à -4.5
    ? : normale (0 -1 0), à -8.5
    ? : normale (1 0 0), à 3.5 |}];
  let paroi = Shape.extrude ~h:3. (Profile.difference carre (Profile.offset (-2.) carre)) in
  Printf.printf "%g %d" (Geom.Frame.origin (Face.on paroi "c1")).x (List.length (Face.corners paroi 9));
  [%expect{| 10 0 |}]

(* Le contour d'une face par un de ses sommets : extérieur ou trou, dans le repère de la face. *)
let%expect_test "contour d'une face" =
  let v = Geom.V2.v in
  let plaque = Profile.(difference (rect ~w:20. ~h:10. ()) (translate (v 5. 3.) (rect ~w:4. ~h:2. ()))) in
  let s = Shape.(translate (Geom.V3.v 1. 2. 3.) (extrude ~h:5. plaque) - cube (Geom.V3.v 1. 1. 1.)) in
  let show face c = List.iter (fun (p : Geom.V2.t) -> Printf.printf "(%g %g) " p.x p.y) (Face.outline s face c); print_newline () in
  show "g/haut" "0"; show "g/haut" "6"; show "g/bas" "5"; show "d/haut" "1";
  (match Face.outline s "g/haut" "p9" with _ -> () | exception Invalid_argument m -> print_endline m);
  [%expect{|
    (1 2) (21 2) (21 12) (1 12)
    (6 5) (10 5) (10 7) (6 7)
    (6 -5) (10 -5) (10 -7) (6 -7)
    (0 0) (1 0) (1 -1) (0 -1)
    Face.outline : pas de sommet « p9 » sur la face « g/haut » (sommets : 0, 1, 2, 3, 4, 5, 6, 7) |}]
