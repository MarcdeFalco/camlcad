(* Évalue le texte d'un modèle, comme le worker de l'éditeur : ppx, puis toplevel. *)

(* Arguments : les archives des bibliothèques, dont on déduit le dossier des interfaces. *)
let init () =
  Toploop.initialize_toplevel_env ();
  ignore (Warnings.parse_options false "-a");
  List.iter
    (fun cma ->
      let name = Filename.remove_extension (Filename.basename cma) in
      Topdirs.dir_directory (Filename.concat (Filename.dirname cma) (Printf.sprintf ".%s.objs/byte" name)))
    (List.tl (Array.to_list Sys.argv))

let phrase str =
  let str = Ppxlib.Driver.map_structure str |> Ppxlib.Selected_ast.to_ocaml Structure in
  let b = Buffer.create 100 in
  let ppf = Format.formatter_of_buffer b in
  match Toploop.execute_phrase false ppf (Parsetree.Ptop_def str) with
  | true -> Ok ()
  | false -> Format.pp_print_flush ppf (); Error (Buffer.contents b)
  | exception e ->
      Location.report_exception ppf e;
      Format.pp_print_flush ppf ();
      Error (Buffer.contents b)

(* Esquisses du journal de [model]. *)
let eval code =
  let env = !Toploop.toplevel_env in
  Fun.protect ~finally:(fun () -> Toploop.toplevel_env := env) @@ fun () ->
  match Ppxlib.Parse.implementation (Lexing.from_string code) with
  | exception e -> Error ("syntaxe : " ^ Printexc.to_string e)
  | s -> (
      match phrase s with
      | Error e -> Error e
      | Ok () -> (
          match phrase (Ppxlib.Parse.implementation (Lexing.from_string "let camlcad_journal = Cad.Doc.run model")) with
          | Error e -> Error e
          | Ok () -> (
              match (Obj.obj (Toploop.getvalue "camlcad_journal") : (Obj.t * Cad.Doc.journal, Cad.Doc.error) result) with
              | Ok (_, j) -> Ok j
              | Error e -> Error e.message)))
