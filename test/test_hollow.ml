open Cad
open Geom

let show m = Printf.printf "fermé %b, volume %.2f" (Mesh.is_closed m) (Mesh.volume m)
let disc r = Option.get (Loft.outline ~segments:90 (Profile.circle ~r))
let at z = Frame.at 0. 0. z

let%expect_test "Loft_smooth : prisme, deux sections, cylindre par trois, sens indifférent" =
  let sq = [ V2.v (-5.) (-5.); V2.v 5. (-5.); V2.v 5. 5.; V2.v (-5.) 5. ] in
  let p s = show (Loft_smooth.mesh s); print_newline () in
  p [ (at 0., sq); (at 10., sq) ];
  p [ (at 0., sq); (at 4., List.rev sq); (at 10., sq) ];
  p [ (at 10., sq); (at 4., sq); (at 0., sq) ];
  (* Plan retourné (normale vers le bas) : même solide. *)
  p [ (at 0., sq); (Frame.make ~origin:(V3.v 0. 0. 10.) ~x:V3.ex ~z:(V3.neg V3.ez), sq) ];
  p [ (at 0., sq) ];
  [%expect {|
    fermé true, volume 1000.00
    fermé true, volume 1000.00
    fermé true, volume 1000.00
    fermé true, volume 1000.00
    fermé true, volume 0.00
    |}]

(* Cruche du ch. 9 : le ventre dépasse les profils, aucun pli, et le bas ne passe pas sous z = 0. *)
let%expect_test "Loft_smooth et Hollow : la cruche" =
  let secs = List.map (fun (z, r) -> (at z, disc r)) [ (0., 10.); (2., 15.); (24., 13.5); (31., 11.5); (39., 15.); (45., 15.5) ] in
  let m = Loft_smooth.mesh secs in
  show m;
  let b = Mesh.bbox m in
  Printf.printf ", %d triangles, z %.2f à %.2f, x max %.2f\n" (Mesh.n_triangles m) b.min.z b.max.z b.max.x;
  let c = Hollow.cavity ~t:1. ~openings:[ at 45. ] m in
  show c;
  let b = Mesh.bbox c in
  Printf.printf ", retournés %d, z %.2f à %.2f\n" (Hollow.folded m c) b.min.z b.max.z;
  (* Distance des sommets du vide (hors du bord ouvert) à la surface : l'épaisseur. *)
  let lo = ref infinity and hi = ref 0. in
  for i = 0 to (Mesh.n_vertices c / 7) - 1 do
    let v = Mesh.vertex c (7 * i) in
    if v.z < 43. then begin let d = Mesh.distance m v in lo := Float.min !lo d; hi := Float.max !hi d end
  done;
  Printf.printf "paroi de %.2f à %.2f\n" !lo !hi;
  [%expect {|
    fermé true, volume 31916.21, 8996 triangles, z 0.00 à 45.00, x max 17.79
    fermé true, volume 27134.30, retournés 0, z 1.00 à 45.05
    paroi de 1.00 à 1.00
    |}]

let%expect_test "Hollow.cavity : boîte ouverte dessus (exact), fermée, congé trop petit" =
  let box = Loft.mesh [ (at 0., [ V2.v 0. 0.; V2.v 30. 0.; V2.v 30. 20.; V2.v 0. 20. ]); (at 15., [ V2.v 0. 0.; V2.v 30. 0.; V2.v 30. 20.; V2.v 0. 20. ]) ] in
  (* 26 × 16 × (13 + 0,05) = 5428,8 *)
  show (Hollow.cavity ~t:2. ~openings:[ at 15. ] box); print_newline ();
  show (Hollow.cavity ~t:2. ~openings:[] box); print_newline ();
  Printf.printf "trop épais : %d triangles retournés\n" (Hollow.folded box (Hollow.cavity ~t:12. ~openings:[] box));
  [%expect {|
    fermé true, volume 5428.81
    fermé true, volume 4576.01
    trop épais : 8 triangles retournés
    |}]

let%expect_test "Face.planes d'une cavité : fond et ouverture" =
  let s = Shape.cavity ~t:2. ~openings:[ at 10. ] (Shape.cube (V3.v 20. 20. 10.)) in
  List.iter (fun (p : Face.plane) -> Printf.printf "(%g %g %g) à %.2f\n" (p.normal.x +. 0.) (p.normal.y +. 0.) (p.normal.z +. 0.) (V3.dot p.normal p.point)) (Face.planes s);
  [%expect {|
    (0 0 -1) à -2.00
    (0 0 1) à 10.05
    (0 -1 0) à -2.00
    (0 1 0) à 18.00
    (-1 0 0) à -2.00
    (1 0 0) à 18.00
    |}]
