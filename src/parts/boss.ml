open Cad

type fit = Tap | Insert | Clearance

let find name table d =
  match List.find_opt (fun (k, _) -> Float.abs (k -. d) < 1e-9) table with
  | Some (_, x) -> x
  | None -> invalid_arg (Printf.sprintf "Boss.hole : pas de trou %s pour M%g" name d)

let inserts = [ (2., 3.2); (3., 4.); (4., 5.6); (5., 6.4); (6., 8.) ]

let clearances =
  [ (2., 2.4); (2.5, 2.9); (3., 3.4); (4., 4.5); (5., 5.5); (6., 6.6); (8., 9.); (10., 11.); (12., 13.5) ]

let hole fit d =
  match fit with
  | Tap -> d -. Thread.pitch d
  | Insert -> find "d'insert" inserts d
  | Clearance -> find "de passage" clearances d

let outer ?(fit = Tap) ?wall ~d () = hole fit d +. (2. *. Option.value wall ~default:d)

let post ?(fit = Tap) ?wall ?depth ?(ribs = 0) ~d ~h () =
  let wall = Option.value wall ~default:d and depth = Float.min h (Option.value depth ~default:h) in
  if wall <= 0. || depth <= 0. || h <= 0. || ribs < 0 then invalid_arg "Boss.post : dimension négative ou nulle";
  let r = outer ~fit ~wall ~d () /. 2. and ri = hole fit d /. 2. and e = 0.01 in
  (* Nervure : triangle du plan xz, ancré au milieu de la paroi. *)
  let rib =
    let x0 = r -. (wall /. 2.) and reach = Float.min (h /. 2.) r and t = 0.6 *. wall in
    Shape.(
      extrude ~h:t (Profile.polygon Geom.V2.[ v x0 0.; v (r +. reach) 0.; v x0 (0.75 *. h) ])
      |> place Geom.Plane.xz
      |> translate (Geom.V3.v 0. (t /. 2.) 0.))
  in
  let turn k = Shape.rotate ~axis:Geom.V3.ez ~deg:(360. *. float_of_int k /. float_of_int ribs) rib in
  let z0 = if depth >= h then -.e else h -. depth in
  Shape.(
    union (cylinder ~r ~h () :: List.init ribs turn)
    - (cylinder ~r:ri ~h:(h +. e -. z0) () |> translate (Geom.V3.v 0. 0. z0)))
