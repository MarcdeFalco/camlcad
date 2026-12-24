open Geom

type t = { center : V3.t; normal : V3.t; r : float }

(* Paroi cylindrique de [a] à [b] : ce qu'il faut pour trouver l'embouchure d'un trou. *)
type barrel = { a : V3.t; b : V3.t; br : float }

(* Ce qu'un nœud transmet : ses cercles, ses parois rondes, et les bords nés d'une réunion. Ceux-ci
   sont numérotés après tous les autres : les [Rim.frame solide k] déjà écrits gardent leur cercle. *)
type parts = { rims : t list; barrels : barrel list; joins : t list }

let none = { rims = []; barrels = []; joins = [] }
let cat p q = { rims = p.rims @ q.rims; barrels = p.barrels @ q.barrels; joins = p.joins @ q.joins }

(* Disques d'un profil : centre et rayon. *)
let rec discs (p : Profile.t) =
  match Profile.view p with
  | Circle r -> [ (V2.v 0. 0., r) ]
  | Offset (d, q) -> List.filter (fun (_, r) -> r > 0.) (List.map (fun (c, r) -> (c, r +. d)) (discs q))
  | Union (a, b) | Intersection (a, b) | Difference (a, b) -> discs a @ discs b
  | Translate (d, q) -> List.map (fun (c, r) -> (V2.add c d, r)) (discs q)
  | Rotate (deg, q) -> List.map (fun (c, r) -> (V2.rotate ~deg c, r)) (discs q)
  | Polygon _ -> []

let rec polygons (p : Profile.t) =
  match Profile.view p with
  | Polygon ps -> [ ps ]
  | Union (a, b) | Intersection (a, b) | Difference (a, b) -> polygons a @ polygons b
  | Translate (d, q) -> List.map (List.map (fun u -> V2.add u d)) (polygons q)
  | Rotate (deg, q) -> List.map (List.map (V2.rotate ~deg)) (polygons q)
  | Circle _ | Offset _ -> []

(* Contour de révolution : x = rayon, y = cote le long de l'axe z. *)
let lathe ps =
  let a = Array.of_list ps in
  let n = Array.length a in
  if n < 3 then none
  else
    let area = ref 0. in
    Array.iteri (fun i u -> area := !area +. V2.cross u a.((i + 1) mod n)) a;
    let s = if !area >= 0. then 1. else -1. in
    let ys = Array.map (fun (p : V2.t) -> p.y) a in
    let mid = (Array.fold_left Float.min ys.(0) ys +. Array.fold_left Float.max ys.(0) ys) /. 2. in
    (* normale (selon z) du côté [u, w] s'il est perpendiculaire à l'axe *)
    let flat (u : V2.t) (w : V2.t) =
      if Float.abs (w.y -. u.y) < 1e-9 && Float.abs (w.x -. u.x) > 1e-9 then Some (if s *. (u.x -. w.x) > 0. then V3.ez else V3.neg V3.ez)
      else None
    in
    let at i = a.((i + n) mod n) in
    let sharp i =
      let d1 = V2.sub (at i) (at (i - 1)) and d2 = V2.sub (at (i + 1)) (at i) in
      Float.abs (Float.atan2 (V2.cross d1 d2) (V2.dot d1 d2)) > Float.pi /. 12.
    in
    let rims =
      List.concat
        (List.init n (fun i ->
             let p = at i in
             if p.x < 1e-6 || not (sharp i) then []
             else
               let normal =
                 match (flat (at (i - 1)) p, flat p (at (i + 1))) with
                 | Some m, _ | None, Some m -> m
                 | None, None -> if p.y >= mid then V3.ez else V3.neg V3.ez
               in
               [ { center = V3.v 0. 0. p.y; normal; r = p.x } ]))
    in
    let sides = List.init n (fun i -> (at i, at (i + 1))) in
    { rims; joins = [];
      barrels =
        List.filter_map
          (fun ((u : V2.t), (w : V2.t)) ->
            if u.x > 1e-6 && Float.abs (u.x -. w.x) < 1e-9 then Some { a = V3.v 0. 0. u.y; b = V3.v 0. 0. w.y; br = u.x } else None)
          sides }

let flip c = { c with normal = V3.neg c.normal }

(* Embouchures : le trou [t] vu dans chaque face plane qu'il traverse perpendiculairement. *)
let mouths planes t =
  let d = V3.normalize (V3.sub t.b t.a) in
  List.filter_map
    (fun (p : Face.plane) ->
      if Float.abs (V3.dot p.normal d) < 1. -. 1e-9 then None
      else Some { center = V3.add t.a (V3.scale (V3.dot d (V3.sub p.point t.a)) d); normal = p.normal; r = t.br })
    planes

(* Les mêmes, seulement là où la face coupe la paroi entre ses deux bouts. *)
let crossings planes barrels =
  List.concat_map
    (fun t ->
      let h = V3.norm (V3.sub t.b t.a) and d = V3.normalize (V3.sub t.b t.a) in
      List.filter (fun c -> let z = V3.dot (V3.sub c.center t.a) d in z > 1e-6 && z < h -. 1e-6) (mouths planes t))
    barrels

let map ~point ~dir ~k p =
  let rim c = { center = point c.center; normal = V3.normalize (dir c.normal); r = k *. c.r } in
  { rims = List.map rim p.rims; joins = List.map rim p.joins;
    barrels = List.map (fun t -> { a = point t.a; b = point t.b; br = k *. t.br }) p.barrels }

let rec parts (s : Shape.t) =
  match Shape.view s with
  | Cylinder { r; h; center } ->
      let z0 = if center then -.h /. 2. else 0. in
      let a = V3.v 0. 0. z0 and b = V3.v 0. 0. (z0 +. h) in
      { rims = [ { center = a; normal = V3.neg V3.ez; r }; { center = b; normal = V3.ez; r } ]; barrels = [ { a; b; br = r } ]; joins = [] }
  | Extrude { profile; h; twist = 0.; scale_top; taper } ->
      let dr = h *. Float.tan (taper *. Float.pi /. 180.) in
      List.fold_left
        (fun acc ((c : V2.t), r) ->
          let a = V3.v c.x c.y 0. and b = V3.v (scale_top *. c.x) (scale_top *. c.y) h and rt = (scale_top *. r) -. dr in
          let top = if rt > 1e-6 then [ { center = b; normal = V3.ez; r = rt } ] else [] in
          cat acc
            {
              joins = []; rims = { center = a; normal = V3.neg V3.ez; r } :: top;
              barrels = (if scale_top = 1. && taper = 0. && h > 0. then [ { a; b; br = r } ] else []) })
        none (discs profile)
  | Revolve { profile; _ } -> List.fold_left (fun acc ps -> cat acc (lathe ps)) none (polygons profile)
  | Union (a, b) ->
      (* Un cylindre enfoncé dans une face plane de l'autre solide y a un bord (maneton et flasque). *)
      let pa = parts a and pb = parts b in
      let c = cat pa pb in
      { c with joins = c.joins @ crossings (Face.planes b) pa.barrels @ crossings (Face.planes a) pb.barrels }
  | Intersection (a, b) -> cat (parts a) (parts b)
  | Difference (a, b) ->
      let pa = parts a and pb = parts b in
      let planes = Face.planes a in
      { rims = pa.rims @ List.concat_map (mouths planes) pb.barrels @ List.map flip pb.rims;
        barrels = pa.barrels @ pb.barrels; joins = pa.joins @ List.map flip pb.joins }
  | Place (f, c) -> map ~point:(Frame.apply f) ~dir:(Frame.apply_dir f) ~k:1. (parts c)
  | Mirror (m, c) ->
      let m = V3.normalize m in
      let refl v = V3.sub v (V3.scale (2. *. V3.dot v m) m) in
      map ~point:refl ~dir:refl ~k:1. (parts c)
  | Scale (k, c) when k.x = k.y && k.y = k.z && k.x <> 0. ->
      map ~point:(V3.scale k.x) ~dir:(V3.scale (Float.copy_sign 1. k.x)) ~k:(Float.abs k.x) (parts c)
  | Empty | Cube _ | Sphere _ | Extrude _ | Scale _ | Loft _ | Cavity _ | Rib _ | Sweep _ | Mesh _ -> none

let all s = let p = parts s in p.rims @ p.joins

let frame_of c =
  let f = Face.frame_of_plane { normal = c.normal; point = c.center } in
  Frame.translate (V3.sub c.center (Frame.origin f)) f

let frame s k =
  match List.nth_opt (all s) k with
  | Some c when k >= 0 -> frame_of c
  | _ -> invalid_arg (Printf.sprintf "Rim.frame : pas de cercle %d" k)

let rec balls (s : Shape.t) =
  let map ~point ~dir ~k = List.map (fun c -> { center = point c.center; normal = V3.normalize (dir c.normal); r = k *. c.r }) in
  match Shape.view s with
  | Sphere r -> [ { center = V3.zero; normal = V3.ez; r } ]
  | Union (a, b) | Intersection (a, b) | Difference (a, b) -> balls a @ balls b
  | Place (f, c) -> map ~point:(Frame.apply f) ~dir:(Frame.apply_dir f) ~k:1. (balls c)
  | Mirror (m, c) ->
      let m = V3.normalize m in
      let refl v = V3.sub v (V3.scale (2. *. V3.dot v m) m) in
      map ~point:refl ~dir:refl ~k:1. (balls c)
  | Scale (k, c) when k.x = k.y && k.y = k.z && k.x <> 0. ->
      map ~point:(V3.scale k.x) ~dir:(V3.scale (Float.copy_sign 1. k.x)) ~k:(Float.abs k.x) (balls c)
  | _ -> []

let ball s k =
  match List.nth_opt (balls s) k with
  | Some c when k >= 0 -> frame_of c
  | _ -> invalid_arg (Printf.sprintf "Rim.ball : pas de sphère %d" k)
