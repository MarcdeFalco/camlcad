open Ppxlib

type kind = Bind | Shape | Number | Final of string option
type t = { start : int; text : string; kind : kind; binds : string list; uses : string list }

let idents =
  object
    inherit [string list] Ast_traverse.fold as super

    method! expression e acc =
      let acc =
        match e.pexp_desc with
        | Pexp_ident { txt = Lident x; _ } -> x :: acc
        | Pexp_letop { let_; ands; _ } -> List.fold_left (fun acc b -> b.pbop_op.txt :: acc) acc (let_ :: ands)
        | _ -> acc
      in
      super#expression e acc
  end

let variables =
  object
    inherit [string list] Ast_traverse.fold as super

    method! pattern p acc =
      let acc = match p.ppat_desc with Ppat_var { txt; _ } | Ppat_alias (_, { txt; _ }) -> txt :: acc | _ -> acc in
      super#pattern p acc
  end

let simple x = x <> "" && match x.[0] with 'a' .. 'z' | '_' -> true | _ -> false
let slice code (a : int) b = if a < 0 || b > String.length code || a > b then "" else String.sub code a (b - a)
let from l = l.loc_start.pos_cnum
let upto l = l.loc_end.pos_cnum

(* Étape liée [let… = …] qui commence en [start], ou [None] : tout le reste est l'expression finale. *)
let bound code kind start (vb : value_binding) =
  let text = slice code start (upto vb.pvb_loc) in
  let binds = List.rev (variables#pattern vb.pvb_pat []) in
  if String.length text > 3 && String.sub text 0 3 = "let" && List.for_all simple binds then
    Some { start; text; kind; binds; uses = List.sort_uniq compare (idents#value_binding vb []) }
  else None

(* Définitions qui précèdent [model] : des étapes comme les autres. [None] s'il y a autre chose. *)
let rec helpers code acc = function
  | [] -> None
  | [ last ] -> Some (acc, last)
  | { pstr_desc = Pstr_value (_, [ vb ]); pstr_loc } :: rest ->
      Option.bind (bound code Bind (from pstr_loc) vb) (fun s -> helpers code (s :: acc) rest)
  | _ -> None

let rec steps code ty acc e =
  let final () =
    let start = from e.pexp_loc in
    List.rev
      ({ start; text = slice code start (upto e.pexp_loc); kind = Final ty; binds = [];
         uses = List.sort_uniq compare (idents#expression e []) }
      :: acc)
  in
  let go kind vb body = match bound code kind (from e.pexp_loc) vb with Some s -> steps code ty (s :: acc) body | None -> final () in
  match e.pexp_desc with
  | Pexp_let (_, [ vb ], body) when e.pexp_attributes = [] -> go Bind vb body
  | Pexp_extension
      ({ txt = ("feat" | "param" | "sketch") as x; _ },
       PStr [ { pstr_desc = Pstr_eval ({ pexp_desc = Pexp_let (Nonrecursive, [ vb ], body); _ }, []); _ } ])
    when e.pexp_attributes = [] ->
      go (match (x, vb.pvb_expr.pexp_desc) with
          | "feat", _ -> Shape
          | "param", Pexp_constant (Pconst_float _) -> Number
          | _ -> Bind) vb body
  | _ -> final ()

let split code =
  match Parse.implementation (Lexing.from_string code) with
  | exception _ -> None
  | str -> (
      let opens, rest = List.partition (fun i -> match i.pstr_desc with Pstr_open _ -> true | _ -> false) str in
      let first = match rest with i :: _ -> from i.pstr_loc | [] -> 0 in
      match helpers code [] rest with
      | Some (before, { pstr_desc = Pstr_value (Nonrecursive, [ { pvb_pat; pvb_expr; pvb_attributes = []; _ } ]); _ })
        when List.for_all (fun o -> from o.pstr_loc < first) opens -> (
          let ty t = Some (slice code (from t.ptyp_loc) (upto t.ptyp_loc)) in
          let named p = match p.ppat_desc with Ppat_var { txt = "model"; _ } -> true | _ -> false in
          let ty, e =
            match (pvb_pat.ppat_desc, pvb_expr.pexp_desc) with
            | _, Pexp_constraint (e, t) -> (ty t, e)
            | Ppat_constraint (_, { ptyp_desc = Ptyp_poly ([], t); _ }), _ | Ppat_constraint (_, t), _ -> (ty t, pvb_expr)
            | _ -> (
                (* ppxlib récent range l'annotation hors du motif, dans un champ absent des versions
                   d'avant : on la lit dans le texte, entre le nom et le « = ». *)
                let gap = String.trim (slice code (upto pvb_pat.ppat_loc) (from pvb_expr.pexp_loc)) in
                let n = String.length gap in
                if n > 2 && gap.[0] = ':' && gap.[n - 1] = '=' then (Some (String.trim (String.sub gap 1 (n - 2))), pvb_expr) else (None, pvb_expr))
          in
          let is_model = match pvb_pat.ppat_desc with Ppat_constraint (p, _) -> named p | _ -> named pvb_pat in
          match steps code ty before e with
          | _ :: _ :: _ as l when is_model && List.for_all (fun s -> s.text <> "") l ->
              Some (String.concat "\n" (List.map (fun o -> slice code (from o.pstr_loc) (upto o.pstr_loc)) opens), l)
          | _ -> None)
      | _ -> None)

let deps before (s : t) =
  let read = List.filter_map (fun x -> List.find_opt (fun (t, _) -> List.mem x t.binds) before) s.uses in
  List.filter (fun (t, _) -> List.exists (fun (r, _) -> r == t) read) before |> List.rev_map (fun (t, c) -> (t.binds, c))

let name = Printf.sprintf "__s%d"
let tuple l = "(" ^ String.concat ", " l ^ ")"

let phrase ~id ~cell ~deps s =
  let read = String.concat "" (List.map (fun (vars, c) -> Printf.sprintf "let %s = Cad_web_hook.read %s in " (tuple vars) c) deps) in
  let line = Printf.sprintf "\n# 1 \"@%d\"\n" id in
  match s.kind with
  | Final ty ->
      ( Printf.sprintf "let %s = fun () -> %s(" (name id) read ^ line,
        match ty with Some t -> Printf.sprintf "\n: %s)\n" t | None -> "\n)\n" )
  | Bind | Shape | Number ->
      let cell = match cell with Some c -> "~into:" ^ c | None -> "" in
      (Printf.sprintf "let %s = Cad_web_hook.step %s %d (fun () -> %s" (name id) cell id read ^ line,
       Printf.sprintf "\nin Cad_web_hook.return %s)\n" (tuple s.binds))

let place ~code ~start (l : Cad.Loc.t) =
  if l.line <= 0 then l
  else
    let line = ref l.line and bol = ref 0 in
    String.iteri (fun i c -> if i < start && c = '\n' then (incr line; bol := i + 1)) code;
    let shift = if l.line = 1 then start - !bol else 0 in
    { l with line = !line; start_col = l.start_col + shift; end_col = l.end_col + shift }
