open Geom

let residual place (j : Joint.t) =
  let port ((p : Part.t), n) = Frame.compose (place p.name) (Part.port p n) in
  let fp = port j.parent and fc = port j.child in
  let d = V3.sub (Frame.origin fp) (Frame.origin fc) in
  let v3 (v : V3.t) = [ v.x; v.y; v.z ] in
  let same_axes = v3 (V3.sub (Frame.z_axis fp) (Frame.z_axis fc)) @ v3 (V3.sub (Frame.x_axis fp) (Frame.x_axis fc)) in
  match j.kind with
  | Revolute -> v3 d @ v3 (V3.cross (Frame.z_axis fp) (Frame.z_axis fc))
  | Fixed -> v3 d @ same_axes
  | Prismatic -> v3 (V3.sub d (V3.scale (V3.dot d (Frame.z_axis fp)) (Frame.z_axis fp))) @ same_axes
  | Cylindrical -> v3 (V3.cross d (Frame.z_axis fp)) @ v3 (V3.cross (Frame.z_axis fp) (Frame.z_axis fc))
  | Pin_slot -> [ V3.dot d (Frame.y_axis fp); V3.dot d (Frame.z_axis fp) ] @ v3 (V3.cross (Frame.z_axis fp) (Frame.z_axis fc))
  | Planar -> V3.dot d (Frame.z_axis fp) :: v3 (V3.cross (Frame.z_axis fp) (Frame.z_axis fc))
  | Ball -> v3 d
  | Screw _ -> assert false (* refusée à la construction *)
