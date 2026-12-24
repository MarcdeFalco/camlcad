open Cad
open Geom

let square c = [ V2.v (-.c) (-.c); V2.v c (-.c); V2.v c c; V2.v (-.c) c ]
let show m = Printf.printf "fermé %b, %d triangles, volume %.2f\n" (Mesh.is_closed m) (Mesh.n_triangles m) (Mesh.volume m)

let%expect_test "Loft.mesh : prisme, tronc de pyramide, carré vers cercle, sens inverse" =
  show (Loft.mesh [ (Frame.world, square 5.); (Frame.at 0. 0. 10., square 5.) ]);
  show (Loft.mesh [ (Frame.world, square 10.); (Frame.at 0. 0. 10., square 5.) ]);
  let disc = Option.get (Loft.outline ~segments:32 (Profile.circle ~r:4.)) in
  show (Loft.mesh [ (Frame.world, square 5.); (Frame.at 0. 0. 8., disc) ]);
  (* Contours en sens indirect, plans dans l'ordre inverse de leur normale : toujours orienté. *)
  show (Loft.mesh [ (Frame.at 0. 0. 10., List.rev (square 5.)); (Frame.world, square 5.) ]);
  show (Loft.mesh [ (Frame.world, square 5.) ]);
  print_endline (match Loft.outline ~segments:8 Profile.(difference (circle ~r:3.) (circle ~r:1.)) with None -> "booléen : None" | Some _ -> "?");
  [%expect {|
    fermé true, 12 triangles, volume 1000.00
    fermé true, 12 triangles, volume 2333.33
    fermé true, 316 triangles, volume 591.30
    fermé true, 12 triangles, volume 1000.00
    fermé true, 0 triangles, volume 0.00
    booléen : None
    |}]

let%expect_test "Loft.sweep_sections : droit, coude à 90°, coude à 45°" =
  let sweep prof path = show (Loft.mesh (Loft.sweep_sections prof path)) in
  sweep (square 5.) [ V3.zero; V3.v 0. 0. 10. ];
  (* Carré de 2 le long d'un L de 10 + 10 : 4 × 20 = 80 (coupe d'onglet). *)
  sweep (square 1.) [ V3.zero; V3.v 0. 0. 10.; V3.v 10. 0. 10. ];
  sweep (square 1.) [ V3.zero; V3.v 10. 0. 0.; V3.v 20. 10. 0.; V3.v 20. 20. 0. ];
  print_int (List.length (Loft.sweep_sections (square 1.) [ V3.zero; V3.zero ]));
  [%expect {|
    fermé true, 12 triangles, volume 1000.00
    fermé true, 20 triangles, volume 80.00
    fermé true, 28 triangles, volume 136.57
    0
    |}]

let%expect_test "Loft.offset_outline : carré, sens indirect" =
  let pr c = List.iter (fun (p : V2.t) -> Printf.printf "(%g, %g) " (p.x +. 0.) (p.y +. 0.)) c; print_newline () in
  pr (Loft.offset_outline 1. (square 5.));
  pr (Loft.offset_outline (-2.) (List.rev (square 5.)));
  [%expect {|
    (-6, -6) (6, -6) (6, 6) (-6, 6)
    (-3, -3) (3, -3) (3, 3) (-3, 3)
    |}]

let%expect_test "contour d'un rectangle arrondi" =
  let r = Profile.rect ~w:20. ~h:10. () in
  let show name p =
    match Loft.outline ~segments:360 p with
    | None -> Printf.printf "%s : pas un contour simple\n" name
    | Some ps ->
        let xs = List.map (fun (p : V2.t) -> p.x) ps in
        Printf.printf "%s : %d points, aire %.2f, x de %g à %g\n" name (List.length ps) (Loft.area (Array.of_list ps))
          (List.fold_left Float.min 99. xs) (List.fold_left Float.max (-99.) xs)
  in
  Printf.printf "aire attendue %.2f\n" (200. +. (60. *. 3.) +. (Float.pi *. 9.));
  show "élargi de 3" (Profile.offset 3. r);
  show "sens indirect" (Profile.offset 3. (Profile.polygon V2.[ v 0. 0.; v 0. 10.; v 20. 10.; v 20. 0. ]));
  show "puis retiré de 2" (Profile.offset (-2.) (Profile.offset 3. r));
  show "retiré plus que l'arrondi" (Profile.offset (-4.) (Profile.offset 3. r));
  show "cercle" (Profile.offset (-1.) (Profile.circle ~r:3.));
  show "en L" (Profile.offset 1. (Profile.polygon V2.[ v 0. 0.; v 9. 0.; v 9. 3.; v 3. 3.; v 3. 9.; v 0. 9. ]));
  [%expect {|
    aire attendue 408.27
    élargi de 3 : 364 points, aire 408.27, x de -3 à 23
    sens indirect : 364 points, aire 408.27, x de -3 à 23
    puis retiré de 2 : 364 points, aire 263.14, x de -1 à 21
    retiré plus que l'arrondi : pas un contour simple
    cercle : 360 points, aire 12.57, x de -2 à 2
    en L : pas un contour simple |}]
