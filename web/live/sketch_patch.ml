module D = Cad.Drawn
module Desc = Cad.Sketch_desc
open Sketch_source
open Sketch_edit

type change = {
  desc : Desc.t;
  origin : sort -> int option array;
  kept : int option array;
  ghosts : int list;
  guides : int list;
}

type written = { code : string; points : Geom.V2.t array; radii : float array }

let last_group (t : Sketch_source.t) = Array.length t.groups - 1

(* ---------- Application ---------- *)

let later = max_int

let rewrite (t : Sketch_source.t) ch ~all_starts =
  let d = ch.desc and old = t.drawn in
  let edits = ref [] in
  let add from upto put = edits := { from; upto; put } :: !edits in
  let sorts = [ Point; Line; Circle; Arc; Ellipse ] in
  let count = function
    | Point -> Array.length d.points | Line -> Array.length d.lines | Circle -> Array.length d.circles
    | Arc -> Array.length d.arcs | Ellipse -> Array.length d.ellipses
  in
  let origin s j = (ch.origin s).(j) in
  let old_count s = Array.length (t.entities s) in
  (* Ancien rang → nouveau. *)
  let now =
    List.map
      (fun s ->
        let a = Array.make (old_count s) None in
        Array.iteri (fun j -> function Some i when i < Array.length a && a.(i) = None -> a.(i) <- Some j | _ -> ()) (ch.origin s);
        (s, a))
      sorts
  in
  let now s i = (List.assoc s now).(i) in
  (* Une même origine pour deux entités (copie) : la première la garde. *)
  let origin s j = match origin s j with Some i when i < old_count s && now s i = Some j -> Some i | _ -> None in
  let entity s i = (t.entities s).(i) in

  (* Noms *)
  let taken = Hashtbl.create 64 in
  Array.iter (fun (k : Cad.Ml_lex.tok) -> if k.s >= t.start && k.s < t.stop then Hashtbl.replace taken k.txt ()) t.tokens;
  (* Un nom neuf ne masque pas un paramètre dont une cote se sert. *)
  List.iter
    (fun (c : Desc.constr) -> Option.iter (fun e -> Array.iter (fun (k : Cad.Ml_lex.tok) -> Hashtbl.replace taken k.txt ()) (Cad.Ml_lex.tokens e)) c.expr)
    d.constraints;
  let fresh base =
    let rec go k = let n = base ^ string_of_int k in if Hashtbl.mem taken n then go (k + 1) else (Hashtbl.replace taken n (); n) in
    go
  in
  let given = Hashtbl.create 16 in
  let name s j =
    match origin s j with
    | Some i -> (
        match (entity s i).name with
        | Some n -> n
        | None -> refuse "%s vient %s : le code ne lui donne pas de nom, rien ne peut s'y attacher" (what s) (source t (entity s i)))
    | None -> (
        match Hashtbl.find_opt given (s, j) with
        | Some n -> n
        | None -> let n = fresh (letter s) j in Hashtbl.replace given (s, j) n; n)
  in
  (* Groupe où une entité est définie ; [later] : ajoutée par cette retouche. *)
  let moved = Hashtbl.create 8 in
  let defined s j = match origin s j with Some i when not (Hashtbl.mem moved (s, i)) -> (entity s i).group | _ -> later in

  (* Entités gardées : arguments changés. *)
  let dead = ref [] in
  let kill s i =
    let e = entity s i in
    if e.call = None && e.name = None then refuse "%s vient %s : il s'efface dans le code" (what s) (source t e);
    dead := (s, i) :: !dead
  in
  let redo s i =
    if (entity s i).call = None then refuse "%s vient %s : il se modifie dans le code" (what s) (source t (entity s i));
    Hashtbl.replace moved (s, i) ()
  in
  (* Points : position de départ écrite, si c'est un nombre et si le point a bougé. *)
  let was = match old.solved with Some (p, _) -> Array.map (fun (p : Geom.V2.t) -> (p.x, p.y)) p | None -> Array.map (fun (x, y, _) -> (x, y)) old.points in
  let was_r = match old.solved with Some (_, r) -> r | None -> Array.map snd old.circles in
  let value_of s = float_of_string (String.concat "" (String.split_on_char ')' (String.concat "" (String.split_on_char '(' s)))) in
  let start (e : entity) k ~before ~after ~initial =
    match e.call with
    | Some (_, args) when (match List.nth_opt e.number k with Some n -> n | None -> false) && (all_starts || Float.abs (after -. before) > 0.005) ->
        let s = Desc.num after and r = List.nth args k in
        if value_of s <> initial then (add r.s r.e s; value_of s) else initial
    | _ -> initial
  in
  let points =
    Array.mapi
      (fun j (x, y, fixed) ->
        match origin Point j with
        | None -> (value_of (Desc.num x), value_of (Desc.num y), fixed)
        | Some i ->
            let e = entity Point i and x0, y0, fixed0 = old.points.(i) and bx, by = was.(i) in
            let x = start e 0 ~before:bx ~after:x ~initial:x0 in
            let y = start e 1 ~before:by ~after:y ~initial:y0 in
            (if fixed <> fixed0 then
               match e.call with
               | Some (r, a :: _) ->
                   let rec ident i = if Cad.Ml_lex.is_ident t.code.[i] || t.code.[i] = '.' then ident (i + 1) else i in
                   add (ident r.s) a.s (if fixed then " ~fixed:true " else " ")
               | _ -> refuse "%s vient %s : il se fixe dans le code" (what Point) (source t e));
            (x, y, fixed))
      d.points
  in
  let refs s i j news olds =
    (* [news], [olds] : (sorte, rang) des arguments, dans l'ordre ; vrai s'ils sont les mêmes. *)
    ignore j;
    let same (sn, n) (_, o) = origin sn n = Some o && not (Hashtbl.mem moved (sn, o)) in
    if not (List.length news = List.length olds && List.for_all2 same news olds) then
      let e = entity s i in
      let here (sn, n) = match defined sn n with g -> g < e.group && g >= 0 in
      match e.call with
      | Some (_, args) when List.length news = List.length olds && List.for_all here news ->
          List.iteri (fun k (sn, n) -> if not (same (sn, n) (List.nth olds k)) then let r = List.nth args k in add r.s r.e (name sn n)) news
      | _ -> redo s i
  in
  Array.iteri (fun j (a, b) -> match origin Line j with Some i -> let a', b' = old.lines.(i) in refs Line i j [ (Point, a); (Point, b) ] [ (Point, a'); (Point, b') ] | None -> ()) d.lines;
  let circles =
    Array.mapi
      (fun j (c, r) ->
        match origin Circle j with
        | None -> (c, value_of (Desc.num r))
        | Some i ->
            let c', r' = old.circles.(i) in
            refs Circle i j [ (Point, c) ] [ (Point, c') ];
            if Hashtbl.mem moved (Circle, i) then (c, value_of (Desc.num r)) else (c, start (entity Circle i) 1 ~before:was_r.(i) ~after:r ~initial:r'))
      d.circles
  in
  Array.iteri
    (fun j (c, a, ry) ->
      match origin Ellipse j with
      | None -> ()
      | Some i ->
          let c', a', ry' = old.ellipses.(i) in
          refs Ellipse i j [ (Point, c); (Point, a) ] [ (Point, c'); (Point, a') ];
          if Float.abs (ry -. ry') > 1e-9 && not (Hashtbl.mem moved (Ellipse, i)) then
            match entity Ellipse i with
            | { call = Some (_, [ _; _; r ]); number = [ _; _; true ]; _ } -> add r.s r.e (Desc.num ry)
            | e -> refuse "%s vient %s : son petit axe se modifie dans le code" (what Ellipse) (source t e))
    d.ellipses;
  let arc_args (c, a, b, e) = match e with None -> [ (Point, c); (Point, a); (Point, b) ] | Some e -> [ (Ellipse, e); (Point, a); (Point, b) ] in
  Array.iteri (fun j x -> match origin Arc j with Some i -> refs Arc i j (arc_args x) (arc_args old.arcs.(i)) | None -> ()) d.arcs;
  List.iter (fun s -> for i = 0 to old_count s - 1 do if now s i = None then kill s i done) sorts;
  let removed = !dead @ Hashtbl.fold (fun k () l -> k :: l) moved [] in

  (* Contraintes *)
  let sort_of = function Desc.Sp -> Point | Sl -> Line | Sc -> Circle | Sa -> Arc | Se -> Ellipse in
  let sorts_of kind = match Desc.signature kind with Some (l, _) -> List.map sort_of l | None -> [] in
  let list_of k = List.find_opt (fun l -> k >= l.first && k < l.first + List.length l.elements) t.lists in
  let out = ref [] (* éléments ôtés : rang *) and added = ref [] in
  let made_by_dead k =
    List.exists
      (fun (s, i) ->
        let e = entity s i in
        e.group >= 0 && match (List.nth t.groups.(e.group).bindings e.binding).made with Some m -> k >= m.first.k && k < m.last.k | None -> false)
      removed
  in
  let take_out k =
    if not (made_by_dead k) then
      if list_of k <> None then out := k :: !out
      else refuse "la contrainte « %s » ne vient pas d'une liste écrite dans l'esquisse : elle s'enlève dans le code" old.constraints.(k).kind
  in
  let holds = Array.make (Array.length old.constraints) false in
  let wrap e = if String.length e > 0 && String.for_all (fun c -> Cad.Ml_lex.is_ident c || c = '.') e then e else "(" ^ e ^ ")" in
  let in_scope ~opened e =
    let toks = Cad.Ml_lex.tokens e in
    Array.iteri
      (fun i (k : Cad.Ml_lex.tok) ->
        let field = i > 0 && toks.(i - 1).txt = "." and modul = i + 1 < Array.length toks && toks.(i + 1).txt = "." in
        let name = k.k = Ident && (not field) && (not modul) && k.txt <> "float" && k.txt.[0] = Char.lowercase_ascii k.txt.[0] in
        if name && List.mem k.txt t.bound then
          refuse "« %s » est aussi un nom de cette esquisse, qui le masque : renommez l'un des deux dans le code, ou mettez un nombre" k.txt;
        if name && (opened || t.opened_sketch) && List.mem k.txt Desc.reserved then
          refuse "« %s » est aussi une fonction de Sketch, qui le masque ici : renommez-le dans le code, ou mettez un nombre" k.txt;
        if name && not (List.mem k.txt t.scope) then
          refuse "« %s » n'est pas connu là où cette esquisse est écrite%s : passez-le en argument, ou mettez un nombre" k.txt
            (match t.owner with Some f -> Printf.sprintf " (« %s »)" f | None -> ""))
      toks;
    e
  in
  let strip s =
    let s = String.trim s in
    match Ppxlib.Parse.expression (Lexing.from_string s) with
    | { pexp_desc = Pexp_constant _ | Pexp_ident _ | Pexp_apply _ | Pexp_field _; _ } when s <> "" && s.[0] = '(' && s.[String.length s - 1] = ')' ->
        let inner = String.sub s 1 (String.length s - 2) in
        (match Ppxlib.Parse.expression (Lexing.from_string inner) with _ -> String.trim inner | exception _ -> s)
    | _ | (exception _) -> s
  in
  let put_value ~opened (c : Desc.constr) = match (c.expr, c.value) with Some e, _ -> wrap (in_scope ~opened e) | None, Some v -> Desc.dim v | None, None -> "" in
  let write opened (c : Desc.constr) =
    let args = List.map2 name (sorts_of c.kind) c.refs in
    let v = put_value ~opened c in
    (if opened then "" else "Sketch.") ^ String.concat " " ((c.kind :: args) @ if v = "" then [] else [ v ])
  in
  List.iteri
    (fun j (c : Desc.constr) ->
      match ch.kept.(j) with
      | Some k when k < Array.length holds && not holds.(k) ->
          let o = old.constraints.(k) in
          let sorts = sorts_of c.kind in
          let group = match list_of k with Some l -> l.from | None -> later in
          let same s n i = origin s n = Some i && (let g = defined s n in g < group) in
          if o.kind = c.kind && List.for_all2 (fun (s, n) i -> same s n i) (List.combine sorts c.refs) o.refs then begin
            holds.(k) <- true;
            match (c.value, o.value, argument t k) with
            | Some v, Some v0, Some r ->
                let txt = strip (text t r) in
                let literal = match float_of_string_opt txt with Some _ -> true | None -> false in
                let changed = match c.expr with Some e -> strip e <> txt | None -> (not literal) || Float.abs (v -. v0) > 1e-9 in
                if changed then add r.s r.e (put_value ~opened:(match list_of k with Some l -> l.opened | None -> false) c)
            | Some v, Some v0, None when Float.abs (v -. v0) > 1e-9 || c.expr <> None ->
                refuse "cette cote vient du code, sans nombre à elle : elle se modifie dans le code"
            | _ -> ()
          end
          else added := c :: !added
      | _ -> added := c :: !added)
    d.constraints;
  Array.iteri
    (fun k (o : D.constr) ->
      let on_live_point = o.kind = "fix" && match o.refs with [ p ] -> now Point p <> None | _ -> false in
      if (not holds.(k)) && not on_live_point then take_out k)
    old.constraints;
  let added = List.rev !added in

  (* Nouvelles liaisons, dans l'ordre des dépendances. *)
  let used_ghost j = List.exists (fun (c : Desc.constr) -> List.exists2 (fun s n -> s = Line && n = j) (sorts_of c.kind) c.refs) added in
  let uses = ref [] (* groupes des noms employés par ce qui est ajouté *) in
  let ref_name s j = uses := defined s j :: !uses; name s j in
  let fresh_ones s f =
    List.filter_map
      (fun j ->
        match origin s j with
        | Some i when not (Hashtbl.mem moved (s, i)) -> None
        | None when s = Line && List.mem j ch.ghosts && not (used_ghost j) -> None
        | _ -> let rhs = f j in Some (Printf.sprintf "%s = %s" (name s j) rhs))
      (List.init (count s) Fun.id)
  in
  let sp = Printf.sprintf in
  let created =
    let points = fresh_ones Point (fun j -> let x, y, fixed = d.points.(j) in sp "Sketch.point%s %s %s" (if fixed then " ~fixed:true" else "") (Desc.num x) (Desc.num y)) in
    let lines = fresh_ones Line (fun j -> let a, b = d.lines.(j) in let a = ref_name Point a in sp "Sketch.line %s %s" a (ref_name Point b)) in
    let circles = fresh_ones Circle (fun j -> let c, r = d.circles.(j) in sp "Sketch.circle %s %s" (ref_name Point c) (Desc.num r)) in
    let ellipses = fresh_ones Ellipse (fun j -> let c, a, ry = d.ellipses.(j) in let c = ref_name Point c in sp "Sketch.ellipse %s %s %s" c (ref_name Point a) (Desc.num ry)) in
    let arcs =
      fresh_ones Arc (fun j ->
          let ((_, _, _, e) as x) = d.arcs.(j) in
          sp "Sketch.%s %s" (if e = None then "arc" else "oval_arc") (String.concat " " (List.map (fun (s, k) -> ref_name s k) (arc_args x))))
    in
    [ points; lines; circles; ellipses; arcs ]
  in
  List.iter (fun (c : Desc.constr) -> List.iter2 (fun s j -> uses := defined s j :: !uses) (sorts_of c.kind) c.refs) added;
  let rec chunks l = if List.length l <= 30 then [ l ] else List.filteri (fun i _ -> i < 30) l :: chunks (List.filteri (fun i _ -> i >= 30) l) in
  let statements ind =
    String.concat ""
      (List.concat_map
         (function
           | [] -> []
           | l -> List.map (fun l -> "let* " ^ String.concat ("\n" ^ ind ^ "and* ") l ^ "\n" ^ ind ^ "in\n" ^ ind) (chunks l))
         created)
  in
  let any_new = List.exists (( <> ) []) created in

  (* Liaisons ôtées *)
  let last = last_group t in
  let killed g =
    List.filter_map (fun (s, i) -> let e = entity s i in if e.group = g then Some e.binding else None) removed |> List.sort_uniq compare
  in
  let last_gone = last >= 0 && List.length (killed last) = List.length t.groups.(last).bindings in
  Array.iteri (fun g grp -> match killed g with [] -> () | l -> List.iter (fun e -> add e.from e.upto e.put) (drop_bindings t grp l)) t.groups;

  (* Où écrire ce qui est ajouté : dans la dernière liste de contraintes, ou à la suite. *)
  let sticks = List.exists (fun g -> g = last && g >= 0) !uses in
  let target = List.fold_left (fun acc (l : items) -> if l.from = last then Some l else acc) None t.lists in
  let computed = match (target, t.constrain) with None, Some (g, e) when g = last -> Some e | _ -> None in
  let after = last_gone || sticks || (added <> [] && target = None && computed = None) in
  let into = if after || added = [] then None else target in
  List.iter
    (fun l ->
      let dead = List.filter_map (fun k -> if k >= l.first && k < l.first + List.length l.elements then Some (k - l.first) else None) !out in
      let extra = match into with Some x when x == l -> List.map (write l.opened) added | _ -> [] in
      if dead <> [] || extra <> [] then List.iter (fun e -> add e.from e.upto e.put) (change_items t l dead extra))
    t.lists;
  let constrain_more op ind =
    let pad = "\n" ^ ind ^ String.make 11 ' ' in
    if added = [] then sp "let%s () = Sketch.constrain [] in\n%s" op ind
    else sp "let%s () =\n%s  Sketch.constrain\n%s    Sketch.[ %s ]\n%sin\n%s" op ind ind (String.concat (";" ^ pad ^ "  ") (List.map (write true) added)) ind ind
  in

  let region = Sketch_region.edit t d ~guides:ch.guides ~origin ~name ~taken ~fresh ~edits in
  let base_name = region.base and suffix = region.suffix and unchanged = region.added = [] in

  (* Insertion *)
  let moved_or_new = ref None in
  (match t.tail with
  | Monadic m when any_new || added <> [] || not unchanged ->
      let ind = if t.groups = [||] then t.indent ^ "  " else String.make (column t.code m.s) ' ' in
      let base = base_name () in
      let lead = if t.opened_syntax then "" else sp "let open Sketch.Syntax in\n%s" ind in
      let from, lead = if t.groups = [||] && column t.code m.s > String.length ind then (back t.code m.s, "\n" ^ ind ^ lead) else (m.s, lead) in
      let region = if unchanged then base else "Sketch.(" ^ base ^ suffix ~q:"" ^ ")" in
      moved_or_new := Some from;
      add from m.e (sp "%slet* %s = %s in\n%s%s%s%s" lead base (text t m) ind (statements ind) (constrain_more "+" ind) region)
  | Monadic _ -> ()
  | Pure _ when after ->
      let g = t.groups.(last) in
      let ind = String.make (column t.code (List.hd g.bindings).keyword.s) ' ' in
      let op = if t.returned then "*" else "+" in
      let more = statements ind ^ if added = [] && t.returned then "" else constrain_more op ind in
      if last_gone then (let at = (List.hd g.bindings).keyword.s in moved_or_new := Some at; add at at more)
      else begin
        if not t.returned then List.iteri (fun i b -> if i = 0 then add b.keyword.s b.keyword.e "let*") g.bindings;
        moved_or_new := Some g.stop;
        add g.stop g.stop ("\n" ^ ind ^ String.sub more 0 (back more (String.length more)))
      end
  | Pure _ ->
      let g = t.groups.(last) in
      let at = (List.hd g.bindings).keyword.s in
      if any_new then (moved_or_new := Some at; add at at (statements (String.make (column t.code at) ' ')));
      (match computed with
      | Some e when added <> [] ->
          let pad = ";\n" ^ String.make (column t.code e.s + 2) ' ' in
          add e.s e.e (sp "(%s @ Sketch.[ %s ])" (text t e) (String.concat pad (List.map (write true) added)))
      | _ -> ()));

  let code = splice t.code !edits in
  (* Un nom ôté qui sert encore, un nom déplacé qui sert avant : le code ne compilerait plus. *)
  let stop = t.stop + String.length code - String.length t.code in
  let toks = Cad.Ml_lex.tokens code in
  let shift = match !moved_or_new with
    | Some at -> List.fold_left (fun n e -> if e.upto <= at && e.from < at then n + String.length e.put - (e.upto - e.from) else n) at !edits
    | None -> stop
  in
  List.iter
    (fun (s, i) ->
      match (entity s i).name with
      | None -> ()
      | Some n ->
          let limit = if Hashtbl.mem moved (s, i) then shift else stop in
          Array.iteri
            (fun k (x : Cad.Ml_lex.tok) ->
              if x.txt = n && x.s >= t.start && x.s < limit && not (k > 0 && List.mem toks.(k - 1).txt [ "."; "~"; "?" ]) then
                refuse "« %s » sert encore plus loin dans le code de l'esquisse (ligne %d)" n (line_of code x.s))
            toks)
    removed;
  if parse code = None then refuse "cette retouche ne s'écrit pas dans ce code : faites-la à la main";
  (code, { d with points; circles })

let apply t ch =
  let close (a : Geom.V2.t array) (s : Desc.t) =
    let ok = ref (Array.length a = Array.length s.points) in
    Array.iteri (fun i (p : Geom.V2.t) -> let x, y, _ = s.points.(i) in if Float.hypot (p.x -. x) (p.y -. y) > 0.02 then ok := false) a;
    !ok
  in
  let attempt all_starts =
    let code, starts = rewrite t ch ~all_starts in
    match Desc.solve starts with
    | Ok s -> (Some { code; points = s.points; radii = s.radii }, close s.points ch.desc)
    | Error _ -> (None, false)
  in
  (* Seulement les positions de départ qui ont bougé ; si le code ne redonne pas ce dessin (degrés
     de liberté restants), toutes. *)
  match attempt false with
  | Some w, true -> Ok w
  | first, _ -> (
      match attempt true with
      | Some w, _ -> Ok w
      | None, _ -> (
          match first with Some w -> Ok w | None -> Error "les positions de départ écrites dans le code ne mènent pas à ce dessin"))
  | exception Refused m -> Error m
