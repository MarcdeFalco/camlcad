(* Géométrie des pièces de Cad_parts, exécutée contre un noyau. *)
module Make (K : Cad.Kernel.S) = struct
  module E = Cad.Eval.Make (K)

  let c = E.create ()
  let solid s = E.solid c s
  let vol s = K.volume (solid s)
  let near eps a b = Float.abs (a -. b) <= eps
  let check name ok = Printf.printf "%-60s %s\n" name (if ok then "ok" else "ÉCHEC")
  let bbox s = K.bbox (solid s)
  let disc d h = Float.pi *. d *. d /. 4. *. h

  (* Bossage de vissage. *)
  let () =
    let open Cad_parts in
    let simple = Boss.post ~d:3. ~h:10. () in
    check "bossage M3 : percé de part en part (genre 1)" (K.genus (solid simple) = 1);
    check "bossage M3 : volume (8,5² − 2,5²) à 1 %" (near 5. (vol simple) (disc 8.5 10. -. disc 2.5 10.));
    let borgne = Boss.post ~fit:Insert ~depth:6. ~d:3. ~h:10. () in
    check "bossage à insert : borgne (genre 0)" (K.genus (solid borgne) = 0);
    check "bossage à insert : volume" (near 8. (vol borgne) (disc 10. 10. -. disc 4. 6.));
    let nerv = Boss.post ~ribs:4 ~d:3. ~h:10. () in
    let bb = bbox nerv in
    check "bossage nervuré : une seule pièce, posée sur z = 0"
      (K.genus (solid nerv) = 1 && near 1e-6 bb.min.z 0. && near 1e-6 bb.max.z 10.);
    check "bossage nervuré : nervures de 4,25 de débord"
      (near 0.01 bb.max.x 8.5 && near 0.01 bb.min.y (-8.5) && vol nerv > vol simple +. 50.)

  (* Clip : crochet et logement dans leur position d'assemblage (faces en contact en z = 0). *)
  let () =
    let open Cad_parts in
    let open Cad in
    let v = Geom.V3.v in
    List.iter
      (fun catch ->
        let name s = Printf.sprintf "clip à %g° : %s" catch s in
        let w = 6. and l = 15. and t = 1.5 and d = 1. in
        let crochet = Snap.hook ~catch ~w ~l ~t ~d () in
        let bloc = Shape.translate (v (-10.) (-10.) (-20.)) (Shape.cube (v 20. 20. 20.)) in
        let femelle = Shape.(rotate ~axis:Geom.V3.ey ~deg:180. (bloc - Snap.socket ~catch ~w ~l ~t ~d ())) in
        let choc dy dz = vol Shape.(translate (v 0. dy dz) crochet * femelle) in
        let bb = bbox crochet in
        check (name "crochet d'un seul tenant, haut de 15, dent de 1")
          (K.genus (solid crochet) = 0 && near 1e-6 bb.max.z 15. && near 1e-6 bb.min.z 0. && near 1e-6 bb.max.y 1.75);
        check (name "logement borgne") (K.genus (solid femelle) = 0);
        check (name "en place, sans toucher") (near 1e-6 (choc 0. 0.) 0.);
        check (name "retenu si on tire de 0,5") (choc 0. (-0.5) > 0.1);
        check (name "passe quand la lame s'efface de 1")
          (List.for_all (fun k -> near 1e-6 (choc (-1.) (-.float_of_int k)) 0.) [ 1; 2; 4; 8; 12 ]))
      [ 45.; 90. ]

  (* Motif : la plaque allégée a autant de trous que de centres. *)
  let () =
    let open Cad_parts in
    let open Cad in
    let region = Profile.(difference (rect ~w:60. ~h:40. ()) (translate (Geom.V2.v 30. 20.) (circle ~r:6.))) in
    List.iter
      (fun (nom, shape, aire) ->
        let n = List.length (Grid.centres ~shape ~size:5. ~wall:1.5 region) in
        let s = Shape.extrude ~h:2. (Profile.difference region (Grid.holes ~shape ~size:5. ~wall:1.5 region)) in
        check (Printf.sprintf "motif %s : %d ouvertures, genre et volume" nom n)
          (n > 20 && K.genus (solid s) = n + 1
          && near (0.01 *. aire *. 2. *. float_of_int n) (vol (Shape.extrude ~h:2. region) -. vol s) (aire *. 2. *. float_of_int n)))
      [ ("hexagones", Grid.Hex, 25. *. sqrt 3. /. 2.); ("ronds", Round, Float.pi *. 6.25); ("carrés", Square, 25.) ]

  (* Répétitions : billes de rayon 1 disjointes, dont on relit le nombre et la place. *)
  let () =
    let open Cad_parts in
    let open Cad in
    let v = Geom.V3.v and p = Geom.V2.v in
    let bille x y = Shape.(translate (v x y 0.) (cube ~center:true (v 2. 1. 1.))) in
    let count s = Float.round (vol s /. 2.) |> int_of_float in
    let full s = near 1e-6 (vol s) (2. *. float (count s)) in
    (* [l] : une copie centrée en chacun de ces points (aucune ailleurs). *)
    let at s l =
      count s = List.length l && full s
      && List.for_all (fun (x, y) -> near 1e-4 (vol Shape.(s * translate (v x y 0.) (cube ~center:true (v 0.2 0.2 0.2)))) 0.008) l
    in
    let c = v 10. 20. 0. in
    check "autour d'un axe décentré : 4 copies" (at (Repeat.around ~at:c ~axis:Geom.V3.ez ~n:4 (bille 15. 20.)) [ (15., 20.); (10., 25.); (5., 20.); (10., 15.) ]);
    check "autour : copie 1 omise" (at (Repeat.around ~skip:[ 1 ] ~at:c ~axis:Geom.V3.ez ~n:4 (bille 15. 20.)) [ (15., 20.); (5., 20.); (10., 15.) ]);
    check "autour : secteur de 90° centré, 2 copies"
      (let r = 5. *. Float.sqrt 0.5 in
       at (Repeat.around ~deg:90. ~center:true ~at:c ~axis:Geom.V3.ez ~n:2 (bille 15. 20.)) [ (10. +. r, 20. -. r); (10. +. r, 20. +. r) ]);
    let carre = [ p 0. 0.; p 20. 0.; p 20. 20.; p 0. 20. ] in
    let along ?align ?closed ?step ?skip ?(n = 4) from path s = Repeat.along ?align ?closed ?step ?skip ~from ~n Geom.Frame.world path s in
    check "contour fermé : 4 copies aux milieux des côtés" (at (along ~closed:true (p 10. 0.) carre (bille 10. 0.)) [ (10., 0.); (20., 10.); (10., 20.); (0., 10.) ]);
    check "contour fermé : l'écart au chemin est gardé sans rotation" (at (along ~closed:true (p 10. 3.) carre (bille 10. 3.)) [ (10., 3.); (20., 13.); (10., 23.); (0., 13.) ]);
    let tourne = along ~align:true ~closed:true (p 10. 3.) carre (bille 10. 3.) in
    check "contour fermé : avec rotation, l'écart tourne aussi" (at tourne [ (10., 3.); (17., 10.); (10., 17.); (3., 10.) ]);
    let bb = bbox tourne in
    check "contour fermé : copies tournées de 90°" (near 1e-6 bb.max.x 17.5 && near 1e-6 bb.max.y 17.5);
    check "contour fermé : pas plus d'un tour" (count (along ~closed:true ~step:30. ~n:9 (p 10. 0.) carre (bille 10. 0.)) = 3);
    let ell = [ p 0. 0.; p 20. 0.; p 20. 30. ] in
    check "chemin ouvert : jusqu'au bout" (at (along ~n:3 (p 0. 0.) ell (bille 0. 0.)) [ (0., 0.); (20., 5.); (20., 30.) ]);
    check "chemin ouvert : parcouru depuis l'autre bout" (at (along ~n:3 (p 20. 30.) ell (bille 20. 30.)) [ (0., 0.); (20., 5.); (20., 30.) ]);
    check "chemin ouvert : pas de 20, rien au-delà du bout" (at (along ~n:9 ~step:20. (p 0. 0.) ell (bille 0. 0.)) [ (0., 0.); (20., 0.); (20., 20.) ]);
    let penche = Geom.Frame.make ~origin:(v 10. 0. 5.) ~x:Geom.V3.ey ~z:(v 1. 0. 1.) in
    let bb = bbox (Repeat.mirror penche (Shape.cube (v 1. 2. 3.))) in
    check "symétrie par un plan penché : x et z échangés" (near 1e-5 bb.min.x 12. && near 1e-5 bb.max.x 15. && near 1e-5 bb.max.y 2. && near 1e-5 bb.min.z 14. && near 1e-5 bb.max.z 15.);
    let s = Shape.cube (v 10. 4. 4.) in
    let double = Shape.(s + Repeat.mirror (Geom.Plane.offset 10. Geom.Plane.yz) s) in
    check "symétrie par sa propre face : un seul corps, volume doublé" (K.genus (solid double) = 0 && near 1e-3 (vol double) 320.);
    let cercle = Repeat.outline (Profile.translate (p 5. 0.) (Profile.circle ~r:20.)) in
    let k = Float.sqrt 0.5 *. 17. in
    check "cercle : 8 copies orientées, à 0,01 près"
      (at (along ~align:true ~closed:true ~n:8 (p 22. 0.) cercle (bille 22. 0.))
         [ (22., 0.); (5. +. k, k); (5., 17.); (5. -. k, k); (-12., 0.); (5. -. k, -.k); (5., -17.); (5. +. k, -.k) ]);
    let bas = Geom.Frame.make ~origin:(v 0. 0. 7.) ~x:Geom.V3.ey ~z:Geom.V3.ex in
    let bb = bbox (Repeat.along ~from:(p 0. 0.) ~n:3 bas [ p 0. 0.; p 10. 0. ] (Shape.cube ~center:true (v 1. 1. 1.))) in
    check "chemin dans un autre plan" (near 1e-6 bb.max.y 10.5 && near 1e-6 bb.max.x 0.5 && near 1e-6 bb.max.z 0.5)

  (* Balayages, ressorts, pointes. *)
  let () =
    let open Cad_parts in
    let open Cad in
    let v = Geom.V3.v in
    let rect = Profile.rect ~w:10. ~h:4. () and droit = [ v 0. 0. 0.; v 0. 0. 30. ] in
    let el = [ v 0. 0. 0.; v 0. 0. 30.; v 40. 0. 30. ] in
    let same eps a b = near eps (vol a) (vol b) && near eps (vol Shape.(a * b)) (vol a) in
    let one s = K.genus (solid s) = 0 && vol s > 0. in
    check "balayage sans option : celui du noyau" (same 1e-3 (Swept.sweep rect el) (Shape.sweep rect el));
    let vrille = Swept.sweep ~twist:90. rect droit in
    check "balayage vrillé : volume gardé à 0,5 %" (one vrille && near 6. (vol vrille) 1200.);
    (* Tranche mince en haut : le grand côté a tourné de 90° par rapport au départ. *)
    let tranche z = bbox Shape.(vrille * translate (v 0. 0. z) (cube ~center:true (v 50. 50. 0.02))) in
    let b0 = tranche 0. and b1 = tranche 30. and size (b : Geom.Bbox.t) = (b.max.x -. b.min.x, b.max.y -. b.min.y) in
    let (x0, y0), (x1, y1) = (size b0, size b1) in
    check "balayage vrillé : profil tourné de 90° à l'arrivée" (near 0.05 x0 y1 && near 0.05 y0 x1 && Float.abs (x0 -. y0) > 5.);
    (* Sens direct : à 45°, le profil penche comme une rotation de +45° du départ. *)
    let demi = Shape.(rotate ~axis:Geom.V3.ez ~deg:45. (translate (v 0. 0. 15.) (cube ~center:true (if x0 > y0 then v 10. 4. 0.02 else v 4. 10. 0.02)))) in
    check "balayage vrillé : sens direct" (near 0.02 (vol Shape.(vrille * demi)) (vol demi));
    let cone = Swept.sweep ~scale_end:0.5 (Profile.circle ~r:5.) droit in
    check "balayage réduit de moitié : tronc de cône" (one cone && near 10. (vol cone) (Float.pi *. 30. /. 3. *. (25. +. 12.5 +. 6.25)));
    let part = Swept.sweep ~length:50. rect el in
    check "balayage partiel : 30 puis 20 après le coude" (one part && near 0.5 (vol part) 2000. && near 1e-3 (bbox part).max.x 20.);
    let helice r p tours = tours *. Float.hypot (2. *. Float.pi *. r) p in
    let ressort = Swept.spring ~r:10. ~d:2. ~pitch:5. ~h:20. () in
    check "ressort : longueur de l'hélice × section, à 1 %" (one ressort && near 8. (vol ressort) (Float.pi *. helice 10. 5. 4.));
    let autour s y = vol Shape.(s * translate (v 0. y 1.25) (cube ~center:true (v 1. 1. 1.))) in
    let gauche = Swept.spring ~left:true ~r:10. ~d:2. ~pitch:5. ~h:20. () in
    check "ressort à droite : au quart de tour, côté y > 0" (near 0.01 (autour ressort 10.) 1. && near 1e-6 (autour ressort (-10.)) 0.);
    check "ressort à gauche : côté y < 0" (near 0.01 (autour gauche (-10.)) 1. && near 1e-6 (autour gauche 10.) 0. && near 1. (vol gauche) (vol ressort));
    let carre = Swept.spring ~wire:Square ~r:10. ~d:2. ~pitch:5. ~h:20. () in
    check "ressort carré : volume" (one carre && near 10. (vol carre) (4. *. helice 10. 5. 4.));
    let conique = Swept.spring ~r_end:5. ~r:10. ~d:2. ~pitch:5. ~h:20. () in
    let bb = bbox Shape.(conique * translate (v (-50.) (-50.) 18.) (cube (v 100. 100. 9.))) in
    check "ressort conique : 5 de rayon en haut" (one conique && bb.max.x < 6.7 && bb.max.x > 5.9 && near 0.1 (bbox conique).max.x 11.);
    let plan = Geom.Frame.make ~origin:(v 0. 0. 20.) ~x:Geom.V3.ex ~z:Geom.V3.ez in
    let pointe = Swept.point ~h:9. plan rect in
    check "pointe : pyramide" (one pointe && near 1e-3 (vol pointe) (40. *. 9. /. 3.) && near 1e-6 (bbox pointe).max.z 29.);
    check "pointe vers le bas" (let p = Swept.point ~h:(-9.) plan rect in one p && near 1e-6 (bbox p).min.z 11.);
    let base = Shape.loft [ (Geom.Plane.xy, Profile.circle ~r:12.); (plan, rect) ] in
    check "lissage terminé en pointe : un seul corps" (let s = Shape.(base + pointe) in one s && near 0.01 (vol s) (vol base +. vol pointe))

  (* Congé et chanfrein de tout un contour : volume retiré comparé à l'aire du contour rentré de u,
     A - P u + k u² (k = 4 pour quatre coins vifs, π pour des coins arrondis). *)
  let () =
    let open Cad_parts in
    let open Cad in
    let retire ~p ~k ~r u_of = (* ∫ (P u - k u²) dz sur la hauteur r *)
      let n = 2000 in
      let dz = r /. float n in
      List.fold_left (fun acc i -> let u = u_of ((float i +. 0.5) *. dz) in acc +. (((p *. u) -. (k *. u *. u)) *. dz)) 0. (List.init n Fun.id)
    in
    let rond r z = r -. sqrt ((r *. r) -. ((r -. z) *. (r -. z))) and biais r z = r -. z in
    let pave = Shape.cube (Geom.V3.v 30. 20. 10.) in
    let haut s c = (Face.on s "haut", Face.outline s "haut" c) in
    let f, o = haut pave "0" in
    let boite = Shape.(pave - Edges.fillet ~r:3. f o) in
    check "congé du tour d'une boîte : volume, coins en onglet"
      (K.genus (solid boite) = 0 && near 1. (6000. -. vol boite) (retire ~p:100. ~k:4. ~r:3. (rond 3.)));
    check "congé du tour : pièce de même encombrement" (let b = bbox boite in near 1e-6 b.max.z 10. && near 1e-6 b.min.x 0. && near 1e-6 b.max.y 20.);
    check "chanfrein du tour d'une boîte : volume" (near 0.05 (6000. -. vol Shape.(pave - Edges.chamfer ~d:2. f o)) (retire ~p:100. ~k:4. ~r:2. (biais 2.)));
    (* Coins arrondis de 4, en facettes comme ceux d'une esquisse. *)
    let coins = List.concat_map (fun (x, y, a) -> List.init 25 (fun i -> let t = (a +. (90. *. float i /. 24.)) *. Float.pi /. 180. in Geom.V2.v (x +. (4. *. cos t)) (y +. (4. *. sin t))))
      [ (26., 16., 0.); (4., 16., 90.); (4., 4., 180.); (26., 4., 270.) ] in
    let plaque = Shape.extrude ~h:10. (Profile.polygon coins) in
    let f, o = haut plaque "0" in
    let lisse = Shape.(plaque - Edges.fillet ~r:3.5 f o) in
    check "congé 3,5 sur des coins de rayon 4"
      (K.genus (solid lisse) = 0 && near 1.5 (vol plaque -. vol lisse) (retire ~p:(68. +. (8. *. Float.pi)) ~k:Float.pi ~r:3.5 (rond 3.5)));
    let galet = Shape.extrude ~h:10. Profile.(rect ~w:22. ~h:12. () |> offset 4. |> translate (Geom.V2.v 4. 4.)) in
    let f, o = haut galet "r0" in
    let lisse = Shape.(galet - Edges.fillet ~r:3.5 f o) in
    check "congé du tour d'un contour arrondi par Profile.offset"
      (K.genus (solid lisse) = 0 && near 1.5 (vol galet -. vol lisse) (retire ~p:(68. +. (8. *. Float.pi)) ~k:Float.pi ~r:3.5 (rond 3.5)));
    check "congé plus grand que l'arrondi du coin : refusé" (match Edges.fillet ~r:4.5 f o with _ -> false | exception Invalid_argument _ -> true);
    (* Bord d'une poche, sur une face inclinée : la matière est autour du contour. *)
    let repere = Geom.Frame.make ~origin:(Geom.V3.v 5. 6. 7.) ~x:Geom.V3.ex ~z:(Geom.V3.v 0. 1. 2.) in
    let bloc = Shape.(place repere (translate (Geom.V3.v (-20.) (-20.) (-10.)) (cube (Geom.V3.v 40. 40. 10.)) - translate (Geom.V3.v (-5.) (-5.) (-5.)) (cube (Geom.V3.v 10. 10. 6.)))) in
    let carre = List.map (fun (x, y) -> Geom.V2.v x y) [ (-5., -5.); (-5., 5.); (5., 5.); (5., -5.) ] in
    check "chanfrein du bord d'une poche, face inclinée"
      (near 0.05 (vol bloc -. vol Shape.(bloc - Edges.chamfer ~hole:true ~d:1. repere carre)) (retire ~p:40. ~k:(-4.) ~r:1. (biais 1.)))

  (* Texte sur un arbre : même volume qu'à plat au rayon moyen, place et sens. *)
  let () =
    let open Cad_parts in
    let open Cad in
    let v = Geom.V3.v in
    let arbre = Shape.(translate (v 0. 0. (-15.)) (cylinder ~r:10. ~h:30. ())) in
    let plat s = vol (Shape.extrude ~h:1. (Text.profile ~size:6. s)) in
    let relief = Shape.(arbre + Text.on_cylinder ~r:10. ~depth:1. ~size:6. "CAM") in
    let grave = Shape.(arbre - Text.on_cylinder ~cut:true ~r:10. ~depth:1. ~size:6. "CAM") in
    check "texte en relief sur un arbre : volume au rayon moyen 10,5" (near 1.5 (vol relief -. vol arbre) (plat "CAM" *. 1.05));
    check "texte gravé sur un arbre : volume au rayon moyen 9,5" (near 1.5 (vol arbre -. vol grave) (plat "CAM" *. 0.95));
    check "texte sur un arbre : un seul corps, haut de 1" (K.genus (solid relief) >= 0 && near 0.02 (bbox relief).max.x 11.);
    (* Un « L » : fût à gauche du lecteur (y < 0), pied en bas (z < 0). *)
    let l = Text.on_cylinder ~r:10. ~depth:1. ~size:6. "L" in
    let dans s y z = vol Shape.(s * translate (v (Float.sqrt (110.25 -. (y *. y))) y z) (cube ~center:true (v 0.2 0.2 0.2))) > 0.007 in
    check "texte sur un arbre : se lit de l'extérieur" (dans l (-2.1) 2. && dans l 1.8 (-3.) && not (dans l 2.1 2.));
    let couche = Text.on_cylinder ~turn:90. ~r:10. ~depth:1. ~size:6. "L" in
    check "texte couché le long de l'axe" (dans couche (-2.) (-2.) && dans couche 3. 1.8 && not (dans couche (-2.) 2.1))

  (* Filet taillé sur une face de la pièce : il suit le diamètre, la hauteur, la plaque. *)
  let () =
    let open Cad_parts in
    let open Cad in
    let v = Geom.V3.v in
    let goujon e d h = Shape.(cube (v 40. 30. e) + translate (v 20. 15. (e -. 1.)) (cylinder ~r:(d /. 2.) ~h:(h +. 1.) ())) in
    List.iter
      (fun (e, d, h) ->
        let c = goujon e d h in
        let f = Shape.(c - Thread.cut c "flanc") in
        let tige = vol (Thread.rod ~d ~pitch:(Thread.coarse d) ~h ()) in
        let n = Printf.sprintf "goujon M%g long de %g sur %g mm : " d h e in
        check (n ^ "volume plaque + tige filetée") (near (0.002 *. vol f) (vol f) ((1200. *. e) +. tige));
        check (n ^ "un corps, plaque intacte")
          (List.length (Mesh.split (K.to_mesh (solid f))) = 1 && near 1e-3 (vol Shape.(f * cube (v 40. 30. e))) (1200. *. e)))
      [ (6., 8., 20.); (6., 12., 20.); (11., 12., 35.) ];
    let ecrou d e = Shape.(cube (v 30. 30. e) - translate (v 15. 15. (-3.)) (cylinder ~r:(d /. 2.) ~h:60. ())) in
    List.iter
      (fun (d, m, e) ->
        let c = ecrou d e in
        let p = Thread.pitch m in
        let f = Shape.(c - Thread.cut ~clearance:0.3 c "flanc") in
        (* Même phase : crête à l'opposé de l'axe x du repère de la face. *)
        let vis = Shape.(Thread.rod ~d:m ~pitch:p ~h:(e +. (4. *. p)) () |> translate (v 0. 0. (-2. *. p)) |> place (Round.on c "flanc").frame) in
        let coince = vol Shape.(f * vis) and libre = vol Shape.(c * vis) in
        check (Printf.sprintf "trou de %g, plaque de %g : la vis M%g entre, pas avant" d e m) (coince < 0.02 && libre > 5.))
      [ (4.918, 6., 8.); (6.647, 8., 8.); (6.647, 8., 14.) ];
    (* Trou percé au nominal : resserré, le pas suit le diamètre. *)
    let serre d e = let c = ecrou d e in (c, Shape.(c + Thread.sleeve c "flanc")) in
    List.iter
      (fun (d, e) ->
        let c, f = serre d e and p = Thread.coarse d in
        let vis = Shape.(Thread.rod ~d ~pitch:p ~h:(e +. (4. *. p)) () |> translate (v 0. 0. (-2. *. p)) |> place (Round.on c "flanc").frame) in
        let plein = vol Shape.(cube (v 30. 30. e)) and taraud = vol (Thread.tap ~d ~pitch:p ~h:e ()) in
        check (Printf.sprintf "trou Ø%g au nominal, plaque de %g : un corps, la vis M%g entre et mord dans les filets" d e d)
          (List.length (Mesh.split (K.to_mesh (solid f))) = 1
          && vol Shape.(f * vis) < 0.02
          && vol f > plein -. (1.02 *. taraud) && vol f > vol c +. 5.))
      [ (6., 8.); (8., 14.); (10., 8.) ];
    let refuse f = match f () with exception Invalid_argument m -> print_endline m | (_ : Shape.t) -> print_endline "accepté" in
    refuse (fun () -> snd (serre 11. 8.));
    refuse (fun () -> let c = goujon 6. 8. 20. in Thread.sleeve c "flanc");
    let c = ecrou 11. 8. in
    check "Ø11 avec un pas donné" (vol Shape.(c + Thread.sleeve ~pitch:1.5 c "flanc") > vol c +. 5.);
    let c = goujon 6. 8. 20. in
    let bout far = bbox (Thread.cut ~h:5. ~far c "flanc") in
    check "filet sur 5 mm, depuis le bas ou depuis le haut"
      (near 1e-6 (bout false).min.z 6. && near 1e-6 (bout false).max.z 11. && near 1e-6 (bout true).min.z 21. && near 1e-6 (bout true).max.z 26.)

  (* Nervure jusqu'à la pièce : elle suit l'équerre. *)
  let () =
    let open Cad in
    let v = Geom.V3.v and p = Geom.V2.v in
    let equerre b h ep = Shape.(cube (v b 30. ep) + cube (v ep 30. h)) in
    let plan = Geom.Frame.make ~origin:(v 0. 15. 0.) ~x:Geom.V3.ex ~z:(v 0. (-1.) 0.) in
    List.iter
      (fun (b, h, ep) ->
        let c = equerre b h ep in
        let from = p (b -. 10.) ep and upto = p ep (h -. 6.) in
        let s = Shape.(c + rib ~t:5. ~on:plan ~from ~upto c) in
        let triangle = (b -. 10. -. ep) *. (h -. 6. -. ep) /. 2. *. 5. in
        check (Printf.sprintf "nervure d'une équerre %g x %g, épaisse de %g : le triangle, un corps" b h ep)
          (near 0.1 (vol s -. vol c) triangle && K.genus (solid s) = 0 && List.length (Mesh.split (K.to_mesh (solid s))) = 1))
      [ (40., 30., 4.); (60., 30., 4.); (40., 50., 4.); (40., 30., 7.) ];
    (* Contre un cylindre : prolongée jusqu'à lui, quel que soit son rayon. *)
    List.iter
      (fun r ->
        let c = Shape.(cube (v 60. 30. 4.) + translate (v 10. 15. 0.) (cylinder ~r ~h:30. ())) in
        let s = Shape.(c + rib ~extend:true ~t:3. ~on:plan ~from:(p 50. 12.) ~upto:(p 30. 12.) c) in
        let x = 10. +. r in
        (* Rien ne ressort de l'autre côté du cylindre. Longueur moyenne sur l'épaisseur : le cylindre s'écarte du plan de r - √(r² - y²). *)
        let creux = 2. /. 3. *. 1.5 *. 1.5 *. 1.5 /. (2. *. r) *. 8. in
        check (Printf.sprintf "nervure prolongée jusqu'à un cylindre de rayon %g" r)
          (near 0.6 (vol s -. vol c) (((50. -. x) *. 8. *. 3.) +. creux) && List.length (Mesh.split (K.to_mesh (solid s))) = 1))
      [ 5.; 9. ];
    check "nervure sans matière en face : vide" (near 1e-9 (vol (Shape.rib ~t:5. ~on:plan ~from:(p 70. 4.) ~upto:(p 90. 4.) (equerre 40. 30. 4.))) 0.)
end
