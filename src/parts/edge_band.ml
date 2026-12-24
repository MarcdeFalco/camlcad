open Geom
open Cad

(* Solide gardé : contours décalés de [-s t] à la hauteur [t - depth] (t de 0 à depth), prolongé
   d'un centième sous le bas (élargi) et au-dessus de la face (rétréci) pour que l'outil, prisme
   moins ce solide, n'ait aucune face confondue avec la pièce. Le prisme déborde du contour de
   0,05 (de l'air) : il emporte aussi les petits ressauts du bord réel (raccords de congés). *)
let band ~depth ~steps ~inset c =
  if depth <= 0. then invalid_arg "Edge_band : distance <= 0";
  if List.length c < 3 then invalid_arg "Edge_band : contour de moins de trois sommets";
  let c = if Loft.area (Array.of_list c) < 0. then List.rev c else c in
  let e = 0.01 in
  let at z d = (Frame.translate (V3.v 0. 0. z) Frame.world, Loft.offset_outline d c) in
  let ts = List.init (steps + 1) (fun i -> depth *. float_of_int i /. float_of_int steps) in
  let secs = (at (-.depth -. e) e :: List.map (fun t -> at (t -. depth) (-.inset t)) ts) @ [ at e (-.inset depth -. e) ] in
  if List.exists (fun (_, o) -> not (Loft.offset_valid c o)) secs then Cad.Shape.empty
  else
    let prism = Cad.Shape.(extrude ~h:depth (Cad.Profile.polygon (Loft.offset_outline 0.05 c)) |> translate (V3.v 0. 0. (-.depth))) in
    Cad.Shape.(prism - of_mesh (Loft.mesh ~matched:true secs))

let chamfer ~d c = band ~depth:d ~steps:1 ~inset:(fun t -> t) c

let fillet ~r c = band ~depth:r ~steps:12 ~inset:(fun t -> r -. sqrt (Float.max 0. ((r *. r) -. (t *. t)))) c
