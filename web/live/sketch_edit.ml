(* Réécritures élémentaires pour [Sketch_patch] : retouches de texte, liaisons et éléments de liste. *)
module D = Cad.Drawn
open Sketch_source

exception Refused of string

let refuse fmt = Printf.ksprintf (fun s -> raise (Refused s)) fmt

(* ---------- Texte ---------- *)

type edit = { from : int; upto : int; put : string }

let splice code edits =
  let b = Buffer.create (String.length code + 256) in
  let edits = List.stable_sort (fun x y -> compare (x.from, x.upto) (y.from, y.upto)) edits in
  let last =
    List.fold_left
      (fun (i, erasing) e ->
        (* Deux effacements qui se recouvrent n'en font qu'un. *)
        let from = if erasing && e.put = "" then max i e.from else e.from in
        if from < i then refuse "deux retouches se chevauchent ligne %d" (line_of code e.from);
        Buffer.add_string b (String.sub code i (from - i));
        Buffer.add_string b e.put;
        (max i e.upto, e.put = ""))
      (0, false) edits
    |> fst
  in
  Buffer.add_string b (String.sub code last (String.length code - last));
  Buffer.contents b

let blank c = c = ' ' || c = '\n' || c = '\t' || c = '\r'
let rec back code i = if i > 0 && blank code.[i - 1] then back code (i - 1) else i
let rec ahead code i = if i < String.length code && blank code.[i] then ahead code (i + 1) else i

let column code i = match String.rindex_from_opt code (max 0 (i - 1)) '\n' with Some j when i > 0 -> i - j - 1 | _ -> i

