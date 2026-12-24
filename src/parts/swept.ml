open Geom
open Cad

let fail s = invalid_arg ("Swept : " ^ s)

(* Peau tendue sur des anneaux de même taille, sommet à sommet, fermée par triangulation du
   premier et du dernier contour ([first], [last] : les mêmes anneaux, à plat), ou par une pointe. *)
let stretch ?tip ~first ~last rings =
  let rings = Array.of_list rings in
  let k = Array.length rings and n = Array.length first in
  let points = Array.concat (Array.to_list rings @ match tip with Some p -> [ [| p |] ] | None -> []) in
  let vertices = Array.make (3 * Array.length points) 0. in
  Array.iteri (fun i (p : V3.t) -> vertices.(3 * i) <- p.x; vertices.((3 * i) + 1) <- p.y; vertices.((3 * i) + 2) <- p.z) points;
  let tris = ref [] in
  let add a b c = tris := (a, b, c) :: !tris in
  for i = 0 to k - 2 do
    for j = 0 to n - 1 do
      let a = (i * n) + j and b = (i * n) + ((j + 1) mod n) in
      (* Diagonales alternées : sur un flanc gauche, leurs écarts se compensent. *)
      if (i + j) mod 2 = 0 then (add a b (b + n); add a (b + n) (a + n)) else (add a b (a + n); add b (b + n) (a + n))
    done
  done;
  let top = (k - 1) * n in
  List.iter (fun (a, b, c) -> add a c b) (Loft.triangulate first);
  (match tip with
   | Some _ -> for j = 0 to n - 1 do add (top + j) (top + ((j + 1) mod n)) (k * n) done
   | None -> List.iter (fun (a, b, c) -> add (top + a) (top + b) (top + c)) (Loft.triangulate last));
  let flat flip = Array.of_list (List.concat_map (fun (a, b, c) -> if flip then [ a; c; b ] else [ a; b; c ]) !tris) in
  let m = { Mesh.vertices; triangles = flat false } in
  Shape.of_mesh (if Mesh.volume m < 0. then { m with triangles = flat true } else m)

let skin = stretch ?tip:None

let outline p =
  match Loft.outline ~segments:64 p with
  | Some ps ->
      let a = Array.of_list ps in
      if Loft.area a < 0. then Array.of_list (List.rev ps) else a
  | None -> fail "un seul contour simple est attendu"

let lerp a b t = V3.add a (V3.scale t (V3.sub b a))

