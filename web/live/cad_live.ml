open Ppxlib

type slot = { start : int; stop : int; int : bool }

(* Écriture décimale simple, celle que [number] relit (ni 0x10, ni 0b1). *)
let decimal s =
  s <> "" && String.for_all (function '0' .. '9' | '_' | '.' | 'e' | 'E' | '+' | '-' -> true | _ -> false) s

(* Place du nombre [digits] qui termine l'expression finissant en [stop] : l'emplacement d'une
   expression entre parenthèses les comprend. *)
let locate text digits stop =
  let rec back i = if i > 0 && (match text.[i - 1] with ')' | ' ' | '\n' -> true | _ -> false) then back (i - 1) else i in
  let n = String.length digits in
  let stop = if stop <= String.length text then back stop else 0 in
  if stop >= n && String.sub text (stop - n) n = digits then Some (stop - n, stop) else None

let instrument ~offset ~len ~first ~text ~getter str =
  let slots = ref [] and n = ref 0 in
  let map =
    object
      inherit Ast_traverse.map as super

      method! expression e =
        let read ~int s =
          (* « -5. » est une constante négative : seul le nombre est lu dans la table. *)
          let neg = s.[0] = '-' in
          let digits = if neg then String.sub s 1 (String.length s - 1) else s in
          match locate text digits e.pexp_loc.loc_end.pos_cnum with
          | None -> super#expression e
          | Some (start, stop) when start < offset || stop > offset + len -> super#expression e
          | Some (start, stop) ->
              let i = !n in
              incr n;
              slots := { start = start - offset; stop = stop - offset; int } :: !slots;
              let loc = { e.pexp_loc with loc_ghost = true } in
              let open Ast_builder.Default in
              let call f x = pexp_apply ~loc (pexp_ident ~loc { txt = f; loc }) [ (Nolabel, x) ] in
              let v = call (Longident.parse (getter ~int)) (eint ~loc (first + i)) in
              let v = if neg then call (Ldot (Lident "Stdlib", if int then "~-" else "~-.")) v else v in
              (* Marque lue par [let%param], qui ne voit plus le littéral entier. *)
              let mark = if int then [ attribute ~loc ~name:{ txt = "cad.int"; loc } ~payload:(PStr []) ] else [] in
              { v with pexp_loc = e.pexp_loc; pexp_attributes = mark @ super#attributes e.pexp_attributes }
        in
        match e.pexp_desc with
        | Pexp_constant (Pconst_float (s, None)) when decimal s -> read ~int:false s
        | Pexp_constant (Pconst_integer (s, None)) when decimal s -> read ~int:true s
        | _ -> super#expression e
    end
  in
  let str = map#structure str in
  (str, Array.of_list (List.rev !slots))

type t = { code : string; slots : slot array; text : string; now : (int * int) array; order : int array }

(* Fin du nombre décimal qui commence en [i] ; flottant s'il a un point ou un exposant. *)
let number s i =
  let n = String.length s in
  let digit j = j < n && match s.[j] with '0' .. '9' -> true | _ -> false in
  let rec run j = if j < n && (digit j || s.[j] = '_') then run (j + 1) else j in
  if not (digit i) then None
  else
    let j = run i in
    let dot = j < n && s.[j] = '.' in
    let j = if dot then run (j + 1) else j in
    let exp = j < n && (s.[j] = 'e' || s.[j] = 'E') in
    let k = if exp then (if j + 1 < n && (s.[j + 1] = '-' || s.[j + 1] = '+') then j + 2 else j + 1) else j in
    if exp && not (digit k) then None
    else
      let stop = if exp then run k else j in
      (* suffixe ou identifiant collé (0x10, 5L, 3m) : pas un nombre simple *)
      let glued = stop < n && match s.[stop] with 'a' .. 'z' | 'A' .. 'Z' | '\'' | '.' -> true | _ -> false in
      if glued then None else Some (stop, not (dot || exp))

let value text (a, b) = float_of_string (String.sub text a (b - a))

let make code slots =
  let order = Array.init (Array.length slots) Fun.id in
  Array.sort (fun i j -> compare slots.(i).start slots.(j).start) order;
  let last = ref 0 in
  let ok i =
    let s = slots.(i) in
    let good = s.start >= !last && s.stop <= String.length code && number code s.start = Some (s.stop, s.int) in
    last := s.stop;
    good
  in
  if Array.for_all ok order then
    Some { code; slots; text = code; now = Array.map (fun s -> (s.start, s.stop)) slots; order }
  else None

let values t = Array.map (value t.text) t.now

(* Entier trop grand pour [int] : la compilation le refuserait. *)
let fits text (a, b) = int_of_string_opt (String.sub text a (b - a)) <> None

let patch t text =
  let now = Array.copy t.now in
  let same a b len = a + len <= String.length t.code && b + len <= String.length text && String.sub t.code a len = String.sub text b len in
  let rec go k from_code from_text =
    if k = Array.length t.order then
      let len = String.length t.code - from_code in
      if String.length text - from_text = len && same from_code from_text len then Some { t with text; now } else None
    else
      let i = t.order.(k) in
      let s = t.slots.(i) in
      let len = s.start - from_code in
      if not (same from_code from_text len) then None
      else
        let a = from_text + len in
        match number text a with
        | Some (b, int) when int = s.int && ((not int) || fits text (a, b)) ->
            now.(i) <- (a, b);
            go (k + 1) s.stop b
        | _ -> None
  in
  go 0 0 0

let relocate t (l : Cad.Loc.t) =
  if l.line <= 0 || t.text == t.code then l
  else
    (* début, dans le code compilé, de la ligne [l.line] *)
    let rec bol line i =
      if line = 1 then Some i
      else match String.index_from_opt t.code i '\n' with Some j -> bol (line - 1) (j + 1) | None -> None
    in
    match bol l.line 0 with
    | None -> l
    | Some b ->
        let shift o =
          let d = ref 0 in
          Array.iteri (fun i s -> if s.stop <= o then let x, y = t.now.(i) in d := !d + (y - x) - (s.stop - s.start)) t.slots;
          o + !d
        in
        let b' = shift b in
        { l with start_col = shift (b + l.start_col) - b'; end_col = shift (b + l.end_col) - b' }

let journal place (j : Cad.Doc.journal) : Cad.Doc.journal =
  { params = List.map (fun (p : Cad.Doc.param_info) -> { p with p_loc = place p.p_loc }) j.params;
    features = List.map (fun (f : Cad.Doc.feature_info) -> { f with f_loc = place f.f_loc }) j.features;
    sketches =
      List.map
        (fun (s : Cad.Doc.sketch_info) ->
          let marks = List.map (fun (m : Cad.Drawn.mark) -> { m with loc = place m.loc }) s.s_drawn.marks in
          { s with s_loc = place s.s_loc; s_drawn = { s.s_drawn with marks } })
        j.sketches }
