open Cad
open Geom

let r x = (Float.round (x *. 1000.) /. 1000.) +. 0.

let pp (c : Round.t) =
  let o = Frame.origin c.frame and z = Frame.z_axis c.frame in
  Printf.printf "%s Ø%g long %g, origine (%g %g %g) axe (%g %g %g)\n" (if c.outer then "arbre" else "trou") (r (2. *. c.r)) (r c.h) (r o.x) (r o.y)
    (r o.z) (r z.x) (r z.y) (r z.z)

let essai f = try pp (f ()) with Invalid_argument m -> print_endline m
let plaque e = Shape.cube (V3.v 40. 30. e)
let a x y z s = Shape.translate (V3.v x y z) s

let%expect_test "arbre enfoncé dans une plaque : seul ce qui dépasse, et il suit la plaque" =
  let corps e = Shape.(plaque e + a 20. 15. 1. (cylinder ~r:5. ~h:30. ())) in
  pp (Round.on (corps 6.) "flanc");
  pp (Round.on (corps 10.) "d/flanc");
  pp (Round.on (corps 40.) "flanc");
  [%expect {|
    arbre Ø10 long 25, origine (20 15 6) axe (0 0 1)
    arbre Ø10 long 21, origine (20 15 10) axe (0 0 1)
    arbre Ø10 long 0, origine (20 15 1) axe (0 0 1)
    |}]

let%expect_test "trou d'un outil qui dépasse ; deux parois ; trou borgne" =
  let perce e = Shape.(plaque e - a 20. 15. (-5.) (cylinder ~r:3. ~h:50. ())) in
  pp (Round.on (perce 6.) "flanc");
  pp (Round.on (perce 12.) "flanc");
  let tube = Shape.(cube (V3.v 40. 30. 20.) - a 4. (-1.) 4. (cube (V3.v 32. 32. 10.)) - a 20. 15. (-5.) (cylinder ~r:3. ~h:50. ())) in
  List.iter pp (Round.spans tube (List.assoc "d/flanc" (Round.all tube)));
  essai (fun () -> Round.on tube "flanc");
  essai (fun () -> Round.on ~span:0 tube "flanc");
  essai (fun () -> Round.on ~span:2 tube "flanc");
  pp (Round.on Shape.(plaque 10. - a 20. 15. 4. (cylinder ~r:3. ~h:50. ())) "flanc");
  [%expect {|
    trou Ø6 long 6, origine (20 15 0) axe (0 0 1)
    trou Ø6 long 12, origine (20 15 0) axe (0 0 1)
    trou Ø6 long 4, origine (20 15 0) axe (0 0 1)
    trou Ø6 long 6, origine (20 15 14) axe (0 0 1)
    trou Ø6 long 6, origine (20 15 14) axe (0 0 1)
    trou Ø6 long 4, origine (20 15 0) axe (0 0 1)
    Round.on : 2 partie(s) visible(s), pas de partie 2 : « flanc » (faces rondes : d/flanc)
    trou Ø6 long 6, origine (20 15 4) axe (0 0 1)
    |}]

let%expect_test "extrusion d'une esquisse, révolution, pièce placée et retournée" =
  let bague h = Shape.extrude ~h Profile.(difference (circle ~r:10.) (circle ~r:6.)) in
  List.iter (fun (n, _) -> pp (Round.on (bague 8.) n)) (Round.all (bague 8.));
  let tourne l = Shape.revolve (Profile.polygon V2.[ v 0. 0.; v 8. 0.; v 8. 5.; v 4. 5.; v 4. l; v 0. l ]) in
  pp (Round.on (tourne 20.) "c3");
  pp (Round.on Shape.(tourne 30. |> rotate ~axis:V3.ey ~deg:90. |> mirror ~normal:V3.ex) "c3");
  [%expect {|
    arbre Ø20 long 8, origine (0 0 0) axe (0 0 1)
    trou Ø12 long 8, origine (0 0 0) axe (0 0 1)
    arbre Ø8 long 15, origine (0 0 5) axe (0 0 1)
    arbre Ø8 long 25, origine (-5 0 0) axe (-1 0 0)
    |}]

let%expect_test "goulot d'une coque : la paroi intérieure, du fond à l'ouverture" =
  let pot h = let c = Shape.cylinder ~r:20. ~h () in Shape.shell ~t:2. ~openings:[ Face.on c "haut" ] c in
  List.iter (fun h -> pp (Round.on (pot h) "d/flanc"); pp (Round.on (pot h) "g/flanc")) [ 30.; 50. ];
  [%expect {|
    trou Ø36 long 28, origine (0 0 2) axe (0 0 1)
    arbre Ø40 long 30, origine (0 0 0) axe (0 0 1)
    trou Ø36 long 48, origine (0 0 2) axe (0 0 1)
    arbre Ø40 long 50, origine (0 0 0) axe (0 0 1)
    |}]

let%expect_test "coupe en biais : jusqu'au plus loin ; congé, trou latéral : la face reste d'un tenant" =
  let biais = Shape.(cylinder ~r:5. ~h:30. () - (cube (V3.v 40. 40. 40.) |> a (-20.) (-20.) 0. |> rotate ~axis:V3.ey ~deg:45. |> a 0. 0. 20.)) in
  pp (Round.on biais "g/flanc");
  pp (Round.on Shape.(cylinder ~r:5. ~h:30. () - (cylinder ~center:true ~r:2. ~h:20. () |> rotate ~axis:V3.ex ~deg:90. |> a 0. 0. 15.)) "g/flanc");
  [%expect {|
    arbre Ø10 long 24.999, origine (0 0 0) axe (0 0 1)
    arbre Ø10 long 30, origine (0 0 0) axe (0 0 1)
    |}]

let%expect_test "erreurs et solide vide" =
  essai (fun () -> Round.on (plaque 5.) "flanc");
  essai (fun () -> Round.on Shape.(cylinder ~r:5. ~h:30. () + cylinder ~r:3. ~h:40. ()) "flanc");
  essai (fun () -> Round.on Shape.empty "flanc");
  [%expect {|
    Round.on : pas de face ronde « flanc » (faces rondes : )
    Round.on : plusieurs faces rondes « flanc » (faces rondes : d/flanc, g/flanc)
    arbre Ø0 long 0, origine (0 0 0) axe (0 0 1)
    |}]
