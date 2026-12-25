open Cad

let rect_trou : Sketch_desc.t =
  { points = [| (0., 0., true); (38., 1., false); (41., 22., false); (1., 19., false); (20., 12., false) |];
    lines = [| (0, 1); (1, 2); (2, 3); (3, 0) |];
    circles = [| (4, 3.) |];
    arcs = [||]; ellipses = [||];
    constraints =
      Sketch_desc.
        [ { kind = "horizontal"; refs = [ 0 ]; value = None; expr = None }; { kind = "vertical"; refs = [ 1 ]; value = None; expr = None };
          { kind = "horizontal"; refs = [ 2 ]; value = None; expr = None }; { kind = "vertical"; refs = [ 3 ]; value = None; expr = None };
          { kind = "length"; refs = [ 0 ]; value = Some 40.; expr = None }; { kind = "length"; refs = [ 1 ]; value = Some 20.; expr = None };
          { kind = "hdistance"; refs = [ 0; 4 ]; value = Some 20.; expr = None }; { kind = "vdistance"; refs = [ 0; 4 ]; value = Some 10.; expr = None };
          { kind = "radius"; refs = [ 0 ]; value = Some 4.; expr = None } ];
    loops = [ Sketch_desc.[ P 0; P 1; P 2; P 3 ] ] }

let r x = Float.round (x *. 1e6) /. 1e6 +. 0.

let%expect_test "résolution et code" =
  (match Sketch_desc.solve rect_trou with
  | Error e -> print_endline e
  | Ok s ->
      Printf.printf "dof=%d redondantes=%d rayon=%g\n" s.dof s.redundant (r s.radii.(0));
      Array.iter (fun (p : Geom.V2.t) -> Printf.printf "(%g, %g) " (r p.x) (r p.y)) s.points;
      print_newline ());
  print_string (Sketch_desc.to_code rect_trou);
  [%expect {|
    dof=0 redondantes=0 rayon=4
    (0, 0) (40, 0) (40, 20) (0, 20) (20, 10)
        let open Sketch.Syntax in
        let* p0 = Sketch.point ~fixed:true 0. 0.
        and* p1 = Sketch.point 38. 1.
        and* p2 = Sketch.point 41. 22.
        and* p3 = Sketch.point 1. 19.
        and* p4 = Sketch.point 20. 12.
        in
        let* l0 = Sketch.line p0 p1
        and* l1 = Sketch.line p1 p2
        and* l2 = Sketch.line p2 p3
        and* l3 = Sketch.line p3 p0
        in
        let* c0 = Sketch.circle p4 3.
        in
        let+ () =
          Sketch.constrain
            Sketch.[ horizontal l0;
                     vertical l1;
                     horizontal l2;
                     vertical l3;
                     length l0 40.;
                     length l1 20.;
                     hdistance p0 p4 20.;
                     vdistance p0 p4 10.;
                     radius c0 4. ]
        in
        Sketch.(loop [ p0; p1; p2; p3 ] - disk c0)
    |}]

(* Une cote s'écrit telle qu'elle est tapée : Ø3.25 devenait un rayon de 1.62, donc un trou de 3.24. *)
let%expect_test "cotes au millième" =
  let d = { rect_trou with circles = [| (4, 1.625) |];
            constraints = Sketch_desc.[ { kind = "radius"; refs = [ 0 ]; value = Some 1.625; expr = None };
              { kind = "length"; refs = [ 0 ]; value = Some 123.4567; expr = None }; { kind = "hdistance"; refs = [ 0; 4 ]; value = Some (-0.125); expr = None } ] } in
  let mots = String.split_on_char '\n' (Sketch_desc.to_code d) |> List.map String.trim in
  List.iter (fun l -> if String.contains l ']' || String.contains l ';' then print_endline l) mots;
  [%expect {|
    Sketch.[ radius c0 1.625;
    length l0 123.4567;
    hdistance p0 p4 (-0.125) ]
    Sketch.(loop [ p0; p1; p2; p3 ] - disk c0) |}]

