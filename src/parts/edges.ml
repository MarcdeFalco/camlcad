open Geom
open Cad

(* L'outil dépasse un peu de la matière : pas de faces confondues avec la pièce. *)
let eps = 0.01

(* Section de l'outil balayée le long du contour, coupée en onglet à chaque sommet. Un point de la
   section est (distance au contour vers la face, hauteur) ; section dans le sens direct. *)
let ring name hole size section frame outline =
  if not (size > 0.) then invalid_arg (Printf.sprintf "Edges.%s : cote positive attendue" name);
  match outline with
  | [] -> Shape.empty
  | _ ->
      let base = Loft.offset_outline 0. outline in
      let shifted d = Loft.offset_outline (if hole then d else -.d) base in
      if not (Loft.offset_valid base (shifted size)) then
        invalid_arg (Printf.sprintf "Edges.%s : %g mm est trop grand pour ce contour" name size);
      let rings = Array.of_list (List.map (fun (u, z) -> Array.of_list (List.map (fun (p : V2.t) -> Frame.apply frame (V3.v p.x p.y z)) (shifted u))) section) in
      let m = Array.length rings and n = List.length base in
      let vertices = Array.concat (List.concat_map (fun r -> List.map (fun (p : V3.t) -> [| p.x; p.y; p.z |]) (Array.to_list r)) (Array.to_list rings)) in
      let quad j i =
        let j' = (j + 1) mod m and i' = (i + 1) mod n in
        let a = (j * n) + i and b = (j * n) + i' and c = (j' * n) + i' and d = (j' * n) + i in
        [| a; b; c; a; c; d |]
      in
      let mesh = { Mesh.vertices; triangles = Array.concat (List.concat (List.init m (fun j -> List.init n (quad j)))) } in
      let flipped () = Array.mapi (fun k _ -> mesh.triangles.((3 * (k / 3)) + [| 0; 2; 1 |].(k mod 3))) mesh.triangles in
      Shape.of_mesh (if Mesh.volume mesh < 0. then { mesh with triangles = flipped () } else mesh)

let corner size arc = ((-.eps, -.size) :: arc) @ [ (size, eps); (-.eps, eps) ]

let fillet ?(hole = false) ~r frame outline =
  let steps = 18 in
  let arc = List.init (steps + 1) (fun k -> let a = Float.pi *. (1. -. (float k /. float (2 * steps))) in (r +. (r *. cos a), (r *. sin a) -. r)) in
  ring "fillet" hole r (corner r arc) frame outline

let chamfer ?(hole = false) ~d frame outline = ring "chamfer" hole d (corner d [ (0., -.d); (d, 0.) ]) frame outline
