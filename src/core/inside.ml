open Geom

(* 32 directions du plan, 26 de l'espace : de quoi éprouver une boule autour d'un point. *)
let around = List.init 32 (fun k -> let a = Float.pi *. float k /. 16. in V2.v (cos a) (sin a))

let sphere =
  let s = [ -1.; 0.; 1. ] in
  List.concat_map (fun x -> List.concat_map (fun y -> List.filter_map (fun z -> if x = 0. && y = 0. && z = 0. then None else Some (V3.normalize (V3.v x y z))) s) s) s

let polygon ps =
  let a = Array.of_list ps in
  let n = Array.length a in
  fun (p : V2.t) ->
    let c = ref false in
    for i = 0 to n - 1 do
      let (u : V2.t) = a.(i) and (w : V2.t) = a.((i + n - 1) mod n) in
      if u.y > p.y <> (w.y > p.y) && p.x < ((w.x -. u.x) *. (p.y -. u.y) /. (w.y -. u.y)) +. u.x then c := not !c
    done;
    !c

let rec profile (q : Profile.t) =
  match Profile.view q with
  | Polygon ps -> polygon ps
  | Circle r -> fun p -> V2.norm p < r
  | Union (a, b) -> let a = profile a and b = profile b in fun p -> a p || b p
  | Difference (a, b) -> let a = profile a and b = profile b in fun p -> a p && not (b p)
  | Intersection (a, b) -> let a = profile a and b = profile b in fun p -> a p && b p
  | Translate (d, a) -> let a = profile a in fun p -> a (V2.sub p d)
  | Rotate (deg, a) -> let a = profile a in fun p -> a (V2.rotate ~deg:(-.deg) p)
  | Offset (d, a) ->
      let a = profile a in
      let at p u = a (V2.add p (V2.scale (Float.abs d) u)) in
      if d >= 0. then fun p -> a p || List.exists (at p) around else fun p -> a p && List.for_all (at p) around

(* Parité des triangles traversés vers le haut (z) ; le point est décalé d'un rien pour ne pas
   passer par une arête. *)
let mesh m =
  let box = Mesh.bbox m in
  let tris =
    Array.init (Mesh.n_triangles m) (fun t -> let i, j, k = Mesh.triangle m t in (Mesh.vertex m i, Mesh.vertex m j, Mesh.vertex m k))
  in
  fun (p : V3.t) ->
    let x = p.x +. 1.7e-7 and y = p.y +. 2.9e-7 in
    if Array.length tris = 0 || x < box.min.x || x > box.max.x || y < box.min.y || y > box.max.y || p.z < box.min.z || p.z > box.max.z then false
    else begin
      let c = ref false in
      Array.iter
        (fun ((a : V3.t), (b : V3.t), (d : V3.t)) ->
          let side (u : V3.t) (w : V3.t) = ((w.x -. u.x) *. (y -. u.y)) -. ((w.y -. u.y) *. (x -. u.x)) in
          let s0 = side a b and s1 = side b d and s2 = side d a in
          if (s0 > 0. && s1 > 0. && s2 > 0.) || (s0 < 0. && s1 < 0. && s2 < 0.) then begin
            let z = ((s1 *. a.z) +. (s2 *. b.z) +. (s0 *. d.z)) /. (s0 +. s1 +. s2) in
            if z > p.z then c := not !c
          end)
        tris;
      !c
    end

let sections l =
  let ls = List.filter_map (fun (f, p) -> Option.map (fun o -> (f, o)) (Loft.outline ~segments:96 p)) l in
  if List.compare_lengths ls l = 0 then Some ls else None

