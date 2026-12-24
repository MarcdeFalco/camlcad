open Cad
open Geom

let tip = 0.8 (* plat au sommet du crochet *)
let run deg hook = if deg >= 90. then 0. else hook /. tan (deg *. Float.pi /. 180.)
let reach ?(lead = 30.) ?(release = 90.) ~l ~hook () = l +. run release hook +. tip +. run lead hook

let arm ?(lead = 30.) ?(release = 90.) ~l ~t ~w ~hook () =
  if l <= 0. || t <= 0. || w <= 0. || hook <= 0. || lead <= 0. || release <= 0. then invalid_arg "Snap.arm : dimension négative ou nulle";
  let x1 = l +. run release hook in
  let e = reach ~lead ~release ~l ~hook () in
  Shape.extrude ~h:w
    (Profile.polygon V2.[ v 0. (-.t); v e (-.t); v e 0.; v (x1 +. tip) hook; v x1 hook; v l 0.; v 0. 0. ])

let strain ~l ~t ~hook = 1.5 *. t *. hook /. (l *. l)