let%expect_test "erreurs de description" =
  let bad k refs = { rect_trou with constraints = [ { Sketch_desc.kind = k; refs; value = None; expr = None } ] } in
  List.iter
    (fun d -> match Sketch_desc.solve d with Ok _ -> print_endline "ok ?" | Error e -> print_endline e)
    [ bad "length" [ 0 ]; bad "horizontal" [ 9 ]; bad "tangent" [ 0 ]; bad "glisse" [];
      { rect_trou with loops = [ Sketch_desc.[ P 0; P 1 ] ] } ];
  [%expect {|
    contrainte length : valeur manquante
    contrainte horizontal : références invalides
    contrainte tangent : références invalides
    contrainte inconnue : glisse
    boucle invalide
    |}]

(* Oblong (slot) : deux demi-cercles de rayon 5 aux centres p0 et p1, reliés par
   deux segments implicites. Les arcs vont du haut au bas (gauche) et du bas au haut (droite). *)
let oblong : Sketch_desc.t =
  { points = [| (0., 0., true); (30., 0., true); (0., 5., false); (0., -5., false); (30., -5., false); (30., 5., false) |];
    lines = [| (3, 4); (5, 2) |];
    circles = [||];
    arcs = [| (0, 2, 3, None); (1, 4, 5, None) |]; ellipses = [||];
    constraints =
      Sketch_desc.
        [ { kind = "arc_radius"; refs = [ 0 ]; value = Some 5.; expr = None }; { kind = "tangent_arc"; refs = [ 0; 0 ]; value = None; expr = None };
          { kind = "tangent_arc"; refs = [ 0; 1 ]; value = None; expr = None }; { kind = "tangent_arc"; refs = [ 1; 1 ]; value = None; expr = None } ];
    loops = [ Sketch_desc.[ A 0; A 1 ] ] }

let%expect_test "oblong : arcs dans un contour" =
  (match Sketch_desc.solve oblong with
  | Error e -> print_endline e
  | Ok s -> (
      Printf.printf "dof %d\n" s.dof;
      match Profile.view s.profile with
      | Polygon ps ->
          let n = List.length ps and area = ref 0. in
          List.iteri (fun i (a : Geom.V2.t) -> area := !area +. Geom.V2.cross a (List.nth ps ((i + 1) mod n))) ps;
          Printf.printf "%d sommets, aire %.1f (exacte %.1f)\n" n (!area /. 2.) ((30. *. 10.) +. (Float.pi *. 25.))
      | _ -> print_endline "pas un polygone"));
  print_string (Sketch_desc.to_code ~indent:0 oblong |> String.split_on_char '\n' |> List.filteri (fun i _ -> i >= 10) |> String.concat "\n");
  [%expect {|
    dof 2
    74 sommets, aire 378.4 (exacte 378.5)
    in
    let* a0 = Sketch.arc p0 p2 p3
    and* a1 = Sketch.arc p1 p4 p5
    in
    let+ () =
      Sketch.constrain
        Sketch.[ arc_radius a0 5.;
                 tangent_arc l0 a0;
                 tangent_arc l0 a1;
                 tangent_arc l1 a1 ]
    in
    Sketch.(path [ along a0; along a1 ])
    |}]

let%expect_test "symétrie : point reflété par rapport à une droite" =
  let d : Sketch_desc.t =
    { points = [| (0., 0., true); (0., 10., true); (3., 4., true); (-1., 5., false) |];
      lines = [| (0, 1) |]; circles = [||]; arcs = [||]; ellipses = [||];
      constraints = [ { kind = "symmetric"; refs = [ 2; 3; 0 ]; value = None; expr = None } ];
      loops = [] }
  in
  (match Sketch_desc.solve d with
  | Ok s -> Printf.printf "(%.3f, %.3f) dof %d\n" s.points.(3).x s.points.(3).y s.dof
  | Error e -> print_endline e);
  [%expect {| (-3.000, 4.000) dof 0 |}]

(* Cadre : un carré de 20 et, dedans, son décalé de 3 (lignes parallèles à distance 3) :
   la boucle intérieure est un trou (profondeur 1). Aire : 400 - 14² = 204. *)
