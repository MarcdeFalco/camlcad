let pi = Float.pi
let rad d = d *. pi /. 180.
let pitch_radius ~module_ ~teeth = module_ *. float teeth /. 2.
let tip_radius ~module_ ~teeth = pitch_radius ~module_ ~teeth +. module_
let root_radius ~module_ ~teeth = pitch_radius ~module_ ~teeth -. (1.25 *. module_)
let center_distance ~module_ z1 z2 = module_ *. float (z1 + z2) /. 2.
let inv a = tan a -. a

let tooth_half_angle ?(pressure_angle = 20.) ?(backlash = 0.) ~module_ ~teeth r =
  let rp = pitch_radius ~module_ ~teeth in
  let alpha = rad pressure_angle in
  let rb = rp *. cos alpha in
  let psi = ((pi *. module_ /. 2.) -. backlash) /. (2. *. rp) in
  let ar = acos (Float.min 1. (rb /. Float.max r rb)) in
  psi +. inv alpha -. inv ar

let spur ?(pressure_angle = 20.) ?(backlash = 0.) ?(flank_points = 8) ~module_ ~teeth () =
  if teeth < 4 then invalid_arg "Gear.spur : au moins 4 dents";
  if module_ <= 0. then invalid_arg "Gear.spur : module > 0";
  if flank_points < 1 then invalid_arg "Gear.spur : au moins un point par flanc";
  let rp = pitch_radius ~module_ ~teeth in
  let rb = rp *. cos (rad pressure_angle) in
  let ra = tip_radius ~module_ ~teeth and rf = root_radius ~module_ ~teeth in
  let half r = Float.max 0. (tooth_half_angle ~pressure_angle ~backlash ~module_ ~teeth r) in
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

let need ok what = if not ok then invalid_arg ("Gear : " ^ what)

let drill ?bore ~root ~h s =
  match bore with
  | None -> s
  | Some d ->
      need (d > 0. && d /. 2. < root) "alésage entre 0 et le pied des dents";
      Cad.Shape.(s - (cylinder ~r:(d /. 2.) ~h:(h +. 2.) () |> translate (Geom.V3.v 0. 0. (-1.))))

let wheel ?pressure_angle ?backlash ?bore ?hub ~module_ ~teeth ~width () =
  need (width > 0.) "largeur > 0";
  let p = spur ?pressure_angle ?backlash ~module_ ~teeth () in
  let rim = Cad.Shape.extrude ~h:width p and root = root_radius ~module_ ~teeth in
  match hub with
  | None -> drill ?bore ~root ~h:width rim
  | Some (d, l) ->
      need (d > 0. && l > 0.) "moyeu : diamètre et longueur > 0";
      need (match bore with Some b -> b < d | None -> true) "alésage plus petit que le moyeu";
      Cad.Shape.(cylinder ~r:(d /. 2.) ~h:l () + (rim |> translate (Geom.V3.v 0. 0. l))) |> drill ?bore ~root ~h:(l +. width)

(* Demi-angle du cône primitif, axes perpendiculaires. *)
let cone ~teeth ~mate = atan2 (float teeth) (float mate)

let bevel_mount ~module_ ~teeth ~mate =
  let d = cone ~teeth ~mate in
  (pitch_radius ~module_ ~teeth /. tan d) +. (1.25 *. module_ *. sin d)

let bevel ?(pressure_angle = 20.) ?(backlash = 0.) ?bore ?hub ?mount ~module_ ~teeth ~mate ~width () =
  need (teeth >= 4 && mate >= 4) "au moins 4 dents";
  need (module_ > 0. && width > 0.) "module et largeur > 0";
  let d = cone ~teeth ~mate in
  let rp = pitch_radius ~module_ ~teeth in
  let apex = rp /. tan d and dip = 1.25 *. module_ *. sin d in
  let least = apex +. dip in
  let mount = Option.value mount ~default:least in
  need (mount >= least -. 1e-9) (Printf.sprintf "distance de montage d'au moins %.2f mm" least);
  (* Hauteurs comptées du plan du cercle primitif au grand bout ; sommet du cône en [apex]. *)
  let top = width *. cos d in
  need (top < 0.9 *. apex) "largeur trop grande : les dents atteindraient le sommet du cône";
  (* Roue équivalente de rayon rp / cos d : au rayon rv + e, demi-dent φ, vue sous φ / cos d. *)
  let rv = rp /. cos d in
  let rb = rv *. cos (rad pressure_angle) in
  let psi = ((pi *. module_ /. 2.) -. backlash) /. (2. *. rv) in
  let half r = Float.max 0. (psi +. inv (rad pressure_angle) -. inv (acos (Float.min 1. (rb /. r)))) /. cos d in
  let foot = rv -. (1.25 *. module_) and tip = rv +. module_ in
  let low = Float.max foot rb and n = 8 in
  let radii = List.init (n + 1) (fun i -> low +. ((tip -. low) *. float i /. float n)) in
  let radii = if foot < rb then foot :: radii else radii in
  (* Point du cône complémentaire, projeté depuis le sommet sur le plan du dessous des dents. *)
  let polar r a =
    let e = r -. rv in
    let x = (rp +. (e *. cos d)) *. least /. (apex -. (e *. sin d)) in
    Geom.V2.v (x *. cos a) (x *. sin a)
  in
  let tooth i =
    let phi = 2. *. pi *. float i /. float teeth in
    let side s = List.map (fun r -> polar r (phi +. (s *. half (Float.max r rb)))) radii in
    side (-1.) @ List.rev (side 1.)
  in
  let h = top +. dip in
  let teeth_ =
    Cad.Shape.extrude ~h ~scale_top:((apex -. top) /. least) (Cad.Profile.polygon (List.concat (List.init teeth tooth)))
  in
  (* Dos des dents : cône complémentaire, perpendiculaire au cône primitif. *)
  let back = rp -. (1.25 *. module_ *. cos d) in
  let far = Float.max h (2.5 *. module_) in
  let env =
    Geom.V2.[ v 0. 0.; v back 0.; v (back +. (far /. tan d)) far; v 0. far ] |> Cad.Profile.polygon |> Cad.Shape.revolve
  in
  let body = Cad.Shape.(teeth_ * env) and l = mount -. least in
  let s =
    if l < 1e-6 then body
    else
      let r = match hub with Some d -> d /. 2. | None -> back in
      need (r > 0. && match bore with Some b -> b /. 2. < r | None -> true) "moyeu plus gros que l'alésage";
      Cad.Shape.(cylinder ~r ~h:l () + (body |> translate (Geom.V3.v 0. 0. l)))
  in
  drill ?bore ~root:(back *. (apex -. top) /. least) ~h:(l +. h) s

let bevel_ports ?mount ?mate_mount ~module_ ~teeth ~mate () =
  let open Geom in
  let at m a b = Option.value m ~default:(bevel_mount ~module_ ~teeth:a ~mate:b) in
  let wheel = Frame.at 0. 0. (-.at mount teeth mate) |> Frame.shift ~deg:(180. /. float teeth) in
  (wheel, Frame.make ~origin:(V3.v (at mate_mount mate teeth) 0. 0.) ~x:(V3.neg V3.ez) ~z:(V3.neg V3.ex))
