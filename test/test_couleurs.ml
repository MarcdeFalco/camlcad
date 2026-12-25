(* 3MF en plusieurs couleurs : filaments, pièces solidaires, écritures de chaque trancheur. *)
open Cad
module T = Cad_export.Threemf
module Rigid = Cad_mech.Rigid
open Cad_mech

let tetra =
  { Mesh.vertices = [| 0.; 0.; 0.; 1.; 0.; 0.; 0.; 1.; 0.; 0.; 0.; 1. |];
    triangles = [| 0; 2; 1; 0; 1; 3; 0; 3; 2; 1; 2; 3 |] }

let blanc = (240, 240, 240) and rouge = (200, 30, 30)

(* Deux plaques articulées, chacune avec sa lettre ; les lettres ont la même couleur. *)
let livre =
  let part ?color name = Part.make ?color ~ports:[ ("p", Geom.Frame.world); ("axe", Geom.Frame.at 4. 0. 2.) ] name Shape.empty in
  let g = part ~color:blanc "gauche" and d = part ~color:blanc "droite" and a = part ~color:rouge "lettre A" and b = part ~color:rouge "lettre B" in
  Part.(
    Assembly.assemble [ g; a; d; b ]
      [ Joint.fixed (b @: "p") (d @: "p"); Joint.revolute ~name:"pli" (g @: "axe") (d @: "axe"); Joint.fixed (g @: "p") (a @: "p") ])

let groups pose =
  List.map (List.map (fun ((p : Part.t), f) -> T.obj ?color:p.color ~transform:f p.name tetra)) (Rigid.placed livre pose)

let show items =
  List.iter
    (fun (i : T.item) ->
      Printf.printf "%s :" i.title;
      List.iter (fun (o : T.obj) -> Format.printf " %s %a@?" o.name Geom.V3.pp (Geom.Frame.origin o.transform)) i.parts;
      print_newline ())
    items

let%expect_test "pièces solidaires : les encastrements, dans n'importe quel ordre" =
  List.iter (fun g -> print_endline (String.concat " + " (List.map (fun (p : Part.t) -> p.name) g))) (Rigid.groups livre);
  [%expect {|
    gauche + lettre A
    droite + lettre B |}]

let%expect_test "un filament par couleur, numérotés dans l'ordre d'apparition" =
  T.filaments (T.arrange T.In_place ~title:"livre" (groups []))
  |> List.iter (function Some (r, v, b) -> Printf.printf "(%d, %d, %d)\n" r v b | None -> print_endline "sans couleur");
  [%expect {|
    (240, 240, 240)
    (200, 30, 30) |}]

let%expect_test "disposition : en place, par groupe solidaire remis à plat, pièce par pièce" =
  let pose = [ ("pli", 90.) ] in
  List.iter
    (fun (nom, l) -> Printf.printf "-- %s\n" nom; show (T.arrange l ~title:"livre" (groups pose)))
    [ ("en place", T.In_place); ("par groupe", T.Groups); ("à plat", T.Flat) ];
  [%expect {|
    -- en place
    livre : gauche (0, 0, 0) lettre A (0, 0, 0) droite (4, -4, 0) lettre B (4, -4, 0)
    -- par groupe
    gauche : gauche (0, 0, 0) lettre A (0, 0, 0)
    droite : droite (6, 0, 0) lettre B (6, 0, 0)
    -- à plat
    gauche : gauche (0, 0, 0)
    lettre A : lettre A (6, 0, 0)
    droite : droite (12, 0, 0)
    lettre B : lettre B (18, 0, 0) |}]

let attrs s key =
  let k = " " ^ key ^ "=\"" in
  let n = String.length k in
  let rec go i acc =
    if i + n > String.length s then List.rev acc
    else if String.sub s i n = k then
      let j = String.index_from s (i + n) '"' in
      go j (String.sub s (i + n) (j - i - n) :: acc)
    else go (i + 1) acc
  in
  go 0 []

