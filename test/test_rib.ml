open Cad
open Geom

(* Coupe d'une équerre par son plan milieu : base de b x 4, montant de 4 x h ; en contours. *)
let equerre b h = let p = V2.[| v 0. 0.; v b 0.; v b 4.; v 4. 4.; v 4. h; v 0. h |] in List.init 6 (fun i -> (p.(i), p.((i + 1) mod 6)))

let pp = function
  | None -> print_endline "pas de région"
  | Some l ->
      Printf.printf "aire %.2f :%s\n" (Loft.area (Array.of_list l)) (String.concat "" (List.map (fun (p : V2.t) -> Printf.sprintf " (%g %g)" p.x p.y) l))

let%expect_test "de biais, d'une paroi à l'autre : entre dans les deux" =
  pp (Rib.region (equerre 40. 30.) (V2.v 4. 24.) (V2.v 30. 4.));
  pp (Rib.region (equerre 40. 30.) (V2.v 30. 4.) (V2.v 4. 24.));
  [%expect {|
    pas de région
    aire 260.33 : (30 4) (4 24) (3.994 23.992) (3.994 3.992) (29.994 3.992)
    |}]

let%expect_test "ligne en l'air : descend à la base, puis prolongée jusqu'au montant" =
  pp (Rib.region (equerre 40. 30.) (V2.v 25. 14.) (V2.v 10. 14.));
  pp (Rib.region ~extend:true (equerre 40. 30.) (V2.v 25. 14.) (V2.v 10. 14.));
  pp (Rib.region (equerre 20. 30.) (V2.v 25. 14.) (V2.v 10. 14.));
  pp (Rib.region [] (V2.v 25. 14.) (V2.v 10. 14.));
  [%expect {|
    aire 150.15 : (10 14) (10 3.99) (25 3.99) (25 14)
    aire 210.35 : (3.99 14) (3.99 0.01) (4 0.01) (4 3.99) (25 3.99) (25 14)
    pas de région
    pas de région
    |}]

let%expect_test "montant qui s'écarte sous la ligne : la région va jusqu'à lui ; paroi mince : à mi-épaisseur" =
  let penche = let p = V2.[| v (-10.) 0.; v 40. 0.; v 40. 4.; v (-6.) 4.; v 4. 24.; v 0. 24. |] in List.init 6 (fun i -> (p.(i), p.((i + 1) mod 6))) in
  pp (Rib.region penche (V2.v 20. 14.) (V2.v (-1.) 14.));
  pp (Rib.region ~bite:5. (equerre 40. 30.) (V2.v 25. 14.) (V2.v 4. 14.));
  [%expect {|
    aire 231.91 : (-1 14) (-1.01 13.99) (-4.167 7.677) (-4.167 3.99) (20 3.99) (20 14)
    aire 270.00 : (2 14) (2 5) (4 5) (4 2) (25 2) (25 14)
    |}]

let%expect_test "coupe d'un maillage : fermée ; vide sur une face" =
  let m = Loft.mesh [ (Frame.world, V2.[ v 0. 0.; v 10. 0.; v 10. 6.; v 0. 6. ]); (Frame.at 0. 0. 8., V2.[ v 0. 0.; v 10. 0.; v 10. 6.; v 0. 6. ]) ] in
  let long f = List.fold_left (fun l (p, q) -> l +. V2.dist p q) 0. (Rib.section m f) in
  Printf.printf "%g %g\n" (long (Frame.at 0. 0. 3.)) (long Frame.world);
  [%expect {| 32 0 |}]

let%expect_test "faces de la nervure : deux joues et la ligne" =
  let s = Shape.rib ~t:3. ~on:(Frame.at 0. 0. 10.) ~from:(V2.v 4. 24.) ~upto:(V2.v 24. 4.) (Shape.cube (V3.v 1. 1. 1.)) in
  List.iter2
    (fun n (p : Face.plane) -> Printf.printf "%s n (%.2f %.2f %.2f) z %g\n" (Option.get n) p.normal.x p.normal.y p.normal.z p.point.z)
    (Face.names s) (Face.planes s);
  [%expect {|
    bas n (-0.00 -0.00 -1.00) z 8.5
    haut n (0.00 0.00 1.00) z 11.5
    ligne n (-0.71 -0.71 0.00) z 10
    |}]
