(* Booléens, déplacements, symétries, échelles, réseaux ; opérandes dégénérés. *)
open Gen
open Cad
open Geom

(* Petites pièces à coordonnées quelconques ou entières (faces coplanaires, arêtes communes). *)
let block =
  let coord = G.oneof [ mm (-15.) 15.; G.map float (G.int_range (-6) 6) ] and size = G.oneof [ mm 1. 20.; G.map float (G.int_range 1 8) ] in
  let base =
    G.oneof
      [ G.map3 (fun x y z -> Shape.cube (V3.v x y z)) size size size;
        G.map2 (fun r h -> Shape.cylinder ~r ~h ()) size size;
        G.map (fun r -> Shape.sphere ~r) (mm 1. 12.);
        G.map2 (fun ps h -> Shape.extrude ~h (Profile.polygon ps)) (star 3. 12.) size ]
  in
  let* s = base in
  let* p = G.map3 V3.v coord coord coord in
  let+ f = G.oneof [ G.return Frame.world; frame 0. ] in
  Shape.(translate p (place f s))

let show s =
  let b = Buffer.create 100 in
  let rec go s =
    match Shape.view s with
    | Shape.Empty -> Buffer.add_string b "vide"
    | Cube { size; _ } -> Buffer.add_string b ("cube" ^ p3 size)
    | Cylinder { r; h; _ } -> Printf.bprintf b "cyl r=%h h=%h" r h
    | Sphere r -> Printf.bprintf b "sph %h" r
    | Extrude { profile; h; _ } -> Printf.bprintf b "extr h=%h %s" h (match Profile.view profile with Polygon ps -> pts ps | _ -> "?")
    | Place (f, a) -> Printf.bprintf b "[%s " (Format.asprintf "%a" Frame.pp f); go a; Buffer.add_char b ']'
    | Union (a, c) -> bin a "+" c
    | Difference (a, c) -> bin a "-" c
    | Intersection (a, c) -> bin a "*" c
    | _ -> Buffer.add_string b "?"
  and bin a o c = Buffer.add_char b '('; go a; Buffer.add_string b o; go c; Buffer.add_char b ')' in
  go s; Buffer.contents b

let show2 (a, b) = show a ^ "\n  et " ^ show b
let tree =
  G.sized_size (G.int_range 1 5) (G.fix (fun self n ->
      if n <= 1 then block
      else G.map3 (fun k a b -> Shape.(match k with 0 | 1 -> a + b | 2 -> a - b | _ -> a * b)) (G.int_range 0 3) (self (n / 2)) (self (n - (n / 2)))))