let%expect_test "les deux écritures : mêmes noms, mêmes numéros de filament" =
  let items = T.arrange T.Groups ~title:"livre" (groups []) in
  List.iter
    (fun (nom, slicer) ->
      let s = T.items_to_string ~slicer items in
      Printf.printf "-- %s\n" nom;
      List.iter (fun k -> Printf.printf "%s : %s\n" k (String.concat " " (attrs s k))) [ "displaycolor"; "objectid"; "firstid"; "subtype"; "value" ])
    [ ("PrusaSlicer", T.Prusa); ("OrcaSlicer", T.Orca) ];
  [%expect {|
    -- PrusaSlicer
    displaycolor : #F0F0F0 #C81E1E
    objectid : 2 3
    firstid : 0 4 0 4
    subtype :
    value : gauche 1 gauche ModelPart 1 lettre A ModelPart 2 droite 1 droite ModelPart 1 lettre B ModelPart 2
    -- OrcaSlicer
    displaycolor : #F0F0F0 #C81E1E
    objectid : 2 3 5 6 4 7
    firstid :
    subtype : normal_part normal_part normal_part normal_part
    value : gauche 1 gauche 1 lettre A 2 droite 1 droite 1 lettre B 2 |}]

(* Faces d'impression : la boîte englobante de chaque objet, une fois couché. *)
let%expect_test "faces choisies : à plat, par groupe, en place" =
  let brick = (* 1 x 2 x 3 *)
    { Mesh.vertices = [| 0.; 0.; 0.; 1.; 0.; 0.; 0.; 2.; 0.; 0.; 0.; 3. |]; triangles = tetra.triangles }
  in
  let v = Geom.V3.v in
  let o ?down ?transform name = T.obj ?down ?transform name brick in
  let show ?down layout groups =
    List.iter
      (fun (i : T.item) ->
        List.iter
          (fun (o : T.obj) ->
            let top = Geom.Frame.apply_dir o.transform (v 0. 0. 1.) in
            let z = List.init 4 (fun k -> (Geom.Frame.apply o.transform (Mesh.vertex o.mesh k)).z +. 0.) in
            Format.printf "%s : z %.2f à %.2f, son dessus vers (%.1f, %.1f, %.1f)@." o.name (List.fold_left Float.min infinity z) (List.fold_left Float.max neg_infinity z) (top.x +. 0.) (top.y +. 0.) (top.z +. 0.))
          i.parts)
      (T.arrange ?down layout ~title:"x" groups)
  in
  print_endline "-- à plat";
  show T.Flat [ [ o "dessinée" ]; [ o ~down:(v 0. 0. 1.) "retournée" ]; [ o ~down:(v 1. 0. 0.) "sur x" ]; [ o ~down:(v 0. (-2.) 0.) "sur -y" ] ];
  print_endline "-- groupe : la lettre, tournée d'un quart de tour, suit la plaque";
  let quarter = Geom.Frame.rotate ~axis:Geom.V3.ex ~deg:90. Geom.Frame.world in
  show T.Groups [ [ o "plaque"; o ~transform:quarter ~down:(v 0. 1. 0.) "lettre" ] ];
  print_endline "-- en place : seul le tout tourne";
  show ~down:(v 0. 0. 1.) T.In_place [ [ o ~down:(v 1. 0. 0.) "a" ]; [ o "b" ] ];
  [%expect {|
    -- à plat
    dessinée : z 0.00 à 3.00, son dessus vers (0.0, 0.0, 1.0)
    retournée : z 0.00 à 3.00, son dessus vers (0.0, 0.0, -1.0)
    sur x : z 0.00 à 1.00, son dessus vers (1.0, 0.0, 0.0)
    sur -y : z 0.00 à 2.00, son dessus vers (0.0, -1.0, 0.0)
    -- groupe : la lettre, tournée d'un quart de tour, suit la plaque
    plaque : z 0.00 à 3.00, son dessus vers (0.0, 0.0, -1.0)
    lettre : z 1.00 à 3.00, son dessus vers (0.0, 1.0, 0.0)
    -- en place : seul le tout tourne
    a : z 0.00 à 3.00, son dessus vers (0.0, 0.0, -1.0)
    b : z 0.00 à 3.00, son dessus vers (0.0, 0.0, -1.0)
    |}]

let%expect_test "Part.bed : la copie suit l'original, sauf si elle a sa propre face" =
  let p = Part.make ~bed:(Geom.Frame.flip Geom.Frame.world) "p" Shape.empty in
  let show q = match Part.down q with None -> print_endline "comme dessinée" | Some n -> Format.printf "%a@." Geom.V3.pp n in
  show (Part.make "q" Shape.empty); show p; show (Part.copy "p2" p); show (Part.copy ~bed:Geom.Frame.world "p3" p);
  [%expect {|
    comme dessinée
    (-0, -0, -1)
    (-0, -0, -1)
    (0, 0, 1) |}]
