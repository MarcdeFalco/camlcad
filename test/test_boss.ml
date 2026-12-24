open Cad_parts

let%expect_test "Boss : trous et diamètre extérieur" =
  List.iter
    (fun d -> Printf.printf "M%g : %g %g %g, fût %g\n" d (Boss.hole Tap d) (Boss.hole Insert d) (Boss.hole Clearance d) (Boss.outer ~d ()))
    [ 2.; 3.; 4.; 5.; 6. ];
  let refus f = match f () with _ -> print_endline "accepté" | exception Invalid_argument m -> print_endline m in
  refus (fun () -> Boss.hole Insert 1.5);
  refus (fun () -> Boss.hole Tap 30.);
  refus (fun () -> Boss.post ~wall:0. ~d:3. ~h:10. ());
  refus (fun () -> Boss.post ~ribs:(-1) ~d:3. ~h:10. ());
  [%expect {|
    M2 : 1.6 3.2 2.4, fût 5.6
    M3 : 2.5 4 3.4, fût 8.5
    M4 : 3.3 5.6 4.5, fût 11.3
    M5 : 4.2 6.4 5.5, fût 14.2
    M6 : 5 8 6.6, fût 17
    Boss.hole : pas de trou d'insert pour M1.5
    Thread.pitch : pas de pas ISO pour M30 (de M2 à M24)
    Boss.post : dimension négative ou nulle
    Boss.post : dimension négative ou nulle |}]
