let groups a =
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
  let parts = Assembly.parts a in
  let owner = List.fold_left merge (List.map (fun p -> (name p, name p)) parts) (Assembly.joints a @ Assembly.loops a) in
  let group p = List.assoc (name p) owner in
  let order = List.fold_left (fun l p -> if List.mem (group p) l then l else group p :: l) [] parts in
  List.rev_map (fun g -> List.filter (fun p -> group p = g) parts) order

let placed a pose =
  let at = List.map (fun ((p : Part.t), f) -> (p.name, f)) (Assembly.placements a pose) in
  List.map (List.map (fun (p : Part.t) -> (p, List.assoc p.name at))) (groups a)
