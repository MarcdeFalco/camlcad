(* Cad_live : changer un nombre du code sans recompiler. L'arbre est instrumenté et réécrit en
   texte, ce que le worker compile ; les positions sont celles du code. *)

let prefix = "let make () = let module M = struct\n# 1 \"model.ml\"\n"

let live code =
  let text = prefix ^ code ^ "\nend in M.model" in
  let str, slots =
    Cad_live.instrument ~offset:(String.length prefix) ~len:(String.length code) ~first:0 ~text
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

(* Cad_steps : découpage en étapes. *)
let split code =
  match Cad_steps.split code with
  | None -> print_endline "tout compiler"
  | Some (opens, steps) ->
      Printf.printf "%S\n" opens;
      List.iter
        (fun (s : Cad_steps.t) ->
          let kind = match s.kind with Bind -> "let" | Shape -> "forme" | Number -> "nombre" | Final None -> "fin" | Final (Some t) -> "fin : " ^ t in
          Printf.printf "%d %s [%s] %S lit %s\n" s.start kind (String.concat " " s.binds) s.text (String.concat " " s.uses))
        steps

let%expect_test "découpage" =
  split "open Cad\nopen Geom\n\nlet model : Shape.t Doc.t =\n  let%param r = 5. [@range 1., 9.] in (* note *)\n  let%param n = 3 in\n  let d, _ = (2. *. r, n) in\n  let f x = x +. d in\n  let%feat a = Shape.sphere ~r:(f r) [@@suppress] in\n  Doc.return a\n";
  [%expect {|
    "open Cad\nopen Geom"
    50 nombre [r] "let%param r = 5. [@range 1., 9.]" lit
    99 let [n] "let%param n = 3" lit
    120 let [d] "let d, _ = (2. *. r, n)" lit *. n r
    149 let [f] "let f x = x +. d" lit +. d x
    171 forme [a] "let%feat a = Shape.sphere ~r:(f r) [@@suppress]" lit f r
    224 fin : Shape.t Doc.t [] "Doc.return a" lit a |}];
  split "open Cad\nlet r = 5.\nlet rec f x = f (x +. r)\nlet model = Doc.return (f r)";
  [%expect {|
    "open Cad"
    9 let [r] "let r = 5." lit
    20 let [f] "let rec f x = f (x +. r)" lit +. f r x
    57 fin [] "Doc.return (f r)" lit f r |}];
  split "let model = let%feat a = b in (let%feat c = a in Doc.return c)";
  [%expect {|
    ""
    12 forme [a] "let%feat a = b" lit b
    30 fin [] "(let%feat c = a in Doc.return c)" lit a c |}];
  List.iter split
    [ "let r = 5.\nopen Cad\nlet model = Doc.return r"; "type t = int\nlet model = let%feat a = b in a"; "let model = Doc.return a"; "let model = let%feat a = in a";
      "let autre = let%feat a = b in Doc.return a"; "" ];
  [%expect {|
    tout compiler
    tout compiler
    tout compiler
    tout compiler
    tout compiler
    tout compiler |}]

let%expect_test "phrases et positions" =
  let code = "open Cad\nlet model =\n  let%feat a = f 1. in let%feat b =\n    g a in\n  Doc.return b" in
  let _, steps = Option.get (Cad_steps.split code) in
  let b = List.nth steps 1 in
  let show cell s = let p, q = Cad_steps.phrase ~id:7 ~cell ~deps:[ ([ "a" ], "__s3") ] s in print_endline (p ^ s.text ^ q) in
  show None b; show (Some "__s2") b; show None (List.nth steps 2);
  let l = Cad_steps.place ~code ~start:b.start { Cad.Loc.none with line = 1; start_col = 4; end_col = 24 } in
  Printf.printf "%d %d %d\n" l.line l.start_col l.end_col;
  [%expect {|
    let __s7 = Cad_web_hook.step  7 (fun () -> let (a) = Cad_web_hook.read __s3 in
    # 1 "@7"
    let%feat b =
        g a
    in Cad_web_hook.return (b))

    let __s7 = Cad_web_hook.step ~into:__s2 7 (fun () -> let (a) = Cad_web_hook.read __s3 in
    # 1 "@7"
    let%feat b =
        g a
    in Cad_web_hook.return (b))

    let __s7 = fun () -> let (a) = Cad_web_hook.read __s3 in (
    # 1 "@7"
    Doc.return b
    )

    3 27 47 |}]

let%expect_test "nom redéfini : la dernière définition est lue" =
  let _, steps =
    Option.get (Cad_steps.split "let model = let a = 1. in let b, c = a, 2. in let a = a +. b in let c, a = a, c in Doc.return (a +. b)")
  in
  ignore
    (List.fold_left
       (fun (before, i) (s : Cad_steps.t) ->
         let deps = Cad_steps.deps before s in
         Printf.printf "%d lit %s\n" i (String.concat " " (List.map (fun (v, c) -> Printf.sprintf "%d(%s)" c (String.concat "," v)) deps));
         ((s, i) :: before, i + 1))
       ([], 1) steps);
  [%expect {|
    1 lit
    2 lit 1(a)
    3 lit 1(a) 2(b,c)
    4 lit 2(b,c) 3(a)
    5 lit 2(b,c) 4(c,a) |}]
