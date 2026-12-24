open Cad_parts

let%expect_test "Snap : lame libre, allongement, refus" =
  Printf.printf "%.3f %.4f\n" (Snap.free_length ~l:15. ~d:1. ()) (Snap.hook_strain ~l:15. ~t:1.5 ~d:1. ());
  Printf.printf "%.3f %.4f\n" (Snap.free_length ~catch:90. ~l:15. ~d:1. ()) (Snap.hook_strain ~catch:90. ~l:15. ~t:1.5 ~d:1. ());
  let refus f = match f () with _ -> print_endline "accepté" | exception Invalid_argument m -> print_endline m in
  refus (fun () -> Snap.hook ~w:0. ~l:15. ~t:1.5 ~d:1. ());
  refus (fun () -> Snap.hook ~catch:20. ~w:6. ~l:15. ~t:1.5 ~d:1. ());
  refus (fun () -> Snap.hook ~w:6. ~l:5. ~t:1.5 ~d:1. ());
  refus (fun () -> Snap.socket ~clearance:(-0.1) ~w:6. ~l:15. ~t:1.5 ~d:1. ());
  [%expect {|
    11.768 0.0162
    12.768 0.0138
    Snap : dimension négative ou nulle
    Snap : angle de retenue hors de 30° à 90°
    Snap : lame trop courte pour cette dent
    Snap : jeu négatif |}]
