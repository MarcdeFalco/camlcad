open Geom

type t = { frame : Frame.t; r : float; h : float; outer : bool }

let of_barrel (c : Barrel.t) =
  let d = V3.sub c.b c.a in
  let h = V3.norm d in
  if h < 1e-9 then None
  else
    let f = Face.frame_of_plane { normal = V3.scale (1. /. h) d; point = c.a } in
    Some { frame = Frame.translate (V3.sub c.a (Frame.origin f)) f; r = c.r; h; outer = c.outer }

let all s = List.filter_map (fun (n, c) -> Option.map (fun c -> (n, c)) (of_barrel c)) (Barrel.named s)

let skin = 1e-4 (* de part et d'autre de la face, pour y chercher la matière *)

let spans s c =
  let inside = Inside.point s in
  let x = Frame.x_axis c.frame and y = Frame.y_axis c.frame and d = Frame.z_axis c.frame and o = Frame.origin c.frame in
  (* 48 génératrices, décalées pour ne pas tomber sur les axes ni sur les arêtes d'un cube. *)
  let turn = List.init 48 (fun k -> let a = 0.0137 +. (Float.pi *. float k /. 24.) in V3.add (V3.scale (cos a) x) (V3.scale (sin a) y)) in
  let visible z =
    let m = V3.add o (V3.scale z d) in
    List.exists
      (fun u ->
        let at r = inside (V3.add m (V3.scale r u)) in
        let within = at (c.r -. skin) in
        within = c.outer && at (c.r +. skin) <> within)
      turn
  in
  let levels =
    List.filter_map
      (fun (p : Face.plane) ->
        let z = V3.dot (V3.sub p.point o) d in
        if Float.abs (V3.dot p.normal d) > 1. -. 1e-9 && z > 1e-6 && z < c.h -. 1e-6 then Some z else None)
      (Face.planes s)
  in
  let rec thin = function a :: b :: r when b -. a < 1e-6 -> thin (a :: r) | a :: r -> a :: thin r | [] -> [] in
  let levels = thin (List.sort compare ((0. :: levels) @ [ c.h ])) in
  let rec bisect a b va = (* visible change entre a et b *)
    let m = (a +. b) /. 2. in
    if b -. a < 1e-7 then m else if visible m = va then bisect m b va else bisect a m va
  in
  (* Morceaux visibles entre deux faces planes voisines. *)
  let slab a b =
    let e = Float.min 1e-5 ((b -. a) /. 10.) and n = 24 in
    let z k = if k = 0 then a +. e else if k = n then b -. e else a +. ((b -. a) *. float k /. float n) in
    let v = Array.init (n + 1) (fun k -> visible (z k)) in
    let rec go k from acc =
      if k = n then if v.(n) then (from, b) :: acc else acc
      else if v.(k) = v.(k + 1) then go (k + 1) from acc
      else
        let m = bisect (z k) (z (k + 1)) v.(k) in
        if v.(k) then go (k + 1) m ((from, m) :: acc) else go (k + 1) m acc
    in
    List.rev (go 0 a [])
  in
  let rec slabs = function a :: (b :: _ as r) -> slab a b @ slabs r | _ -> [] in
  let rec merge = function (a, b) :: (c, d) :: r when c -. b < 1e-5 -> merge ((a, d) :: r) | p :: r -> p :: merge r | [] -> [] in
  List.map (fun (a, b) -> { c with frame = Frame.translate (V3.scale a d) c.frame; h = b -. a }) (merge (slabs levels))

let same a b =
  let d = Frame.z_axis a.frame and w = V3.sub (Frame.origin b.frame) (Frame.origin a.frame) in
  a.outer = b.outer && Float.abs (a.r -. b.r) < 1e-6 && Float.abs (V3.dot d (Frame.z_axis b.frame)) > 1. -. 1e-9
  && V3.norm (V3.sub w (V3.scale (V3.dot w d) d)) < 1e-6

let on ?span s name =
  let s = Option.value ~default:s (Shape.original s) in (* étape désactivée *)
  if Shape.equal s Shape.empty then { frame = Frame.world; r = 0.; h = 0.; outer = true }
  else
    let l = all s in
    let fail why =
      let known = List.sort_uniq compare (List.map fst l) in
      invalid_arg
        (Printf.sprintf "Round.on : %s « %s » (faces rondes : %s%s)" why name
           (String.concat ", " (List.filteri (fun i _ -> i < 12) known))
           (if List.length known > 12 then ", …" else ""))
    in
    let ends n = let a = String.length n and b = String.length name + 1 in a >= b && String.sub n (a - b) b = "/" ^ name in
    let found = match List.filter (fun (n, _) -> n = name) l with [] -> List.filter (fun (n, _) -> ends n) l | e -> e in
    match found with
    | [] -> fail "pas de face ronde"
    | (_, c) :: r when List.for_all (fun (_, e) -> same c e) r -> (
        (* Même cylindre dessiné en plusieurs morceaux bout à bout : on part du plus long. *)
        let c = List.fold_left (fun c (_, e) -> if e.h > c.h then e else c) c r in
        match (spans s c, span) with
        | [], None -> { c with h = 0. }
        | e :: l, None -> List.fold_left (fun a b -> if b.h > a.h +. 1e-6 then b else a) e l
        | l, Some k when k >= 0 && k < List.length l -> List.nth l k
        | l, Some k -> fail (Printf.sprintf "%d partie(s) visible(s), pas de partie %d :" (List.length l) k))
    | _ -> fail "plusieurs faces rondes"
