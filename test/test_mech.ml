open Cad_mech

let%expect_test "bielle-manivelle : boucle fermée contre la formule" =
  let a = Cad_examples.Bielle.make () in
  Printf.printf "coordonnées : %s\n" (String.concat ", " (Assembly.coordinates a));
  List.iter
    (function
      | Ok (q, pose) ->
          let x = List.assoc "coulisseau" pose in
          Printf.printf "manivelle %4.0f°  coulisseau %7.3f  écart %.1e\n" q x
            (Float.abs (x -. Cad_examples.Bielle.x_theorique q))
      | Error e -> print_endline e)
    (List.filteri (fun i _ -> i mod 3 = 0) (Assembly.sweep ~steps:12 a ~driver:"manivelle" (0., 360.)));
  [%expect {|
    coordonnées : manivelle, coulisseau, bielle
    manivelle    0°  coulisseau  65.000  écart 0.0e+00
    manivelle   90°  coulisseau  47.697  écart 1.4e-08
    manivelle  180°  coulisseau  35.000  écart 9.9e-11
    manivelle  270°  coulisseau  47.697  écart 1.0e-12
    manivelle  360°  coulisseau  65.000  écart 0.0e+00
    |}]

let%expect_test "placements : la tête de bielle suit le coulisseau" =
  let a = Cad_examples.Bielle.make () in
  match Assembly.solve a [ ("manivelle", 50.) ] with
  | Error e -> print_endline e
  | Ok pose ->
      let pl = Assembly.placements a pose in
      let frame n = snd (List.find (fun ((p : Part.t), _) -> p.name = n) pl) in
      let port n p = Geom.Frame.compose (frame n) (Part.port (fst (List.find (fun ((q : Part.t), _) -> q.name = n) pl)) p) in
      Printf.printf "%b\n" (Geom.V3.equal ~eps:1e-6 (Geom.Frame.origin (port "bielle" "tete")) (Geom.Frame.origin (port "coulisseau" "axe")));
      [%expect {| true |}]

let%expect_test "couplage d'engrenages et erreurs" =
  let s = Cad.Shape.cube (Geom.V3.v 1. 1. 1.) in
  let b = Part.make "bati" s ~ports:[ ("a", Geom.Frame.world); ("b", Geom.Frame.at 30. 0. 0.) ] in
  let r1 = Part.make "r1" s ~ports:[ ("axe", Geom.Frame.world) ] in
  let r2 = Part.make "r2" s ~ports:[ ("axe", Geom.Frame.world) ] in
  let a =
    Assembly.make ~ground:b
      [ Joint.revolute ~name:"j1" Part.(b @: "a") Part.(r1 @: "axe");
        Joint.revolute ~name:"j2" ~limits:(-90., 90.) Part.(b @: "b") Part.(r2 @: "axe") ]
      ~couplings:[ { driver = "j1"; driven = "j2"; ratio = -0.5 } ]
  in
  let show = function
    | Ok p -> print_endline (String.concat " " (List.map (fun (n, q) -> Printf.sprintf "%s=%g" n q) p))
    | Error e -> print_endline e
  in
  show (Assembly.solve a [ ("j1", 30.) ]);
  show (Assembly.solve a [ ("j1", 400.) ]);
  show (Assembly.solve a [ ("j1", 30.); ("j2", 0.) ]);
  (match Assembly.make ~ground:b [ Joint.revolute Part.(r1 @: "axe") Part.(r2 @: "axe") ] with
  | _ -> print_endline "?"
  | exception Invalid_argument e -> print_endline e);
  [%expect {|
    j1=30 j2=-15
    j2 hors butée (-200)
    pose inaccessible (résidu 15)
    Assembly.make : liaisons non reliées à la pièce fixe (ou cycle)
    |}]