let run () =
  prop ~count:150 "inclusion-exclusion, a - b et a * b découpent a" ~print:show2 (G.pair block block)
    (fun (a, b) ->
      let va = vol a and vb = vol b and vi = vol Shape.(a * b) in
      near ~abs:1e-3 "union" (sound "union" Shape.(a + b)) (va +. vb -. vi);
      near ~abs:1e-3 "différence" (vol Shape.(a - b)) (va -. vi);
      near ~abs:1e-3 "a * b = b * a" (vol Shape.(b * a)) vi;
      near ~abs:1e-3 "recollement" (vol Shape.((a - b) + (a * b))) va;
      (* Couper deux fois par le même outil : 1 cas sur 500 garde une écaille, au pire 0,01 mm³. *)
      near ~abs:2e-2 "(a - b) * b" (vol Shape.((a - b) * b)) 0.);
  (* Deux extrusions du même profil : les parois se confondent sur toute leur hauteur. L'aire dit
     s'il reste une feuille sans épaisseur, que le volume ne voit pas (défaut de Manifold 3.2.1). *)
  prop ~count:100 "parois confondues : rien ne reste entre les deux plaques"
    ~print:(fun ((ps, f), (h, g)) -> Printf.sprintf "%s h=%h g=%h %s" (pts ps) h g (Format.asprintf "%a" Frame.pp f))
    G.(pair (pair (oneof [ star 5. 30.; convex 5. 30. ]) (oneof [ return Frame.world; frame 50. ])) (pair (mm 1. 20.) (mm 21. 60.)))
    (fun ((ps, f), (h, g)) ->
      let slab h = Shape.(place f (translate (V3.v 0. 0. (-.h /. 2.)) (extrude ~h (Profile.polygon ps)))) in
      let plates = Shape.(slab g - slab h) and side = perimeter ps in
      near ~rel:1e-6 "volume" (sound "plaques" plates) (area ps *. (g -. h));
      near ~rel:1e-6 "aire des plaques" (surface plates) ((4. *. area ps) +. (side *. (g -. h)));
      if List.length (Mesh.split (K.to_mesh (solid plates))) <> 2 then fail "plaques encore reliées";
      near ~rel:1e-6 "aire une fois rebouché" (surface Shape.(plates + slab h)) ((2. *. area ps) +. (side *. g));
      if not (K.is_empty (solid Shape.(slab h - slab g))) then fail "le petit moins le grand n'est pas vide");
  prop ~count:150 "arbres de booléens : toujours fermés" ~print:show tree
    (fun s -> if not (K.is_empty (solid s)) && vol s > 1e-3 then ignore (sound "arbre" s));
  prop "déplacement : volume, et aller-retour" ~print:(fun (s, f) -> show s ^ Format.asprintf " %a" Frame.pp f) (G.pair tree (frame 200.))
    (fun (s, f) ->
      let v = vol s in
      near ~abs:1e-3 "volume" (vol (Shape.place f s)) v;
      if v > 1e-3 then bbox_near ~eps:1e-4 "retour" (K.bbox (solid Shape.(place (Frame.inverse f) (place f s)))) (K.bbox (solid s)));
  prop "déplacer les deux opérandes ou le résultat" ~print:(fun ((a, b), f) -> show2 (a, b) ^ Format.asprintf " %a" Frame.pp f)
    G.(pair (pair block block) (frame 100.))
    (fun ((a, b), f) -> near ~abs:1e-2 "différence" (vol Shape.(place f a - place f b)) (vol Shape.(a - b)));
  prop "symétrie : volume, involution, reste orienté" ~print:(fun (s, n) -> show s ^ p3 n) (G.pair block dir)
    (fun (s, normal) ->
      let m = Shape.mirror ~normal s in
      near ~abs:1e-4 "volume" (sound "miroir" m) (vol s);
      bbox_near ~eps:1e-4 "double" (K.bbox (solid (Shape.mirror ~normal m))) (K.bbox (solid s)));
  prop "échelle : |fx fy fz|, facteurs négatifs compris" ~print:(fun (s, f) -> show s ^ p3 f)
    G.(pair block (let f = oneof [ mm 0.1 5.; map Float.neg (mm 0.1 5.) ] in map3 V3.v f f f))
    (fun (s, f) -> near ~abs:1e-3 "volume" (sound "échelle" (Shape.scale f s)) (vol s *. Float.abs (f.x *. f.y *. f.z)));
  prop "réseau rectangulaire disjoint : n fois le volume" ~print:(fun (s, (n, m)) -> Printf.sprintf "%s %dx%d" (show s) n m)
    G.(pair block (pair (int_range 1 5) (int_range 1 4)))
    (fun (s, (n, m)) ->
      let sz = Bbox.size (K.bbox (solid s)) in
      let copies = List.concat (List.init n (fun i -> List.init m (fun j -> Shape.translate (V3.v (float i *. (sz.x +. 1.)) (float j *. (sz.y +. 1.)) 0.) s))) in
      near ~abs:1e-3 "volume" (sound "réseau" (Shape.union copies)) (float (n * m) *. vol s));
  prop "réseau circulaire de perçages : n trous" ~print:(fun (n, r) -> Printf.sprintf "n=%d r=%h" n r) G.(pair (int_range 1 24) (mm 0.3 2.))
    (fun (n, r) ->
      let hole = Shape.(translate (V3.v 20. 0. (-1.)) (cylinder ~r ~h:7. ())) in
      let holes = Shape.union (List.init n (fun i -> Shape.rotate ~axis:V3.ez ~deg:(360. *. float i /. float n) hole)) in
      let plate = Shape.cylinder ~r:30. ~h:5. () in
      let s = Shape.(plate - holes) in
      near "volume" (sound "plaque" s) (vol plate -. (float n *. ngon_area r *. 5.));
      if K.genus (solid s) <> n then fail "genre %d" (K.genus (solid s)));
  (* Une feature réduite à rien (cote à 0) ne doit pas emporter le reste de la pièce. *)
  let sq = Profile.rect ~w:5. ~h:5. () in
  let degenerate =
    Shape.[ ("cube 0", cube (V3.v 0. 5. 5.)); ("cube nul", cube V3.zero); ("cube négatif", cube (V3.v 5. (-5.) 5.));
            ("cylindre r 0", cylinder ~r:0. ~h:5. ()); ("cylindre h 0", cylinder ~r:5. ~h:0. ()); ("cylindre r < 0", cylinder ~r:(-3.) ~h:5. ());
            ("sphère 0", sphere ~r:0.); ("extrusion 0", extrude ~h:0. sq); ("extrusion < 0", extrude ~h:(-2.) sq);
            ("disque 0", extrude ~h:2. (Profile.circle ~r:0.)); ("disque < 0", extrude ~h:2. (Profile.circle ~r:(-3.)));
            ("profil vide", extrude ~h:2. (Profile.difference sq sq)); ("profil plat", extrude ~h:2. (Profile.rect ~w:0. ~h:5. ()));
            ("sans point", extrude ~h:2. (Profile.polygon [])); ("révolution 0°", revolve ~deg:0. sq);
            ("révolution à gauche de l'axe", revolve (Profile.translate (V2.v (-9.) 0.) sq)); ("révolution vide", revolve (Profile.difference sq sq));
            ("échelle 0", scale (V3.v 1. 0. 1.) (cube (V3.v 5. 5. 5.))); ("échelle 0 partout", scale V3.zero (cube (V3.v 5. 5. 5.)));
            ("dépouille h 0", extrude ~taper:5. ~h:0. sq); ("dépouille plate", extrude ~taper:5. ~h:3. (Profile.rect ~w:0. ~h:5. ()));
            ("balayage nul", sweep sq [ V3.zero; V3.zero ]); ("lissage à une section", loft [ (Plane.xy, sq) ]);
            ("lissage plat", loft [ (Plane.xy, sq); (Plane.xy, sq) ]); ("coque du vide", shell ~t:1. ~openings:[] empty);
            ("nan", cube (V3.v Float.nan 5. 5.)); ("nan h", extrude ~h:Float.nan sq); ("infini", cube (V3.v infinity 5. 5.)); ("cylindre nan", cylinder ~r:Float.nan ~h:2. ());
            ("filet négatif", extrude ~h:3. (Profile.offset (-10.) sq)) ]
  in
  let base = Shape.translate (V3.v 1. 1. 1.) (Shape.cube (V3.v 10. 10. 10.)) in
  List.iter
    (fun (name, d) ->
      match
        [ ("vide", K.is_empty (solid d) && vol d = 0.); ("boîte vide", Bbox.is_empty (K.bbox (solid d))); ("maillage vide", Mesh.n_triangles (K.to_mesh (solid d)) = 0);
          ("a + d", Float.abs (vol Shape.(base + d) -. 1000.) < 1e-6); ("d + a", Float.abs (vol Shape.(d + base) -. 1000.) < 1e-6);
          ("a - d", Float.abs (vol Shape.(base - d) -. 1000.) < 1e-6); ("a * d", vol Shape.(base * d) = 0.) ]
        |> List.filter (fun (_, b) -> not b)
      with
      | [] -> incr passed
      | l -> incr failures; Printf.printf "ÉCHEC, dégénéré, %s : %s\n%!" name (String.concat ", " (List.map fst l))
      | exception e -> incr failures; Printf.printf "ÉCHEC, dégénéré, %s : exception %s\n%!" name (Printexc.to_string e))
    degenerate