(* Ôte des liaisons [dead] (rangs) d'un groupe. *)
let drop_bindings (t : Sketch_source.t) (g : group) dead =
  let bs = Array.of_list g.bindings in
  let n = Array.length bs in
  let is_dead i = List.mem i dead in
  if List.length dead = n then [ { from = bs.(0).keyword.s; upto = ahead t.code g.stop; put = "" } ]
  else
    let rec first i = if is_dead i then first (i + 1) else i in
    let k = first 0 in
    (if k > 0 then [ { from = bs.(0).pattern.s; upto = bs.(k).pattern.s; put = "" } ] else [])
    @ List.filter_map
        (fun i -> if i > k && is_dead i then Some { from = back t.code bs.(i).keyword.s; upto = bs.(i).exp.e; put = "" } else None)
        (List.init n Fun.id)

(* Ôte des éléments d'une liste de contraintes et en ajoute à la fin. *)
let change_items (t : Sketch_source.t) (l : items) dead added =
  let el = Array.of_list l.elements in
  let n = Array.length el in
  let semi i =
    let stop = if i = n - 1 then l.right else el.(i + 1).s in
    Array.fold_left (fun acc (k : Cad.Ml_lex.tok) -> if acc = None && k.s >= el.(i).e && k.s < stop && k.txt = ";" then Some k.s else acc) None t.tokens
  in
  let is_dead i = List.mem i dead in
  let kept = List.filter (fun i -> not (is_dead i)) (List.init n Fun.id) in
  let last = match List.rev kept with i :: _ -> i | [] -> -1 in
  let gone =
    List.concat_map
      (fun i ->
        let sep = if is_dead i || (i = last && i < n - 1) then Option.to_list (semi i) else [] in
        let ends = i > last && ahead t.code el.(n - 1).e = l.right && added = [] in
        let cut = if is_dead i then [ { from = (if ends && i > 0 then back t.code el.(i).s else el.(i).s); upto = el.(i).e; put = "" } ] else [] in
        (* Le blanc qui suit l'élément ôté part avec lui, s'il n'y a pas de commentaire entre les deux. *)
        match (cut, sep) with
        | [ c ], [ s ] when ahead t.code c.upto = s -> [ { c with upto = (if i < n - 1 then ahead t.code (s + 1) else s + 1) } ]
        | _ -> cut @ List.map (fun s -> { from = s; upto = s + 1; put = "" }) sep)
      (List.init n Fun.id)
  in
  if added = [] then gone
  else
    let pad = "\n" ^ String.make (if n = 0 then column t.code l.left + 1 else column t.code el.(0).s) ' ' in
    let body = String.concat (";" ^ pad) added in
    if last < 0 then gone @ [ { from = l.left; upto = l.left; put = " " ^ body ^ " " } ]
    else
      (* Après un commentaire qui suit le dernier élément gardé. *)
      let at = if last = n - 1 then back t.code l.right else el.(last).e in
      let trailing = last = n - 1 && semi last <> None in
      gone @ [ { from = at; upto = at; put = (if trailing then pad else ";" ^ pad) ^ body } ]

(* ---------- Contours ---------- *)

(* Forme canonique d'un contour : sans les points qui ne font que répéter le bout d'un arc ou d'une
   courbe, et sans égard au départ ni au sens. *)
let canonical arcs l =
  let ends = function
    | D.P i -> (i, i)
    | A k -> let _, a, b, _ = arcs.(k) in (a, b)
    | Rev k -> let _, a, b, _ = arcs.(k) in (b, a)
    | S l -> (List.hd l, List.nth l (List.length l - 1))
  in
  let a = Array.of_list l in
  let n = Array.length a in
  let curve = function D.P _ -> false | _ -> true in
  let keep i =
    match a.(i) with
    | D.P p ->
        let before = a.((i + n - 1) mod n) and after = a.((i + 1) mod n) in
        not ((curve before && snd (ends before) = p) || (curve after && fst (ends after) = p))
    | _ -> true
  in
  let l = List.filteri (fun i _ -> keep i) l in
  let flip = function D.A k -> D.Rev k | Rev k -> A k | S l -> S (List.rev l) | p -> p in
  let rotations l =
    let a = Array.of_list l in
    let n = Array.length a in
    List.init n (fun k -> List.init n (fun i -> a.((i + k) mod n)))
  in
  match rotations l @ rotations (List.rev_map flip l) with [] -> [] | r :: rs -> List.fold_left min r rs

let rec leaves = function Leaf l -> [ l ] | Sum { l; r; _ } -> leaves l @ leaves r

let rec simple = function
  | (D.Path _ | Disk _ | Oval _) as s -> [ s ]
  | Union (a, b) | Diff (a, b) -> simple a @ simple b

let node_at = function Leaf l -> l.at | Sum { at; _ } -> at

(* Ôte des feuilles : [None] si tout part ; [Exit] si la base d'une différence part seule. *)
let rec prune dead = function
  | Leaf l -> if List.memq l dead then None else Some []
  | Sum { plus; l; r; _ } -> (
      match (prune dead l, prune dead r) with
      | None, None -> None
      | Some a, Some b -> Some (a @ b)
      | Some a, None -> Some (a @ [ { from = (node_at l).e; upto = (node_at r).e; put = "" } ])
      | None, Some b -> if plus then Some ({ from = (node_at l).s; upto = (node_at r).s; put = "" } :: b) else raise Exit)

(* ---------- Messages ---------- *)

(* Extrait d'une ligne, pour nommer ce qui bloque. *)
let snippet (t : Sketch_source.t) r =
  let s = String.concat " " (List.filter (( <> ) "") (String.split_on_char ' ' (String.map (fun c -> if c = '\n' then ' ' else c) (text t r)))) in
  if String.length s <= 48 then s
  else
    let rec cut i = if Char.code s.[i] land 0xC0 = 0x80 then cut (i - 1) else i in
    String.sub s 0 (cut 46) ^ "…"

(* « Sketch. » dans « Sketch.loop [ … ] » ; vide si rien ne précède la fonction. *)
let qualifier s =
  let n = String.length s in
  let rec go i last = if i < n && (Cad.Ml_lex.is_ident s.[i] || s.[i] = '.') then go (i + 1) (if s.[i] = '.' then i + 1 else last) else last in
  String.sub s 0 (go 0 0)

let what = function Point -> "ce point" | Line -> "cette ligne" | Circle -> "ce cercle" | Arc -> "cet arc" | Ellipse -> "cette ellipse"
let letter = function Point -> "p" | Line -> "l" | Circle -> "c" | Arc -> "a" | Ellipse -> "e"

(* D'où vient une entité que le code ne désigne pas par un nom. *)
let source (t : Sketch_source.t) (e : entity) =
  if e.group < 0 then "d'une fonction ou d'une répétition du code"
  else
    let b = List.nth t.groups.(e.group).bindings e.binding in
    Printf.sprintf "de « %s » (ligne %d)" (snippet t b.exp) (line_of t.code b.exp.s)
