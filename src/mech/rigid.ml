let groups a =
  let rec go = function
    | [] -> []
    | (p : Part.t) :: rest ->
        let mine, others = List.partition (fun (q : Part.t) -> Assembly.welded a p.name q.name) rest in
        (p :: mine) :: go others
  in
  go (Assembly.parts a)

let placed a pose =
  let at = List.map (fun ((p : Part.t), f) -> (p.name, f)) (Assembly.placements a pose) in
  List.map (List.map (fun (p : Part.t) -> (p, List.assoc p.name at))) (groups a)