let rec point (s : Shape.t) : V3.t -> bool =
  match Shape.view s with
  | Empty -> fun _ -> false
  | Cube { size; center } ->
      let o = if center then V3.scale 0.5 size else V3.zero in
      fun p ->
        let q = V3.add p o in
        q.x > 0. && q.x < size.x && q.y > 0. && q.y < size.y && q.z > 0. && q.z < size.z
  | Cylinder { r; h; center } ->
      let o = if center then h /. 2. else 0. in
      fun p -> Float.hypot p.x p.y < r && p.z +. o > 0. && p.z +. o < h
  | Sphere r -> fun p -> V3.norm p < r
  | Extrude { profile = q; h; twist; scale_top; taper = 0. } ->
      let q = profile q in
      fun p ->
        p.z > 0. && p.z < h
        &&
        let u = p.z /. h in
        let k = 1. +. ((scale_top -. 1.) *. u) in
        k > 0. && q (V2.rotate ~deg:(-.twist *. u) (V2.v (p.x /. k) (p.y /. k)))
  | Extrude { profile = q; h; taper; _ } -> (
      match Loft.outline ~segments:96 q with
      | None -> fun _ -> false
      | Some o ->
          let top = Loft.offset_outline (-.h *. Float.tan (taper *. Float.pi /. 180.)) o in
          if Loft.offset_valid o top then mesh (Loft.mesh ~matched:true [ (Frame.world, o); (Frame.at 0. 0. h, top) ]) else fun _ -> false)
  | Revolve { profile = q; deg } ->
      let q = profile q in
      fun p ->
        (Float.abs deg >= 360.
        ||
        let a = Float.atan2 p.y p.x *. 180. /. Float.pi *. Float.copy_sign 1. deg in
        (if a < 0. then a +. 360. else a) < Float.abs deg)
        && q (V2.v (Float.hypot p.x p.y) p.z)
  | Union (a, b) -> let a = point a and b = point b in fun p -> a p || b p
  | Difference (a, b) -> let a = point a and b = point b in fun p -> a p && not (b p)
  | Intersection (a, b) -> let a = point a and b = point b in fun p -> a p && b p
  | Place (f, c) -> let c = point c and inv = Frame.inverse f in fun p -> c (Frame.apply inv p)
  | Mirror (m, c) ->
      let c = point c and m = V3.normalize m in
      fun p -> c (V3.sub p (V3.scale (2. *. V3.dot p m) m))
  | Scale (k, c) ->
      let c = point c in
      if k.x = 0. || k.y = 0. || k.z = 0. then fun _ -> false else fun p -> c (V3.v (p.x /. k.x) (p.y /. k.y) (p.z /. k.z))
  | Cavity { t; openings; body } ->
      (* Le corps rongé de t : la boule de rayon t autour du point tient dans le corps. On l'éprouve
         vers les faces planes, vers les cylindres, et dans 26 directions. *)
      let c = point body in
      let flats = List.map (fun (p : Face.plane) -> p.normal) (Face.planes body) and barrels = List.map snd (Barrel.named body) in
      let opened = List.map (fun f -> (Frame.origin f, V3.normalize (Frame.z_axis f))) openings in
      let radial (p : V3.t) (b : Barrel.t) =
        let d = V3.normalize (V3.sub b.b b.a) and w = V3.sub p b.a in
        let u = V3.sub w (V3.scale (V3.dot w d) d) in
        let l = V3.norm u in
        if l < 1e-9 then [] else [ V3.scale (1. /. l) u; V3.scale (-1. /. l) u ]
      in
      fun p ->
        c p
        && List.for_all
             (fun u ->
               let q = V3.add p (V3.scale t u) in
               c q || List.exists (fun (o, n) -> V3.dot n (V3.sub q o) >= 0.) opened)
             (flats @ List.concat_map (radial p) barrels @ sphere)
  | Rib { t; on; from; upto; body; _ } ->
      let c = point body and inv = Frame.inverse on and d = V2.sub upto from in
      let l = Float.max 1e-9 (V2.norm d) in
      fun p ->
        let q = Frame.apply inv p in
        let w = V2.sub (V2.v q.x q.y) from in
        let u = V2.dot w d /. l and s = V2.cross d w /. l in
        (* Entre la ligne et la pièce : rien que du vide en remontant jusqu'à la ligne. *)
        Float.abs q.z < t /. 2. && u > 0. && u < l && s > 0.
        && List.for_all
             (fun k ->
               let e = V2.sub (V2.v q.x q.y) (V2.scale (s *. float k /. 64. /. l) (V2.v (-.d.y) d.x)) in
               not (c (Frame.apply on (V3.v e.x e.y 0.))))
             (List.init 64 Fun.id)
  | Loft { sections = l; smooth; start; finish } -> (
      match sections l with None -> fun _ -> false | Some ls -> mesh (if smooth then Loft_smooth.mesh ?start ?finish ls else Loft.mesh ls))
  | Sweep (q, path) -> (
      match Loft.outline ~segments:96 q with None -> fun _ -> false | Some o -> mesh (Loft.mesh ~matched:true (Loft.sweep_sections o path)))
  | Mesh m -> mesh m
