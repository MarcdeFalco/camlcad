type t = (string * float) list list

let names s = List.fold_left (fun acc (n, _) -> if List.mem n acc then acc else n :: acc) [] (List.concat s) |> List.rev

let at ~init s u =
  let step (values, k) stage =
    let part = Float.max 0. (Float.min 1. (u -. float k)) in
    (List.map (fun (n, q) -> match List.assoc_opt n stage with Some goal -> (n, q +. (part *. (goal -. q))) | None -> (n, q)) values, k + 1)
  in
  fst (List.fold_left step (List.map (fun n -> (n, init n)) (names s), 0) s)
