open Cad

type shape = Hex | Round | Square

(* Distance signée au bord d'un profil, négative à l'intérieur (minorée en valeur absolue
   pour les profils composés). *)
let rec dist p (q : Geom.V2.t) =
  match Profile.view p with
  | Circle r -> Float.hypot q.x q.y -. r
  | Polygon [] -> infinity
  | Polygon (first :: _ as ps) ->
      let rec go inside best = function
        | (a : Geom.V2.t) :: rest ->
            let b = match rest with b :: _ -> b | [] -> first in
            let dx = b.x -. a.x and dy = b.y -. a.y and ux = q.x -. a.x and uy = q.y -. a.y in
            let l2 = (dx *. dx) +. (dy *. dy) in
            let t = if l2 = 0. then 0. else Float.max 0. (Float.min 1. (((ux *. dx) +. (uy *. dy)) /. l2)) in
            let best = Float.min best (Float.hypot (ux -. (t *. dx)) (uy -. (t *. dy))) in
            let crosses = a.y > q.y <> (b.y > q.y) && q.x < (dx *. uy /. dy) +. a.x in
            go (inside <> crosses) best rest
        | [] -> if inside then -.best else best
      in
      go false infinity ps
  | Union (a, b) -> Float.min (dist a q) (dist b q)
  | Difference (a, b) -> Float.max (dist a q) (-.dist b q)
  | Intersection (a, b) -> Float.max (dist a q) (dist b q)
  | Offset (d, a) -> dist a q -. d
  | Translate (t, a) -> dist a (Geom.V2.v (q.x -. t.x) (q.y -. t.y))
  | Rotate (deg, a) ->
      let r = -.deg *. Float.pi /. 180. in
      let c = cos r and s = sin r in
      dist a (Geom.V2.v ((c *. q.x) -. (s *. q.y)) ((s *. q.x) +. (c *. q.y)))

(* Boîte du profil : (xmin, ymin, xmax, ymax). *)
let rec box p =
  let points = List.fold_left (fun (a, b, c, d) (x, y) -> Float.(min a x, min b y, max c x, max d y)) (infinity, infinity, neg_infinity, neg_infinity) in
  match Profile.view p with
  | Circle r -> (-.r, -.r, r, r)
  | Polygon ps -> points (List.map (fun (p : Geom.V2.t) -> (p.x, p.y)) ps)
  | Union (a, b) ->
      let a, b, c, d = box a and a', b', c', d' = box b in
      Float.(min a a', min b b', max c c', max d d')
  | Difference (a, _) | Intersection (a, _) -> box a
  | Offset (d, a) ->
      let x, y, x', y' = box a in
      (x -. d, y -. d, x' +. d, y' +. d)
  | Translate (t, a) ->
      let x, y, x', y' = box a in
      (x +. t.x, y +. t.y, x' +. t.x, y' +. t.y)
  | Rotate (deg, a) ->
      let x, y, x', y' = box a and r = deg *. Float.pi /. 180. in
      points (List.map (fun (x, y) -> ((cos r *. x) -. (sin r *. y), (sin r *. x) +. (cos r *. y))) [ (x, y); (x', y); (x', y'); (x, y') ])

let ring n phase r =
  List.init n (fun k ->
      let t = ((float_of_int k +. phase) *. 2. *. Float.pi) /. float_of_int n in
      Geom.V2.v (r *. cos t) (r *. sin t))

(* Sommets d'une ouverture centrée en 0 (aucun pour un disque). *)
let corners shape size =
  match shape with
  | Hex -> ring 6 0.5 (size /. sqrt 3.)
  | Square -> ring 4 0.5 (size /. sqrt 2.)
  | Round -> []

(* Points de contrôle (le centre, et huit points par côté) et distance à garder en plus de la
   marge : le disque se contrôle exactement, par son centre et son rayon. *)
let probes shape size =
  let cs = corners shape size in
  let o = Geom.V2.v 0. 0. in
  let side (a : Geom.V2.t) (b : Geom.V2.t) =
    List.init 8 (fun k ->
        let t = float_of_int k /. 8. in
        Geom.V2.v (a.x +. (t *. (b.x -. a.x))) (a.y +. (t *. (b.y -. a.y))))
  in
  match cs with
  | [] -> ([ o ], size /. 2.)
  | first :: rest -> (o :: List.concat (List.map2 side cs (rest @ [ first ])), 0.)

let centres ?(shape = Hex) ?margin ~size ~wall region =
  let margin = Option.value margin ~default:wall in
  if size <= 0. || wall <= 0. || margin < 0. then invalid_arg "Grid : dimension négative ou nulle";
  let x0, y0, x1, y1 = box region in
  if not (x1 > x0 && y1 > y0) then []
  else
    let p = size +. wall in
    let dy = match shape with Square -> p | Hex | Round -> p *. sqrt 3. /. 2. in
    let reach a b step = ceil ((b -. a) /. 2. /. step) in
    let nx = reach x0 x1 p and ny = reach y0 y1 dy in
    if ((2. *. nx) +. 1.) *. ((2. *. ny) +. 1.) > 5000. then invalid_arg "Grid : plus de 5000 emplacements, agrandir les ouvertures";
    let nx = int_of_float nx and ny = int_of_float ny and pts, extra = probes shape size in
    let cx = (x0 +. x1) /. 2. and cy = (y0 +. y1) /. 2. in
    let fits (c : Geom.V2.t) = List.for_all (fun (q : Geom.V2.t) -> dist region (Geom.V2.v (c.x +. q.x) (c.y +. q.y)) <= 1e-6 -. margin -. extra) pts in
    List.concat
      (List.init ((2 * ny) + 1) (fun j ->
           let j = j - ny in
           let shift = if shape <> Square && j land 1 = 1 then 0.5 else 0. in
           List.init ((2 * nx) + 1) (fun i ->
               Geom.V2.v (cx +. ((float_of_int (i - nx) +. shift) *. p)) (cy +. (float_of_int j *. dy)))))
    |> List.filter fits

(* Réunion équilibrée : profondeur logarithmique. *)
let rec union_all = function
  | [] -> Profile.polygon []
  | [ p ] -> p
  | ps ->
      let rec pairs = function a :: b :: l -> Profile.union a b :: pairs l | l -> l in
      union_all (pairs ps)

let holes ?(shape = Hex) ?margin ~size ~wall region =
  let cell = match shape with Round -> Profile.circle ~r:(size /. 2.) | Hex | Square -> Profile.polygon (corners shape size) in
  union_all (List.map (fun c -> Profile.translate c cell) (centres ~shape ?margin ~size ~wall region))
