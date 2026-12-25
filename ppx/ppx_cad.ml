open Ppxlib

let loc_expr (l : location) =
  let loc = l in
  let s = l.loc_start and e = l.loc_end in
  let file = Ast_builder.Default.estring ~loc s.pos_fname in
  let line = Ast_builder.Default.eint ~loc s.pos_lnum in
  let c0 = Ast_builder.Default.eint ~loc (s.pos_cnum - s.pos_bol) in
  let c1 = Ast_builder.Default.eint ~loc (e.pos_cnum - s.pos_bol) in
  [%expr Cad.Loc.of_pos ([%e file], [%e line], [%e c0], [%e c1])]

let error ~loc fmt = Location.raise_errorf ~loc fmt

let var_name (vb : value_binding) =
  match vb.pvb_pat.ppat_desc with
  | Ppat_var { txt; _ } -> txt
  | Ppat_constraint ({ ppat_desc = Ppat_var { txt; _ }; _ }, _) -> txt
  | _ -> error ~loc:vb.pvb_pat.ppat_loc "let%%feat/let%%param : le motif doit être une variable"

let find_attr name attrs = List.find_opt (fun a -> a.attr_name.txt = name) attrs

let attr_expr (a : attribute) =
  match a.attr_payload with
  | PStr [ { pstr_desc = Pstr_eval (e, _); _ } ] -> e
  | _ -> error ~loc:a.attr_loc "[@%s] attend une expression" a.attr_name.txt

let strip attrs names = List.filter (fun a -> not (List.mem a.attr_name.txt names)) attrs

let feat_binding (vb : value_binding) k =
  let loc = vb.pvb_loc in
  let e = vb.pvb_expr in
  let name =
    match find_attr "name" (vb.pvb_attributes @ e.pexp_attributes) with
    | Some a -> attr_expr a
    | None -> Ast_builder.Default.estring ~loc (var_name vb)
  in
  let e = { e with pexp_attributes = strip e.pexp_attributes [ "name" ] } in
  let suppressed = Ast_builder.Default.ebool ~loc (find_attr "suppress" vb.pvb_attributes <> None) in
  [%expr
    Cad.Doc.bind
      (Cad.Doc.feature ~loc:[%e loc_expr loc] ~suppressed:[%e suppressed] ~name:[%e name] [%e e])
      (fun [%p vb.pvb_pat] -> [%e k])]