let%expect_test "boucles imbriquées et décalage" =
  let d : Sketch_desc.t =
    { points =
        [| (0., 0., true); (20., 0., true); (20., 20., true); (0., 20., true);
           (3.5, 3.5, false); (16., 3., false); (16.5, 17., false); (3., 16., false) |];
      lines = [| (0, 1); (1, 2); (2, 3); (3, 0); (4, 5); (5, 6); (6, 7); (7, 4) |];
      circles = [||]; arcs = [||]; ellipses = [||];
      constraints =
        List.concat
          (List.init 4 (fun i ->
               Sketch_desc.
                 [ { kind = "parallel"; refs = [ i; i + 4 ]; value = None; expr = None };
                   { kind = "point_line_distance"; refs = [ 4 + i; i ]; value = Some 3.; expr = None } ]));
      loops = Sketch_desc.[ [ P 0; P 1; P 2; P 3 ]; [ P 4; P 5; P 6; P 7 ] ] }
  in
  (match Sketch_desc.solve d with
  | Error e -> print_endline e
  | Ok s ->
      let rec area p =
        match Profile.view p with
        | Polygon ps ->
            let n = List.length ps in
            Float.abs (List.fold_left ( +. ) 0. (List.mapi (fun i (a : Geom.V2.t) -> Geom.V2.cross a (List.nth ps ((i + 1) mod n))) ps)) /. 2.
        | Difference (a, b) -> area a -. area b
        | Union (a, b) -> area a +. area b
        | _ -> nan
      in
      Printf.printf "dof %d, aire %.1f\n" s.dof (area s.profile));
  print_string (String.concat "\n" (List.filter (fun l -> String.length l > 0 && l.[0] = 'S') (String.split_on_char '\n' (Sketch_desc.to_code ~indent:0 d))));
  [%expect {|
    dof 0, aire 204.0
    Sketch.(loop [ p0; p1; p2; p3 ] - loop [ p4; p5; p6; p7 ])
    |}]

let%expect_test "cote liée à un paramètre : expression écrite telle quelle" =
  let d =
    { rect_trou with
      constraints =
        [ { Sketch_desc.kind = "length"; refs = [ 0 ]; value = Some 30.; expr = Some "largeur /. 2." } ] }
  in
  String.split_on_char '\n' (Sketch_desc.to_code ~indent:0 d)
  |> List.filter (fun l -> String.length l > 0 && (String.contains l '[' || String.contains l 'l' && String.sub l 0 3 = "Ske"))
  |> List.iter print_endline;
  [%expect {|
        Sketch.[ length l0 (largeur /. 2.) ]
    Sketch.(loop [ p0; p1; p2; p3 ] - disk c0)
    |}]

(* Goutte : courbe lisse fermée par quatre points ; aire proche du losange arrondi. *)
let%expect_test "courbe lisse fermée (spline)" =
  let d : Sketch_desc.t =
    { points = [| (0., 0., true); (20., 0., true); (20., 20., true); (0., 20., true) |];
      lines = [||]; circles = [||]; arcs = [||]; ellipses = [||]; constraints = [];
      loops = Sketch_desc.[ [ S [ 0; 1; 2; 3; 0 ] ] ] }
  in
  (match Sketch_desc.solve d with
  | Error e -> print_endline e
  | Ok s -> (
      match Profile.view s.profile with
      | Polygon ps ->
          let n = List.length ps and area = ref 0. in
          List.iteri (fun i (a : Geom.V2.t) -> area := !area +. Geom.V2.cross a (List.nth ps ((i + 1) mod n))) ps;
          Printf.printf "%d sommets, aire %.0f\n" n (Float.abs !area /. 2.)
      | _ -> print_endline "?"));
  print_string (List.nth (String.split_on_char '\n' (Sketch_desc.to_code ~indent:0 d)) 7);
  [%expect {|
    32 sommets, aire 544
    Sketch.(path [ spline [ p0; p1; p2; p3; p0 ] ])
    |}]

let%expect_test "ellipse : région et code" =
  let d : Sketch_desc.t =
    { points = [| (0., 0., true); (10., 0., true) |]; lines = [||]; circles = [||]; arcs = [||];
      ellipses = [| (0, 1, 5.) |]; constraints = []; loops = [] }
  in
  (match Sketch_desc.solve d with
  | Error e -> print_endline e
  | Ok s -> (
      match Profile.view s.profile with
      | Polygon ps ->
          let n = List.length ps and area = ref 0. in
          List.iteri (fun i (a : Geom.V2.t) -> area := !area +. Geom.V2.cross a (List.nth ps ((i + 1) mod n))) ps;
          Printf.printf "aire %.1f (π·10·5 = %.1f)\n" (Float.abs !area /. 2.) (Float.pi *. 50.)
      | _ -> print_endline "?"));
  String.split_on_char '\n' (Sketch_desc.to_code ~indent:0 d)
  |> List.filter (fun l -> String.length l > 6 && (String.sub l 0 6 = "let* e" || String.sub l 0 6 = "Sketch"))
  |> List.iter print_endline;
  [%expect {|
    aire 156.8 (π·10·5 = 157.1)
    let* e0 = Sketch.ellipse p0 p1 5.
    Sketch.(oval e0)
    |}]

