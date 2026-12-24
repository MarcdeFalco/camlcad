type kind = Fixed | Revolute | Prismatic | Screw of float | Cylindrical | Pin_slot | Planar | Ball
type coord = { coord : string; linear : bool; limits : (float * float) option; init : float }
type t = { name : string; kind : kind; parent : Part.t * string; child : Part.t * string; coords : coord list }

(* [more] : coordonnées après la première (suffixe, en mm ?, bornes). *)
let mk kind ?name ?limits ?(init = 0.) ?(more = []) ((p : Part.t), pp) ((c : Part.t), cp) =
  let name = match name with Some n -> n | None -> Printf.sprintf "%s.%s-%s.%s" p.name pp c.name cp in
  let nearest = function Some (lo, hi) -> Float.max lo (Float.min hi 0.) | None -> 0. in
  let coords =
    if kind = Fixed then []
    else
      { coord = name; linear = kind = Prismatic; limits; init }
      :: List.map (fun (s, linear, limits) -> { coord = name ^ s; linear; limits; init = nearest limits }) more
  in
  { name; kind; parent = (p, pp); child = (c, cp); coords }

let fixed ?name a b = mk Fixed ?name a b
let revolute ?name ?limits ?init a b = mk Revolute ?name ?limits ?init a b
let prismatic ?name ?limits ?init a b = mk Prismatic ?name ?limits ?init a b

let screw ?name ?limits ?init ~pitch a b =
  if pitch = 0. then invalid_arg "Joint.screw : pas nul";
  mk (Screw pitch) ?name ?limits ?init a b

let cylindrical ?name ?limits ?travel ?init a b = mk Cylindrical ?name ?limits ?init ~more:[ (".z", true, travel) ] a b
let pin_slot ?name ?limits ?travel ?init a b = mk Pin_slot ?name ?limits ?init ~more:[ (".x", true, travel) ] a b
let planar ?name ?limits ?travel ?init a b = mk Planar ?name ?limits ?init ~more:[ (".x", true, travel); (".y", true, travel) ] a b

let ball ?name ?limits ?tilt ?init a b =
  (match tilt with Some t when t <= 0. -> invalid_arg "Joint.ball : débattement négatif ou nul" | _ -> ());
  let r = Option.map (fun t -> (-.t, t)) tilt in
  mk Ball ?name ?limits ?init ~more:[ (".x", false, r); (".y", false, r) ] a b

let motion kind qs =
  let open Geom in
  match (kind, qs) with
  | Fixed, [] -> Frame.world
  | Revolute, [ q ] -> Frame.rotate ~axis:V3.ez ~deg:q Frame.world
  | Prismatic, [ q ] -> Frame.at 0. 0. q
  | Screw pitch, [ q ] -> Frame.shift ~z:(pitch *. q /. 360.) ~deg:q Frame.world
  | Cylindrical, [ q; z ] -> Frame.shift ~z ~deg:q Frame.world
  | Pin_slot, [ q; x ] -> Frame.shift ~x ~deg:q Frame.world
  | Planar, [ q; x; y ] -> Frame.shift ~x ~y ~deg:q Frame.world
  | Ball, [ q; x; y ] ->
      Frame.world |> Frame.rotate ~axis:V3.ez ~deg:q |> Frame.rotate ~axis:V3.ey ~deg:y |> Frame.rotate ~axis:V3.ex ~deg:x
  | _ -> invalid_arg "Joint.motion : nombre de coordonnées"

let span kind c =
  match (c.limits, kind) with
  | Some r, _ -> r
  | None, Screw _ -> (-1080., 1080.)
  | None, _ -> if c.linear then (c.init -. 50., c.init +. 50.) else (-180., 180.)
