(* Pliage par étapes, liaisons en place, épaisseur d'un recouvrement. *)
open Geom
open Cad_mech

let%expect_test "étapes : chacune part de la fin de la précédente" =
  let s = [ [ ("a", 90.); ("b", -30.) ]; [ ("c", 10.) ]; [ ("a", 0.) ] ] in
  let init = function "c" -> 4. | _ -> 0. in
  List.iter
    (fun u -> Printf.printf "%4.1f : %s\n" u (String.concat " " (List.map (fun (n, q) -> Printf.sprintf "%s=%g" n q) (Stages.at ~init s u))))
    [ -1.; 0.; 0.5; 1.; 1.5; 2.; 2.5; 3.; 9. ];
  [%expect {|
    -1.0 : a=0 b=0 c=4
     0.0 : a=0 b=0 c=4
     0.5 : a=45 b=-15 c=4
     1.0 : a=90 b=-30 c=4
     1.5 : a=90 b=-30 c=7
     2.0 : a=90 b=-30 c=10
     2.5 : a=45 b=-30 c=10
     3.0 : a=0 b=-30 c=10
     9.0 : a=0 b=-30 c=10
    |}]

let%expect_test "en place : rien ne bouge à 0, le port suit les deux positions dessinées" =
  let cube = Cad.Shape.cube (V3.v 1. 1. 1.) in
  let at = Frame.compose (Frame.at 3. (-2.) 1.) (Frame.rotate ~axis:V3.ex ~deg:40. Frame.world) in
  let a = Part.make "a" cube ~at:(Frame.at 5. 0. 0.) ~ports:[ ("axe", Frame.make ~origin:(V3.v 1. 2. 3.) ~x:V3.ey ~z:V3.ex) ] in
  let b = Part.make "b" cube ~at in
  List.iter
    (fun (nom, j) ->
      let asm = Assembly.assemble [ a; b ] [ j ] in
      let place q = List.assoc "b" (List.map (fun ((p : Part.t), f) -> (p.name, f)) (Assembly.placements asm q)) in
      Printf.printf "%s : en place %b, bouge %b\n" nom (Frame.equal ~eps:1e-9 at (place [])) (not (Frame.equal ~eps:1e-3 at (place [ ("j", 20.) ]))))
    Part.[ ("pivot", Joint.revolute ~name:"j" (a @: "axe") (in_place b (a @: "axe")));
           ("glissière", Joint.prismatic ~name:"j" (a @: "axe") (in_place b (a @: "axe")));
           ("encastrement", Joint.fixed ~name:"j" (a @: "axe") (in_place b (a @: "axe"))) ];
  [%expect {|
    pivot : en place true, bouge true
    glissière : en place true, bouge true
    encastrement : en place true, bouge false
    |}]

let%expect_test "étape sur une liaison inconnue refusée" =
  let a = Part.make "a" Cad.Shape.empty in
  (try ignore (Assembly.assemble [ a ] [] ~stages:[ [ ("pli", 90.) ] ]) with Invalid_argument e -> print_endline e);
  [%expect {| Assembly.assemble : étape sur une coordonnée inconnue : pli |}]

let%expect_test "suivi d'une paire : étendue et pire position" =
  let item g v t = Clash.{ a = "a"; b = "b"; g; v; t } in
  let show l = List.iter (fun (p : Clash.pass) -> Printf.printf "jeu %g, %g mm3, %g mm, de %g à %g, pire %g\n" p.gap p.volume p.thickness p.first p.last p.worst) l in
  let run l = show (List.fold_left (fun acc (u, i) -> Clash.follow u i acc) [] l) in
  run [ (0., [ item 0.3 0. 0. ]); (1., [ item 0.1 0. 0. ]); (2., [ item 0.1 0. 0. ]); (3., [ item 0.2 0. 0. ]) ];
  run [ (0., [ item 0.1 0. 0. ]); (1., []); (2., [ item 0. 5. 0.1 ]); (3., [ item 0. 2. 0.4 ]); (4., [ item 0.05 0. 0. ]) ];
  [%expect {|
    jeu 0.1, 0 mm3, 0 mm, de 1 à 2, pire 1
    jeu 0, 5 mm3, 0.4 mm, de 2 à 3, pire 3
    |}]

let%expect_test "une seule charnière suit la souris, même vue de dessus" =
  let asm = Cad_examples.Boite_a_plat.make () in
  let show p = print_endline (String.concat " " (List.map (fun (n, q) -> Printf.sprintf "%s=%.1f" n q) (List.filter (fun (_, q) -> Float.abs q > 0.05) p))) in
  (* le bord du mur est, tiré jusqu'à la moitié de sa longueur vue de dessus : pli de 60° *)
  let from = Assembly.pull ~alone:true asm ~part:"est" ~point:(V3.v 32.5 0. 2.5) ~ray:(V3.v 22.5 0. 100., V3.v 0. 0. (-1.)) in
  show from;
  (* couvercle tiré : le mur nord ne bouge pas *)
  show (Assembly.pull ~from ~alone:true asm ~part:"couvercle" ~point:(V3.v 0. 57.5 2.5) ~ray:(V3.v 0. 37.5 100., V3.v 0. 0. (-1.)));
  [%expect {|
    pli_est=60.0
    pli_est=60.0 pli_couvercle=90.0
    |}]

let%expect_test "ordre de pliage : préféré, forcé, réuni, impossible" =
  let goals = [ ("a", 90.); ("b", 90.); ("c", 90.) ] in
  let show ?budget clear =
    print_endline
      (match Stages.order ?budget ~clear goals with
      | None -> "aucun"
      | Some s -> String.concat " puis " (List.map (fun l -> String.concat "+" (List.map fst l)) s))
  in
  let has n l = List.mem_assoc n l in
  show (fun ~done_:_ _ -> true);
  (* c d'abord ; b jamais en même temps que a *)
  show (fun ~done_ m -> (has "c" done_ || not (has "a" m || has "b" m)) && not (has "a" m && has "b" m));
  (* a gêne b dès qu'elle est repliée *)
  show (fun ~done_ m -> not (has "b" m && (has "a" done_ || has "a" m)));
  show (fun ~done_:_ m -> not (has "b" m));
  show ~budget:2 (fun ~done_:_ _ -> true);
  [%expect {|
    a+b+c
    c puis a puis b
    b puis a+c
    aucun
    aucun
    |}]

let%expect_test "regards supplémentaires autour d'une rencontre" =
  let p = Clash.{ pair = ("a", "b"); gap = 0.; volume = 1.; thickness = 0.1; first = 1.; last = 1.; worst = 1. } in
  print_endline (String.concat " " (List.map (Printf.sprintf "%g") (Clash.around ~step:0.1 [ p ])));
  [%expect {| 0.92 0.94 0.96 0.98 1 1.02 1.04 1.06 1.08 |}]

let%expect_test "articulations libres : toutes dans un arbre, une seule dans un quatre-barres ou un engrenage" =
  let show name model =
    match Cad.Doc.run model with
    | Error _ -> print_endline "erreur"
    | Ok (a, _) ->
        let goals = List.map (fun (c : Joint.coord) -> (c.coord, match c.limits with Some (lo, hi) when Float.abs (hi -. c.init) < Float.abs (lo -. c.init) -> lo | Some (_, hi) -> hi | None -> 90.)) (Assembly.coords a) in
        Printf.printf "%s : %s sur %d\n" name (String.concat " " (List.map fst (Folding.independent a goals))) (List.length goals)
  in
  show "cube" Cad_examples.Cube_pliant.model;
  show "coffret" Cad_examples.Coffret.model;
  show "quatre barres" Cad_examples.Quatre_barres.model;
  show "bielle" Cad_examples.Bielle.model;
  show "engrenages" Cad_examples.Engrenages.model;
  show "planétaire" Cad_examples.Planetaire.model;
  [%expect {|
    cube : droite arriere gauche avant couvercle sur 5
    coffret : ouverture sur 1
    quatre barres : manivelle sur 3
    bielle : manivelle sur 3
    engrenages : roue1 sur 2
    planétaire : soleil sur 5
    |}]
