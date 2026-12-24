open Cad

(* Tétraèdre unité : (0,0,0) (1,0,0) (0,1,0) (0,0,1). *)
let tetra =
  { Mesh.vertices = [| 0.; 0.; 0.; 1.; 0.; 0.; 0.; 1.; 0.; 0.; 0.; 1. |];
    triangles = [| 0; 2; 1; 0; 1; 3; 0; 3; 2; 1; 2; 3 |] }

let%expect_test "distance point-surface" =
  let d x y z = Printf.printf "%.6f " (Mesh.distance tetra (Geom.V3.v x y z)) in
  d 0.2 0.2 0.;   (* sur une face *)
  d 0.2 0.2 (-1.); (* sous la face z = 0 *)
  d (-1.) (-1.) (-1.); (* sommet le plus proche : origine *)
  d 1. 1. 1.;     (* face oblique x+y+z=1 : (3-1)/sqrt 3 *)
  d 0.5 (-1.) 0.; (* arête (0,0,0)-(1,0,0) *)
  Printf.printf "%b\n" (Mesh.distance Mesh.empty Geom.V3.zero = infinity);
  [%expect {| 0.000000 1.000000 1.732051 1.154701 1.000000 true |}]

(* Boîte [x, x+a]³ ; [flip] : surface retournée (cavité). *)
let box ?(flip = false) x a =
  let v = Array.concat (List.init 8 (fun i -> Array.init 3 (fun c -> x +. if i land (1 lsl c) <> 0 then a else 0.))) in
  let quads = [ (0, 2, 3, 1); (4, 5, 7, 6); (0, 1, 5, 4); (2, 6, 7, 3); (0, 4, 6, 2); (1, 3, 7, 5) ] in
  let t = List.concat_map (fun (a, b, c, d) -> [ (a, b, c); (a, c, d) ]) quads in
  { Mesh.vertices = v;
    triangles = Array.concat (List.map (fun (a, b, c) -> if flip then [| a; c; b |] else [| a; b; c |]) t) }

let merge ms =
  List.fold_left
    (fun (m : Mesh.t) (n : Mesh.t) ->
      let k = Mesh.n_vertices m in
      { Mesh.vertices = Array.append m.vertices n.vertices;
        triangles = Array.append m.triangles (Array.map (( + ) k) n.triangles) })
    Mesh.empty ms

let%expect_test "corps séparés : une cavité reste avec le corps qui l'entoure" =
  let show ms =
    List.iter
      (fun m -> Printf.printf "%g (%d triangles, fermé %b) ; " (Mesh.volume m) (Mesh.n_triangles m) (Mesh.is_closed m))
      (Mesh.split (merge ms));
    print_newline ()
  in
  show [];
  show [ box 0. 1. ];
  show [ box 20. 2.; box 0. 10. ];
  (* Grande boîte creuse ; dans son vide, une boîte elle-même creuse ; une boîte à côté. *)
  show [ box 50. 3.; box ~flip:true 4. 1.; box 0. 10.; box ~flip:true 1. 8.; box 3. 3. ];
  [%expect {|
    1 (12 triangles, fermé true) ;
    1000 (12 triangles, fermé true) ; 8 (12 triangles, fermé true) ;
    488 (24 triangles, fermé true) ; 27 (12 triangles, fermé true) ; 26 (24 triangles, fermé true) ;
    |}]
