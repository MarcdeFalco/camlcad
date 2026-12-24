(* Répétitions (Cad_parts.Repeat) : refus et cas dégénérés ; la géométrie est contrôlée sur les
   noyaux réels par test/suites/parts_geom.ml. *)
open Cad
open Cad_parts

let%expect_test "Repeat : refus" =
  let s = Shape.sphere ~r:1. and v = Geom.V2.v in
  let refus f = match f () with (_ : Shape.t) -> print_endline "accepté" | exception Invalid_argument m -> print_endline m in
  let along ?step ?closed ?(n = 3) path () = Repeat.along ?step ?closed ~from:(v 0. 0.) ~n Geom.Frame.world path s in
  refus (along [ v 0. 0.; v 10. 0. ]);
  refus (along [ v 0. 0.; v 0. 0. ]);
  refus (along ~step:0. [ v 0. 0.; v 10. 0. ]);
  refus (along ~n:0 [ v 0. 0.; v 10. 0. ]);
  refus (fun () -> Repeat.around ~at:Geom.V3.zero ~axis:Geom.V3.zero ~n:3 s);
  refus (fun () -> Repeat.around ~at:Geom.V3.zero ~axis:Geom.V3.ez ~n:0 s);
  let c = Profile.circle ~r:5. in
  refus (fun () -> Repeat.(along ~from:(v 5. 0.) ~n:3 Geom.Frame.world (outline (Profile.difference c c)) s));
  [%expect {|
    accepté
    Repeat : chemin de moins de deux points
    Repeat : pas nul ou négatif
    Repeat : nombre de copies nul
    Repeat : axe nul
    Repeat : nombre de copies nul
    Repeat : le chemin doit être un seul contour |}]
