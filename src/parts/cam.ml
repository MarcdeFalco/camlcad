open Geom

let pi = Float.pi

let rest_to_rest ~lift ~rise ~high ~fall =
  if rise <= 0. || fall <= 0. || high < 0. || rise +. high +. fall > 360. then invalid_arg "Cam.rest_to_rest : angles";
  let cycloid u = u -. (sin (2. *. pi *. u) /. (2. *. pi)) in
  fun t ->
    let t = t -. (360. *. Float.floor (t /. 360.)) in
    if t < rise then lift *. cycloid (t /. rise)
    else if t <= rise +. high then lift
    else if t < rise +. high +. fall then lift *. (1. -. cycloid ((t -. rise -. high) /. fall))
    else 0.

let point ~base law t = V2.rotate ~deg:(-.t) (V2.v 0. (base +. law t))

let dt = 0.01
let tangent ~base law t = V2.scale (1. /. (2. *. dt)) (V2.sub (point ~base law (t +. dt)) (point ~base law (t -. dt)))
let around steps f = List.init steps (fun i -> f (360. *. float i /. float steps))

(* La trajectoire tourne en sens indirect : l'extérieur est à gauche de la tangente. *)
let profile ?(steps = 180) ~base ~offset law =
  let at t =
    let d = tangent ~base law t in
    V2.add (point ~base law t) (V2.scale (offset /. V2.norm d) (V2.v (-.V2.(d.y)) V2.(d.x)))
  in
  Cad.Profile.polygon (List.rev (around steps at))

let min_curvature ?(steps = 360) ~base law =
  let h = 0.5 in
  let at t =
    let d = tangent ~base law t in
    let dd = V2.scale (1. /. (2. *. h)) (V2.sub (tangent ~base law (t +. h)) (tangent ~base law (t -. h))) in
    let k = Float.abs (V2.cross d dd) in
    if k < 1e-12 then infinity else (V2.norm d ** 3.) /. k
  in
  List.fold_left Float.min infinity (around steps at)

let max_pressure_angle ?(steps = 360) ~base law =
  let at t =
    let slope = (law (t +. dt) -. law (t -. dt)) /. (2. *. dt) *. 180. /. pi in
    Float.abs (atan2 slope (base +. law t)) *. 180. /. pi
  in
  List.fold_left Float.max 0. (around steps at)
