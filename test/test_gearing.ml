open Cad_parts

let raises f = match f () with exception Invalid_argument m -> print_endline m | _ -> print_endline "pas d'erreur"

(* Une dent de la roue 1 vue dans la direction [dir] tombe dans un creux de la roue 2 : les
   phases (fraction de pas) des deux dentures au point de contact font 1/2. *)
let%expect_test "phase : dent contre creux, dans toutes les directions" =
  let frac x = x -. Float.floor x in
  let ok = ref true in
  List.iter
    (fun (z1, z2, from, dir) ->
      let q2 = Gearing.phase ~from ~dir z1 z2 in
      let u1 = (dir -. from) *. float z1 /. 360. and u2 = (dir +. 180. -. q2) *. float z2 /. 360. in
      if Float.abs (frac (u1 +. u2) -. 0.5) > 1e-9 then ok := false;
      let c = Gearing.cavity_phase ~from ~dir z1 z2 in
      let v2 = (dir -. c) *. float z2 /. 360. in
      if Float.abs (frac (u1 -. v2 +. 0.5) -. 0.5) > 1e-9 then ok := false)
    [ (12, 20, 0., 0.); (13, 31, 7., 40.); (17, 18, -25., 200.); (15, 42, 3., -90.) ];
  Printf.printf "%b, pignon de 18 sur crémaillère : %g°\n" !ok (Gearing.rack_phase 18);
  [%expect {| true, pignon de 18 sur crémaillère : -100° |}]

let%expect_test "vis sans fin, torsion, avance" =
  Printf.printf "avance %.3f, inclinaison %.3f°, entraxe %g, rapport %g\n" (Worm.lead ~module_:2. ~starts:2)
    (Worm.lead_angle ~module_:2. ~starts:2 ~d:20.) (Worm.center_distance ~module_:2. ~d:20. ~teeth:30) (Worm.ratio ~starts:2 ~teeth:30);
  Printf.printf "un tour de pignon : %.3f mm (pi m z = %.3f)\n" (360. *. Gearing.rack_travel ~module_:1.5 ~teeth:18) (Float.pi *. 27.);
  Printf.printf "torsion à 45° sur un rayon : %.4f° (1 rad)\n" (Gearing.twist ~helix:45. ~module_:2. ~teeth:20 20.);
  [%expect {|
    avance 12.566, inclinaison 11.310°, entraxe 40, rapport -0.0666667
    un tour de pignon : 84.823 mm (pi m z = 84.823)
    torsion à 45° sur un rayon : 57.2958° (1 rad) |}]

let%expect_test "axe clipsé : la lèvre passe et ne casse pas" =
  List.iter
    (fun (r, e) ->
      Printf.printf "r=%g e=%g : tête %.2f, allongement %.1f %%\n" r e (Pivot.head_radius r) (100. *. Pivot.strain ~r ~e ()))
    [ (2., 4.); (2.5, 4.); (3., 5.); (3., 10.); (5., 8.) ];
  Printf.printf "épaisseur minimale %.2f\n" (Pivot.min_thickness ());
  raises (fun () -> Pivot.axle ~r:3. ~e:1.5 ());
  raises (fun () -> Pivot.bore ~r:1. ~e:4. ());
  raises (fun () -> Pivot.cone ~r:0.5);
  raises (fun () -> Gearing.cavity ~module_:1. ~teeth:3 ());
  raises (fun () -> Gearing.rack ~module_:1. ~teeth:0 ~base:2. ());
  raises (fun () -> Worm.shape ~module_:3. ~starts:1 ~d:7. ~h:10. ());
  [%expect {|
    r=2 e=4 : tête 2.85, allongement 4.7 %
    r=2.5 e=4 : tête 3.35, allongement 4.7 %
    r=3 e=5 : tête 3.85, allongement 2.8 %
    r=3 e=10 : tête 3.85, allongement 0.6 %
    r=5 e=8 : tête 5.85, allongement 1.0 %
    épaisseur minimale 2.02
    Pivot.axle : épaisseur 1.5 < 2.02426
    Pivot.bore : rayon 1 < 1.5
    Pivot.cone : rayon < 1
    Gearing.cavity : au moins 4 dents
    Gearing.rack : dents, module et talon > 0
    Worm.shape : diamètre trop petit pour ce module |}]

(* Hors des combinaisons possibles, un message clair plutôt qu'une pièce fausse. *)
let%expect_test "mécanismes : paramètres incompatibles" =
  let essai nom overrides =
    match Cad.Doc.run ~overrides (List.assoc nom Cad_examples.mechanisms) with
    | Ok _ -> Printf.printf "%s : accepté\n" nom
    | Error e -> Printf.printf "%s : %s\n" nom e.message
  in
  essai "planetaire" [ ("satellites", 6.) ];
  essai "planetaire" [ ("axe", 6.) ];
  essai "reducteur" [ ("z2", 60.) ];
  essai "quatre_barres" [ ("manivelle", 40.) ];
  essai "quatre_barres" [ ("entraxe", 30.) ];
  essai "cremaillere" [ ("dents_pignon", 12.); ("axe", 5.); ("module_", 1.) ];
  essai "vis_sans_fin" [ ("dents", 18.); ("module_", 1.5); ("axe", 6.); ("jeu", 0.6) ];
  essai "coffret" [ ("noeuds", 9.); ("longueur", 30.) ];
  essai "coffret" [ ("hauteur", 16.); ("rayon", 6.) ];
  [%expect {|
    planetaire : trop de satellites : ils se touchent
    planetaire : accepté
    reducteur : la roue 2 touche le pied de la roue 4 : augmentez z3 + z4 ou réduisez z2
    quatre_barres : la manivelle ne peut pas faire un tour : raccourcissez-la (règle de Grashof)
    quatre_barres : bielle et balancier presque alignés : le mécanisme coincerait
    cremaillere : pignon trop petit pour cet axe : augmentez les dents ou le module
    vis_sans_fin : accepté
    coffret : trop de nœuds pour cette longueur
    coffret : coffret trop bas pour cette charnière |}]
