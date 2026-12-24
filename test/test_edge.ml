open Cad
open Geom

let show s a b =
  let f = Edge.between s a b in
  let p (v : V3.t) = Printf.sprintf "(%g %g %g)" (v.x +. 0.) (v.y +. 0.) (v.z +. 0.) in
  Printf.printf "%s/%s : origine %s x %s y %s z %s, longueur %g\n" a b (p (Frame.origin f)) (p (Frame.x_axis f)) (p (Frame.y_axis f))
    (p (Frame.z_axis f)) (Edge.length s a b)

let plaque l e = Shape.cube (V3.v l 20. e)

let%expect_test "l'arête suit les cotes ; x dans la première face, y dans la seconde" =
  show (plaque 30. 5.) "haut" "droite";
  show (plaque 50. 8.) "haut" "droite";
  show (plaque 30. 5.) "droite" "haut";
  [%expect {|
    haut/droite : origine (30 20 5) x (-1 0 0) y (0 0 -1) z (0 -1 0), longueur 20
    haut/droite : origine (50 20 8) x (-1 0 0) y (0 0 -1) z (0 -1 0), longueur 20
    droite/haut : origine (30 0 5) x (0 0 -1) y (-1 0 0) z (0 1 0), longueur 20 |}]

let%expect_test "une encoche ou une autre pièce n'y change rien" =
  let encoche = Shape.(cube (V3.v 5. 4. 7.) |> translate (V3.v 26. 8. (-1.))) in
  let s = Shape.(plaque 30. 5. - encoche + (sphere ~r:3. |> translate (V3.v 5. 5. 5.))) in
  show s "g/g/haut" "g/g/droite";
  [%expect {| g/g/haut/g/g/droite : origine (30 20 5) x (-1 0 0) y (0 0 -1) z (0 -1 0), longueur 20 |}]

let%expect_test "arête inclinée, d'une extrusion placée ; arête rentrante" =
  let coin = Shape.(extrude ~h:10. (Profile.polygon V2.[ v 0. 0.; v 20. 0.; v 10. 10.; v 0. 10. ]) |> rotate ~axis:V3.ez ~deg:90.) in
  show coin "haut" "c1";
  let l = Shape.extrude ~h:10. (Profile.polygon V2.[ v 0. 0.; v 20. 0.; v 20. 5.; v 5. 5.; v 5. 20.; v 0. 20. ]) in
  let f = Edge.between ~concave:true l "c2" "c3" in
  let x = Frame.x_axis f and y = Frame.y_axis f and o = Frame.origin f in
  Printf.printf "rentrante : (%g %g) x (%g %g) y (%g %g)" o.x o.y (x.x +. 0.) (x.y +. 0.) (y.x +. 0.) (y.y +. 0.);
  [%expect {|
    haut/c1 : origine (-10 10 10) x (0.707107 -0.707107 0) y (0 0 -1) z (0.707107 0.707107 0), longueur 14.1421
    rentrante : (5 5) x (1 0) y (0 1) |}]

let%expect_test "erreurs, et étape supprimée" =
  let bad f = try ignore (f ()) with Invalid_argument m -> print_endline m in
  bad (fun () -> Edge.between (plaque 30. 5.) "haut" "bas");
  bad (fun () -> Edge.between (plaque 30. 5.) "haut" "cote");
  bad (fun () -> Edge.between Shape.(plaque 30. 5. + (plaque 5. 5. |> translate (V3.v 40. 3. 0.))) "g/avant" "d/droite");
  Printf.printf "%g %b" (Edge.length Shape.empty "haut" "droite") (Edge.between Shape.empty "haut" "droite" = Frame.world);
  [%expect {|
    Edge : les faces « haut » et « bas » sont parallèles
    Face.on : pas de face « cote » (faces : arriere, avant, bas, droite, gauche, haut)
    Edge : pas d'arête connue entre les faces « g/avant » et « d/droite »
    1 true |}]
