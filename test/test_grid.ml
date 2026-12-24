open Cad_parts

let plaque = Cad.Profile.rect ~w:60. ~h:40. ()

let%expect_test "Grid : nombre d'ouvertures, refus" =
  let n shape = List.length (Grid.centres ~shape ~margin:3. ~size:6. ~wall:2. plaque) in
  Printf.printf "%d %d %d\n" (n Grid.Hex) (n Round) (n Square);
  Printf.printf "trop petit : %d\n" (List.length (Grid.centres ~size:50. ~wall:2. plaque));
  let refus f = match f () with _ -> print_endline "accepté" | exception Invalid_argument m -> print_endline m in
  refus (fun () -> Grid.centres ~size:0. ~wall:2. plaque);
  refus (fun () -> Grid.centres ~size:0.1 ~wall:0.1 plaque);
  [%expect {|
    19 33 21
    trop petit : 0
    Grid : dimension négative ou nulle
    Grid : plus de 5000 emplacements, agrandir les ouvertures |}]

(* Toute ouverture gardée est dans la région, à la marge près, trous compris : contrôle
   indépendant de la distance signée, par les formules du rectangle et du disque. *)
let%expect_test "Grid : marge respectée autour d'un trou, pour toute taille" =
  let test =
    QCheck.Test.make ~count:200 ~name:"marge"
      QCheck.(triple (float_range 2. 9.) (float_range 0.8 4.) (float_range 0. 5.))
      (fun (size, wall, margin) ->
        let trou = Geom.V2.v 22. 17. in
        let region = Cad.Profile.(difference plaque (translate trou (circle ~r:7.))) in
        List.for_all
          (fun (c : Geom.V2.t) ->
            let r = (size /. 2.) +. margin -. 1e-3 in
            c.x >= r && c.y >= r && c.x <= 60. -. r && c.y <= 40. -. r
            && Float.hypot (c.x -. trou.x) (c.y -. trou.y) >= 7. +. r)
          (Grid.centres ~shape:Round ~margin ~size ~wall region))
  in
  QCheck.Test.check_exn test;
  [%expect {||}]