let%expect_test "régions : cercles concentriques (bague), contour dans un cercle" =
  let c = Sketch_desc.{ kind = "radius"; refs = [ 0 ]; value = Some 25.; expr = None } in
  let bague : Sketch_desc.t =
    { points = [| (0., 0., true) |]; lines = [||]; circles = [| (0, 25.); (0, 10.) |]; arcs = [||]; ellipses = [||];
      constraints = [ c; { c with refs = [ 1 ]; value = Some 10. } ]; loops = [] }
  in
  let carre_dans_cercle : Sketch_desc.t =
    { points = [| (0., 0., true); (-5., -5., true); (5., -5., true); (5., 5., true); (-5., 5., true) |];
      lines = [| (1, 2); (2, 3); (3, 4); (4, 1) |]; circles = [| (0, 25.) |]; arcs = [||]; ellipses = [||];
      constraints = [ c ]; loops = Sketch_desc.[ [ P 1; P 2; P 3; P 4 ] ] }
  in
  let code d = List.filter (fun l -> String.length l > 0 && l.[0] = 'S') (String.split_on_char '\n' (Sketch_desc.to_code ~indent:0 d)) in
  List.iter print_endline (code bague @ code carre_dans_cercle @ code rect_trou);
  [%expect {|
    Sketch.(disk c0 - disk c1)
    Sketch.(disk c0 - loop [ p1; p2; p3; p4 ])
    Sketch.(loop [ p0; p1; p2; p3 ] - disk c0)
    |}]

let%expect_test "régions d'un profil d'esquisse (Profile.regions)" =
  let rec show p =
    match Profile.view p with
    | Polygon ps -> Printf.sprintf "poly%d" (List.length ps)
    | Translate (_, c) -> show c
    | Circle r -> Printf.sprintf "disque%g" r
    | Difference (a, b) -> Printf.sprintf "(%s - %s)" (show a) (show b)
    | Union (a, b) -> Printf.sprintf "(%s + %s)" (show a) (show b)
    | _ -> "?"
  in
  let d r = Profile.translate (Geom.V2.v 0. 0.) (Profile.circle ~r) in
  let sq = Profile.rect ~center:true ~w:200. ~h:200. () in
  (* Practical 3 : contour extérieur, Ø20, Ø8 ; profil par défaut : contour − Ø20 + Ø8. *)
  let p = Profile.(union (difference sq (d 10.)) (d 4.)) in
  List.iter (fun r -> print_endline (show r)) (Profile.regions p);
  print_endline (show (Profile.region 1 p));
  (try ignore (Profile.region 3 p) with Invalid_argument m -> print_endline m);
  print_endline (string_of_int (List.length (Profile.regions (Profile.offset 1. sq))));
  [%expect {|
    (poly4 - disque10)
    (disque10 - disque4)
    disque4
    (disque10 - disque4)
    Profile.region 3 : le profil a 3 région(s)
    1
    |}]

let%expect_test "régions voisines (faces d'un dessin découpé) : aucune n'est un trou de l'autre" =
  let p xs = Profile.polygon (List.map (fun (x, y) -> Geom.V2.v x y) xs) in
  let a = p [ (0., 0.); (10., 0.); (10., 10.); (0., 10.) ] and b = p [ (10., 0.); (20., 0.); (20., 10.); (10., 10.) ] in
  Printf.printf "%d régions\n" (List.length (Profile.regions (Profile.union a b)));
  List.iter (fun r -> print_endline (match Profile.view r with Polygon _ -> "polygone" | _ -> "autre")) (Profile.regions (Profile.union a b));
  [%expect {|
    2 régions
    polygone
    polygone
    |}]

