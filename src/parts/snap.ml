open Cad

let rad a = a *. Float.pi /. 180.
let land_ = 0.5

(* Hauteurs de la dent : retenue (selon l'angle), méplat, rampe d'entrée à 30°. *)
let rise ~catch d = if catch >= 90. then 0. else d /. Float.tan (rad catch)
let free_length ?(catch = 45.) ~l ~d () = l -. rise ~catch d -. land_ -. (d /. Float.tan (rad 30.))

let hook_strain ?catch ~l ~t ~d () =
  let f = free_length ?catch ~l ~d () in
  1.5 *. t *. d /. (f *. f)

let check ~catch ~w ~l ~t ~d =
  if w <= 0. || l <= 0. || t <= 0. || d <= 0. then invalid_arg "Snap : dimension négative ou nulle";
  if catch < 30. || catch > 90. then invalid_arg "Snap : angle de retenue hors de 30° à 90°";
  if free_length ~catch ~l ~d () < 2. *. t then invalid_arg "Snap : lame trop courte pour cette dent"

let root t = 0.5 *. t

(* Section (y, z) extrudée sur la largeur [w], centrée en x. *)
let slab w pts =
  Shape.(
    extrude ~h:w (Profile.polygon (List.map (fun (y, z) -> Geom.V2.v y z) pts))
    |> place Geom.Plane.yz
    |> translate (Geom.V3.v (-.w /. 2.) 0. 0.))

let hook ?(catch = 45.) ~w ~l ~t ~d () =
  check ~catch ~w ~l ~t ~d;
  let z0 = free_length ~catch ~l ~d () and y = t /. 2. and r = root t in
  let z1 = z0 +. rise ~catch d in
  let fillet =
    List.init 7 (fun k ->
        let a = rad (15. *. float_of_int k) in
        (y +. (r *. (1. -. Float.sin a)), r *. (1. -. Float.cos a)))
  in
  slab w (((-.y, 0.) :: fillet) @ [ (y, z0); (y +. d, z1); (y +. d, z1 +. land_); (y, l); (-.y, l) ])

let socket ?(catch = 45.) ?(clearance = 0.2) ~w ~l ~t ~d () =
  check ~catch ~w ~l ~t ~d;
  if clearance < 0. then invalid_arg "Snap : jeu négatif";
  let c = clearance and y = t /. 2. and r = root t and e = 0.01 in
  let z0 = free_length ~catch ~l ~d () -. c in
  let back = -.y -. d -. c and front = y +. c in
  slab (w +. (2. *. c))
    (List.rev_map
       (fun (y, z) -> (y, -.z))
       [ (back, -.e); (front +. r, -.e); (front +. r, 0.); (front, r); (front, z0);
         (front +. d, z0 +. rise ~catch d); (front +. d, l +. c); (back, l +. c) ])

(* Languette imprimée à plat. *)
let tip = 0.8 (* plat au sommet du crochet *)
let run deg hook = if deg >= 90. then 0. else hook /. tan (deg *. Float.pi /. 180.)
let reach ?(lead = 30.) ?(release = 90.) ~l ~hook () = l +. run release hook +. tip +. run lead hook

let arm ?(lead = 30.) ?(release = 90.) ~l ~t ~w ~hook () =
  if l <= 0. || t <= 0. || w <= 0. || hook <= 0. || lead <= 0. || release <= 0. then invalid_arg "Snap.arm : dimension négative ou nulle";
  let x1 = l +. run release hook in
  let e = reach ~lead ~release ~l ~hook () in
  Shape.extrude ~h:w
    (Profile.polygon Geom.V2.[ v 0. (-.t); v e (-.t); v e 0.; v (x1 +. tip) hook; v x1 hook; v l 0.; v 0. 0. ])

let strain ~l ~t ~hook = 1.5 *. t *. hook /. (l *. l)
