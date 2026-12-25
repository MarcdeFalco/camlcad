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

(* Valeurs entre guillemets qui suivent [key=] dans [s], dans l'ordre. *)
let attrs s key =
  let k = " " ^ key ^ "=\"" in
  let n = String.length k in
  let rec go i acc =
    if i + n > String.length s then List.rev acc
    else if String.sub s i n = k then
      let j = String.index_from s (i + n) '"' in
      go j (String.sub s (i + n) (j - i - n) :: acc)
    else go (i + 1) acc
  in
  go 0 []

let deux_pieces =
  Cad_export.Threemf.
    [ obj ~color:(200, 30, 30) "socle" tetra;
      obj ~transform:(Geom.Frame.at 0. 0. 3.) "couvercle & bord" tetra ]

let%expect_test "3MF d'un mécanisme en place : un objet, les hauteurs relatives restent" =
  (* Un objet par pièce : PrusaSlicer repose chacune sur le plateau, l'assemblage est perdu. *)
  let s = Cad_export.Threemf.to_string ~assembly:"boite" deux_pieces in
  let show k = Printf.printf "%s : %s\n" k (String.concat " " (attrs s k)) in
  List.iter show [ "objectid"; "z"; "v1"; "p1"; "firstid"; "lastid"; "value" ];
  [%expect {|
    objectid : 2
    z : 0 0 0 1 3 3 3 4
    v1 : 0 0 0 1 4 4 4 5
    p1 : 0 0 0 0
    firstid : 0 4
    lastid : 3 7
    value : boite 1 socle ModelPart 1 couvercle &amp; bord ModelPart 2 |}]

let%expect_test "3MF à plat : chaque pièce à z = 0, sans chevauchement, à la ligne au bord" =
  let open Cad_export.Threemf in
  let vide = obj "vide" { Mesh.vertices = [||]; triangles = [||] } in
  List.iter
    (fun o ->
      let p = Geom.Frame.origin o.transform in
      Printf.printf "%s (%g, %g, %g)\n" o.name p.x p.y p.z)
    (flat ~gap:5. ~width:8. (deux_pieces @ (vide :: deux_pieces)));
  [%expect {|
    socle (0, 0, 0)
    couvercle & bord (6, 0, 0)
    socle (0, 6, 0)
    couvercle & bord (6, 6, 0) |}]

let%expect_test "3MF : une cote au-delà de 100 mm garde son micron" =
  let m = { tetra with Mesh.vertices = Array.map (fun x -> x *. 1234.5678) tetra.Mesh.vertices } in
  print_endline (List.nth (attrs (Cad_export.Threemf.to_string [ Cad_export.Threemf.obj "t" m ]) "x") 1);
  [%expect {| 1234.5678 |}]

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

let%expect_test "3MF en place : retourné, posé à z = 0, exemplaires en grille" =
  let open Cad_export.Threemf in
  let show ?down ?copies l =
    let s = items_to_string (arrange ?down ?copies In_place ~title:"boite" [ l ]) in
    List.iter (fun k -> Printf.printf "%s : %s\n" k (String.concat " | " (attrs s k))) [ "objectid"; "transform"; "instances_count" ]
  in
  let seul = [ List.hd deux_pieces ] in
  show seul;
  show ~down:Geom.V3.ez ~copies:3 seul;
  show ~down:(Geom.V3.neg Geom.V3.ez) ~copies:2 deux_pieces;
  Printf.printf "%d" (List.length (arrange ~copies:2 In_place ~title:"vide" []));
  [%expect {|
    objectid : 2
    transform : 1 0 0 0 1 0 0 0 1 0 0 0
    instances_count : 1
    objectid : 2 | 2 | 2
    transform : 1 0 0 0 -1 0 0 0 -1 0 1 1 | 1 0 0 0 -1 0 0 0 -1 6 1 1 | 1 0 0 0 -1 0 0 0 -1 0 7 1
    instances_count : 3
    objectid : 2 | 2
    transform : 1 0 0 0 1 0 0 0 1 0 0 0 | 1 0 0 0 1 0 0 0 1 6 0 0
    instances_count : 2
    0
    |}]