(* Grande esquisse (roue à 10 dents cotée) : déclarations et contraintes par paquets de 30,
   sinon le compilateur OCaml du navigateur déborde de sa pile. *)
let%expect_test "longues listes écrites par paquets" =
  let n = 70 in
  let d : Sketch_desc.t =
    { points = Array.init n (fun i -> (Float.of_int i, 0., i = 0));
      lines = Array.init (n - 1) (fun i -> (i, i + 1)); circles = [||]; arcs = [||]; ellipses = [||];
      constraints = List.init (n - 1) (fun i -> { Sketch_desc.kind = "horizontal"; refs = [ i ]; value = None; expr = None });
      loops = [] }
  in
  let code = String.split_on_char '\n' (Sketch_desc.to_code ~indent:0 d) in
  let count p = List.length (List.filter p code) in
  let starts s l = String.length l >= String.length s && String.sub l 0 (String.length s) = s in
  Printf.printf "let* %d, constrain %d, let+ %d, and* %d\n" (count (starts "let* ")) (count (starts "  Sketch.constrain"))
    (count (starts "let+ ")) (count (starts "and* "));
  (match Sketch_desc.solve d with Ok s -> Printf.printf "dof %d\n" s.dof | Error e -> print_endline e);
  [%expect {|
    let* 8, constrain 3, let+ 1, and* 133
    dof 69
    |}]

(* Nez de l'avion du Black Book ch. 9 : quart d'ellipse (37,5 × 10) fermé par deux lignes. *)
let%expect_test "arc d'ellipse : quart, tangentes" =
  let d =
    { Sketch_desc.points = [| (0., 0., true); (-37.5, 0., true); (0., 9., false) |]; lines = [| (1, 0); (0, 2) |]; circles = [||];
      arcs = [| (0, 2, 1, Some 0) |]; ellipses = [| (0, 1, 10.) |];
      constraints = [ { Sketch_desc.kind = "vertical"; refs = [ 1 ]; value = None; expr = None } ]; loops = [ [ P 0; A 0 ] ] }
  in
  let show d =
    match Sketch_desc.solve d with
    | Error e -> print_endline e
    | Ok s ->
        let area = match Cad.Profile.view s.profile with Polygon ps -> Cad.Loft.area (Array.of_list ps) | _ -> nan in
        Printf.printf "aire %.2f, ddl %d, redondantes %d" area s.dof s.redundant;
        Array.iter (fun (p : Geom.V2.t) -> Printf.printf " (%.3f, %.3f)" p.x p.y) s.points;
        print_newline ()
  in
  show d;
  print_string (Sketch_desc.to_code d);
  (* Aile : ellipse 10 × 2 en x = 50, deux tangentes menées de (67, 0) : contacts en x = 50 + 100/17. *)
  let c kind refs = { Sketch_desc.kind; refs; value = None; expr = None } in
  show
    { Sketch_desc.points = [| (50., 0., true); (40., 0., true); (67., 0., true); (55., 1.7, false); (55., -1.7, false) |];
      lines = [| (2, 3); (4, 2) |]; circles = [||]; arcs = [| (0, 3, 4, Some 0) |]; ellipses = [| (0, 1, 2.) |];
      constraints = [ c "tangent_ellipse" [ 0; 0; 3 ]; c "tangent_arc" [ 1; 0 ] ]; loops = [ [ P 2; A 0 ] ] };
  [%expect {|
    aire 294.15, ddl 0, redondantes 0 (0.000, 0.000) (-37.500, 0.000) (0.000, 10.000)
        let open Sketch.Syntax in
        let* p0 = Sketch.point ~fixed:true 0. 0.
        and* p1 = Sketch.point ~fixed:true (-37.5) 0.
        and* p2 = Sketch.point 0. 9.
        in
        let* l0 = Sketch.line p1 p0
        and* l1 = Sketch.line p0 p2
        in
        let* e0 = Sketch.ellipse p0 p1 10.
        in
        let* a0 = Sketch.oval_arc e0 p2 p1
        in
        let+ () =
          Sketch.constrain
            Sketch.[ vertical l1 ]
        in
        Sketch.(path [ pt p0; along a0 ])
    aire 71.43, ddl 0, redondantes 0 (50.000, 0.000) (40.000, 0.000) (67.000, 0.000) (55.882, 1.617) (55.882, -1.617)
    |}]

