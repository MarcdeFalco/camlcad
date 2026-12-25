open Ppxlib
module D = Cad.Drawn
module Lex = Cad.Ml_lex

type range = { s : int; e : int }
type sort = Point | Line | Circle | Arc | Ellipse
type binding = { keyword : range; pattern : range; exp : range; made : D.mark option }
type group = { bindings : binding list; stop : int }
type entity = { name : string option; group : int; binding : int; call : (range * range list) option; number : bool list }
type items = { elements : range list; opened : bool; left : int; right : int; first : int; from : int }
type leaf = { shape : D.region; at : range; readable : bool }
type region = Leaf of leaf | Sum of { plus : bool; l : region; r : region; at : range }
type tail = Pure of { expr : range; region : region; inner : range option } | Monadic of range

type t = {
  code : string;
  tokens : Lex.tok array;
  start : int;
  stop : int;
  indent : string;
  groups : group array;
  plus : bool;
  returned : bool;
  opened_syntax : bool;
  opened_sketch : bool;
  bound : string list;
  tail : tail;
  entities : sort -> entity array;
  lists : items list;
  constrain : (int * range) option;
  scope : string list;
  owner : string option;
  drawn : D.t;
}

let range (l : location) = { s = l.loc_start.pos_cnum; e = l.loc_end.pos_cnum }
let of_exp e = range e.pexp_loc
let text t r = String.sub t.code r.s (r.e - r.s)
let parse code = match Parse.implementation (Lexing.from_string code) with s -> Some s | exception _ -> None
let line_of code i = String.fold_left (fun n c -> if c = '\n' then n + 1 else n) 1 (String.sub code 0 (min i (String.length code)))

