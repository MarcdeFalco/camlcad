open Gear

let pi = Float.pi
let rad d = d *. pi /. 180.

(* Le tracé de [Gear.spur], saillie et creux échangés, jeu ajouté au lieu d'être retiré. *)
let cavity ?(pressure_angle = 20.) ?(backlash = 0.) ?(flank_points = 8) ~module_ ~teeth () =
  if teeth < 4 then invalid_arg "Gearing.cavity : au moins 4 dents";
  if module_ <= 0. then invalid_arg "Gearing.cavity : module > 0";
  let rp = pitch_radius ~module_ ~teeth in
  let rb = rp *. cos (rad pressure_angle) in
  let ra = rp +. (1.25 *. module_) and rf = rp -. module_ in
  let half r = Float.max 0. (tooth_half_angle ~pressure_angle ~backlash:(-.backlash) ~module_ ~teeth r) in
  let r0 = Float.max rb rf in
  let polar r a = Geom.V2.v (r *. cos a) (r *. sin a) in
  let radii = List.init (flank_points + 1) (fun i -> r0 +. ((ra -. r0) *. float i /. float flank_points)) in
  let tooth i =
    let phi = 2. *. pi *. float i /. float teeth in
    let foot = if rf < rb then [ polar rf (phi -. half rb) ] else [] in
    let right = List.map (fun r -> polar r (phi -. half r)) radii in
    let left = List.rev_map (fun r -> polar r (phi +. half r)) radii in
    let foot' = if rf < rb then [ polar rf (phi +. half rb) ] else [] in
    foot @ right @ left @ foot'
  in
  Cad.Profile.polygon (List.concat (List.init teeth tooth))

let rack ?(pressure_angle = 20.) ?(backlash = 0.) ~module_ ~teeth ~base () =
  if teeth < 1 || module_ <= 0. || base <= 0. then invalid_arg "Gearing.rack : dents, module et talon > 0";
  let p = pi *. module_ and t = tan (rad pressure_angle) in
  let half y = (((p /. 2.) -. backlash) /. 2.) -. (y *. t) in
  let y0 = -1.25 *. module_ in
  let tooth i =
    let c = float i *. p in
    [ Geom.V2.v (c +. half y0) y0; Geom.V2.v (c +. half module_) module_; Geom.V2.v (c -. half module_) module_; Geom.V2.v (c -. half y0) y0 ]
  in
  let x0 = -.p /. 2. and x1 = (float teeth -. 0.5) *. p in
  Cad.Profile.polygon
    (Geom.V2.[ v x0 (y0 -. base); v x1 (y0 -. base); v x1 y0 ]
    @ List.concat (List.rev (List.init teeth tooth))
    @ [ Geom.V2.v x0 y0 ])

let twist ~helix ~module_ ~teeth h = h *. tan (rad helix) /. pitch_radius ~module_ ~teeth *. 180. /. pi

let chevron ~helix ~module_ ~teeth ~h profile =
  let half = Cad.Shape.extrude ~twist:(twist ~helix ~module_ ~teeth (h /. 2.)) ~h:(h /. 2.) profile in
  Cad.Shape.(half + (mirror ~normal:Geom.V3.ez half |> translate (Geom.V3.v 0. 0. h)))

let phase ?(from = 0.) ~dir z1 z2 = dir +. 180. -. ((180. -. ((dir -. from) *. float z1)) /. float z2)
let cavity_phase ?(from = 0.) ~dir z1 z2 = dir -. ((dir -. from) *. float z1 /. float z2)
let rack_phase z = -90. -. (180. /. float z)
let rack_travel ~module_ ~teeth = pitch_radius ~module_ ~teeth *. pi /. 180.
