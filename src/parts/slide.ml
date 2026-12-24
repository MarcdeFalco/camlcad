open Cad
open Geom

let sweep_x pts l =
  Shape.(extrude ~h:l (Profile.polygon (List.map (fun (y, z) -> V2.v y z) pts)) |> place (Frame.make ~origin:V3.zero ~x:V3.ey ~z:V3.ex))

let flare = 2. /. 3.
let head w h = (w /. 2.) +. (flare *. h)
let rail ?(w = 4.) ?(h = 3.) l = sweep_x [ (-.w /. 2., 0.); (w /. 2., 0.); (head w h, h); (-.head w h, h) ] l

(* Écart horizontal qui donne [clearance] perpendiculairement au flanc incliné. *)
let gap c = c *. Float.sqrt (1. +. (flare *. flare))

let groove ?(clearance = 0.3) ?(w = 4.) ?(h = 3.) l =
  let g = gap clearance and c = clearance in
  let a = (w /. 2.) +. g and b = head w h +. g in
  sweep_x [ (-.a, -.c); (a, -.c); (b, h -. c); (b, h); (-.b, h); (-.b, h -. c) ] l

let width ?(clearance = 0.3) ?(w = 4.) ?(h = 3.) () = 2. *. (head w h +. gap clearance)
