(* Lecture lexicale des interfaces : les [val] en début de ligne, leur type, et la première phrase
   du commentaire de documentation qui suit. Sort un objet JSON
   { "Shape": [ { "n": nom, "t": type, "d": documentation } ], "Geom.V3": [ … ], … }. *)

let read f =
  let ic = open_in_bin f in
  let s = really_input_string ic (in_channel_length ic) in
  close_in ic;
  s

let starts p s = String.length s >= String.length p && String.sub s 0 (String.length p) = p

(* Espaces et retours à la ligne réunis. *)
let squeeze s =
  String.map (function '\n' | '\t' | '\r' -> ' ' | c -> c) s
  |> String.split_on_char ' ' |> List.filter (( <> ) "") |> String.concat " "

let find_from s i p =
  let n = String.length s and m = String.length p in
  let rec go i = if i + m > n then None else if String.sub s i m = p then Some i else go (i + 1) in
  go i

(* Première phrase : jusqu'au premier « . » suivi d'un blanc ou de la fin. *)
let sentence d =
  let n = String.length d in
  let rec go i = if i >= n then d else if d.[i] = '.' && (i + 1 = n || d.[i + 1] = ' ') && not (i >= 2 && String.sub d (i - 2) 2 = "ch") then String.sub d 0 (i + 1) else go (i + 1) in
  go 0

(* Commentaires doc : [x] et {!X} rendus en texte. *)
let plain d =
  let b = Buffer.create 80 in
  String.iteri (fun i c -> match c with
      | '[' | ']' | '{' | '}' -> ()
      | '!' when i > 0 && d.[i - 1] = '{' -> ()
      | c -> Buffer.add_char b c) d;
  Buffer.contents b

let json s =
  let b = Buffer.create 80 in
  String.iter (function
      | '"' -> Buffer.add_string b "\\\"" | '\\' -> Buffer.add_string b "\\\\"
      | c when Char.code c < 32 -> Buffer.add_char b ' ' | c -> Buffer.add_char b c) s;
  "\"" ^ Buffer.contents b ^ "\""

(* Pour l'éditeur et les tests, pas pour écrire une pièce. *)
let internal = [ "id"; "equal"; "hash"; "view"; "subterms"; "suppressed"; "original"; "pp"; "compare" ]

let vals src =
  let n = String.length src in
  let line_end i = match String.index_from_opt src i '\n' with Some j -> j | None -> n in
  let rec go i acc =
    if i >= n then List.rev acc
    else
      let e = line_end i in
      if not (starts "val " (String.sub src i (min 4 (n - i)))) then go (e + 1) acc
      else
        (* Le type continue sur les lignes indentées. *)
        let rec stop e = if e + 1 < n && src.[e + 1] = ' ' then stop (line_end (e + 1)) else e in
        let e = stop e in
        let decl = squeeze (String.sub src (i + 4) (e - i - 4)) in
        let decl, inline = match find_from decl 0 "(**" with
          | Some k -> (String.trim (String.sub decl 0 k), Some (String.sub decl k (String.length decl - k)))
          | None -> (decl, None) in
        let next = min n (e + 1) in
        let doc = match inline with
          | Some d -> d
          | None when starts "(**" (String.sub src next (min 3 (n - next))) && not (starts "(** {" (String.sub src next (min 5 (n - next)))) -> (
              match find_from src next "*)" with Some k -> squeeze (String.sub src next (k + 2 - next)) | None -> "")
          | None -> "" in
        let doc = if String.length doc >= 5 then sentence (String.trim (plain (String.sub doc 3 (String.length doc - 5)))) else "" in
        let acc = match find_from decl 0 " : " with
          | Some k when decl.[0] <> '(' && not (List.mem (String.sub decl 0 k) internal) ->
              (String.sub decl 0 k, String.sub decl (k + 3) (String.length decl - k - 3), doc) :: acc
          | _ -> acc in
        go (e + 1) acc
  in
  go 0 []

let () =
  let path f =
    let m = String.capitalize_ascii Filename.(remove_extension (basename f)) in
    match Filename.(basename (dirname f)) with
    | "geom" -> "Geom." ^ m | "parts" -> "Cad_parts." ^ m | "mech" -> "Cad_mech." ^ m | _ -> m in
  let files = List.tl (Array.to_list Sys.argv) in
  let entry f =
    let v (n, t, d) = Printf.sprintf "    { \"n\": %s, \"t\": %s, \"d\": %s }" (json n) (json t) (json d) in
    Printf.sprintf "  %s: [\n%s\n  ]" (json (path f)) (String.concat ",\n" (List.map v (vals (read f)))) in
  Printf.printf "{\n%s\n}\n" (String.concat ",\n" (List.map entry files))
