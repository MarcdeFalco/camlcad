open Cad_parts

let%expect_test "développante : épaisseur au primitif et rayons" =
  let m = 2. and z = 20 in
  let rp = Gear.pitch_radius ~module_:m ~teeth:z in
  let h = Gear.tooth_half_angle ~module_:m ~teeth:z rp in
  Printf.printf "rp=%g ra=%g rf=%g entraxe(20,30)=%g\n" rp (Gear.tip_radius ~module_:m ~teeth:z)
    (Gear.root_radius ~module_:m ~teeth:z) (Gear.center_distance ~module_:m 20 30);
  Printf.printf "demi-dent au primitif = pi/2z : %b\n" (Float.abs (h -. (Float.pi /. 40.)) < 1e-12);
  Printf.printf "dent plus fine en tête : %b\n"
    (Gear.tooth_half_angle ~module_:m ~teeth:z (Gear.tip_radius ~module_:m ~teeth:z) < h);
  [%expect {|
    rp=20 ra=22 rf=17.5 entraxe(20,30)=50
    demi-dent au primitif = pi/2z : true
    dent plus fine en tête : true
    |}]

let%expect_test "roue conique : distance de montage et cotes impossibles" =
  Printf.printf "16/16 : %.4f ; 12/24 : %.4f\n"
    (Gear.bevel_mount ~module_:1.25 ~teeth:16 ~mate:16) (Gear.bevel_mount ~module_:2. ~teeth:12 ~mate:24);
  let refus f = match f () with (_ : Cad.Shape.t) -> print_endline "accepté" | exception Invalid_argument m -> print_endline m in
  refus (Gear.bevel ~module_:1.25 ~teeth:16 ~mate:16 ~width:5. ~mount:13.);
  refus (Gear.bevel ~module_:1.25 ~teeth:16 ~mate:16 ~width:5. ~mount:10.);
  refus (Gear.bevel ~module_:1.25 ~teeth:16 ~mate:16 ~width:20.);
  refus (Gear.bevel ~module_:1.25 ~teeth:16 ~mate:16 ~width:5. ~bore:14.);
  refus (Gear.wheel ~module_:2. ~teeth:20 ~width:6. ~bore:5. ~hub:(4., 3.));
  [%expect {|
    16/16 : 11.1049 ; 12/24 : 25.1180
    accepté
    Gear : distance de montage d'au moins 11.10 mm
    Gear : largeur trop grande : les dents atteindraient le sommet du cône
    Gear : alésage entre 0 et le pied des dents
    Gear : alésage plus petit que le moyeu
    |}]

let%expect_test "paramètres impossibles : refusés, pas de contour à coordonnées indéfinies" =
  let refused f = match f () with _ -> print_endline "accepté" | exception Invalid_argument m -> print_endline m in
  refused (fun () -> Gear.spur ~flank_points:0 ~module_:1. ~teeth:20 ());
  refused (fun () -> Gear.spur ~module_:0. ~teeth:20 ());
  [%expect {|
    Gear.spur : au moins un point par flanc
    Gear.spur : module > 0
    |}]
