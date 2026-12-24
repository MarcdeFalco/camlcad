open Geom

let eps = 1e-5

(* Bouts de l'arête des plans [fa] et [fb] (repères de {!Face.on}) selon la direction [z] : sommets
   d'une des deux faces qui sont aussi sur l'autre. *)
let ends s a b fa fb z =
  let height f p = V3.dot (V3.sub p (Frame.origin f)) (Frame.z_axis f) in
  let on f p = Float.abs (height f p) < eps in
  let carries f (p : Face.plane) = V3.dist p.normal (Frame.z_axis f) < eps && on f p.point in
  let points =
    List.concat
      (List.map2
         (fun p corners -> if carries fa p || carries fb p then List.filter (fun v -> on fa v && on fb v) (List.map snd corners) else [])
         (Face.planes s) (Face.named_corners s))
  in
  let along = List.sort (fun p q -> compare (V3.dot p z) (V3.dot q z)) points in
  match (along, List.rev along) with
  | p :: _, q :: _ when V3.dist p q > eps -> (p, q)
  | _ -> invalid_arg (Printf.sprintf "Edge : pas d'arête connue entre les faces « %s » et « %s »" a b)

let find concave s a b =
  let fa = Face.on s a and fb = Face.on s b in
  let na = Frame.z_axis fa and nb = Frame.z_axis fb in
  let c = V3.dot na nb in
  if Float.abs c > 1. -. 1e-9 then invalid_arg (Printf.sprintf "Edge : les faces « %s » et « %s » sont parallèles" a b);
  (* Dans la face a, à l'opposé de la normale de b : vers la matière d'une arête vive. *)
  let into n m = V3.normalize (V3.scale (if concave then 1. else -1.) (V3.sub m (V3.scale c n))) in
  let x = into na nb in
  let z = V3.normalize (V3.cross x (into nb na)) in
  let p, q = ends s a b fa fb z in
  (Frame.make ~origin:p ~x ~z, V3.dist p q)

let is_empty s = match Shape.view s with Empty -> true | _ -> false
let source s = Option.value ~default:s (Shape.original s) (* étape désactivée *)
let between ?(concave = false) s a b = let s = source s in if is_empty s then Frame.world else fst (find concave s a b)
let length s a b = let s = source s in if is_empty s then 1. else snd (find false s a b)
