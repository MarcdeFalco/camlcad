open Cad_parts

let%expect_test "Thread : pas ISO, profondeur, exceptions" =
  Printf.printf "%g %g %g\n" (Thread.pitch 3.) (Thread.pitch 6.) (Thread.pitch 10.);
  let refus f = match f () with _ -> print_endline "accepté" | exception Invalid_argument m -> print_endline m in
  refus (fun () -> Thread.pitch 7.);
  refus (fun () -> Thread.rod ~d:6. ~pitch:6. ~h:10. ());
  Printf.printf "%.4f\n" (Thread.depth 1.);
  [%expect {|
    0.5 1 1.5
    Thread.pitch : pas de pas ISO pour M7
    Thread : pas trop grand pour ce diamètre
    0.5413
    |}]

let%expect_test "Thread : surface fermée, rayons, section moyenne" =
  let m = Thread.surface ~segments:360 ~d:50. ~pitch:4. ~h:60. () in
  Printf.printf "fermée %b, Euler %d\n" (Cad.Mesh.is_closed m) (Cad.Mesh.euler_characteristic m);
  let r = List.init (Cad.Mesh.n_vertices m - 2) (fun i -> let p = Cad.Mesh.vertex m i in Float.hypot p.x p.y) in
  Printf.printf "rayons %.3f à %.3f\n" (List.fold_left Float.min infinity r) (List.fold_left Float.max 0. r);
  let b = Cad.Mesh.bbox m in
  Printf.printf "dépasse [0, 60] : %b\n" (b.min.z < 0. && b.max.z > 60.);
  (* Section moyenne sur un pas : π (r_in² / 4 + r_out² / 8 + 5/8 moyenne de r² sur le flanc) ;
     un pas de plus en hauteur ajoute exactement cette section fois le pas. *)
  let v h = Cad.Mesh.volume (Thread.surface ~segments:360 ~d:50. ~pitch:4. ~h ()) in
  let ro = 25. and ri = 25. -. Thread.depth 4. in
  let flanc = ((ro *. ro) +. (ro *. ri) +. (ri *. ri)) /. 3. in
  let section = Float.pi *. ((ri *. ri /. 4.) +. (ro *. ro /. 8.) +. (0.625 *. flanc)) in
  Printf.printf "écart relatif < 1e-3 : %b\n" (Float.abs (((v 24. -. v 20.) /. (4. *. section)) -. 1.) < 1e-3);
  [%expect {|
    fermée true, Euler 2
    rayons 22.835 à 25.000
    dépasse [0, 60] : true
    écart relatif < 1e-3 : true
    |}]
