(* Cad_live : changer un nombre du code sans recompiler. L'arbre est instrumenté et réécrit en
   texte, ce que le worker compile ; les positions sont celles du code. *)

let prefix = "let make () = let module M = struct\n# 1 \"model.ml\"\n"

let live code =
  let text = prefix ^ code ^ "\nend in M.model" in
  let str, slots =
    Cad_live.instrument ~offset:(String.length prefix) ~text
      ~getter:(fun ~int -> if int then "H.int" else "H.float")
      (Ppxlib.Parse.implementation (Lexing.from_string text))
  in
  (str, Cad_live.make code slots)

let values t = String.concat " " (Array.to_list (Array.map (Printf.sprintf "%g") (Cad_live.values t)))

let show code edits =
  match live code with
  | _, None -> print_endline "refusé"
  | _, Some t ->
      print_endline (values t);
      List.iter
        (fun c -> print_endline (match Cad_live.patch t c with Some t -> values t | None -> "recompiler"))
        edits

let%expect_test "arbre instrumenté : signe conservé, motifs et chaînes intacts" =
  let str, _ = live "let model = match f (-5.) 3 [@range 1., 2.] with 0 -> \"7\" | n -> n - 0x10" in
  print_endline (Ppxlib.Pprintast.string_of_structure str);
  [%expect {|
    let make () =
      let module M =
        struct
          let model =
            match ((f (Stdlib.(~-.) (H.float 0)) ((H.int 1)[@cad.int ]))
              [@range ((H.float 2), (H.float 3))])
            with
            | 0 -> "7"
            | n -> n - 0x10
        end in M.model |}]

let%expect_test "paramètre entier : reconnu une fois son littéral lu dans la table" =
  let str, _ = live "let model = let%param n = 14 [@range 8, 30] in let%param d = 5. in f n d" in
  let text = Ppxlib.Pprintast.string_of_structure (Ppxlib.Driver.map_structure str) in
  let count w = List.length (List.filter (( = ) w) (String.split_on_char ' ' (String.map (function '(' | ')' | '\n' -> ' ' | c -> c) text))) in
  Printf.printf "param_int %d, param %d" (count "Cad.Doc.param_int") (count "Cad.Doc.param");
  [%expect {| param_int 1, param 1 |}]

let%expect_test "nombres changés" =
  show "let model = box 10. 20.5 (-3) (* 4 *)"
    [ "let model = box 100. 1e2 (-12) (* 4 *)"; "let model = box 10. 20.5 (-3) (* 5 *)";
      "let model = box 10 20.5 (-3) (* 4 *)"; "let model = box 10. 20.5 (3) (* 4 *)";
      "let model = box 10. 20.5 (-3) (* 4 *) "; "let model = box 10. 20.5m (-3) (* 4 *)";
      "let model = box 10. x (-3) (* 4 *)"; "let model = box 10. 20.5 (-99999999999999999999) (* 4 *)" ];
  [%expect {|
    10 20.5 3
    100 100 12
    recompiler
    recompiler
    recompiler
    recompiler
    recompiler
    recompiler
    recompiler |}]

let%expect_test "positions ramenées au nouveau texte" =
  let code = "let a = 1.\nlet model = f 2. (g 3. h)" and code' = "let a = 1234.\nlet model = f 25.5 (g 3. h)" in
  let _, t = live code in
  let t = Option.get (Cad_live.patch (Option.get t) code') in
  let l : Cad.Loc.t = { Cad.Loc.none with line = 2; start_col = 17; end_col = 25 } in
  let l' = Cad_live.relocate t l in
  let line = List.nth (String.split_on_char '\n' code') (l'.line - 1) in
  print_endline (String.sub line l'.start_col (l'.end_col - l'.start_col));
  [%expect {| (g 3. h) |}]

(* Tous les exemples ont des nombres modifiables sans recompiler. *)
let%expect_test "exemples" =
  let files = Sys.readdir "../examples" |> Array.to_list |> List.filter (fun f -> Filename.check_suffix f ".ml" && not (Filename.check_suffix f ".pp.ml")) in
  List.iter
    (fun f ->
      let ic = open_in_bin (Filename.concat "../examples" f) in
      let code = really_input_string ic (in_channel_length ic) in
      close_in ic;
      match live (code ^ "\nlet model = model") with
      | _, None -> print_endline (f ^ " : refusé")
      | _, Some t -> if Array.length (Cad_live.values t) = 0 then print_endline (f ^ " : aucun nombre"))
    (List.sort compare files);
  [%expect {| cad_examples.ml : aucun nombre |}]
