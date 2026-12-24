(* extraire blocs FICHIER.md…            : un module OCaml de tous les blocs ```ocaml
   extraire omissions FICHIER.md… X.mli… : valeurs publiques que la documentation tait

   Trois sortes de blocs : des signatures ([module X : sig]), comparées aux vrais modules ;
   un fichier complet ([let model]) ; sinon des définitions, compilées à la suite. *)
let read f = In_channel.with_open_bin f In_channel.input_all
let lines s = String.split_on_char '\n' s
let starts p s = String.length s >= String.length p && String.sub s 0 (String.length p) = p

let contains s sub =
  let n = String.length sub in
  let rec go i = i + n <= String.length s && (String.sub s i n = sub || go (i + 1)) in
  go 0

(* Blocs du fichier : (première ligne, texte). *)
let blocks f =
  let rec go n cur acc = function
    | [] -> (match cur with None -> List.rev acc | Some _ -> failwith (f ^ " : bloc non fermé"))
    | l :: r -> (
        match cur with
        | None -> go (n + 1) (if String.trim l = "```ocaml" then Some (n + 1, []) else None) acc r
        | Some (k, b) when String.trim l = "```" -> go (n + 1) None ((k, String.concat "\n" (List.rev b)) :: acc) r
        | Some (k, b) -> go (n + 1) (Some (k, l :: b)) acc r)
  in
  go 1 None [] (lines (read f))

type kind = Signature | Fichier | Extrait

let kind b =
  if List.exists (fun l -> starts "module " l && contains l ": sig") (lines b) then Signature
  else if contains b "let model" then Fichier
  else Extrait

let blocs files =
  let all = List.concat_map (fun f -> List.map (fun (n, b) -> (f, n, b)) (blocks f)) files in
  let print (f, n, b) = Printf.printf "# %d %S\n%s\n" n f b in
  let only k = List.filter (fun (_, _, b) -> kind b = k) all in
  print_endline "module Loc = Cad.Loc\nmodule type API = sig";
  List.iter print (only Signature);
  print_endline "end\nmodule _ : API = struct include Geom include Cad include Cad_parts include Cad_mech end";
  print_endline "module Extraits = struct\nopen Cad open Geom open Cad_parts open Cad_mech";
  List.iter print (only Extrait);
  print_endline "end";
  List.iteri (fun i b -> Printf.printf "module Fichier%d = struct\n" i; print b; print_endline "end") (only Fichier)

(* Noms déclarés par [val] dans une signature ; [on_module] suit les modules de la documentation. *)
let vals text =
  let words = List.concat_map (String.split_on_char ' ') (List.concat_map (String.split_on_char '\t') (lines text)) in
  let rec go acc = function
    | "val" :: "(" :: op :: _ :: r -> go (("( " ^ op ^ " )") :: acc) r
    | "val" :: n :: r -> go (n :: acc) (List.filter (( <> ) "") r)
    | _ :: r -> go acc r
    | [] -> List.rev acc
  in
  go [] (List.filter (( <> ) "") words)

let documented files =
  let tbl = Hashtbl.create 32 in
  List.iter
    (fun f ->
      List.iter
        (fun (_, b) ->
          ignore
            (List.fold_left
               (fun cur l ->
                 let cur = if starts "module " l && contains l ": sig" then List.nth (String.split_on_char ' ' l) 1 else cur in
                 if cur <> "" then Hashtbl.replace tbl cur (vals l @ Option.value (Hashtbl.find_opt tbl cur) ~default:[]);
                 cur)
               "" (lines b)))
        (List.filter (fun (_, b) -> kind b = Signature) (blocks f)))
    files;
  tbl

let omissions files =
  let md, mli = List.partition (fun f -> Filename.check_suffix f ".md") files in
  let doc = documented md in
  let mods = List.map (fun f -> (String.capitalize_ascii (Filename.chop_suffix (Filename.basename f) ".mli"), f)) mli in
  let known, unknown = List.partition (fun (m, _) -> Hashtbl.mem doc m) (List.sort compare mods) in
  List.iter
    (fun (m, f) ->
      let shown = Hashtbl.find doc m in
      match List.filter (fun v -> not (List.mem v shown)) (List.sort_uniq compare (vals (read f))) with
      | [] -> ()
      | l -> Printf.printf "%s : %s\n" m (String.concat " " l))
    known;
  Printf.printf "Modules sans documentation : %s\n" (String.concat " " (List.map fst unknown))

let () =
  match Array.to_list Sys.argv with
  | _ :: "blocs" :: files -> blocs files
  | _ :: "omissions" :: files -> omissions files
  | _ -> prerr_endline "usage : extraire (blocs|omissions) FICHIER…"; exit 2
