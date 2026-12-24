open Geom

let groups parts joints =
  let name (p : Part.t) = p.name in
  (* Nom de groupe de chaque pièce : un encastrement donne à tout un groupe le nom de l'autre. *)
  let merge owner (j : Joint.t) =
    match j.kind with
    | Joint.Fixed ->
        let own (p, _) = List.assoc (name p) owner in
        let keep = own j.parent and gone = own j.child in
        List.map (fun (n, g) -> (n, if g = gone then keep else g)) owner
    | _ -> owner
  in
  let owner = List.fold_left merge (List.map (fun p -> (name p, name p)) parts) joints in
  let group p = List.assoc (name p) owner in
  let order = List.fold_left (fun l p -> if List.mem (group p) l then l else group p :: l) [] parts in
  List.rev_map (fun g -> List.filter (fun p -> group p = g) parts) order

let rec pairs f = function
  | [] -> []
  | x :: rest -> List.filter_map (f x) rest @ pairs f rest

(* Position relative de deux pièces solidaires, débarrassée de l'arrondi (1e-10). *)
let relative fa fb =
  let clean (v : V3.t) = let r x = Float.round (x *. 1e10) /. 1e10 in V3.v (r v.x) (r v.y) (r v.z) in
  let f = Frame.compose (Frame.inverse fa) fb in
  Frame.make ~origin:(clean (Frame.origin f)) ~x:(clean (Frame.x_axis f)) ~z:(clean (Frame.z_axis f))

module Make (K : Cad.Kernel.S) = struct
  type placed = Part.t * Frame.t

  (* Solides placés, avec leur boîte ; les pièces vides n'entrent dans aucune paire. Ils ne
     servent qu'à un contrôle : rendus au noyau aussitôt. *)
  let with_solids ~solid l check =
    let l =
      List.filter_map
        (fun ((p : Part.t), f) ->
          let s = K.transform f (solid p.shape) in
          let b = K.bbox s in
          if Bbox.is_empty b then (K.free s; None) else Some (p, f, s, b))
        l
    in
    let r = check l in
    List.iter (fun (_, _, s, _) -> K.free s) l;
    r

  (* Distance entre deux boîtes selon l'axe où elles sont le plus séparées. *)
  let apart (a : Bbox.t) (b : Bbox.t) =
    let sep l1 h1 l2 h2 = Float.max (l2 -. h1) (l1 -. h2) in
    Float.max (sep a.min.x a.max.x b.min.x b.max.x) (Float.max (sep a.min.y a.max.y b.min.y b.max.y) (sep a.min.z a.max.z b.min.z b.max.z))

  let common s t =
    let i = K.intersection s t in
    let v = K.volume i in
    K.free i;
    v

  let interferences ~solid ~tol groups l =
    let rank = Hashtbl.create 16 in
    List.iteri (fun k g -> List.iter (fun (p : Part.t) -> Hashtbl.replace rank p.name k) g) groups;
    let together (p : Part.t) (q : Part.t) = match Hashtbl.find_opt rank p.name with None -> false | k -> k = Hashtbl.find_opt rank q.name in
    let volume ((p : Part.t), fp, s, _) ((q : Part.t), fq, t, _) =
      if not (together p q) then common s t
      else begin
        let u = K.transform (relative fp fq) (solid q.shape) in
        let v = common (solid p.shape) u in
        K.free u;
        v
      end
    in
    let clash ((p, _, _, b) as x) ((q, _, _, c) as y) =
      if apart b c >= 0. then None
      else
        let v = volume x y in
        if v > tol then Some (p.Part.name, q.Part.name, v) else None
    in
    with_solids ~solid l (pairs clash)

  let gaps ~solid ~search l =
    let near ((p : Part.t), _, s, b) ((q : Part.t), _, t, c) =
      if apart b c >= search then None
      else
        let g = K.min_gap ~search s t in
        if g < search then Some (p.name, q.name, g) else None
    in
    with_solids ~solid l (pairs near)
end
