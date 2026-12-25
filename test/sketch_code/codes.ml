(* Codes d'esquisse écrits à la main, et les gestes qu'on y fait. *)
open Gestes

let trou = disk 25. 8. 2.

(* Esquisse de l'éditeur, retouchée : commentaires, noms, expression, cote alignée. *)
let retouchee = {|open Cad

let model =
  let%param largeur = 60. in
  let marge = 10. in
  let plan1 = Geom.Plane.xy in
  let%sketch contour =
    let open Sketch.Syntax in
    (* le coin d'appui *)
    let* coin = Sketch.point ~fixed:true 0. 0.
    and* p1 = Sketch.point 60. 40. (* en haut à droite *)
    and* p2 = Sketch.point 60. 0.
    and* p3 = Sketch.point 0. 40.
    and* centre = Sketch.point marge (marge *. 1.5)
    in
    let* bas = Sketch.line coin p2
    and* l1 = Sketch.line p2 p1
    and* l2 = Sketch.line p1 p3
    and* l3 = Sketch.line p3 coin
    in
    let* percage = Sketch.circle centre 3. in
    let+ () =
      Sketch.constrain
        Sketch.[ horizontal bas; (* bien droit *)
                 vertical l1;
                 horizontal l2;
                 vertical l3;
                 length bas largeur; length l1 40.;
                 radius percage 3. (* vis M6 *) ]
    in
    Sketch.(loop [ coin; p2; p1; p3 ] - disk percage)
  in
  let%feat plaque = Shape.(extrude ~h:5. contour |> place plan1) in
  Doc.return plaque
|}

(* Profil dans une fonction, comme examples/patte.ml. *)
let fonction = {|open Cad

let profil ~largeur ~hauteur =
  let open Sketch.Syntax in
  let* a = Sketch.point ~fixed:true 0. 0. in
  let* b = Sketch.point 50. 0. and* c = Sketch.point 40. 20. and* d = Sketch.point 10. 20. in
  let* ab = Sketch.line a b and* bc = Sketch.line b c and* cd = Sketch.line c d and* da = Sketch.line d a in
  let+ () =
    Sketch.constrain
      Sketch.[ horizontal ab; horizontal cd; length ab largeur; vdistance a d hauteur; equal_length bc da; length cd 30. ]
  in
  Sketch.loop [ a; b; c; d ]

let model =
  let%param largeur = 50. in
  let%param epaisseur = 4. in
  let%sketch p = profil ~largeur ~hauteur:20. in
  let%feat patte = Shape.extrude ~h:epaisseur p in
  Doc.return patte
|}

(* Contour de points sans lignes, trous et contraintes faits par List.map, région pliée. *)
let calculee = {|open Cad

let grille n pas =
  let open Sketch.Syntax in
  let rec go i = if i = n then Sketch.return [] else
    let* p = Sketch.point ~fixed:true (10. +. (pas *. float i)) 10. in
    let* c = Sketch.circle p 2. in
    let+ r = go (i + 1) in
    c :: r
  in
  go 0

let model =
  let%param d = 5. in
  let%sketch p =
    let open Sketch.Syntax in
    let* a = Sketch.point ~fixed:true 0. 0. and* b = Sketch.point 40. 0. and* c = Sketch.point 40. 20. and* e = Sketch.point 0. 20. in
    let* trous = grille 3 10. in
    let+ () = Sketch.constrain (Sketch.[ distance a b 40.; distance b c 20. ] @ List.map (fun t -> Sketch.radius t (d /. 2.)) trous) in
    List.fold_left (fun r t -> Sketch.(r - disk t)) (Sketch.loop [ a; b; c; e ]) trous
  in
  let%feat s = Shape.extrude ~h:3. p in
  Doc.return s
|}

(* Toute l'esquisse vient d'un appel. *)
let appel = {|open Cad

let rect w h =
  let l = Sketch.Syntax.( let* ) in
  l (Sketch.point ~fixed:true 0. 0.) (fun a ->
  l (Sketch.point ~fixed:true w 0.) (fun b ->
  l (Sketch.point ~fixed:true w h) (fun c ->
  l (Sketch.point ~fixed:true 0. h) (fun d -> Sketch.return (Sketch.loop [ a; b; c; d ])))))

let model =
  let%sketch p = rect 40. 20. in
  let%feat s = Shape.extrude ~h:3. p in
  Doc.return s
|}

(* La dernière liaison crée le cercle ; pas de contrainte. *)
let courte = {|open Cad

let model =
  let%sketch p =
    let open Sketch.Syntax in
    let* o = Sketch.point ~fixed:true 0. 0. in
    let+ c = Sketch.circle o 12. in
    Sketch.disk c
  in
  let%feat s = Shape.extrude ~h:3. p in
  Doc.return s
|}

(* Finie par Sketch.return, avec un let ordinaire, un cercle guide hors région, un arc. *)
let rendue = {|open Cad

let model =
  let%sketch p =
    let open Sketch.Syntax in
    let* o = Sketch.point ~fixed:true 0. 0. in
    let* a = Sketch.point 10. 0. and* b = Sketch.point (-10.) 0. in
    let r = 10. in
    let* demi = Sketch.arc o a b and* base = Sketch.line b a in
    let* guide = Sketch.circle o r in
    let* () = Sketch.constrain Sketch.[ horizontal base; arc_radius demi r; radius guide 14. ] in
    Sketch.return Sketch.(path [ along demi; pt b ])
  in
  let%feat s = Shape.extrude ~h:3. p in
  Doc.return s
|}

(* Trous d'une fonction récursive, région calculée par un fold et rendue par Sketch.return. *)
let recursive = {|open Cad

let model =
  let n = 3 in
  let%sketch p =
    let open Sketch.Syntax in
    let* a = Sketch.point ~fixed:true 0. 0. and* b = Sketch.point 60. 0. and* c = Sketch.point 60. 20. and* d = Sketch.point 0. 20. in
    let rec trous i =
      if i = n then Sketch.return []
      else
        let* o = Sketch.point ~fixed:true (10. +. (20. *. float i)) 10. in
        let* t = Sketch.circle o 3. in
        let* suite = trous (i + 1) in
        Sketch.return (t :: suite)
    in
    let* trous = trous 0 in
    Sketch.return (List.fold_left (fun r t -> Sketch.(r - disk t)) (Sketch.loop [ a; b; c; d ]) trous)
  in
  let%feat s = Shape.extrude ~h:3. p in
  Doc.return s
|}

(* Paramètres nommés comme un point du code, comme les éléments que l'éditeur ajoute, ou comme une
   fonction de Sketch. *)
let masques = {|open Cad

let model =
  let%param a = 40. in
  let%param c0 = 5. in
  let%param p4 = 6. in
  let%param angle = 30. in
  let%sketch p =
    let open Sketch.Syntax in
    let* a = Sketch.point ~fixed:true 0. 0. and* b = Sketch.point 40. 0. and* c = Sketch.point 40. 20. and* d = Sketch.point 0. 20. in
    let* ab = Sketch.line a b and* bc = Sketch.line b c and* cd = Sketch.line c d and* da = Sketch.line d a in
    let+ () = Sketch.constrain Sketch.[ horizontal ab; vertical bc; horizontal cd; vertical da; length ab 40.; length bc 20. ] in
    Sketch.loop [ a; b; c; d ]
  in
  let%feat s = Shape.extrude ~h:(a +. c0 +. p4 +. angle) p in
  Doc.return s
|}

(* Sketch ouvert en entier, plusieurs listes de contraintes, région rendue entre parenthèses. *)
let ouverte = {|open Cad

let model =
  let%sketch p =
    let open Sketch in
    let open Syntax in
    let* o = point ~fixed:true 0. 0. in
    let* b = point 40. 0. in
    let* c = point 40. 20. in
    let* bas = line o b in
    let* droite = line b c in
    let* () = constrain [ horizontal bas; vertical droite ] in
    let* rond = circle b 4. in
    let* () = constrain [ length bas 40.; length droite 20.; radius rond 4.; ] in
    return (loop [ o; b; c ] + disk rond)
  in
  let%feat s = Shape.extrude ~h:3. p in
  Doc.return s
|}

(* « @@ » et « |> » plutôt que des parenthèses. *)
let operateurs = {|open Cad

let model =
  let%sketch p =
    let open Sketch.Syntax in
    let* o = Sketch.point ~fixed:true 0. 0. and* b = Sketch.point 40. 0. and* c = Sketch.point 20. 30. in
    let* bas = Sketch.line o b in
    let* () = Sketch.[ horizontal bas ] |> Sketch.constrain in
    let+ () = Sketch.constrain @@ Sketch.[ length bas 40. (* base *) ] in
    Sketch.loop @@ [ o; b; c ]
  in
  let%feat s = Shape.extrude ~h:3. p in
  Doc.return s
|}

(* Le module sous un nom court. *)
let renommee = {|open Cad
module S = Sketch

let model =
  let%sketch p =
    let open S.Syntax in
    let* o = S.point ~fixed:true 0. 0. and* b = S.point 40. 0. and* c = S.point 20. 30. in
    let* bas = S.line o b and* cote = S.line b c and* retour = S.line c o in
    let* m = S.point 20. 10. in
    let* rond = S.circle m 3. in
    let* () = S.(constrain [ horizontal bas; length bas 40. ]) in
    let+ () = S.constrain S.[ radius rond 3. ] in
    S.(loop [ o; b; c ] - disk rond)
  in
  let%feat s = Shape.extrude ~h:3. p in
  Doc.return s
|}

let all =
  [ ("retouchée", "contour", retouchee,
     [ ("cote 40 → 45", cote "length" 1 45.);
       ("cote largeur → largeur / 2", cote ~expr:"largeur /. 2." "length" 0 30.);
       ("cote largeur → 50", cote "length" 0 50.);
       ("diamètre", cote "radius" 0 4.5);
       ("cercle ajouté", trou);
       ("cercle effacé", fun t -> erase ~circles:[ 0 ] t);
       ("contrainte ôtée au début", release "horizontal" 0);
       ("contrainte ôtée à la fin", release "radius" 0);
       ("contrainte ôtée à la fin, une autre ajoutée", fun t -> t |> release "radius" 0 |> hold "equal_length" [ 0; 1 ] |> release "length" 1);
       ("rectangle ajouté dedans", rectangle (20., 20.) (30., 30.));
       ("côté effacé", fun t -> erase ~lines:[ 1 ] t);
       ("coin coupé", cut 1 1 2 (60., 35.) (55., 40.));
       ("tout effacé, un cercle à la place", fun t -> t |> erase ~points:[ 0; 1; 2; 3; 4 ] |> disk 5. 5. 8.) ]);
    ("dans une fonction", "p", fonction,
     [ ("cote 30 → 25", cote "length" 1 25.);
       ("trou ajouté", trou);
       ("cote avec un argument", fun t -> t |> cote ~expr:"largeur /. 2." "length" 1 25.);
       ("cote avec un paramètre inconnu là", fun t -> t |> cote ~expr:"epaisseur *. 5." "length" 1 20.);
       ("coin coupé", cut 1 0 1 (45., 0.) (48., 4.)) ]);
    ("calculée", "p", calculee,
     [ ("cote", cote "distance" 0 50.);
       ("cercle ajouté", disk 5. 15. 1.);
       ("longueur d'un côté sans ligne", hold ~value:22. "length" [ 2 ]);
       ("cote faite par List.map", cote "radius" 1 3.);
       ("trou de la grille effacé", fun t -> erase ~circles:[ 1 ] t);
       ("contrainte sur un trou de la grille", hold "equal_radius" [ 0; 1 ]);
       ("coin effacé", fun t -> erase ~points:[ 1 ] t) ]);
    ("appel", "p", appel,
     [ ("trou ajouté", trou);
       ("contrainte sur un point de la fonction", hold "horizontal" [ 0 ]) ]);
    ("courte", "p", courte,
     [ ("rayon coté", hold ~value:9. "radius" [ 0 ]);
       ("second cercle", disk 0. 0. 5.);
       ("remplacé par un rectangle", fun t -> t |> rectangle (1., 1.) (9., 9.) |> erase ~circles:[ 0 ]) ]);
    ("rendue", "p", rendue,
     [ ("rayon", cote "arc_radius" 0 8.);
       ("trou ajouté", disk 0. 5. 2.);
       ("guide effacé", fun t -> erase ~circles:[ 0 ] t) ]);
    ("récursive", "p", recursive,
     [ ("trou ajouté", disk 20. 10. 2.);
       ("cote d'un côté sans ligne", hold ~value:50. "length" [ 0 ]);
       ("trou effacé", fun t -> erase ~circles:[ 1 ] t) ]);
    ("masqués", "p", masques,
     [ ("rayon c0", fun t -> t |> disk 25. 8. 5. |> cote ~expr:"c0" "radius" 0 5.);
       ("rayon p4", fun t -> t |> disk 25. 8. 6. |> cote ~expr:"p4" "radius" 0 6.);
       ("cote a, qui est un point ici", cote ~expr:"a /. 2." "length" 0 20.);
       ("cote angle, fonction de Sketch", cote ~expr:"angle" "length" 0 30.) ]);
    ("ouverte", "p", ouverte,
     [ ("trou ajouté", trou);
       ("cote", cote "length" 0 50.);
       ("rond effacé", fun t -> erase ~circles:[ 0 ] t);
       ("rond effacé, coin coupé", fun t -> t |> erase ~circles:[ 0 ] |> cut 1 0 1 (36., 0.) (40., 4.)) ]);
    ("opérateurs", "p", operateurs,
     [ ("trou ajouté", trou);
       ("cote", cote "length" 0 50.);
       ("contrainte ôtée", release "horizontal" 0) ]);
    ("renommée", "p", renommee,
     [ ("trou ajouté", trou);
       ("cote", cote "length" 0 50.);
       ("coin coupé", cut 1 0 1 (36., 0.) (38., 3.));
       ("rond effacé", fun t -> erase ~circles:[ 0 ] t) ]) ]
