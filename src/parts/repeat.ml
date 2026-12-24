open Geom
open Cad

let fail s = invalid_arg ("Repeat : " ^ s)

let copies ?(skip = []) n f = Shape.union (List.filter_map (fun i -> if List.mem i skip then None else f i) (List.init n Fun.id))

let around ?(deg = 360.) ?(center = false) ?skip ~at ~axis ~n s =
  if n < 1 then fail "nombre de copies nul";
  if V3.norm axis < 1e-9 then fail "axe nul";
  let turn = deg >= 360. in
  let step = if turn then deg /. float n else deg /. float (max 1 (n - 1)) in
  let i0 = if center && not turn then float (n - 1) /. 2. else 0. in
  let local = Shape.translate (V3.neg at) s in
  copies ?skip n (fun i -> Some Shape.(local |> rotate ~axis ~deg:((float i -. i0) *. step) |> translate at))

let mirror plane s =
  let n = Plane.normal plane in
  Shape.(mirror ~normal:n s |> translate (V3.scale (2. *. V3.dot n (Frame.origin plane)) n))

let outline p =
  match Loft.outline ~segments:360 p with
  | Some ps -> ps
  | None -> fail "le chemin doit être un seul contour"

let degrees = 180. /. Float.pi

(* Angle de u à v, dans ]-180, 180]. *)
let turn_deg u v = Float.atan2 (V2.cross u v) (V2.dot u v) *. degrees

(* Sommets sans doublons successifs, fermeture comprise. *)
let clean closed path =
  let far a b = V2.dist a b > 1e-6 in
  let ps = List.fold_left (fun acc p -> match acc with q :: _ when not (far p q) -> acc | _ -> p :: acc) [] path in
  match ps, List.rev ps with
  | last :: (_ :: _ as rest), first :: _ when closed && not (far last first) -> List.rev rest
  | _, l -> l

let along ?(align = false) ?(closed = false) ?step ?skip ~from ~n frame path s =
  if n < 1 then fail "nombre de copies nul";
  (match step with Some d when not (d > 0.) -> fail "pas nul ou négatif" | _ -> ());
  (* Sommets, côtés et abscisses du chemin. *)
  let build path =
    let p = Array.of_list (clean closed path) in
    let m = Array.length p in
    if m < 2 then fail "chemin de moins de deux points";
    let sides = if closed then m else m - 1 in
    let pt i = p.(i mod m) in
    let start = Array.make (sides + 1) 0. in
    for i = 0 to sides - 1 do start.(i + 1) <- start.(i) +. V2.dist (pt i) (pt (i + 1)) done;
    (sides, pt, start)
  in
  (* Abscisse du point le plus proche de [from]. *)
  let nearest (sides, pt, start) =
    let best = ref infinity and at = ref 0. in
    for i = 0 to sides - 1 do
      let a = pt i and d = V2.sub (pt (i + 1)) (pt i) in
      let t = Float.max 0. (Float.min 1. (V2.dot (V2.sub from a) d /. V2.dot d d)) in
      let e = V2.dist from (V2.add a (V2.scale t d)) in
      if e < !best -. 1e-9 then (best := e; at := start.(i) +. (t *. V2.norm d))
    done;
    !at
  in
  let line = build path in
  let s0 = nearest line in
  let (_, _, start) = line in
  let total = start.(Array.length start - 1) in
  let line, s0 = if (not closed) && s0 > total /. 2. then (build (List.rev path), total -. s0) else (line, s0) in
  let sides, pt, start = line in
  let dir i =
    let i = if closed then (i + sides) mod sides else max 0 (min (sides - 1) i) in
    V2.normalize (V2.sub (pt (i + 1)) (pt i))
  in
  let locate x =
    let i = ref 0 in
    while !i < sides - 1 && start.(!i + 1) <= x do incr i done;
    let i = !i in
    let len = start.(i + 1) -. start.(i) in
    let t = (x -. start.(i)) /. len in
    let u = dir i in
    (* Du milieu du côté à son bout, la direction rejoint la bissectrice avec le voisin. *)
    let k = if t < 0.5 then turn_deg u (dir (i - 1)) else turn_deg u (dir (i + 1)) in
    let bend = if Float.abs k < 30. then k *. Float.abs (t -. 0.5) else 0. in
    (V2.add (pt i) (V2.scale (t *. len) u), V2.rotate ~deg:bend u)
  in
  let step =
    match step with
    | Some d -> d
    | None -> if closed then total /. float n else (total -. s0) /. float (max 1 (n - 1))
  in
  let w p = Frame.apply frame (V3.of_v2 p) in
  let p0, u0 = locate s0 in
  copies ?skip n (fun i ->
      let run = float i *. step in
      if run > (if closed then total -. 1e-6 else total -. s0 +. 1e-6) then None
      else
        let x = s0 +. run in
        let p, u = locate (if closed && x >= total then x -. total else Float.min x total) in
        if align then
          Some Shape.(s |> translate (V3.neg (w p0)) |> rotate ~axis:(Frame.z_axis frame) ~deg:(turn_deg u0 u) |> translate (w p))
        else Some (Shape.translate (V3.sub (w p) (w p0)) s))
