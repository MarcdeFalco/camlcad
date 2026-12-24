open Cad_parts

let%expect_test "Text : traits, largeur, caractères ramenés, erreurs" =
  let n s = List.length (Text.strokes s) in
  Printf.printf "%d %d %d %d %d\n" (n "I") (n "AB 1") (n "é") (n "E") (n "%");
  Printf.printf "%g %g\n" (Text.width ~size:6. "ABC") (Text.width ~size:6. "");
  (match Text.strokes "a" with
  | [ first; _ ] -> List.iter (fun (q : Geom.V2.t) -> Printf.printf "(%g,%g) " q.x q.y) first
  | _ -> print_string "?");
  print_newline ();
  (* Accents : au-dessus de la capitale, sans la toucher ; apostrophe droite ou courbe. *)
  let bas s = List.concat (List.filteri (fun i _ -> i >= n "E") (Text.strokes s)) |> List.fold_left (fun m (q : Geom.V2.t) -> Float.min m q.y) 99. in
  Printf.printf "%d %d %g %b %b\n" (n "Ç") (n "Ñ") (bas "ê") (Text.strokes "ê" = Text.strokes "Ê") (Text.strokes "L'A" = Text.strokes "L’A");
  (match Text.profile ~size:0. "A" with _ -> () | exception Invalid_argument m -> print_endline m);
  [%expect {|
    3 6 3 2 2
    16 0
    (0,0) (2,6) (4,0)
    2 2 7.4 true true
    Text.profile : size <= 0
    |}]
