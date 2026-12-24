open Cad
module E = Eval.Make (Fake_kernel)

let%expect_test "mémoïsation : un sous-terme partagé est évalué une fois" =
  Fake_kernel.calls := 0;
  let s = Shape.sphere ~r:5. in
  let u = Shape.(s + translate (Geom.V3.v 1. 0. 0.) s) in
  let c = E.create () in
  print_endline (E.solid c u);
  Printf.printf "appels=%d\n" !Fake_kernel.calls;
  ignore (E.solid c u);
  let calls, hits = E.stats c in
  Printf.printf "appels=%d hits=%d\n" calls hits;
  [%expect {|
    U(sphere,T(sphere))
    appels=3
    appels=3 hits=2 |}]

let%expect_test "segments : tolérance de corde" =
  let q = Eval.default_quality in
  Printf.printf "%d %d %d\n"
    (Eval.segments q ~r:0.5 ~deg:360.)
    (Eval.segments q ~r:10. ~deg:360.)
    (Eval.segments q ~r:10. ~deg:90.);
  (* n = ceil (angle_rad / (2 acos (1 - tol / r))), borné par min/max au prorata de l'angle.
     r = 0.5 : 15.7 -> 16 ; r = 10 : 70.2 -> 71 ; r = 10, 90° : 17.6 -> 18 *)
  [%expect {| 16 71 18 |}]

let%expect_test "sweep : seuls les termes inutiles sont rendus au noyau" =
  let c = E.create () in
  let a = Shape.cube (Geom.V3.v 1. 2. 3.) and p = Profile.circle ~r:4. in
  let vieux = Shape.(a + extrude ~h:7. p) and neuf = Shape.(a - extrude ~h:8. p) in
  ignore (E.solid c vieux);
  ignore (E.solid c neuf);
  Fake_kernel.freed := [];
  let n = E.sweep c ~keep:[ neuf ] in
  List.iter print_endline (List.sort compare !Fake_kernel.freed);
  Printf.printf "%d oubliés\n" n;
  Fake_kernel.calls := 0;
  ignore (E.solid c neuf);
  Printf.printf "gardé : %d appel ; " !Fake_kernel.calls;
  ignore (E.solid c vieux);
  Printf.printf "refait : %d appels ; " !Fake_kernel.calls;
  Fake_kernel.freed := [];
  ignore (E.sweep c ~keep:[]);
  Printf.printf "rien à garder : %d rendus\n" (List.length !Fake_kernel.freed);
  [%expect {|
    U(cube,ext(contours(1)))
    ext(contours(1))
    2 oubliés
    gardé : 0 appel ; refait : 2 appels ; rien à garder : 6 rendus
    |}]

let%expect_test "longue union : arbre équilibré, un opérande changé n'en refait que log n" =
  let c = E.create () in
  let trou i r = Shape.(cylinder ~r ~h:1. () |> translate (Geom.V3.v (float i) 0. 0.)) in
  let trous r = Shape.union (List.init 100 (fun i -> trou i (if i = 40 then r else 1.))) in
  let appels f = Fake_kernel.calls := 0; ignore (f ()); !Fake_kernel.calls in
  Printf.printf "première : %d\n" (appels (fun () -> E.solid c (trous 1.)));
  Printf.printf "un trou changé : %d\n" (appels (fun () -> E.solid c (trous 2.)));
  Printf.printf "un trou ajouté : %d\n" (appels (fun () -> E.solid c Shape.(trous 2. + trou 100 1.)));
  ignore (E.sweep c ~keep:[ trous 2. ]);
  Printf.printf "après sweep, un autre changé : %d\n" (appels (fun () -> E.solid c (trous 3.)));
  [%expect {|
    première : 200
    un trou changé : 9
    un trou ajouté : 4
    après sweep, un autre changé : 9 |}]
