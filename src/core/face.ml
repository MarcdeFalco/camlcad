open Geom

type plane = { normal : V3.t; point : V3.t }

let flip p = { p with normal = V3.neg p.normal }
let pl n p = { normal = V3.normalize n; point = p }

(* Côtés des polygones d'un profil, avec la normale sortante dans le plan du profil. *)
let rec sides sign (p : Profile.t) =
  match Profile.view p with
  | Polygon ps ->
      let a = Array.of_list ps and n = List.length ps in
      if n < 3 then []
      else
        let area = ref 0. in
        Array.iteri (fun i u -> area := !area +. V2.cross u a.((i + 1) mod n)) a;
        let s = if !area >= 0. then sign else -.sign in
        List.init n (fun i ->
            let u = a.(i) and w = a.((i + 1) mod n) in
            let d = V2.sub w u in
            (V2.v (s *. d.y) (-.s *. d.x), u))
        |> List.filter (fun ((m : V2.t), _) -> V2.norm m > 1e-12)
  | Union (a, b) | Intersection (a, b) -> sides sign a @ sides sign b
  | Difference (a, b) -> sides sign a @ sides (-.sign) b
  | Translate (d, q) -> List.map (fun (m, u) -> (m, V2.add u d)) (sides sign q)
  | Rotate (deg, q) -> List.map (fun (m, u) -> (V2.rotate ~deg m, V2.rotate ~deg u)) (sides sign q)
  | Circle _ | Offset _ -> []

let transform f p = { normal = V3.normalize (Frame.apply_dir f p.normal); point = Frame.apply f p.point }

let rec planes (s : Shape.t) =
  match Shape.view s with
  | Cube { size; center } ->
      let o = if center then V3.scale (-0.5) size else V3.zero in
      let hi = V3.add o size in
      [ pl (V3.neg V3.ez) o; pl V3.ez hi; pl (V3.neg V3.ey) o; pl V3.ey hi; pl (V3.neg V3.ex) o; pl V3.ex hi ]
  | Cylinder { h; center; _ } ->
      let z0 = if center then -.h /. 2. else 0. in
      [ pl (V3.neg V3.ez) (V3.v 0. 0. z0); pl V3.ez (V3.v 0. 0. (z0 +. h)) ]
  | Extrude { profile; h; twist; scale_top; taper } ->
      let ends = [ pl (V3.neg V3.ez) V3.zero; pl V3.ez (V3.v 0. 0. h) ] in
      if twist <> 0. || scale_top <> 1. || taper <> 0. then ends
      else ends @ List.map (fun ((m : V2.t), (u : V2.t)) -> pl (V3.v m.x m.y 0.) (V3.v u.x u.y 0.)) (sides 1. profile)
  | Revolve { profile; deg } ->
      (* Le profil (x, y) tourne autour de z : un côté parallèle à x balaie un plan z = y. *)
      let flat ((m : V2.t), (u : V2.t)) =
        if Float.abs m.x < 1e-9 *. Float.abs m.y then Some (pl (V3.v 0. 0. m.y) (V3.v 0. 0. u.y)) else None
      in
      let a = deg *. Float.pi /. 180. in
      List.filter_map flat (sides 1. profile)
      @ (if Float.abs deg >= 360. then []
         else [ pl (V3.neg V3.ey) V3.zero; pl (V3.v (-.sin a) (cos a) 0.) V3.zero ])
  | Loft { sections = (f0, _) :: _ as l; _ } ->
      let n = List.length l in
      let org i = Frame.origin (fst (List.nth l i)) in
      (* Sens de parcours : les plans peuvent être empilés contre leur normale. *)
      let out f d = let z = Frame.z_axis f in if V3.dot z d < 0. then V3.neg z else z in
      let f1, _ = List.nth l (n - 1) in
      if n < 2 then []
      else
        [ pl (V3.neg (out f0 (V3.sub (org 1) (org 0)))) (Frame.origin f0);
          pl (out f1 (V3.sub (org (n - 1)) (org (n - 2)))) (Frame.origin f1) ]
  | Cavity { t; openings; body } ->
      let is_open p =
        List.exists (fun f -> let z = V3.normalize (Frame.z_axis f) in
          V3.dot z p.normal > 0.99999 && Float.abs (V3.dot z (V3.sub p.point (Frame.origin f))) < 1e-3) openings
      in
      List.map (fun p -> { p with point = V3.add p.point (V3.scale (if is_open p then Hollow.overshoot else -.t) p.normal) }) (planes body)
  | Union (a, b) | Intersection (a, b) -> planes a @ planes b
  | Difference (a, b) -> planes a @ List.map flip (planes b)
  | Place (f, c) -> List.map (transform f) (planes c)
  | Mirror (m, c) ->
      let m = V3.normalize m in
      let refl v = V3.sub v (V3.scale (2. *. V3.dot v m) m) in
      List.map (fun p -> { normal = refl p.normal; point = refl p.point }) (planes c)
  | Scale (k, c) ->
      if k.x = 0. || k.y = 0. || k.z = 0. then []
      else
        let mul (v : V3.t) = V3.v (k.x *. v.x) (k.y *. v.y) (k.z *. v.z) in
        let div (v : V3.t) = V3.v (v.x /. k.x) (v.y /. k.y) (v.z /. k.z) in
        (* normale : par la transposée inverse ; elle reste sortante, même retournée *)
        List.map (fun p -> { normal = V3.normalize (div p.normal); point = mul p.point }) (planes c)
  | Empty | Sphere _ | Loft { sections = []; _ } | Sweep _ | Mesh _ -> []

let frame_of_plane p =
  let n = V3.normalize p.normal in
  let origin = V3.scale (V3.dot n p.point) n in
  let x =
    if Float.abs n.z < 0.9 then
      let up = V3.normalize (V3.sub V3.ez (V3.scale n.z n)) in
      V3.cross up n
    else V3.sub V3.ex (V3.scale n.x n)
  in
  Frame.make ~origin ~x ~z:n

let frame s k =
  if Shape.equal s Shape.empty then Frame.world
  else
  match List.nth_opt (planes s) k with
  | Some p when k >= 0 -> frame_of_plane p
  | _ -> invalid_arg (Printf.sprintf "Face.frame : pas de face %d" k)

let distance f s k =
  if Shape.equal s Shape.empty then 0.
  else
  match List.nth_opt (planes s) k with
  | Some p when k >= 0 -> V3.dot (V3.sub p.point (Frame.origin f)) (Frame.z_axis f)
  | _ -> invalid_arg (Printf.sprintf "Face.distance : pas de face %d" k)

let find ?(eps = 1e-4) s q =
  let n = V3.normalize q.normal in
  let rec go i = function
    | [] -> None
    | p :: r ->
        if V3.dist p.normal n < eps && Float.abs (V3.dot n (V3.sub q.point p.point)) < eps then Some i else go (i + 1) r
  in
  go 0 (planes s)

(* Sommets des faces, dans l'ordre de [planes]. *)
let rec polys (p : Profile.t) =
  match Profile.view p with
  | Polygon ps -> if List.length ps >= 3 then [ ps ] else []
  | Union (a, b) | Intersection (a, b) | Difference (a, b) -> polys a @ polys b
  | Translate (d, q) -> List.map (List.map (V2.add d)) (polys q)
  | Rotate (deg, q) -> List.map (List.map (V2.rotate ~deg)) (polys q)
  | Circle _ | Offset _ -> []

let rec all_corners (s : Shape.t) : V3.t list list =
  match Shape.view s with
  | Cube { size; center } ->
      let o = if center then V3.scale (-0.5) size else V3.zero in
      let c i j k = V3.add o (V3.v (if i then size.x else 0.) (if j then size.y else 0.) (if k then size.z else 0.)) in
      let f = false and t = true in
      [ [ c f f f; c t f f; c t t f; c f t f ]; [ c f f t; c t f t; c t t t; c f t t ];
        [ c f f f; c t f f; c t f t; c f f t ]; [ c f t f; c t t f; c t t t; c f t t ];
        [ c f f f; c f t f; c f t t; c f f t ]; [ c t f f; c t t f; c t t t; c t f t ] ]
  | Cylinder _ -> [ []; [] ]
  | Extrude { profile; h; twist; scale_top; taper } ->
      let ps = List.concat (polys profile) in
      let at z (u : V2.t) = V3.v u.x u.y z in
      let ends = [ List.map (at 0.) ps; List.map (at h) ps ] in
      if twist <> 0. || scale_top <> 1. || taper <> 0. then ends
      else
        (* un flanc par côté, dans l'ordre de [sides] (côtés nuls écartés de même) *)
        let rec flanks (p : Profile.t) =
          match Profile.view p with
          | Polygon l ->
              let a = Array.of_list l and n = List.length l in
              if n < 3 then []
              else
                List.init n (fun i -> (a.(i), a.((i + 1) mod n)))
                |> List.filter (fun (u, w) -> V2.norm (V2.sub w u) > 1e-12)
          | Union (a, b) | Intersection (a, b) | Difference (a, b) -> flanks a @ flanks b
          | Translate (d, q) -> List.map (fun (u, w) -> (V2.add u d, V2.add w d)) (flanks q)
          | Rotate (deg, q) -> List.map (fun (u, w) -> (V2.rotate ~deg u, V2.rotate ~deg w)) (flanks q)
          | Circle _ | Offset _ -> []
        in
        ends @ List.map (fun (u, w) -> [ at 0. u; at 0. w; at h w; at h u ]) (flanks profile)
  | Loft { sections = (f0, p0) :: _ as l; _ } ->
      let f1, p1 = List.nth l (List.length l - 1) in
      let pts f p = List.map (fun (u : V2.t) -> Frame.apply f (V3.v u.x u.y 0.)) (List.concat (polys p)) in
      if List.length l < 2 then [] else [ pts f0 p0; pts f1 p1 ]
  | Union (a, b) | Intersection (a, b) | Difference (a, b) -> all_corners a @ all_corners b
  | Place (f, c) -> List.map (List.map (Frame.apply f)) (all_corners c)
  | Mirror (m, c) ->
      let m = V3.normalize m in
      List.map (List.map (fun v -> V3.sub v (V3.scale (2. *. V3.dot v m) m))) (all_corners c)
  | Scale (k, c) ->
      if k.x = 0. || k.y = 0. || k.z = 0. then []
      else List.map (List.map (fun (v : V3.t) -> V3.v (k.x *. v.x) (k.y *. v.y) (k.z *. v.z))) (all_corners c)
  | Revolve _ | Cavity _ -> List.map (fun _ -> []) (planes s) (* numéros alignés sur [planes] ; sommets non calculés *)
  | Empty | Sphere _ | Loft { sections = []; _ } | Sweep _ | Mesh _ -> []

let corners s k =
  match List.nth_opt (all_corners s) k with
  | Some c when k >= 0 -> c
  | _ -> invalid_arg (Printf.sprintf "Face.corners : pas de face %d" k)

let corner s k i =
  let f = frame s k in
  match List.nth_opt (corners s k) i with
  | Some v when i >= 0 -> Frame.apply (Frame.inverse f) v
  | _ -> invalid_arg (Printf.sprintf "Face.corner : pas de sommet %d sur la face %d" i k)

let corner_x s k i = (corner s k i).x
let corner_y s k i = (corner s k i).y
