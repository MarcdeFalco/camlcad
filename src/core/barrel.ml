open Geom

type t = { a : V3.t; b : V3.t; r : float; outer : bool }

(* Disques d'un profil : centre, rayon, plein ou retiré. *)
let rec discs plus (p : Profile.t) =
  match Profile.view p with
  | Circle r -> [ (V2.zero, r, plus) ]
  | Offset (d, q) ->
      List.filter_map (fun (c, r, plus) -> let r = if plus then r +. d else r -. d in if r > 0. then Some (c, r, plus) else None) (discs plus q)
  | Union (a, b) | Intersection (a, b) -> discs plus a @ discs plus b
  | Difference (a, b) -> discs plus a @ discs (not plus) b
  | Translate (d, q) -> List.map (fun (c, r, plus) -> (V2.add c d, r, plus)) (discs plus q)
  | Rotate (deg, q) -> List.map (fun (c, r, plus) -> (V2.rotate ~deg c, r, plus)) (discs plus q)
  | Polygon _ -> []

(* Côtés d'un profil de révolution (x = rayon, y = cote) parallèles à l'axe. *)
let lathe profile =
  List.filter_map
    (fun (name, (m : V2.t), (u : V2.t), (w : V2.t)) ->
      if name = "" || u.x < 1e-6 || Float.abs (u.x -. w.x) > 1e-9 || Float.abs (u.y -. w.y) < 1e-9 then None
      else
        let y0 = Float.min u.y w.y and y1 = Float.max u.y w.y in
        Some (name, { a = V3.v 0. 0. y0; b = V3.v 0. 0. y1; r = u.x; outer = m.x > 0. }))
    (Face.sides profile)

let under tag = List.map (fun (n, c) -> (tag ^ "/" ^ n, c))
let map f = List.map (fun (n, c) -> (n, f c))

let rec named (s : Shape.t) =
  match Shape.view s with
  | Cylinder { r; h; center } ->
      let z0 = if center then -.h /. 2. else 0. in
      [ ("flanc", { a = V3.v 0. 0. z0; b = V3.v 0. 0. (z0 +. h); r; outer = true }) ]
  | Extrude { profile; h; twist = 0.; scale_top = 1.; taper = 0. } ->
      List.mapi
        (fun i ((c : V2.t), r, outer) -> (Printf.sprintf "cercle%d" i, { a = V3.v c.x c.y 0.; b = V3.v c.x c.y h; r; outer }))
        (discs true profile)
  | Revolve { profile; _ } -> lathe profile
  | Union (a, b) | Intersection (a, b) -> under "g" (named a) @ under "d" (named b)
  | Difference (a, b) -> under "g" (named a) @ under "d" (map (fun c -> { c with outer = not c.outer }) (named b))
  | Place (f, c) -> map (fun c -> { c with a = Frame.apply f c.a; b = Frame.apply f c.b }) (named c)
  | Mirror (m, c) ->
      let m = V3.normalize m in
      let refl v = V3.sub v (V3.scale (2. *. V3.dot v m) m) in
      map (fun c -> { c with a = refl c.a; b = refl c.b }) (named c)
  | Scale (k, c) when k.x = k.y && k.y = k.z && k.x <> 0. ->
      map (fun c -> { c with a = V3.scale k.x c.a; b = V3.scale k.x c.b; r = Float.abs k.x *. c.r }) (named c)
  | Cavity { t; body; _ } ->
      (* Rentrés de t ; les bouts, un peu trop longs, sont coupés par qui cherche la partie visible. *)
      List.filter_map
        (fun (n, c) ->
          let d = V3.sub c.b c.a in
          let e = V3.scale ((t +. Hollow.overshoot) /. Float.max 1e-9 (V3.norm d)) d in
          let r = if c.outer then c.r -. t else c.r +. t in
          if r > 0. then Some (n, { c with r; a = V3.sub c.a e; b = V3.add c.b e }) else None)
        (named body)
  | Empty | Cube _ | Sphere _ | Extrude _ | Scale _ | Loft _ | Rib _ | Sweep _ | Mesh _ -> []
