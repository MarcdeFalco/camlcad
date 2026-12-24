let groups a = Contact.groups (Assembly.parts a) (Assembly.joints a @ Assembly.loops a)

let placed a pose =
  let at = List.map (fun ((p : Part.t), f) -> (p.name, f)) (Assembly.placements a pose) in
  List.map (List.map (fun (p : Part.t) -> (p, List.assoc p.name at))) (groups a)
