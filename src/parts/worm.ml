open Cad

let pi = Float.pi
let lead ~module_ ~starts = pi *. module_ *. float starts
let lead_angle ~module_ ~starts ~d = atan (lead ~module_ ~starts /. (pi *. d)) *. 180. /. pi

let shape ?(pressure_angle = 20.) ?(backlash = 0.) ~module_ ~starts ~d ~h () =
  if starts < 1 then invalid_arg "Worm.shape : au moins un filet";
  if h <= 0. then invalid_arg "Worm.shape : hauteur > 0";
  let rp = d /. 2. in
  let r0 = rp -. (1.25 *. module_) and r1 = rp +. module_ in
  if r0 <= 0. then invalid_arg "Worm.shape : diamètre trop petit pour ce module";
  let p = pi *. module_ and l = lead ~module_ ~starts in
  let t = tan (pressure_angle *. pi /. 180.) in
  (* demi-épaisseur axiale du filet au rayon r *)
  let half r = (((p /. 2.) -. backlash) /. 2.) -. ((r -. rp) *. t) in
  let h0 = Float.min (p /. 2.) (half r0) and h1 = Float.max 0. (half r1) in
  (* La section donne le rayon selon l'angle : un décalage axial x y devient l'angle 2πx/avance. *)
  let arc r a b =
    let n = max 1 (int_of_float (Float.ceil ((b -. a) /. l *. 36.))) in
    List.init (n + 1) (fun i -> (r, a +. ((b -. a) *. float i /. float n)))
  in
  let flank (ra, a) (rb, b) = List.init 7 (fun i -> let u = float (i + 1) /. 8. in (ra +. (u *. (rb -. ra)), a +. (u *. (b -. a)))) in
  let start k =
    let c = float k *. p in
    arc r0 (c -. p +. h0) (c -. h0)
    @ flank (r0, c -. h0) (r1, c -. h1)
    @ arc r1 (c -. h1) (c +. h1)
    @ flank (r1, c +. h1) (r0, c +. h0)
  in
  let point (r, x) = let a = 2. *. pi *. x /. l in Geom.V2.v (r *. cos a) (r *. sin a) in
  Shape.extrude ~twist:(360. *. h /. l) ~h (Profile.polygon (List.map point (List.concat (List.init starts start))))

let wheel ?pressure_angle ?backlash ~module_ ~starts ~d ~teeth ~h () =
  let twist = Gearing.twist ~helix:(lead_angle ~module_ ~starts ~d) ~module_ ~teeth h in
  Shape.extrude ~twist ~h (Profile.rotate ~deg:(-.twist /. 2.) (Gear.spur ?pressure_angle ?backlash ~module_ ~teeth ()))
  |> Shape.translate (Geom.V3.v 0. 0. (-.h /. 2.))

let center_distance ~module_ ~d ~teeth = (d +. (module_ *. float teeth)) /. 2.
let wheel_phase ~teeth ~dir = dir +. (180. /. float teeth)
let ratio ~starts ~teeth = -.float starts /. float teeth

let ports ~module_ ~d ~teeth ~dir ~h () =
  let open Geom in
  let c, s = V2.cos_sin dir in
  let u = V3.v c s 0. and along = V3.v (-.s) c 0. in
  (* Un filet fait face à la roue tous les pas : le plus proche du milieu de la vis. *)
  let p = pi *. module_ in
  let z = p *. Float.round (h /. 2. /. p) in
  let origin = V3.sub (V3.scale (center_distance ~module_ ~d ~teeth) u) (V3.scale z along) in
  (Frame.make ~origin ~x:(V3.neg u) ~z:along, Frame.shift ~deg:(wheel_phase ~teeth ~dir) Frame.world)
