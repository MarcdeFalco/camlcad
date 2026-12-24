type kind = Ident | Num of bool (* flottant ? *) | Sym | Lit (* chaîne, caractère *)
type tok = { k : kind; s : int; e : int; txt : string }

let is_digit c = c >= '0' && c <= '9'
let is_alpha c = (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || c = '_'
let is_ident c = is_alpha c || is_digit c || c = '\''
let is_op c = String.contains "!$%&*+-./:<=>?@^|~#" c

(* Fin d'une chaîne commencée en [i] (après le guillemet). *)
let rec skip_string src i =
  let n = String.length src in
  if i >= n then n
  else match src.[i] with '"' -> i + 1 | '\\' -> skip_string src (i + 2) | _ -> skip_string src (i + 1)

(* {id|…|id} : [i] pointe sur l'accolade ; [None] si ce n'en est pas une. *)
let quoted_string src i =
  let n = String.length src in
  let j = ref (i + 1) in
  while !j < n && (src.[!j] = '_' || (src.[!j] >= 'a' && src.[!j] <= 'z')) do incr j done;
  if !j < n && src.[!j] = '|' then
    let close = "|" ^ String.sub src (i + 1) (!j - i - 1) ^ "}" in
    let m = String.length close in
    let rec find k = if k + m > n then n else if String.sub src k m = close then k + m else find (k + 1) in
    Some (find (!j + 1))
  else None

let rec skip_comment src i depth =
  let n = String.length src in
  if i >= n then n
  else if i + 1 < n && src.[i] = '(' && src.[i + 1] = '*' then skip_comment src (i + 2) (depth + 1)
  else if i + 1 < n && src.[i] = '*' && src.[i + 1] = ')' then
    if depth = 1 then i + 2 else skip_comment src (i + 2) (depth - 1)
  else if src.[i] = '"' then skip_comment src (skip_string src (i + 1)) depth
  else skip_comment src (i + 1) depth

let tokens src =
  let n = String.length src in
  let acc = ref [] in
  let add k s e = acc := { k; s; e; txt = String.sub src s (e - s) } :: !acc in
  let rec go i =
    if i >= n then ()
    else
      let c = src.[i] in
      if c = ' ' || c = '\n' || c = '\t' || c = '\r' then go (i + 1)
      else if c = '(' && i + 1 < n && src.[i + 1] = '*' then go (skip_comment src (i + 2) 1)
      else if c = '"' then (
        let e = skip_string src (i + 1) in
        add Lit i e; go e)
      else if c = '{' && quoted_string src i <> None then (
        let e = Option.get (quoted_string src i) in
        add Lit i e; go e)
      else if c = '\'' && i + 2 < n && (src.[i + 1] = '\\' || src.[i + 2] = '\'') then (
        let j = ref (i + 2) in
        while !j < n && src.[!j] <> '\'' do incr j done;
        let e = min n (!j + 1) in
        add Lit i e; go e)
      else if is_digit c then (
        let j = ref i and fl = ref false in
        let digits () = while !j < n && (is_digit src.[!j] || src.[!j] = '_') do incr j done in
        if c = '0' && i + 1 < n && (src.[i + 1] = 'x' || src.[i + 1] = 'X') then (
          j := i + 2;
          while !j < n && (is_ident src.[!j]) do incr j done)
        else (
          digits ();
          if !j < n && src.[!j] = '.' then (fl := true; incr j; digits ());
          if !j < n && (src.[!j] = 'e' || src.[!j] = 'E') then (
            fl := true; incr j;
            if !j < n && (src.[!j] = '+' || src.[!j] = '-') then incr j;
            digits ()));
        add (Num !fl) i !j; go !j)
      else if is_alpha c then (
        let j = ref i in
        while !j < n && is_ident src.[!j] do incr j done;
        (* let%feat, let%param… : un seul jeton *)
        if !j + 1 < n && src.[!j] = '%' && is_alpha src.[!j + 1] then (
          incr j;
          while !j < n && (is_ident src.[!j] || src.[!j] = '.') do incr j done);
        add Ident i !j; go !j)
      else if is_op c then (
        let j = ref i in
        while !j < n && is_op src.[!j] do incr j done;
        add Sym i !j; go !j)
      else (add Sym i (i + 1); go (i + 1))
  in
  go 0;
  Array.of_list (List.rev !acc)
