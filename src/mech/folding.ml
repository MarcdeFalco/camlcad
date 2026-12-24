let independent a goals =
  let init n = (List.find (fun (c : Joint.coord) -> c.coord = n) (Assembly.coords a)).init in
  let keep free (n, goal) =
    let q0 = init n in
    if Float.abs (goal -. q0) < 1e-9 then free
    else
      (* Un petit pas vers le but, les précédentes restant en place. *)
      match Assembly.solve a (List.map (fun (m, _) -> (m, init m)) free @ [ (n, q0 +. (0.02 *. (goal -. q0))) ]) with
      | Ok _ -> free @ [ (n, goal) ]
      | Error _ -> free
  in
  List.fold_left keep [] goals

module Make (K : Cad.Kernel.S) = struct
  module C = Assembly.Check (K)

  (* Rencontres entre deux avancements [u0] et [u1] ; [stop] : inutile de continuer. *)
  let between ~solid ?tol ?skip ?(stop = fun _ -> false) ~steps ~search a u0 u1 =
    let step = 1. /. float steps in
    let look (from, acc) u =
      if stop acc then (from, acc)
      else
        match Assembly.solve ~from a (Assembly.stage a u) with
        | Error e -> failwith (Printf.sprintf "étape %d : %s" (max 1 (int_of_float (Float.ceil u))) e)
        | Ok pose -> (pose, Clash.follow u (C.items ~solid ?tol ?skip ~search a pose) acc)
    in
    let n = int_of_float (Float.round ((u1 -. u0) *. float steps)) in
    let seen = List.fold_left look ([], []) (List.init (n + 1) (fun k -> u0 +. (float k *. step))) in
    let more = List.filter (fun u -> u > u0 && u < u1) (Clash.around ~step (snd seen)) in
    snd (List.fold_left look seen more)

  let along ~solid ?tol ?(steps = 18) ~search a =
    match between ~solid ?tol ~steps ~search a 0. (float (List.length (Assembly.stages a))) with
    | l -> Ok (List.sort compare l)
    | exception Failure e -> Error e

  let order ~solid ?(steps = 18) ?(search = 0.2) ~grip a goals =
    let hinged = List.map (fun (j : Joint.t) -> ((fst j.parent).name, (fst j.child).name)) (Assembly.joints a) in
    let skip x y = Assembly.welded a x y || List.mem (x, y) hinged || List.mem (y, x) hinged in
    let bad = List.exists (fun (p : Clash.pass) -> p.thickness > grip) in
    let clear ~done_ moving =
      let stages = if done_ = [] then [ moving ] else [ done_; moving ] in
      let u1 = float (List.length stages) in
      match between ~solid ~skip ~stop:bad ~steps ~search (Assembly.with_stages a stages) (u1 -. 1.) u1 with
      | l -> not (bad l)
      | exception Failure _ -> false
    in
    Stages.order ~clear goals
end
