type raw
type section

(* Le solide vide est représenté côté OCaml (comme Kernel_manifold_js) : le
   module se charge sans appel à Manifold, même s'il est absent. *)
type solid = Empty | M of raw

external available : unit -> bool = "cc_available"
external cs_of_contours : float array array -> section = "cc_cs_of_contours"
external section_union : section -> section -> section = "cc_cs_union"
external section_difference : section -> section -> section = "cc_cs_difference"
external section_intersection : section -> section -> section = "cc_cs_intersection"
external cs_offset : section -> float -> section = "cc_cs_offset"
external section_area : section -> float = "cc_cs_area"
external cube_ : float -> float -> float -> raw = "cc_cube"
external cylinder_ : float -> float -> int -> raw = "cc_cylinder"
external sphere_ : float -> int -> raw = "cc_sphere"
external extrude_ : section -> float -> int -> float -> float -> raw = "cc_extrude"
external revolve_ : section -> int -> float -> raw = "cc_revolve"
external union_ : raw -> raw -> raw = "cc_union"
external difference_ : raw -> raw -> raw = "cc_difference"
external intersection_ : raw -> raw -> raw = "cc_intersection"
external transform_ : raw -> float array -> raw = "cc_transform"
external mirror_ : raw -> float -> float -> float -> raw = "cc_mirror"
external scale_ : raw -> float -> float -> float -> raw = "cc_scale"
external of_mesh_ : float array -> int array -> raw = "cc_of_mesh"
external is_empty_ : raw -> bool = "cc_is_empty"
external volume_ : raw -> float = "cc_volume"
external min_gap_ : raw -> raw -> float -> float = "cc_min_gap"
external genus_ : raw -> int = "cc_genus"
external bbox_ : raw -> float array = "cc_bbox"
external mesh_ : raw -> float array * int array = "cc_mesh"

let name = "manifold-native"

let section_of_contours cs =
  cs_of_contours
    (Array.of_list
       (List.map (fun ps -> Array.of_list (List.concat_map (fun (p : Geom.V2.t) -> [ p.x; p.y ]) ps)) cs))

let section_offset ~delta s = cs_offset s delta
let empty = Empty

(* Manifold rend un solide « en erreur » pour une construction impossible (section vide, hauteur
   nulle) ; l'erreur emporterait toute la pièce au premier booléen : c'est un solide vide. *)
let m x = if is_empty_ x then Empty else M x
let cube ~(size : Geom.V3.t) = m (cube_ size.x size.y size.z)
let cylinder ~r ~h ~segments = m (cylinder_ h r segments)
let sphere ~r ~segments = m (sphere_ r segments)

(* Mêmes choix que Kernel_manifold_js, pour des résultats identiques. *)
let extrude s ~h ~twist ~scale_top =
  let divisions = if twist = 0. then 0 else int_of_float (Float.ceil (Float.abs twist /. 5.)) in
  m (extrude_ s h divisions twist scale_top)

let revolve s ~deg ~segments =
  (* Manifold répartit ce nombre de segments sur [deg] ; à moins de 3 il choisit lui-même. *)
  let segments = max 3 segments in
  m (revolve_ s segments deg)

let union a b = match (a, b) with Empty, s | s, Empty -> s | M x, M y -> M (union_ x y)
let difference a b = match (a, b) with Empty, _ -> Empty | s, Empty -> s | M x, M y -> M (difference_ x y)

let intersection a b =
  match (a, b) with Empty, _ | _, Empty -> Empty | M x, M y -> M (intersection_ x y)

let transform f = function Empty -> Empty | M x -> M (transform_ x (Geom.Frame.to_matrix f))

let mirror ~(normal : Geom.V3.t) = function
  | Empty -> Empty
  | M x -> M (mirror_ x normal.x normal.y normal.z)

let scale (f : Geom.V3.t) = function Empty -> Empty | M x -> m (scale_ x f.x f.y f.z)
let of_mesh (m : Cad.Mesh.t) =
  if Array.length m.triangles = 0 then Empty
  else let x = of_mesh_ m.vertices m.triangles in if is_empty_ x then Empty else M x

let is_empty = function Empty -> true | M x -> is_empty_ x
let volume = function Empty -> 0. | M x -> volume_ x
let min_gap ~search a b =
  match (a, b) with
  | M x, M y when not (is_empty_ x || is_empty_ y) -> Float.min search (min_gap_ x y search)
  | _ -> search

let genus = function Empty -> 0 | M x -> genus_ x

let bbox = function
  | Empty -> Geom.Bbox.empty
  | M x when is_empty_ x -> Geom.Bbox.empty
  | M x ->
      let b = bbox_ x in
      { Geom.Bbox.min = Geom.V3.v b.(0) b.(1) b.(2); max = Geom.V3.v b.(3) b.(4) b.(5) }

let to_mesh = function
  | Empty -> Cad.Mesh.empty
  | M x ->
      let vertices, triangles = mesh_ x in
      { Cad.Mesh.vertices; triangles }

(* Blocs « custom » : le ramasse-miettes d'OCaml les libère. *)
let free (_ : solid) = ()
let free_section (_ : section) = ()
