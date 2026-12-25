open Ml_lex

type place =
  | Component of { owner : string; index : int; size : int; vector : int }
  | Labelled of string
  | Named of string

type t = { rank : int; place : place; start : int; stop : int }

let sym t i txt = i >= 0 && i < Array.length t && t.(i).k = Sym && t.(i).txt = txt
let ident t i = i >= 0 && i < Array.length t && t.(i).k = Ident

(* Indice de la parenthèse qui ferme celle de [i]. *)
let closing t i last =
  let rec go j depth =
    if j > last then None
    else if sym t j "(" then go (j + 1) (depth + 1)
    else if sym t j ")" then if depth = 1 then Some j else go (j + 1) (depth - 1)
    else go (j + 1) depth
  in
  go i 0

(* Dernier jeton de l'argument qui commence en [i] : nombre, chemin, parenthèses. *)
let atom t i last =
  let rec path j = if sym t (j + 1) "." && ident t (j + 2) && j + 2 <= last then path (j + 2) else j in
  if i > last then None
  else match t.(i).k with
    | Num _ | Lit -> Some i
    | Ident -> Some (path i)
    | Sym -> if t.(i).txt = "(" then closing t i last else None

let slot t place i j = { rank = 0; place; start = t.(i).s; stop = t.(j).e }

let owner t i =
  let i = if sym t (i - 1) "." && ident t (i - 2) then i - 2 else i in
  let rec back j = if sym t j "(" then back (j - 1) else j in
  let j = back (i - 1) in
  if ident t j then t.(j).txt
  else if sym t j ":" && ident t (j - 1) && (sym t (j - 2) "~" || sym t (j - 2) "?") then "~" ^ t.(j - 1).txt
  else ""

let vector t i last =
  let size = if t.(i).txt = "V3" then 3 else 2 in
  let owner = owner t i in
  let rec go k j =
    if k = size then []
    else match atom t j last with
      | None -> []
      | Some e -> slot t (Component { owner; index = k; size; vector = t.(i).s }) j e :: go (k + 1) (e + 1)
  in
  go 0 (i + 3)

(* « let r = e in » : jusqu'au « in », si e n'est pas elle-même une suite de liaisons. *)
let named t i last =
  let rec go j depth =
    if j > last then []
    else if ident t j && t.(j).txt = "in" && depth = 0 then
      if j > i + 3 then [ slot t (Named t.(i + 1).txt) (i + 3) (j - 1) ] else []
    else if ident t j && List.mem t.(j).txt [ "let"; "fun"; "function"; "match" ] then []
    else go (j + 1) (if sym t j "(" then depth + 1 else if sym t j ")" then depth - 1 else depth)
  in
  go (i + 3) 0

let scan t ~first ~last =
  let at i =
    if ident t i && (t.(i).txt = "V3" || t.(i).txt = "V2") && sym t (i + 1) "." && ident t (i + 2) && t.(i + 2).txt = "v"
    then vector t i last
    else if sym t i "~" && ident t (i + 1) && sym t (i + 2) ":" then
      match atom t (i + 3) last with Some e -> [ slot t (Labelled ("~" ^ t.(i + 1).txt)) (i + 3) e ] | None -> []
    else if ident t i && t.(i).txt = "let" && ident t (i + 1) && sym t (i + 2) "=" then named t i last
    else []
  in
  List.mapi (fun rank s -> { s with rank }) (List.concat (List.init (max 0 (last - first + 1)) (fun k -> at (first + k))))

let innermost slots off =
  List.fold_left
    (fun best s ->
      if off < s.start || off >= s.stop then best
      else match best with Some b when b.stop - b.start <= s.stop - s.start -> best | _ -> Some s)
    None slots

let expression place code =
  let t = tokens code in
  let n = Array.length t in
  let ops = [ "("; ")"; "."; "+"; "-"; "*"; "/"; "+."; "-."; "*."; "/."; "~-"; "~-." ] in
  let depth = ref 0 and ok = ref (n > 0) in
  Array.iter
    (fun tk ->
      if tk.k = Lit || (tk.k = Sym && not (List.mem tk.txt ops)) then ok := false;
      if tk.k = Ident && List.mem tk.txt [ "in"; "let"; "fun"; "if"; "then"; "else"; "match" ] then ok := false;
      if tk.k = Sym && tk.txt = "(" then incr depth;
      if tk.k = Sym && tk.txt = ")" then decr depth;
      if !depth < 0 then ok := false)
    t;
  if not (!ok && !depth = 0) then Error (Printf.sprintf "« %s » n'est pas un calcul de cote" code)
  else
    let code = String.trim code in
    match place with
    | Named _ -> Ok code
    | Component _ | Labelled _ -> Ok (if atom t 0 (n - 1) = Some (n - 1) then code else "(" ^ code ^ ")")
