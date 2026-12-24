open Cad

let tetra =
  {
    Mesh.vertices = [| 0.; 0.; 0.; 1.; 0.; 0.; 0.; 1.; 0.; 0.; 0.; 1. |];
    triangles = [| 0; 2; 1; 0; 1; 3; 0; 3; 2; 1; 2; 3 |];
  }

let%expect_test "Mesh sur un tétraèdre" =
  Printf.printf "%g %b %d\n" (Mesh.volume tetra) (Mesh.is_closed tetra)
    (Mesh.euler_characteristic tetra);
  [%expect {| 0.166667 true 2 |}]

let%expect_test "STL binaire : taille et aller-retour" =
  let s = Cad_export.Stl.to_string tetra in
  let back = Cad_export.Stl.of_string s in
  Printf.printf "%d %d %d\n" (String.length s) (Mesh.n_triangles back) (Mesh.n_vertices back);
  [%expect {| 284 4 4 |}]

let%expect_test "CRC-32 de référence" =
  Printf.printf "%lx\n" (Cad_export.Threemf.crc32 "123456789");
  [%expect {| cbf43926 |}]

let%expect_test "3MF : archive lisible" =
  let s = Cad_export.Threemf.(to_string [ obj ~color:(200, 30, 30) "tetra" tetra ]) in
  (* ZIP en mode stocké : signature locale en tête, noms et XML lisibles en clair. *)
  let has sub =
    let n = String.length sub in
    let rec go i = i + n <= String.length s && (String.sub s i n = sub || go (i + 1)) in
    go 0
  in
  Printf.printf "%S %b %b %b\n" (String.sub s 0 4) (has "3D/3dmodel.model")
    (has "unit=\"millimeter\"") (has "name=\"tetra\"");
  [%expect {| "PK\003\004" true true true |}]

let%expect_test "triangle réduit à une arête : hors du STL, et sans effet sur la distance" =
  (* Tétraèdre dont l'arête 0-1 porte un sommet 4, confondu avec 1 à 1e-12 près. *)
  let m =
    { Cad.Mesh.vertices = [| 0.; 0.; 0.; 10.; 0.; 0.; 0.; 10.; 0.; 0.; 0.; 10.; 10. -. 1e-12; 0.; 0. |];
      triangles = [| 0; 2; 4; 4; 2; 1; 0; 1; 3; 1; 2; 3; 0; 3; 2; 0; 4; 1 |] }
  in
  let back = Cad_export.Stl.(of_string (to_string m)) in
  Printf.printf "%b %d -> %b %d ; distance %.3f" (Cad.Mesh.is_closed m) (Cad.Mesh.n_triangles m) (Cad.Mesh.is_closed back)
    (Cad.Mesh.n_triangles back) (Cad.Mesh.distance m (Geom.V3.v 3. 3. (-2.)));
  [%expect {| true 6 -> true 4 ; distance 2.000 |}]

let%expect_test "3MF : un objet par corps séparé" =
  let two =
    { Mesh.vertices = Array.append tetra.vertices (Array.map (( +. ) 5.) tetra.vertices);
      triangles = Array.append tetra.triangles (Array.map (( + ) 4) tetra.triangles) }
  in
  let names m = String.concat ", " (List.map (fun (o : Cad_export.Threemf.obj) -> o.name) (Cad_export.Threemf.bodies "piece" m)) in
  Printf.printf "%s | %s | %s" (names tetra) (names two) (names Mesh.empty);
  [%expect {| piece | piece-1, piece-2 | piece |}]