(* Début d'une position du journal, en octets. *)
let offset code (l : Cad.Loc.t) = Option.map (fun (r : Cad.Source_edit.range) -> r.start) (Cad.Source_edit.range_of_loc code l)

let last_name = function Lident n | Ldot (_, n) -> Some n | Lapply _ -> None

let rec variable p =
  match p.ppat_desc with
  | Ppat_var { txt; _ } -> [ txt ]
  | Ppat_alias (p, { txt; _ }) -> txt :: variable p
  | Ppat_tuple l -> List.concat_map variable l
  | Ppat_constraint (p, _) -> variable p
  | _ -> []

(* Une suite de liaisons monadiques : les groupes, les variables liées en chemin, et ce qui les
   termine. *)
let rec path e =
  match e.pexp_desc with
  | Pexp_letop { let_; ands; body } ->
      let gs, vs, tail = path body in
      let g = let_ :: ands in
      (g :: gs, List.concat_map (fun b -> variable b.pbop_pat) g @ vs, tail)
  | Pexp_let (_, vbs, body) -> skip e (List.concat_map (fun vb -> variable vb.pvb_pat) vbs) body
  | Pexp_open (_, body) | Pexp_sequence (_, body) -> skip e [] body
  | _ -> ([], [], e)

and skip e here body = match path body with [], _, _ -> ([], [], e) | gs, vs, tail -> (gs, here @ vs, tail)

let spine e = let gs, _, tail = path e in (gs, tail)

let is_syntax = function Ldot (Lident "Sketch", "Syntax") | Ldot (Ldot (Lident "Cad", "Sketch"), "Syntax") -> true | _ -> false

(* L'expression qui porte l'esquisse : la suite de liaisons dont une commence en [first], sinon le
   corps du [let%sketch] placé en [at]. *)
let find structure ~first ~at =
  let found = ref None and body = ref None and owner = ref None and top = ref None in
  let it =
    object
      inherit Ast_traverse.iter as super

      method! structure_item i =
        (match i.pstr_desc with
        | Pstr_value (_, { pvb_pat = { ppat_desc = Ppat_var { txt; _ } | Ppat_constraint ({ ppat_desc = Ppat_var { txt; _ }; _ }, _); _ }; _ } :: _) -> top := Some txt
        | _ -> top := None);
        super#structure_item i

      method! value_binding vb =
        if vb.pvb_loc.loc_start.pos_cnum = at then body := Some vb.pvb_expr;
        super#value_binding vb

      method! expression e =
        (match e.pexp_desc with
        | Pexp_letop _ when !found = None ->
            let gs, _ = spine e in
            if List.exists (List.exists (fun b -> Some (of_exp b.pbop_exp).s = first)) gs then (found := Some e; owner := !top)
        | _ -> ());
        super#expression e
    end
  in
  it#structure structure;
  match (!found, !body) with
  | Some e, b ->
      let inside = match b with Some b -> (of_exp b).s <= (of_exp e).s && (of_exp e).e <= (of_exp b).e | None -> false in
      Some (e, if inside then None else !owner)
  | None, Some b -> Some (b, None)
  | None, None -> None

(* Variables liées avant [stop], et dans un [let] de [e]. *)
let variables structure ~before =
  let acc = ref [] in
  let it =
    object
      inherit Ast_traverse.iter as super
      method! pattern p =
        (match p.ppat_desc with
        | (Ppat_var { txt; _ } | Ppat_alias (_, { txt; _ })) when p.ppat_loc.loc_start.pos_cnum < before -> acc := txt :: !acc
        | _ -> ());
        super#pattern p
    end
  in
  it#structure structure;
  !acc

let is_number e =
  match e.pexp_desc with
  | Pexp_constant (Pconst_float _) -> true
  | Pexp_apply ({ pexp_desc = Pexp_ident { txt = Lident ("~-." | "~-"); _ }; _ }, [ (_, { pexp_desc = Pexp_constant _; _ }) ]) -> true
  | _ -> false

let applied e =
  match e.pexp_desc with
  | Pexp_apply ({ pexp_desc = Pexp_ident { txt; loc }; _ }, args) -> Option.map (fun n -> (n, (range loc).s, args)) (last_name txt)
  | _ -> None

(* La même, « f @@ x » et « x |> f » compris : le dernier argument est ailleurs, l'appel n'a pas de
   place d'un seul tenant. *)
let rec called e =
  match e.pexp_desc with
  | Pexp_apply ({ pexp_desc = Pexp_ident { txt = Lident (("@@" | "|>") as op); _ }; _ }, [ (_, a); (_, b) ]) -> (
      let f, x = if op = "@@" then (a, b) else (b, a) in
      match f.pexp_desc with
      | Pexp_ident { txt; _ } -> Option.map (fun n -> (n, [ (Nolabel, x) ])) (last_name txt)
      | _ -> Option.map (fun (n, args) -> (n, args @ [ (Nolabel, x) ])) (called f))
  | _ -> Option.map (fun (n, _, args) -> (n, args)) (applied e)

(* Noms du module [Sketch] : « module S = Sketch ». *)
let sketch_names structure =
  let names = ref [ "Sketch" ] in
  let it =
    object (self)
      inherit Ast_traverse.iter as super
      method private add n m =
        match (n, m.pmod_desc) with
        | Some n, Pmod_ident { txt; _ } when (match last_name txt with Some x -> List.mem x !names | None -> false) -> names := n :: !names
        | _ -> ()
      method! module_binding b = self#add b.pmb_name.txt b.pmb_expr; super#module_binding b
      method! expression e =
        (match e.pexp_desc with Pexp_letmodule (n, m, _) -> self#add n.txt m | _ -> ());
        super#expression e
    end
  in
  it#structure structure;
  !names

let opens names (o : open_declaration) =
  match o.popen_expr.pmod_desc with Pmod_ident { txt; _ } -> (match last_name txt with Some n -> List.mem n names | None -> false) | _ -> false

let plain args = List.filter_map (function Nolabel, a -> Some a | _ -> None) args

let rec list_items e =
  match e.pexp_desc with
  | Pexp_construct ({ txt = Lident "::"; _ }, Some { pexp_desc = Pexp_tuple [ x; r ]; _ }) -> Option.map (List.cons x) (list_items r)
  | Pexp_construct ({ txt = Lident "[]"; _ }, None) -> Some []
  | _ -> None

let names es =
  List.fold_right
    (fun e acc -> match (e.pexp_desc, acc) with Pexp_ident { txt = Lident n; _ }, Some l -> Some (n :: l) | _ -> None)
    es (Some [])

let token tokens ~from ~txt =
  Array.fold_left (fun acc (t : Lex.tok) -> if acc = None && t.s >= from && t.txt = txt then Some t.s else acc) None tokens

(* Listes de contraintes de l'argument de [constrain] : les littérales, et au plus un morceau
   calculé, dont le nombre d'éléments se déduit du total. *)
let lists tokens ~names ~opened ~from ~(made : D.mark) e =
  let rec parts opened e =
    match (e.pexp_desc, list_items e) with
    | _, Some l -> [ `List (e, opened, l) ]
    | Pexp_open (o, b), _ when opens names o -> parts true b
    | Pexp_apply ({ pexp_desc = Pexp_ident { txt = Lident "@"; _ }; _ }, [ (_, a); (_, b) ]), _ -> parts opened a @ parts opened b
    | _ -> [ `Other ]
  in
  let ps = parts opened e in
  let known = List.fold_left (fun n -> function `List (_, _, l) -> n + List.length l | `Other -> n) 0 ps in
  let others = List.length (List.filter (( = ) `Other) (List.map (function `Other -> `Other | `List _ -> `List) ps)) in
  let total = made.last.k - made.first.k in
  if others > 1 || (others = 0 && known <> total) then []
  else
    List.fold_left
      (fun (k, acc) p ->
        match p with
        | `Other -> (k + total - known, acc)
        | `List (e, opened, l) ->
            let r = of_exp e in
            let elements = List.map of_exp l in
            let left = match token tokens ~from:r.s ~txt:"[" with Some i -> i + 1 | None -> r.s in
            let after = List.fold_left (fun _ (x : range) -> x.e) left elements in
            let right = Option.value ~default:r.e (token tokens ~from:after ~txt:"]") in
            (k + List.length l, { elements; opened; left; right; first = k; from } :: acc))
      (made.first.k, []) ps
    |> snd |> List.rev

(* Région écrite, comparée à celle qui a été dessinée. [name k i] : nom de l'entité dans le code. *)
let rec region ~name (e : expression) (d : D.region) =
  let at = of_exp e in
  let leaf readable = Leaf { shape = d; at; readable } in
  let ident sort i x = match x.pexp_desc with Pexp_ident { txt = Lident n; _ } -> name sort i = Some n | _ -> false in
  let infix a = match e.pexp_desc with Pexp_apply (f, _) -> (of_exp f).s >= (of_exp a).e | _ -> false in
  match (called e, d) with
  | Some ("+", [ (_, a); (_, b) ]), Union (x, y) when infix a -> Sum { plus = true; l = region ~name a x; r = region ~name b y; at }
  | Some ("-", [ (_, a); (_, b) ]), Diff (x, y) when infix a -> Sum { plus = false; l = region ~name a x; r = region ~name b y; at }
  | Some ("disk", [ (_, x) ]), Disk i -> leaf (ident Circle i x)
  | Some ("oval", [ (_, x) ]), Oval i -> leaf (ident Ellipse i x)
  | Some ("loop", [ (_, x) ]), Path l -> leaf (Option.bind (list_items x) names <> None && List.length l = List.length (Option.get (list_items x)))
  | Some ("path", [ (_, x) ]), Path _ -> leaf (list_items x <> None)
  | _ -> leaf false

let rec undress names e =
  match e.pexp_desc with
  | Pexp_open (o, b) when opens names o -> (fst (undress names b), Some b)
  | _ -> (e, None)

let read code (info : Cad.Doc.sketch_info) =
  let drawn = info.s_drawn in
  let tokens = Lex.tokens code in
  match parse code with
  | None -> Error "le code a une erreur de syntaxe"
  | Some structure -> (
      let at (m : D.mark) = offset code m.loc in
      let first = match drawn.marks with m :: _ -> at m | [] -> None in
      match find structure ~first ~at:(Option.value ~default:(-1) (offset code info.s_loc)) with
      | None -> Error (Printf.sprintf "« %s » n'est pas dans ce code" info.s_name)
      | Some (root, owner) ->
          let gs, tail = spine root in
          let modules = sketch_names structure in
          let mark b = match List.filter (fun m -> at m = Some (of_exp b.pbop_exp).s) drawn.marks with [ m ] -> Some m | _ -> None in
          let binding b =
            { keyword = range b.pbop_op.loc; pattern = range b.pbop_pat.ppat_loc; exp = of_exp b.pbop_exp; made = mark b }
          in
          let group g =
            let bindings = List.map binding g in
            let last = List.fold_left (fun _ b -> b.exp.e) 0 bindings in
            { bindings; stop = (match token tokens ~from:last ~txt:"in" with Some i -> i + 2 | None -> last) }
          in
          let groups = Array.of_list (List.map group gs) in
          let start = if groups = [||] then (of_exp root).s else (List.hd groups.(0).bindings).keyword.s in
          (* Un nom repris plus loin ne désigne plus la première entité. *)
          let _, bound, _ = path root in
          let unique n = List.length (List.filter (( = ) n) bound) = 1 in
          let entities =
            let make fn count (project : D.counts -> int) =
              let a = Array.make count { name = None; group = -1; binding = -1; call = None; number = [] } in
              List.iteri
                (fun gi g ->
                  List.iteri
                    (fun bi b ->
                      match mark b with
                      | None -> ()
                      | Some m ->
                          let total (c : D.counts) = c.p + c.l + c.c + c.a + c.e in
                          let alone = total m.last - total m.first = 1 in
                          for i = project m.first to project m.last - 1 do
                            let name =
                              match b.pbop_pat.ppat_desc with Ppat_var { txt; _ } when alone && unique txt -> Some txt | _ -> None
                            in
                            let call, number =
                              match applied b.pbop_exp with
                              | Some (f, s, args) when alone && List.mem f fn ->
                                  let args = plain args in
                                  (Some ({ s; e = (of_exp b.pbop_exp).e }, List.map of_exp args), List.map is_number args)
                              | _ -> (None, [])
                            in
                            a.(i) <- { name; group = gi; binding = bi; call; number }
                          done)
                    g)
                gs;
              a
            in
            let p = make [ "point" ] (Array.length drawn.points) (fun c -> c.p)
            and l = make [ "line" ] (Array.length drawn.lines) (fun c -> c.l)
            and c = make [ "circle" ] (Array.length drawn.circles) (fun c -> c.c)
            and a = make [ "arc"; "oval_arc" ] (Array.length drawn.arcs) (fun c -> c.a)
            and e = make [ "ellipse" ] (Array.length drawn.ellipses) (fun c -> c.e) in
            function Point -> p | Line -> l | Circle -> c | Arc -> a | Ellipse -> e
          in
          let constrains =
            List.concat
              (List.mapi
                 (fun gi g ->
                   List.filter_map
                     (fun b ->
                       let e, inner = undress modules b.pbop_exp in
                       match (called e, mark b) with
                       | Some ("constrain", [ (_, e) ]), Some m -> Some (gi, m, e, inner <> None)
                       | _ -> None)
                     g)
                 gs)
          in
          let plus = match List.rev gs with (b :: _) :: _ -> b.pbop_op.txt = "let+" | _ -> false in
          let tail, returned =
            match called tail with
            | Some ("return", [ (_, e) ]) when not plus -> (e, true)
            | _ -> (tail, false)
          in
          let rec under e = match e.pexp_desc with Pexp_let (_, _, b) -> under b | _ -> e in
          let tail_ =
            if plus || returned then
              let tail = under tail in
              let body, inner = undress modules tail in
              let name s i = (entities s).(i).name in
              Pure { expr = of_exp tail; region = region ~name body drawn.region; inner = Option.map of_exp inner }
            else Monadic (of_exp tail)
          in
          let bol = match String.rindex_from_opt code (max 0 (start - 1)) '\n' with Some i when start > 0 -> i + 1 | _ -> 0 in
          let indent =
            let rec blank i = if i < start && code.[i] = ' ' then blank (i + 1) else i in
            String.sub code bol (blank bol - bol)
          in
          (* « let open … in » autour de l'esquisse. *)
          let under f =
            let ok = ref false in
            let it =
              object
                inherit Ast_traverse.iter as super
                method! expression e =
                  (match e.pexp_desc with
                  | Pexp_open (o, b) when f o -> if (of_exp b).s <= start && start < (of_exp b).e then ok := true
                  | _ -> ());
                  super#expression e
              end
            in
            it#structure structure;
            !ok
          in
          Ok
            { code; tokens; start; stop = (of_exp root).e; indent; groups; plus; returned;
              opened_syntax = groups <> [||] || under (fun o -> match o.popen_expr.pmod_desc with Pmod_ident { txt; _ } -> is_syntax txt | _ -> false);
              opened_sketch = under (opens modules); tail = tail_; entities; bound;
              lists = List.concat_map (fun (from, made, e, opened) -> lists tokens ~names:modules ~opened ~from ~made e) constrains;
              constrain = (match List.rev constrains with (g, _, e, _) :: _ -> Some (g, of_exp e) | [] -> None);
              scope = variables structure ~before:start; owner; drawn })

let argument t k =
  let c = t.drawn.constraints.(k) in
  if c.value = None then None
  else
    List.find_map
      (fun l ->
        let i = k - l.first in
        if i < 0 || i >= List.length l.elements then None
        else
          let r = List.nth l.elements i in
          match Parse.expression (Lexing.from_string (text t r)) with
          | exception _ -> None
          | e -> (
              match applied e with
              | Some (f, _, args) when f = c.kind && List.length (plain args) = List.length c.refs + 1 ->
                  let v = of_exp (List.nth (plain args) (List.length c.refs)) in
                  Some { s = r.s + v.s; e = r.s + v.e }
              | _ -> None))
      t.lists