let param_binding (vb : value_binding) k =
  let loc = vb.pvb_loc in
  let d = vb.pvb_expr in
  let opt n = Option.map attr_expr (find_attr n d.pexp_attributes) in
  let default = { d with pexp_attributes = strip d.pexp_attributes [ "range"; "unit"; "cad.int" ] } in
  let name = Ast_builder.Default.estring ~loc (var_name vb) in
  let range = match opt "range" with Some r -> [%expr Some [%e r]] | None -> [%expr None] in
  (* valeur entière : paramètre entier ; [cad.int] : entier que l'éditeur lit dans une table (Cad_live) *)
  let param =
    match d.pexp_desc with
    | Pexp_constant (Pconst_integer _) -> [%expr Cad.Doc.param_int]
    | _ when find_attr "cad.int" d.pexp_attributes <> None -> [%expr Cad.Doc.param_int]
    | _ -> [%expr Cad.Doc.param]
  in
  let unit_ = match opt "unit" with Some u -> [%expr Some [%e u]] | None -> [%expr None] in
  [%expr
    Cad.Doc.bind
      ([%e param] ~loc:[%e loc_expr d.pexp_loc] ?range:[%e range] ?unit_:[%e unit_] [%e name]
         [%e default])
      (fun [%p vb.pvb_pat] -> [%e k])]

let sketch_binding (vb : value_binding) k =
  let loc = vb.pvb_loc in
  let name = Ast_builder.Default.estring ~loc (match vb.pvb_pat.ppat_desc with Ppat_any -> "_" | _ -> var_name vb) in
  [%expr Cad.Doc.bind (Cad.Sketch.to_doc ~loc:[%e loc_expr loc] ~name:[%e name] [%e vb.pvb_expr]) (fun [%p vb.pvb_pat] -> [%e k])]

let expand one ~ctxt:_ expr =
  match expr.pexp_desc with
  | Pexp_let (Nonrecursive, vbs, body) -> List.fold_right one vbs body
  | Pexp_let (Recursive, _, _) -> error ~loc:expr.pexp_loc "let rec n'est pas permis ici"
  | _ -> error ~loc:expr.pexp_loc "attendu : let%%… x = e in k"

let ext name one =
  Extension.V3.declare name Extension.Context.expression
    Ast_pattern.(single_expr_payload __)
    (expand one)

(* Sous « let open Sketch.Syntax in », chaque liaison note ce qu'elle crée ([Cad.Sketch.traced]) :
   l'éditeur relie ainsi une ligne du dessin à sa ligne de code. [Sketch] se reconnaît aussi sous un
   autre nom (« module S = Sketch ») et déjà ouvert (« let open Sketch in let open Syntax in »). *)
let trace_sketches () =
  let traced (b : binding_op) =
    let loc = b.pbop_exp.pexp_loc in
    { b with pbop_exp = [%expr Cad.Sketch.traced [%e loc_expr loc] [%e b.pbop_exp]] }
  in
  let rec spine e =
    match e.pexp_desc with
    | Pexp_letop { let_; ands; body } ->
        { e with pexp_desc = Pexp_letop { let_ = traced let_; ands = List.map traced ands; body = spine body } }
    | Pexp_let (r, vbs, body) -> { e with pexp_desc = Pexp_let (r, vbs, spine body) }
    | Pexp_letmodule (n, m, body) -> { e with pexp_desc = Pexp_letmodule (n, m, spine body) }
    (* Un autre « let open … Syntax in » a déjà noté les siennes. *)
    | Pexp_open (o, body) when not (is_syntax o) -> { e with pexp_desc = Pexp_open (o, spine body) }
    | Pexp_sequence (a, body) -> { e with pexp_desc = Pexp_sequence (a, spine body) }
    | _ -> e
  and is_syntax o = match o.popen_expr.pmod_desc with Pmod_ident { txt = Lident "Syntax" | Ldot (_, "Syntax"); _ } -> true | _ -> false in
  object (self)
    inherit Ast_traverse.map as super
    val mutable names = [ "Sketch" ] (* noms du module *)
    val mutable opened = false (* « Syntax » seul est celui de Sketch *)

    method private sketch = function Lident n -> List.mem n names | Ldot (Lident "Cad", "Sketch") -> true | _ -> false
    method private syntax = function Ldot (m, "Syntax") -> self#sketch m | Lident "Syntax" -> opened | _ -> false
    method private alias n m = match (n, m.pmod_desc) with Some n, Pmod_ident { txt; _ } when self#sketch txt -> names <- n :: names | Some n, _ -> names <- List.filter (( <> ) n) names | None, _ -> ()
    method private enter m =
      match m.pmod_desc with
      | Pmod_ident { txt; _ } when self#sketch txt -> opened <- true
      | Pmod_ident { txt = Lident "Doc" | Ldot (_, "Doc"); _ } -> opened <- false
      | _ -> ()

    method! structure_item i =
      let i = super#structure_item i in
      (match i.pstr_desc with
      | Pstr_module { pmb_name = { txt; _ }; pmb_expr; _ } -> self#alias txt pmb_expr
      | Pstr_open o -> self#enter o.popen_expr
      | _ -> ());
      i

    method! expression e =
      let n = names and o = opened in
      let own = match e.pexp_desc with Pexp_open ({ popen_expr = { pmod_desc = Pmod_ident { txt; _ }; _ }; _ }, _) -> self#syntax txt | _ -> false in
      (match e.pexp_desc with
      | Pexp_open (o, _) -> self#enter o.popen_expr
      | Pexp_letmodule ({ txt; _ }, m, _) -> self#alias txt m
      | _ -> ());
      let e = super#expression e in
      names <- n;
      opened <- o;
      match e.pexp_desc with
      | Pexp_open (o, body) when own -> { e with pexp_desc = Pexp_open (o, spine body) }
      | _ -> e
  end

let () =
  Driver.register_transformation "camlcad" ~impl:(fun s -> (trace_sketches ())#structure s)
    ~rules:
      [ Context_free.Rule.extension (ext "feat" feat_binding);
        Context_free.Rule.extension (ext "param" param_binding);
        Context_free.Rule.extension (ext "sketch" sketch_binding) ]
