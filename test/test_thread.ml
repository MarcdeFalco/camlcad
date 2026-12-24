open Cad_parts

let%expect_test "Thread : pas ISO, section" =
  Printf.printf "%g %g %g\n" (Thread.pitch 3.) (Thread.pitch 6.) (Thread.pitch 10.);
  (match Thread.pitch 30. with _ -> () | exception Invalid_argument m -> print_endline m);
  (match Cad.Profile.view (Thread.section ~segments:4 ~d:6. ~pitch:1. ()) with
  | Polygon ps -> List.iter (fun (p : Geom.V2.t) -> Printf.printf "(%.3f, %.3f) " (p.x +. 0.) (p.y +. 0.)) ps
  | _ -> print_string "?");
  [%expect {|
    0.5 1 1.5
    Thread.pitch : pas de pas ISO pour M30 (de M2 à M24)
    (2.387, 0.000) (0.000, 2.693) (-3.000, 0.000) (-0.000, -2.693)
    |}]

let%expect_test "Thread : filet plus profond que le rayon refusé" =
  (match Thread.rod ~d:1. ~pitch:2. ~h:4. () with _ -> print_endline "accepté" | exception Invalid_argument m -> print_endline m);
  [%expect {| Thread : pas trop grand pour ce diamètre (filet plus profond que le rayon) |}]

let%expect_test "pas et trous entre deux diamètres normalisés" =
  Printf.printf "%g %g %g %g\n" (Thread.pitch 5.5) (Boss.hole Clearance 3.5) (Boss.hole Insert 2.5) (Boss.hole Tap 7.);
  [%expect {| 0.9 3.95 3.6 5.875 |}]
