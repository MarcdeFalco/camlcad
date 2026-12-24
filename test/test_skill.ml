(* Pièces de la skill (skills/camlcad/examples) : elles compilent (c'est le rôle de la
   bibliothèque), s'évaluent sans erreur, et le profil esquissé est totalement contraint. *)
open Cad
module S = Camlcad_skill_examples

let journal name (j : Doc.journal) =
  Printf.printf "== %s\n  params :" name;
  List.iter (fun (p : Doc.param_info) -> Printf.printf " %s=%g" p.p_name p.p_value) j.params;
  print_string "\n  features :";
  List.iter (fun (f : Doc.feature_info) -> Printf.printf " %s@%d" f.f_name f.f_loc.line) j.features;
  print_newline ()

let%expect_test "pièces de la skill" =
  List.iter
    (fun (name, model) ->
      match Doc.run model with Error e -> Printf.printf "%s : erreur %s\n" name e.message | Ok (_, j) -> journal name j)
    [ ("boitier", S.Boitier.model); ("equerre", S.Equerre.model); ("molette", S.Molette.model) ];
  [%expect {|
    == boitier
      params : carte_l=65 carte_w=30 entraxe_l=58 entraxe_w=23 vis_carte=2.5 hauteur=18 paroi=2 vis=3 jeu=0.5
      features : bac@38 colonnes@39 pieds@40 grille@41 connecteur@46 boitier@49 couvercle@50 piece@60
    == equerre
      params : longueur=50 hauteur=40 largeur=30 epaisseur=5 renfort=3 vis=4
      features : corps@39 gousset@42 trous_semelle@57 trous_aile@64 equerre@65
    == molette
      params : diametre=30 hauteur=10 chanfrein=1 crans=18 filetage=6 gravure=0.6
      features : disque@16 crantage@23 taraudage@27 marquage@31 molette@36 |}]

let%expect_test "boîtier : garde-fou Doc.fail" =
  (match Doc.run ~overrides:[ ("carte_l", 40.) ] S.Boitier.model with
  | Ok _ -> print_endline "ok ?"
  | Error e -> print_endline e.message);
  [%expect {| les trous de la carte sortent de la carte : réduisez l'entraxe ou agrandissez la carte |}]

let%expect_test "équerre : profil en L totalement contraint" =
  (match Sketch.solve (S.Equerre.profil_l ~longueur:50. ~hauteur:40. ~epaisseur:5.) with
  | Error e -> print_endline e
  | Ok s ->
      Printf.printf "dof %d, redondantes %d\n" s.dof s.redundant;
      Array.iter (fun (p : Geom.V2.t) -> Printf.printf " (%g, %g)" p.x p.y) s.points;
      print_newline ());
  [%expect {|
    dof 0, redondantes 0
     (0, 0) (50, 0) (50, 5) (5, 5) (5, 40) (0, 40) |}]
