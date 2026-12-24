open Geom

let centroid (ps : V2.t array) =
  let n = Array.length ps in
  let a = ref 0. and x = ref 0. and y = ref 0. in
  Array.iteri
    (fun i (p : V2.t) ->
      let q = ps.((i + 1) mod n) in
      let c = V2.cross p q in
      a := !a +. c; x := !x +. (c *. (p.x +. q.x)); y := !y +. (c *. (p.y +. q.y)))
    ps;
  if Float.abs !a < 1e-12 then ps.(0) else V2.v (!x /. (3. *. !a)) (!y /. (3. *. !a))

(* Contour refermé qui commence là où la demi-droite (centre, dir) le coupe, le plus loin. *)
let start_at dir (ps : V2.t array) =
  let n = Array.length ps and c = centroid ps in
  let best = ref None in
  for i = 0 to n - 1 do
    let a = V2.sub ps.(i) c and b = V2.sub ps.((i + 1) mod n) c in
    let ca = V2.cross dir a and cb = V2.cross dir b in
    if (ca <= 0. && cb > 0.) || (ca > 0. && cb <= 0.) then begin
      let t = ca /. (ca -. cb) in
      let q = V2.add a (V2.scale t (V2.sub b a)) in
      let d = V2.dot q dir in
      match !best with Some (d', _, _) when d' >= d -> () | _ -> if d > 0. then best := Some (d, i, V2.add c q)
    end
  done;
  match !best with
  | None -> ps
  | Some (_, i, q) ->
      let rest = List.init n (fun k -> ps.((i + 1 + k) mod n)) in
      Array.of_list (q :: List.filter (fun p -> V2.dist p q > 1e-7) rest)

(* Abscisses curvilignes réduites des sommets, 0 pour le premier. *)
let params (ps : V2.t array) =
  let n = Array.length ps in
  let s = Array.make (n + 1) 0. in
  for i = 0 to n - 1 do s.(i + 1) <- s.(i) +. V2.dist ps.(i) ps.((i + 1) mod n) done;
  Array.map (fun x -> x /. s.(n)) s

let sample (ps : V2.t array) s ts =
  let n = Array.length ps and i = ref 0 in
  Array.map
    (fun t ->
      while !i < n - 1 && s.(!i + 1) <= t do incr i done;
      let a = ps.(!i) and b = ps.((!i + 1) mod n) in
      let l = s.(!i + 1) -. s.(!i) in
      if l < 1e-15 then a else V2.add a (V2.scale ((t -. s.(!i)) /. l) (V2.sub b a)))
    ts

let thin eps l =
  List.rev (List.fold_left (fun acc c -> match acc with b :: _ when c -. b < eps -> acc | _ -> c :: acc) [] (List.sort compare l))
