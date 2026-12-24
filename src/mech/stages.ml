type t = (string * float) list list

let names s = List.fold_left (fun acc (n, _) -> if List.mem n acc then acc else n :: acc) [] (List.concat s) |> List.rev

let at ~init s u =
  let step (values, k) stage =
    let part = Float.max 0. (Float.min 1. (u -. float k)) in
    (List.map (fun (n, q) -> match List.assoc_opt n stage with Some goal -> (n, q +. (part *. (goal -. q))) | None -> (n, q)) values, k + 1)
  in
  fst (List.fold_left step (List.map (fun n -> (n, init n)) (names s), 0) s)

exception Enough

let order ?(budget = 300) ~clear goals =
  let asked = ref 0 and known = Hashtbl.create 64 in
  let key l = List.sort compare (List.map fst l) in
  let clear done_ moving =
    let k = (key done_, key moving) in
    match Hashtbl.find_opt known k with
    | Some b -> b
    | None ->
        incr asked;
        if !asked > budget then raise Enough;
        let b = clear ~done_ moving in
        Hashtbl.replace known k b;
        b
  in
  (* Ensembles repliés d'où l'on ne peut pas finir. *)
  let dead = Hashtbl.create 64 in
  let rec go done_ = function
    | [] -> Some []
    | _ when Hashtbl.mem dead (key done_) -> None
    | rest ->
        let next g =
          if not (clear done_ [ g ]) then None
          else Option.map (fun l -> g :: l) (go (g :: done_) (List.filter (fun x -> x != g) rest))
        in
        let r = List.find_map next rest in
        if r = None then Hashtbl.replace dead (key done_) ();
        r
  in
  let rec join done_ stage = function
    | [] -> [ stage ]
    | g :: l -> if clear done_ (stage @ [ g ]) then join done_ (stage @ [ g ]) l else stage :: join (stage @ done_) [ g ] l
  in
  try match go [] goals with None -> None | Some [] -> Some [] | Some (g :: l) -> Some (join [] [ g ] l) with Enough -> None
