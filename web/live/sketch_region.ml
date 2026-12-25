module D = Cad.Drawn
module Desc = Cad.Sketch_desc
open Sketch_source
open Sketch_edit

type result = { added : (bool * D.region) list; base : unit -> string; suffix : q:string -> string }

let edit (t : Sketch_source.t) (d : Desc.t) ~guides ~origin ~name ~taken ~fresh ~edits =
  let old = t.drawn in
  let add from upto put = edits := { from; upto; put } :: !edits in
  let sp = Printf.sprintf in
  let free_oval j = not (Array.exists (fun (_, _, _, e) -> e = Some j) d.arcs) in
  let back_item it =
    let p s j = match origin s j with Some i -> i | None -> raise Not_found in
    match it with D.P j -> D.P (p Point j) | A j -> A (p Arc j) | Rev j -> Rev (p Arc j) | S l -> S (List.map (p Point) l)
  in
  let old_canon = function
    | D.Path l -> Some (`Path (canonical old.arcs l)) | Disk i -> Some (`Disk i) | Oval i -> Some (`Oval i) | _ -> None
  in
  let canon = function
    | D.Path l -> ( match List.map back_item l with l -> Some (`Path (canonical old.arcs l)) | exception Not_found -> None)
    | Disk j -> Option.map (fun i -> `Disk i) (origin Circle j)
    | Oval j -> Option.map (fun i -> `Oval i) (origin Ellipse j)
    | _ -> None
  in
  let signed =
    List.map (fun (plus, g) -> (plus, match g with Desc.Loop l -> D.Path l | Disk i -> Disk i)) (Desc.nested ~guides:guides d)
  in
  let signed = signed @ List.map (fun j -> (signed = [], D.Oval j)) (List.filter free_oval (List.init (Array.length d.ellipses) Fun.id)) in
  let item = function
    | D.P i -> "pt " ^ name Point i | A k -> "along " ^ name Arc k | Rev k -> "back " ^ name Arc k
    | S l -> "spline [ " ^ String.concat "; " (List.map (name Point) l) ^ " ]"
  in
  let show ~q = function
    | D.Path l when List.for_all (function D.P _ -> true | _ -> false) l ->
        q ^ "loop [ " ^ String.concat "; " (List.map (function D.P i -> name Point i | _ -> "") l) ^ " ]"
    | Path l -> q ^ "path [ " ^ String.concat "; " (List.map (fun i -> q ^ item i) l) ^ " ]"
    | Disk i -> q ^ "disk " ^ name Circle i
    | Oval i -> q ^ "oval " ^ name Ellipse i
    | Union _ | Diff _ -> assert false
  in
  let whole () =
    match signed with
    | [] -> "loop []"
    | (_, g) :: r -> show ~q:"" g ^ String.concat "" (List.map (fun (plus, g) -> (if plus then " + " else " - ") ^ show ~q:"" g) r)
  in
  let root =
    match t.tail with
    | Pure { region; _ } -> region
    | Monadic at -> Leaf { shape = old.region; at; readable = false }
  in
  let left = ref signed in
  let pull f = match List.partition f !left with x :: r, rest -> left := r @ rest; Some x | [], _ -> None in
  let missing =
    List.filter
      (fun l ->
        List.exists (fun s -> let c = old_canon s in pull (fun (_, g) -> canon g = c && c <> None) = None) (simple l.shape))
      (leaves root)
  in
  left := List.filter (fun x -> List.memq x !left) signed;
  let old_points l = List.concat_map (function D.P i -> [ i ] | S l -> l | A k | Rev k -> let _, a, b, _ = old.arcs.(k) in [ a; b ]) l in
  let new_points l =
    List.concat_map (function D.P i -> [ i ] | S l -> l | A k | Rev k -> let _, a, b, _ = d.arcs.(k) in [ a; b ]) l
    |> List.filter_map (origin Point)
  in
  (* Contour remanié (coin coupé, côté ajouté) : récrit à sa place. *)
  let missing =
    List.filter
      (fun l ->
        match l.shape with
        | D.Path p when l.readable -> (
            let near = function _, D.Path q -> List.exists (fun i -> List.mem i (old_points p)) (new_points q) | _ -> false in
            match pull near with
            | Some (_, g) ->
                let txt = text t l.at in
                (* « return (loop [ … ]) » : les parenthèses font partie de l'expression. *)
                let wrapped = txt.[0] = '(' in
                let inside = if wrapped then let i = ahead txt 1 in String.sub txt i (String.length txt - i) else txt in
                let g = show ~q:(qualifier inside) g in
                add l.at.s l.at.e (if wrapped then "(" ^ g ^ ")" else g);
                false
            | None -> true)
        | _ -> true)
      missing
  in
  List.iter
    (fun l ->
      if not l.readable then
        refuse "ce contour est écrit « %s » (ligne %d) : il se modifie dans le code" (snippet t l.at) (line_of t.code l.at.s))
    missing;
  let region_edits =
    match (t.tail, prune missing root) with
    | _, Some e -> `Edit e
    | Monadic _, None -> assert false (* une feuille illisible n'est jamais ôtée *)
    | Pure _, None -> `Whole
    | exception Exit ->
        if List.for_all (fun l -> l.readable) (leaves root) then `Whole
        else refuse "le contour effacé est la base de la région (ligne %d) : elle se modifie dans le code" (line_of t.code (node_at root).s)
  in
  let base_name () = if Hashtbl.mem taken "contour" then fresh "contour" 2 else "contour" in
  let suffix ~q = String.concat "" (List.map (fun (plus, g) -> (if plus then " + " else " - ") ^ show ~q g) !left) in
  (match t.tail with
  | Pure { expr; inner; _ } -> (
      match region_edits with
      | `Whole ->
          let inside e = List.filter (fun x -> not (x.from >= e.s && x.upto <= e.e)) in
          edits := inside expr !edits;
          add expr.s expr.e (sp "Sketch.(%s)" (whole ()))
      | `Edit es -> (
          List.iter (fun e -> add e.from e.upto e.put) es;
          if !left <> [] then
            match (root, inner) with
            | Leaf { readable = false; _ }, Some r -> add r.s r.s "("; add r.e r.e (")" ^ suffix ~q:"")
            | Leaf { readable = false; _ }, None ->
                (* Région calculée : nommée, pour qu'on puisse encore y ajouter et en ôter à la souris. *)
                let base = base_name () in
                let ind = "\n" ^ String.make (column t.code expr.s) ' ' in
                let l, r = if t.returned then ("(", ")") else ("", "") in
                add expr.s expr.s (sp "%slet %s = " l base);
                add expr.e expr.e (sp " in%sSketch.(%s%s)%s" ind base (suffix ~q:"") r)
            | _, Some r -> add r.e r.e (suffix ~q:"")
            | Sum { l; at; _ }, None ->
                (* « return (a - b) » : dans les parenthèses. *)
                let e = if (node_at l).s > at.s && t.code.[at.e - 1] = ')' then expr.e - 1 else expr.e in
                add e e (suffix ~q:"")
            | Leaf { at; _ }, None ->
                (* « loop @@ [ … ] » : lié moins fort que « - ». *)
                let loose = Array.exists (fun (k : Cad.Ml_lex.tok) -> k.s >= at.s && k.e <= at.e && List.mem k.txt [ "@@"; "|>"; "@" ]) t.tokens in
                add expr.s expr.s (if loose then "Sketch.((" else "Sketch.(");
                add expr.e expr.e ((if loose then ")" else "") ^ suffix ~q:"" ^ ")")))
  | Monadic _ -> ());
  { added = !left; base = base_name; suffix }
