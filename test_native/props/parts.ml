(* Balayage, lissage, coque, filetage, engrenages, exports. *)
open Gen
open Cad
open Geom

let poly = Profile.polygon
let vx x y = V2.v x y

(* Chemin de l'espace : pas de 20 à 60 mm, coudes d'au plus ~120°. *)
let path =
  let* n = G.int_range 1 5 in
  let+ l = G.list_size (G.return n) (G.pair dir (mm 20. 60.)) and+ o = v3 50. in
  let _, _, ps =
    List.fold_left
      (fun (p, prev, acc) (d, len) ->
        let d = match prev with Some q when V3.dot q d < -0.4 -> V3.neg d | _ -> d in
        let p = V3.add p (V3.scale len d) in
        (p, Some d, p :: acc))
      (o, None, [ o ]) l
  in
  List.rev ps

let length = function [] -> 0. | p :: r -> snd (List.fold_left (fun (a, s) b -> (b, s +. V3.dist a b)) (p, 0.) r)
let ppath ps = String.concat " " (List.map p3 ps)

let run () =
  (* Le chemin passe par le centre de la boîte du profil : aire × longueur quand c'est aussi le
     centre de gravité (rectangle tourné ; pas un disque à nombre impair de côtés). *)
  prop ~count:100 "balayage : A × longueur, chemin de l'espace" ~print:(fun ((w, h), p) -> Printf.sprintf "%h x %h %s" w h (ppath p))
    G.(pair (pair (mm 0.5 6.) (mm 0.5 6.)) path)
    (fun ((w, h), p) ->
      near ~rel:1e-4 "rectangle" (sound "balayage" (Shape.sweep (Profile.rect ~w ~h ()) p)) (w *. h *. length p);
      near ~rel:1e-4 "tourné" (sound "balayage" (Shape.sweep (Profile.rotate ~deg:(10. *. w) (Profile.rect ~w ~h ())) p)) (w *. h *. length p));
  prop "balayage droit d'un polygone : A × longueur" ~print:(fun (ps, (a, b)) -> pts ps ^ ppath [ a; b ])
    G.(pair (star 1. 10.) (pair (v3 50.) (v3 50.)))
    (fun (ps, (a, b)) ->
      let b = if V3.dist a b < 1. then V3.add a V3.ex else b in
      near ~rel:1e-5 "volume" (sound "balayage" (Shape.sweep (poly ps) [ a; b ])) (area ps *. V3.dist a b));
  prop "lissage de deux sections semblables : tronc, dans tout repère" ~print:(fun (ps, ((h, k), f)) -> Printf.sprintf "%s h=%h k=%h %s" (pts ps) h k (Format.asprintf "%a" Frame.pp f))
    G.(pair (star 2. 30.) (pair (pair (mm 1. 60.) (mm 0.2 3.)) (frame 50.)))
    (fun (ps, ((h, k), f)) ->
      let l smooth = Shape.loft ~smooth [ (f, poly ps); (Plane.offset h f, poly (List.map (V2.scale k) ps)) ] in
      let want = area ps *. h *. (1. +. k +. (k *. k)) /. 3. in
      near ~rel:2e-5 ~abs:1e-2 "réglé" (sound "réglé" (l false)) want;
      near ~rel:1e-2 "lisse" (sound "lisse" (l true)) want);
  prop "lissage à sections étagées : somme des troncs" ~print:(fun (ps, l) -> pts ps ^ String.concat " " (List.map (fun (h, k) -> Printf.sprintf "(%h, %h)" h k) l))
    G.(pair (convex 5. 20.) (list_size (int_range 1 4) (pair (mm 1. 20.) (mm 0.4 2.))))
    (fun (ps, l) ->
      let _, secs, want =
        List.fold_left
          (fun ((z, k0), acc, v) (h, k) ->
            ((z +. h, k), (Plane.offset (z +. h) Plane.xy, poly (List.map (V2.scale k) ps)) :: acc, v +. (area ps *. h *. ((k0 *. k0) +. (k0 *. k) +. (k *. k)) /. 3.)))
          ((0., 1.), [ (Plane.xy, poly ps) ], 0.) l
      in
      near ~rel:2e-5 ~abs:1e-2 "volume" (sound "lissage" (Shape.loft (List.rev secs))) want);
  prop "lissage entre contours différents : fermé, entre les deux prismes" ~print:(fun (a, b) -> pts a ^ pts b) (G.pair (convex 10. 30.) (convex 10. 30.))
    (fun (a, b) ->
      List.iter
        (fun smooth ->
          let s = Shape.loft ~smooth [ (Plane.xy, poly a); (Plane.offset 20. Plane.xy, poly b) ] in
          let v = sound "lissage" s in
          (* Solide réglé : h (A + B + M) / 3, M l'aire mixte des contours mis en correspondance,
             positive s'ils ne tournent pas trop l'un par rapport à l'autre. *)
          between "volume" ((area a +. area b) *. 20. /. 3.) v (1.3 *. Float.max (area a) (area b) *. 20.))
        [ false; true ]);
  prop "coque d'un prisme convexe : vide = prisme rentré" ~print:(fun (ps, (h, u)) -> Printf.sprintf "%s h=%h u=%h" (pts ps) h u)
    G.(pair (convex 10. 40.) (pair (mm 8. 60.) (mm 0.05 0.9)))
    (fun (ps, (h, u)) ->
      let t = u *. Float.min (max_inset ps) (h /. 2.1) in
      let s = Shape.extrude ~h (poly ps) in
      let inner = offset_area ps (-.t) in
      near ~rel:1e-4 ~abs:1e-2 "fermée" (vol Shape.(shell ~t ~openings:[] s)) ((area ps *. h) -. (inner *. (h -. (2. *. t))));
      let o = [ Frame.at 0. 0. h ] in
      near ~rel:1e-4 ~abs:1e-2 "ouverte" (sound "coque" Shape.(shell ~t ~openings:o s)) ((area ps *. h) -. (inner *. (h -. t))));
  prop "coque d'une pièce booléenne : paroi constante" ~print:string_of_float (mm 0.4 2.)
    (fun t ->
      let l = Shape.(cube (V3.v 40. 40. 20.) - translate (V3.v 20. 20. (-1.)) (cube (V3.v 30. 30. 30.))) in
      let inner = (40. *. 40.) -. (20. *. 20.) in
      let per = 160. in
      let a = inner -. (per *. t) +. (4. *. t *. t) in
      near ~rel:1e-4 "équerre" (sound "coque" (Shape.shell ~t ~openings:[] l)) ((inner *. 20.) -. (a *. (20. -. (2. *. t)))));
  prop ~count:40 "filetage : volume de la section × h, boîte" ~print:(fun ((d, p), n) -> Printf.sprintf "d=%h p=%h tours=%h" d p n)
    G.(pair (pair (mm 2. 30.) (mm 0.1 0.25)) (mm 0.5 6.))
    (fun ((d, k), n) ->
      let pitch = d *. k in
      let h = n *. pitch in
      let sec = match Profile.view (Cad_parts.Thread.section ~d ~pitch ()) with Polygon ps -> area ps | _ -> 0. in
      let s = Cad_parts.Thread.rod ~d ~pitch ~h () in
      near ~rel:1e-2 "volume" (sound "tige" s) (sec *. h);
      let b = K.bbox (solid s) in
      near "hauteur" b.max.z h;
      between "diamètre" (0.98 *. d /. 2.) (Float.max b.max.x (Float.max b.max.y (Float.max (-.b.min.x) (-.b.min.y)))) (d /. 2. +. 1e-6);
      let tap = Cad_parts.Thread.tap ~d ~pitch ~h () in
      near ~abs:1e-3 "la vis passe dans son taraudage" (vol Shape.(s - tap)) 0.);
  let tooth = G.(pair (pair (int_range 4 80) (mm 0.3 5.)) (pair (mm 14.5 30.) (mm 0. 0.3))) in
  let ptooth ((z, m), (a, b)) = Printf.sprintf "z=%d m=%h a=%h jeu=%h" z m a b in
  prop "engrenage : dents intégrées, rayons, contour simple" ~print:ptooth tooth
    (fun ((teeth, module_), (pressure_angle, b)) ->
      let backlash = b *. module_ in
      let open Cad_parts.Gear in
      let p = spur ~pressure_angle ~backlash ~module_ ~teeth () in
      let ps = match Profile.view p with Polygon ps -> ps | _ -> [] in
      near "extrusion = aire du contour" (sound "roue" (Shape.extrude ~h:2. p)) (2. *. area ps);
      let rs = List.map V2.norm ps in
      near "tête" (List.fold_left Float.max 0. rs) (tip_radius ~module_ ~teeth);
      near "pied" (List.fold_left Float.min infinity rs) (root_radius ~module_ ~teeth));
  prop ~count:30 "engrenages : ni interférence ni jeu excessif à l'entraxe" ~print:(fun ((z1, z2), (m, u)) -> Printf.sprintf "z1=%d z2=%d m=%h u=%h" z1 z2 m u)
    G.(pair (pair (int_range 18 50) (int_range 18 50)) (pair (mm 0.5 4.) (mm 0. 1.)))
    (fun ((z1, z2), (module_, u)) ->
      let open Cad_parts.Gear in
      let wheel b z = Shape.extrude ~h:1. (spur ~flank_points:16 ~backlash:(b *. module_) ~module_ ~teeth:z ()) in
      let turn z a s = ignore z; Shape.rotate ~axis:V3.ez ~deg:a s in
      let a = u *. 360. /. float z1 in
      (* Dent de la roue 1 vers +x ; la roue 2 y présente un creux, et tourne en sens inverse. *)
      let mate b =
        let s1 = turn z1 a (wheel b z1)
        and s2 = Shape.translate (V3.v (center_distance ~module_ z1 z2) 0. 0.) (turn z2 (180. +. (180. /. float z2) -. (a *. float z1 /. float z2)) (wheel b z2)) in
        vol Shape.(s1 * s2) /. (module_ *. module_)
      in
      between "interférence avec jeu 0,1 m" 0. (mate 0.1) 1e-3;
      between "interférence sans jeu" 0. (mate 0.) 0.05;
      if mate (-0.1) < 1e-3 then fail "des dents trop épaisses ne se touchent pas");
  prop "roue à dépouille (conique) et cas limites : pas d'exception" ~print:ptooth tooth
    (fun ((teeth, module_), (pressure_angle, _)) ->
      let p = Cad_parts.Gear.spur ~pressure_angle ~module_ ~teeth () in
      ignore (vol (Shape.extrude ~taper:3. ~h:1. p)))
