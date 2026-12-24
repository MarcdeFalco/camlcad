(* Esquisse : entités et résidus des contraintes entre points, lignes et cercles, évalués sur le
   vecteur des inconnues (voir [Sketch]). Interne à [Sketch]. *)
type coord = Var of int | Const of float
type point = { id : int; x : coord; y : coord }
type line = { li : int; a : point; b : point }
type circle = { ci : int; c : point; r : coord }

(* Évaluation *)
let get v = function Var i -> v.(i) | Const x -> x
let px v p = get v p.x
let py v p = get v p.y
let dx v l = px v l.b -. px v l.a
let dy v l = py v l.b -. py v l.a
let len v l = Float.hypot (dx v l) (dy v l)
let safe x = if x < 1e-12 then 1e-12 else x
let rad d = d *. Float.pi /. 180.

let fix p x y v = [ px v p -. x; py v p -. y ]
let coincident p q v = [ px v p -. px v q; py v p -. py v q ]
let horizontal l v = [ dy v l ]
let vertical l v = [ dx v l ]
let distance p q d v = [ Float.hypot (px v q -. px v p) (py v q -. py v p) -. d ]
let length l d v = [ len v l -. d ]
let equal_length l m v = [ len v l -. len v m ]
let cross v l m = (dx v l *. dy v m) -. (dy v l *. dx v m)
let dot v l m = (dx v l *. dx v m) +. (dy v l *. dy v m)
let parallel l m v = [ cross v l m /. safe (len v l *. len v m) ]
let perpendicular l m v = [ dot v l m /. safe (len v l *. len v m) ]

let angle l m deg v =
  let d = Float.atan2 (cross v l m) (dot v l m) -. rad deg in
  [ Float.atan2 (sin d) (cos d) ]

let on_line p l v =
  [ ((dx v l *. (py v p -. py v l.a)) -. (dy v l *. (px v p -. px v l.a))) /. safe (len v l) ]

let point_line_distance p l d v = match on_line p l v with [ e ] -> [ Float.abs e -. d ] | _ -> assert false

let midpoint p l v =
  [ px v p -. ((px v l.a +. px v l.b) /. 2.); py v p -. ((py v l.a +. py v l.b) /. 2.) ]

let radius c r v = [ get v c.r -. r ]
let equal_radius c d v = [ get v c.r -. get v d.r ]
let on_circle p c v = [ Float.hypot (px v p -. px v c.c) (py v p -. py v c.c) -. get v c.r ]

let tangent l c v =
  match on_line c.c l v with [ d ] -> [ Float.abs d -. get v c.r ] | _ -> assert false

let concentric c d = coincident c.c d.c
