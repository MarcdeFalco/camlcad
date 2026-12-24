open Cad
open Geom

let sq2 = Float.sqrt 2.
let foot = 0.4 (* bas de la fente, au-dessus de la face de A *)
let bed = 0.8 (* épaisseur minimale de B sous le chambrage *)

(* Hauteur (et saillie) de la lèvre : cônes à 45°. *)
let lip ~clearance ~grip = clearance +. grip
let head_radius ?(clearance = 0.3) ?(grip = 0.25) r = r +. lip ~clearance ~grip +. clearance
let min_thickness ?(clearance = 0.3) ?(grip = 0.25) () = bed +. (2. *. lip ~clearance ~grip) +. ((sq2 -. 1.) *. clearance)

let check name ~clearance ~grip ~r ~e =
  if r < 1.5 then invalid_arg (Printf.sprintf "Pivot.%s : rayon %g < 1.5" name r);
  if e < min_thickness ~clearance ~grip () -. 1e-9 then
    invalid_arg (Printf.sprintf "Pivot.%s : épaisseur %g < %g" name e (min_thickness ~clearance ~grip ()))

(* Départ du cône de la lèvre au-dessus de A, et du chambrage dans B : décalés pour que le jeu
   mesuré perpendiculairement au cône vaille [clearance]. *)
let seat ~clearance ~grip ~e = e -. (2. *. lip ~clearance ~grip) -. ((sq2 -. 1.) *. clearance)
let catch ~clearance ~grip ~e = seat ~clearance ~grip ~e +. (sq2 *. clearance)

let revolve ps = Shape.revolve (Profile.polygon (List.map (fun (x, y) -> V2.v x y) ps))

(* Fente : chaque moitié garde au plus 1,4 mm d'épaisseur, pour plier sans casser. *)
let slot ~grip ~r = Float.max ((2. *. grip) +. 0.2) (2. *. (r -. 1.4))

let axle ?(clearance = 0.3) ?(grip = 0.25) ~r ~e () =
  check "axle" ~clearance ~grip ~r ~e;
  let l = lip ~clearance ~grip and z = catch ~clearance ~grip ~e in
  let top = z +. (2. *. l) in
  let w = slot ~grip ~r in
  let post = revolve [ (0., 0.); (r, 0.); (r, z); (r +. l, z +. l); (r, top); (0., top) ] in
  Shape.(
    post
    - (cube (V3.v (4. *. r) w top) |> translate (V3.v (-2. *. r) (-.w /. 2.) foot)))

let bore ?(clearance = 0.3) ?(grip = 0.25) ~r ~e () =
  check "bore" ~clearance ~grip ~r ~e;
  let l = lip ~clearance ~grip and z = seat ~clearance ~grip ~e in
  let r0 = r +. clearance in
  revolve [ (0., -0.01); (r0, -0.01); (r0, z); (r0 +. l, z +. l); (r0 +. l, e +. 0.01); (0., e +. 0.01) ]

let strain ?(clearance = 0.3) ?(grip = 0.25) ~r ~e () =
  let len = catch ~clearance ~grip ~e +. lip ~clearance ~grip -. foot in
  1.5 *. (r -. (slot ~grip ~r /. 2.)) *. grip /. (len *. len)

let tip = 0.4

let cone ~r =
  if r < 1. then invalid_arg "Pivot.cone : rayon < 1";
  revolve [ (0., 0.); (r, 0.); (tip, r -. tip); (0., r -. tip) ]

let socket ?(clearance = 0.3) ~r () =
  if r < 1. then invalid_arg "Pivot.socket : rayon < 1";
  let d = sq2 *. clearance and z0 = -0.01 in
  revolve [ (0., z0); (r +. d -. z0, z0); (tip, r -. tip +. d); (0., r -. tip +. d) ]

let link ~l ~w ~h =
  let end_ x = Shape.(cylinder ~r:(w /. 2.) ~h () |> translate (V3.v x 0. 0.)) in
  Shape.((cube (V3.v l w h) |> translate (V3.v 0. (-.w /. 2.) 0.)) + end_ 0. + end_ l)