let%expect_test "Profile.path : tracé, trous (pair-impair), erreurs" =
  let rec show q = match Profile.view q with
    | Profile.Polygon ps -> Printf.sprintf "%d pts" (List.length ps)
    | Union (a, b) -> Printf.sprintf "(%s + %s)" (show a) (show b)
    | Difference (a, b) -> Printf.sprintf "(%s - %s)" (show a) (show b)
    | _ -> "?" in
  let p s = match Profile.path s with q -> print_endline (show q) | exception Invalid_argument m -> print_endline m in
  p "M0 0L10,0 10 10 0 10Z";
  (* cadre (5 points), îlot dans le trou, et un triangle à part *)
  p "M 0 0 L 20 0 20 20 10 25 0 20 Z M 5 5 L 15 5 15 15 5 15 Z M 8 8 L 12 8 10 12 Z M 30 0 40 0 35 -1.5e1";
  assert (Profile.equal (Profile.path "M0 0 1 0 0 1") (Profile.polygon Geom.V2.[ v 0. 0.; v 1. 0.; v 0. 1. ]));
  let ccw s = match Profile.view (Profile.path s) with Polygon (a :: b :: c :: _) -> Geom.V2.(cross (sub b a) (sub c b)) > 0. | _ -> false in
  assert (ccw "M 0 0 1 0 0 1" && ccw "M 0 0 0 1 1 0");
  List.iter p [ ""; "M 0 0 L 1 0 Z"; "L 0 0 1 1 2 2"; "M 0 0 C 1 1 2 2 3 3"; "M 0 0 1 0 0 1 5" ];
  [%expect {|
    4 pts
    (((5 pts - 4 pts) + 3 pts) + 3 pts)
    Profile.path : aucun contour
    Profile.path : un contour a moins de trois points
    Profile.path : M ou L sans point, ou L avant M
    Profile.path : « C » n'est ni un nombre, ni M, L ou Z
    Profile.path : point incomplet, ou qui ne suit pas M : « 5 » |}]

(* Un paramètre nommé comme une fonction de [Sketch] ou comme un élément garde son sens dans une cote. *)
let%expect_test "paramètres masqués" =
  let cote = function
    | { Sketch_desc.kind = "length"; refs = [ 0 ]; _ } as c -> { c with expr = Some "angle /. 2." }
    | { kind = "length"; _ } as c -> { c with expr = Some "l1" }
    | c -> c
  in
  print_string (Sketch_desc.to_code { rect_trou with constraints = List.map cote rect_trou.constraints });
  [%expect {|
    let open Sketch.Syntax in
    let* p0 = Sketch.point ~fixed:true 0. 0.
    and* p1 = Sketch.point 38. 1.
    and* p2 = Sketch.point 41. 22.
    and* p3 = Sketch.point 1. 19.
    and* p4 = Sketch.point 20. 12.
    in
    let* l0 = Sketch.line p0 p1
    and* l1_ = Sketch.line p1 p2
    and* l2 = Sketch.line p2 p3
    and* l3 = Sketch.line p3 p0
    in
    let* c0 = Sketch.circle p4 3.
    in
    let+ () =
      Sketch.constrain
        [ Sketch.horizontal l0;
          Sketch.vertical l1_;
          Sketch.horizontal l2;
          Sketch.vertical l3;
          Sketch.length l0 (angle /. 2.);
          Sketch.length l1_ (l1);
          Sketch.hdistance p0 p4 20.;
          Sketch.vdistance p0 p4 10.;
          Sketch.radius c0 4. ]
    in
    Sketch.(loop [ p0; p1; p2; p3 ] - disk c0) |}]

let%expect_test "noms de Sketch" =
  let ic = open_in_bin "../src/core/sketch.mli" in
  let s = really_input_string ic (in_channel_length ic) in
  close_in ic;
  let vals =
    List.filter_map
      (fun l -> if String.length l > 4 && String.sub l 0 4 = "val " && l.[4] <> '(' then Some (List.nth (String.split_on_char ' ' l) 1) else None)
      (String.split_on_char '\n' s)
  in
  print_endline (String.concat " " (List.filter (fun n -> not (List.mem n Sketch_desc.reserved)) vals));
  [%expect {| |}]