(* ---------- Assembly.assemble : liaisons dans n'importe quel ordre ---------- *)
let cube1 = Cad.Shape.cube (Geom.V3.v 1. 1. 1.)
let show_pose = function
  | Ok p -> print_endline (String.concat " " (List.map (fun (n, q) -> Printf.sprintf "%s=%.4g" n q) p))
  | Error e -> print_endline e
let origins a pose =
  List.iter
    (fun ((p : Part.t), f) -> let o = Geom.Frame.origin f in Printf.printf "%s (%.4g %.4g %.4g)\n" p.name o.x (o.y +. 0.) (o.z +. 0.))
    (Assembly.placements a pose)

let%expect_test "assemble : même bielle-manivelle, liaisons mélangées et retournées" =
  let ref_ = Cad_examples.Bielle.make () in
  let get n = List.find (fun (p : Part.t) -> p.name = n) (Assembly.parts ref_) in
  let b = get "bati" and m = get "manivelle" and l = get "bielle" and c = get "coulisseau" in
  let a =
    Assembly.assemble [ b; m; l; c ]
      [ Joint.revolute ~name:"bouton" Part.(l @: "tete") Part.(c @: "axe");
        Joint.revolute ~name:"tete" Part.(l @: "pied") Part.(m @: "maneton");
        Joint.revolute ~name:"manivelle" Part.(b @: "pivot") Part.(m @: "axe");
        Joint.prismatic ~name:"coulisseau" ~init:65. Part.(b @: "glissiere") Part.(c @: "rail") ]
  in
  Printf.printf "coordonnées %s ; boucles %s\n" (String.concat " " (Assembly.coordinates a))
    (String.concat " " (List.map (fun (j : Joint.t) -> j.name) (Assembly.loops a)));
  let worst =
    List.fold_left
      (fun w -> function
        | Ok (q, p) -> Float.max w (Float.abs (List.assoc "coulisseau" p -. Cad_examples.Bielle.x_theorique q))
        | Error e -> print_endline e; w)
      0. (Assembly.sweep ~steps:36 a ~driver:"manivelle" (0., 360.))
  in
  Printf.printf "écart à la formule < 1e-6 : %b\n" (worst < 1e-6);
  [%expect {|
    coordonnées manivelle coulisseau bouton ; boucles tete
    écart à la formule < 1e-6 : true
    |}]

let%expect_test "assemble : manivelle dans un palier encastré au bâti, toujours pilotable" =
  let ref_ = Cad_examples.Bielle.make () in
  let get n = List.find (fun (p : Part.t) -> p.name = n) (Assembly.parts ref_) in
  let b = get "bati" and m = get "manivelle" and l = get "bielle" and c = get "coulisseau" in
  let palier = Part.make "palier" cube1 ~ports:[ ("p", Geom.Frame.world) ] in
  let a =
    Assembly.assemble [ b; palier; m; l; c ]
      [ Joint.revolute ~name:"bouton" Part.(l @: "tete") Part.(c @: "axe");
        Joint.revolute ~name:"tete" Part.(l @: "pied") Part.(m @: "maneton");
        Joint.prismatic ~name:"coulisseau" ~init:65. Part.(b @: "glissiere") Part.(c @: "rail");
        Joint.revolute ~name:"manivelle" Part.(palier @: "p") Part.(m @: "axe");
        Joint.fixed ~name:"palier" Part.(b @: "pivot") Part.(palier @: "p") ]
  in
  Printf.printf "coordonnées %s ; boucles %s\n" (String.concat " " (Assembly.coordinates a))
    (String.concat " " (List.map (fun (j : Joint.t) -> j.name) (Assembly.loops a)));
  [%expect {| coordonnées coulisseau bouton manivelle ; boucles tete |}]

let%expect_test "assemble : pièces libres posées à leur place, groupes, copie" =
  let port = [ ("p", Geom.Frame.world) ] in
  let b = Part.make "bati" cube1 ~ports:port in
  let x = Part.make "x" cube1 ~ports:port ~at:(Geom.Frame.at 50. 0. 0.) in
  let y = Part.copy "y" x ~at:(Geom.Frame.at 0. 70. 0.) in
  let a = Assembly.assemble [ b; x; y ] [ Joint.prismatic ~name:"g" ~init:5. Part.(y @: "p") Part.(x @: "p") ] in
  Printf.printf "racines %s\n" (String.concat " " (Assembly.roots a));
  origins a [];
  let dr n = Option.value (Assembly.driver_of a n) ~default:"-" in
  Printf.printf "mènent : %s %s %s\n" (dr "bati") (dr "x") (dr "y");
  [%expect {|
    racines bati x
    bati (0 0 0)
    x (50 0 0)
    y (50 0 -5)
    mènent : - - g
    |}]

let%expect_test "vis : l'écrou avance d'un pas par tour" =
  let port = [ ("p", Geom.Frame.world) ] in
  let b = Part.make "bati" cube1 ~ports:port and v = Part.make "vis" cube1 ~ports:port in
  let a = Assembly.assemble [ b; v ] [ Joint.screw ~name:"vis" ~pitch:1.5 Part.(b @: "p") Part.(v @: "p") ] in
  origins a [ ("vis", 720.) ];
  [%expect {|
    bati (0 0 0)
    vis (0 0 3)
    |}]

let%expect_test "assemble : erreurs" =
  let port = [ ("p", Geom.Frame.world) ] in
  let b = Part.make "bati" cube1 ~ports:port and v = Part.make "v" cube1 ~ports:port and w = Part.make "w" cube1 ~ports:port in
  let essai f = match f () with _ -> print_endline "?" | exception Invalid_argument e -> print_endline e in
  let pp = Part.(fun x y -> (x @: "p", y @: "p")) in
  essai (fun () -> Assembly.assemble [ b; b ] []);
  essai (fun () -> let x, y = pp b w in Assembly.assemble [ b; v ] [ Joint.fixed ~name:"f" x y ]);
  essai (fun () -> let x, y = pp b b in Assembly.assemble [ b; v ] [ Joint.fixed ~name:"f" x y ]);
  essai (fun () -> let x, y = pp b v in Assembly.assemble [ b; v ] [ Joint.fixed ~name:"f" x y; Joint.screw ~name:"s" ~pitch:1. x y ]);
  essai (fun () -> let x, y = pp b v in Assembly.assemble [ b; v ] [ Joint.fixed ~name:"f" x y ] ~couplings:[ { driver = "f"; driven = "f"; ratio = 1. } ]);
  essai (fun () -> let x, y = pp b v in Joint.screw ~pitch:0. x y);
  [%expect {|
    Assembly.assemble : deux pièces « bati »
    Assembly.assemble : « f » relie « w », absente de la liste des pièces
    Assembly.assemble : « f » relie une pièce à elle-même
    Assembly.assemble : la vis « s » fermerait une boucle
    Assembly.assemble : couplage sur une coordonnée inconnue : f/f
    Joint.screw : pas nul
    |}]

let%expect_test "boucle impossible : la liaison fautive est nommée" =
  let b = Part.make "bati" cube1 ~ports:[ ("p", Geom.Frame.world); ("loin", Geom.Frame.at 100. 0. 0.) ] in
  let v = Part.make "v" cube1 ~ports:[ ("p", Geom.Frame.world); ("q", Geom.Frame.at 10. 0. 0.) ] in
  let a = Assembly.assemble [ b; v ] [ Joint.revolute ~name:"j" Part.(b @: "p") Part.(v @: "p"); Joint.revolute ~name:"k" Part.(b @: "loin") Part.(v @: "q") ] in
  show_pose (Assembly.solve a []);
  [%expect {| pose inaccessible (résidu 90) : « k » ne se ferme pas |}]

let%expect_test "tirer une pièce à la souris" =
  let a = Cad_examples.Bielle.make () in
  let down x y = (Geom.V3.v x y 100., Geom.V3.v 0. 0. (-1.)) in
  let from = match Assembly.solve a [ ("manivelle", 40.) ] with Ok p -> p | Error e -> failwith e in
  (* le maneton suit la souris autour de son cercle *)
  let p = Assembly.pull ~from a ~part:"manivelle" ~point:(Geom.V3.v 15. 0. 0.) ~ray:(down 0. 30.) in
  Printf.printf "maneton tiré vers le haut : manivelle %.1f\n" (List.assoc "manivelle" p);
  (* tirer le coulisseau fait tourner la manivelle *)
  let x = Cad_examples.Bielle.x_theorique 75. in
  let p = Assembly.pull ~from a ~part:"coulisseau" ~point:Geom.V3.zero ~ray:(down x 0.) in
  Printf.printf "coulisseau tiré : manivelle %.2f\n" (List.assoc "manivelle" p);
  (* une butée arrête la pièce *)
  let port = [ ("p", Geom.Frame.world) ] in
  let b = Part.make "bati" cube1 ~ports:port and v = Part.make "v" cube1 ~ports:port in
  let a = Assembly.assemble [ b; v ] [ Joint.revolute ~name:"j" ~limits:(0., 30.) Part.(b @: "p") Part.(v @: "p") ] in
  show_pose (Ok (Assembly.pull a ~part:"v" ~point:(Geom.V3.v 10. 0. 0.) ~ray:(down 0. 10.)));
  [%expect {|
    maneton tiré vers le haut : manivelle 66.6
    coulisseau tiré : manivelle 75.00
    j=30
    |}]

let%expect_test "liaisons couplées, butée atteinte en même temps" =
  let port = [ ("p", Geom.Frame.world) ] in
  let b = Part.make "bati" cube1 ~ports:port and v = Part.make "v" cube1 ~ports:port and w = Part.make "w" cube1 ~ports:port in
  let limits = (-540., 540.) in
  let a =
    Assembly.assemble [ b; v; w ]
      [ Joint.screw ~name:"vis" ~pitch:2. ~limits Part.(b @: "p") Part.(v @: "p"); Joint.revolute ~name:"libre" ~limits Part.(v @: "p") Part.(w @: "p") ]
      ~couplings:[ { driver = "vis"; driven = "libre"; ratio = -1. } ]
  in
  let refus = ref 0 and pose = ref [] in
  for k = 0 to 72 do
    let q = -540. +. (float k *. 15.) in
    List.iter (fun q -> match Assembly.solve ~from:!pose a [ ("vis", q) ] with Ok p -> pose := p | Error e -> incr refus; print_endline e) [ q; -540.; q; 540. ]
  done;
  Printf.printf "%d refus\n" !refus;
  [%expect {| 0 refus |}]

let%expect_test "course : réduite par les butées de ce qu'on entraîne" =
  let port = [ ("p", Geom.Frame.world) ] in
  let part n = Part.make n cube1 ~ports:port in
  let b = part "bati" and p = part "pignon" and c = part "cremaillere" in
  let make ?limits ?couplings ?laws () =
    Assembly.assemble [ b; p; c ] ?couplings ?laws
      [ Joint.revolute ~name:"pignon" ?limits Part.(b @: "p") Part.(p @: "p");
        Joint.prismatic ~name:"cremaillere" ~limits:(-10., 20.) Part.(b @: "p") Part.(c @: "p") ]
  in
  let show a = List.iter (fun n -> let lo, hi = Assembly.travel a n in Printf.printf "%s %.3f %.3f  " n lo hi) (Assembly.coordinates a); print_newline () in
  show (make ());
  show (make ~couplings:[ { driver = "pignon"; driven = "cremaillere"; ratio = 0.5 } ] ());
  show (make ~couplings:[ { driver = "pignon"; driven = "cremaillere"; ratio = -0.5 } ] ());
  show (make ~limits:(0., 30.) ~couplings:[ { driver = "pignon"; driven = "cremaillere"; ratio = 0.5 } ] ());
  show (make ~laws:[ { input = "pignon"; output = "cremaillere"; f = (fun q -> Float.abs q) } ] ());
  [%expect {|
    pignon -180.000 180.000  cremaillere -10.000 20.000
    pignon -20.000 40.000  cremaillere -10.000 20.000
    pignon -40.000 20.000  cremaillere -10.000 20.000
    pignon 0.000 30.000  cremaillere -10.000 20.000
    pignon -20.000 20.000  cremaillere -10.000 20.000 |}]
