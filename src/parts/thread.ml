open Cad

let table =
  [ (2., 0.4); (2.5, 0.45); (3., 0.5); (4., 0.7); (5., 0.8); (6., 1.); (8., 1.25); (10., 1.5);
    (12., 1.75); (14., 2.); (16., 2.); (20., 2.5); (24., 3.) ]

let pitch d =
  match List.find_opt (fun (k, _) -> Float.abs (k -. d) < 1e-9) table with
  | Some (_, p) -> p
  | None -> invalid_arg (Printf.sprintf "Thread.pitch : pas de pas ISO pour M%g" d)

(* Profil ISO de base sur un pas, creux centré en 0 : (hauteur / pas, crête ?). Fond de filet
   de p/4, crête de p/8, flancs à 60° sur une profondeur de 5/8 de H = p √3 / 2. *)
let profile = [| (-0.125, false); (0.125, false); (0.4375, true); (0.5625, true) |]
let depth pitch = 0.625 *. sqrt 3. /. 2. *. pitch

let check ~d ~pitch ~h =
  if d <= 0. || pitch <= 0. || h <= 0. then invalid_arg "Thread : dimension négative ou nulle";
  if depth pitch >= d /. 2. then invalid_arg "Thread : pas trop grand pour ce diamètre"

let surface ?(segments = 48) ~d ~pitch ~h () =
  check ~d ~pitch ~h;
  if segments < 3 then invalid_arg "Thread : au moins 3 segments";
  let n = segments and k = Array.length profile in
  let r_out = d /. 2. in
  let r_in = r_out -. depth pitch in
  (* Rangées : les points du profil, pas après pas, de sous 0 à au-dessus de h. La colonne n est
     la colonne 0 un pas plus haut : la rangée j y devient j + k. *)
  let rows = k * (int_of_float (Float.ceil (h /. pitch)) + 3) in
  let vertex i j =
    let zk, crest = profile.(j mod k) in
    let r = if crest then r_out else r_in and t = 2. *. Float.pi *. float_of_int i /. float_of_int n in
    let z = pitch *. (float_of_int ((j / k) - 2) +. zk +. (float_of_int i /. float_of_int n)) in
    (r *. cos t, r *. sin t, z)
  in
  (* Colonne 0 : k rangées de plus (le raccord) ; les autres : rows. *)
  let index i j = if i = n then j + k else if i = 0 then j else rows + k + ((i - 1) * rows) + j in
  let count = rows + k + ((n - 1) * rows) in
  let vertices = Array.make (3 * (count + 2)) 0. in
  let set v (x, y, z) =
    vertices.(3 * v) <- x;
    vertices.((3 * v) + 1) <- y;
    vertices.((3 * v) + 2) <- z
  in
  for j = 0 to rows + k - 1 do set (index 0 j) (vertex 0 j) done;
  for i = 1 to n - 1 do for j = 0 to rows - 1 do set (index i j) (vertex i j) done done;
  (* Bouts : éventails vers un point de l'axe. *)
  let bottom = count and top = count + 1 in
  let _, _, zb = vertex 0 0 and _, _, zt = vertex 0 (rows - 1) in
  set bottom (0., 0., zb +. (pitch /. 2.));
  set top (0., 0., zt +. (pitch /. 2.));
  let tris = ref [] in
  let tri a b c = tris := c :: b :: a :: !tris in
  for i = 0 to n - 1 do
    for j = 0 to rows - 2 do
      let a = index i j and b = index (i + 1) j and c = index (i + 1) (j + 1) and e = index i (j + 1) in
      tri a b c; tri a c e
    done;
    tri (index (i + 1) 0) (index i 0) bottom;
    tri (index i (rows - 1)) (index (i + 1) (rows - 1)) top
  done;
  for j = 0 to k - 1 do
    tri (index 0 j) (index 0 (j + 1)) bottom;
    tri (index 0 (rows + j)) (index 0 (rows + j - 1)) top
  done;
  { Mesh.vertices; triangles = Array.of_list (List.rev !tris) }

let rod ?segments ~d ~pitch ~h () =
  Shape.(of_mesh (surface ?segments ~d ~pitch ~h ()) * cylinder ~r:d ~h ())

let tap ?(clearance = 0.15) ?segments ~d ~pitch ~h () =
  let h' = h +. 0.02 in
  Shape.(rod ?segments ~d:(d +. (2. *. clearance)) ~pitch ~h:h' () |> translate (Geom.V3.v 0. 0. (-0.01)))