(* Chemin sans doublons, coupé à [length], côtés redécoupés en pas d'au plus [step]. *)
let rec cut length = function
  | a :: b :: rest ->
      let l = V3.dist a b in
      if l < 1e-9 then cut length (a :: rest)
      else if l >= length -. 1e-9 then [ a; lerp a b (Float.min 1. (length /. l)) ]
      else a :: cut (length -. l) (b :: rest)
  | l -> l

let rec split step = function
  | a :: (b :: _ as rest) ->
      let n = max 1 (int_of_float (Float.ceil ((V3.dist a b /. step) -. 1e-9))) in
      List.init n (fun i -> lerp a b (float i /. float n)) @ split step rest
  | l -> l

(* Contour aux côtés redécoupés : un flanc vrillé n'est pas plan. *)
let refine step ps =
  let n = Array.length ps in
  Array.concat
    (List.init n (fun i ->
         let a = ps.(i) and d = V2.sub ps.((i + 1) mod n) ps.(i) in
         let m = max 1 (int_of_float (Float.ceil (V2.norm d /. step))) in
         Array.init m (fun k -> V2.add a (V2.scale (float k /. float m) d))))

let rec len = function a :: (b :: _ as r) -> V3.dist a b +. len r | _ -> 0.

let sweep ?(twist = 0.) ?(scale_end = 1.) ?(length = infinity) profile path =
  if not (scale_end > 0.) then fail "échelle d'arrivée négative ou nulle";
  if not (length > 0.) then fail "longueur négative ou nulle";
  let ps = outline profile in
  let path = cut length path in
  let total = len path in
  if total < 1e-9 then Shape.empty
  else begin
    let path = if twist = 0. then path else split (total *. 5. /. Float.abs twist) path in
    let lo, hi =
      Array.fold_left
        (fun ((a : V2.t), (b : V2.t)) (p : V2.t) -> (V2.v (Float.min a.x p.x) (Float.min a.y p.y), V2.v (Float.max b.x p.x) (Float.max b.y p.y)))
        (ps.(0), ps.(0)) ps
    in
    let c = V2.scale 0.5 (V2.add lo hi) in
    let ps = Array.map (fun p -> V2.sub p c) ps in
    let ps = if twist = 0. then ps else refine (V2.dist lo hi /. 10.) ps in
    (* Un carré unité donne, à chaque section, le repère et l'étirement du coude. *)
    let unit = [ V2.v (-1.) (-1.); V2.v 1. (-1.); V2.v 1. 1.; V2.v (-1.) 1. ] in
    let at t = Array.map (fun p -> V2.rotate ~deg:(twist *. t) (V2.scale (1. +. (t *. (scale_end -. 1.))) p)) ps in
    let run = ref 0. and prev = ref (List.hd path) in
    let rings =
      List.map2
        (fun q (frame, square) ->
          run := !run +. V3.dist !prev q;
          prev := q;
          match square with
          | [ a; b; c; _ ] ->
              let ex = V2.scale 0.5 (V2.sub b a) and ey = V2.scale 0.5 (V2.sub c b) in
              Array.map (fun (p : V2.t) -> Frame.apply frame (V3.of_v2 (V2.add (V2.scale p.x ex) (V2.scale p.y ey)))) (at (!run /. total))
          | _ -> assert false)
        path (Loft.sweep_sections unit path)
    in
    skin ~first:(at 0.) ~last:(at 1.) rings
  end

type wire = Round | Square

let spring ?(wire = Round) ?(left = false) ?r_end ~r ~d ~pitch ~h () =
  let r1 = Option.value r_end ~default:r in
  if not (r > 0. && r1 > 0. && d > 0. && pitch > 0. && h > 0.) then fail "cote de ressort négative ou nulle";
  if pitch <= d then fail "le pas doit dépasser le diamètre du fil";
  if Float.min r r1 <= d /. 2. then fail "rayon trop petit pour ce fil";
  let rad = Float.pi /. 180. in
  let turns = h /. pitch and side = if left then -1. else 1. in
  let n = max 8 (int_of_float (Float.ceil (turns *. 72.))) in
  let section =
    match wire with
    | Round ->
        (* 24 côtés, même aire que le disque. *)
        let k = d /. 2. *. Float.sqrt (2. *. Float.pi /. (24. *. Float.sin (15. *. rad))) in
        Array.init 24 (fun i -> let a = float i *. 15. *. rad in V2.v (k *. Float.cos a) (k *. Float.sin a))
    | Square -> let k = d /. 2. in [| V2.v (-.k) (-.k); V2.v k (-.k); V2.v k k; V2.v (-.k) k |]
  in
  let ring i =
    let t = float i /. float n in
    let a = side *. 2. *. Float.pi *. turns *. t and rt = r +. (t *. (r1 -. r)) in
    let u = V3.v (Float.cos a) (Float.sin a) 0. and v = V3.v (-.side *. Float.sin a) (side *. Float.cos a) 0. in
    (* Tangente : montée, rotation et, pour un ressort conique, rapprochement de l'axe. *)
    let tan = V3.normalize (V3.add (V3.scale (2. *. Float.pi *. turns *. rt) v) (V3.add (V3.scale (r1 -. r) u) (V3.v 0. 0. h))) in
    let x = V3.normalize (V3.sub u (V3.scale (V3.dot u tan) tan)) in
    let y = V3.cross tan x in
    let c = V3.add (V3.scale rt u) (V3.v 0. 0. (h *. t)) in
    Array.map (fun (p : V2.t) -> V3.add c (V3.add (V3.scale p.x x) (V3.scale p.y y))) section
  in
  skin ~first:section ~last:section (List.init (n + 1) ring)

let point ~h plane profile =
  if h = 0. then fail "pointe de hauteur nulle";
  let ps = outline profile in
  let n = Array.length ps in
  let acc = ref V2.zero in
  Array.iteri (fun i p -> let q = ps.((i + 1) mod n) in acc := V2.add !acc (V2.scale (V2.cross p q) (V2.add p q))) ps;
  let g = V2.scale (1. /. (6. *. Loft.area ps)) !acc in
  let w z p = Frame.apply plane (V3.of_v2 ~z p) in
  stretch ~tip:(w h g) ~first:ps ~last:ps [ Array.map (w 0.) ps ]
