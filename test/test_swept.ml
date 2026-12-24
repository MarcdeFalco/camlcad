(* Solides balayés (Cad_parts.Swept) : refus ; volumes et places contrôlés sur les noyaux réels
   par test/suites/parts_geom.ml. *)
open Cad
open Cad_parts

let%expect_test "Swept : refus" =
  let refus f = match f () with (_ : Shape.t) -> print_endline "accepté" | exception Invalid_argument m -> print_endline m in
  let c = Profile.circle ~r:2. and path = Geom.V3.[ zero; v 0. 0. 10. ] in
  refus (fun () -> Swept.sweep ~twist:90. c path);
  refus (fun () -> Swept.sweep (Profile.difference c c) path);
  refus (fun () -> Swept.sweep ~scale_end:0. c path);
  refus (fun () -> Swept.sweep ~length:0. c path);
  refus (fun () -> Swept.spring ~r:10. ~d:2. ~pitch:2. ~h:10. ());
  refus (fun () -> Swept.spring ~r:10. ~r_end:1. ~d:2. ~pitch:4. ~h:10. ());
  refus (fun () -> Swept.spring ~r:10. ~d:2. ~pitch:4. ~h:0. ());
  refus (fun () -> Swept.point ~h:0. Geom.Plane.xy c);
  Printf.printf "chemin nul : %b\n" (Shape.equal Shape.empty (Swept.sweep c [ Geom.V3.zero; Geom.V3.zero ]));
  [%expect {|
    accepté
    Swept : un seul contour simple est attendu
    Swept : échelle d'arrivée négative ou nulle
    Swept : longueur négative ou nulle
    Swept : le pas doit dépasser le diamètre du fil
    Swept : rayon trop petit pour ce fil
    Swept : cote de ressort négative ou nulle
    Swept : pointe de hauteur nulle
    chemin nul : true |}]

let%expect_test "Text.on_cylinder : refus" =
  let refus f = match f () with (_ : Shape.t) -> print_endline "accepté" | exception Invalid_argument m -> print_endline m in
  refus (fun () -> Text.on_cylinder ~r:10. ~depth:1. ~size:6. "ABC");
  refus (fun () -> Text.on_cylinder ~r:3. ~depth:1. ~size:6. "ABCDEFGH");
  refus (fun () -> Text.on_cylinder ~cut:true ~r:3. ~depth:3. ~size:6. "A");
  refus (fun () -> Text.on_cylinder ~r:0. ~depth:3. ~size:6. "A");
  [%expect {|
    accepté
    Text.on_cylinder : texte de plus d'un tour
    Text.on_cylinder : gravure plus profonde que le rayon
    Text.on_cylinder : cote négative ou nulle |}]
