(* Extrusion, révolution, primitives, dépouille : volumes et boîtes contre les formules exactes. *)
open Gen
open Cad
open Geom

let poly = Profile.polygon

let run () =
  prop "extrusion d'un polygone : A h, boîte" ~print:(fun (ps, h) -> Printf.sprintf "%s h=%h" (pts ps) h)
    G.(pair (star 1. 80.) (mm 0.05 300.))
    (fun (ps, h) ->
      let s = Shape.extrude ~h (poly ps) in
      near "volume" (sound "extrusion" s) (area ps *. h);
      bbox_near "extrusion" (K.bbox (solid s)) (box_of ps 0. h));
  prop "polygone parcouru à l'envers : même solide" ~print:pts (star 1. 80.)
    (fun ps ->
      near "extrusion" (vol (Shape.extrude ~h:3. (poly (List.rev ps)))) (area ps *. 3.);
      near "moins un trou" (vol (Shape.extrude ~h:3. Profile.(difference (rect ~center:true ~w:200. ~h:200. ()) (poly (List.rev ps)))))
        ((40000. -. area ps) *. 3.));
  prop "extrusion réduite en haut : A h (1 + s + s²) / 3" ~print:(fun (ps, (h, s)) -> Printf.sprintf "%s h=%h s=%h" (pts ps) h s)
    G.(pair (star 1. 50.) (pair (mm 0.1 100.) (oneof [ return 0.; mm 0.01 3. ])))
    (fun (ps, (h, k)) ->
      near "volume" (sound "réduite" (Shape.extrude ~scale_top:k ~h (poly ps))) (area ps *. h *. (1. +. k +. (k *. k)) /. 3.));
  prop "extrusion vrillée : A h, à l'erreur de facettes près" ~print:(fun (ps, (h, t)) -> Printf.sprintf "%s h=%h t=%h" (pts ps) h t)
    G.(pair (convex 5. 50.) (pair (mm 1. 100.) (mm (-720.) 720.)))
    (fun (ps, (h, twist)) -> 
      (* Tranches de 5° au plus, côtés découpés au cinquième du rayon : un quadrilatère gauche
         coupé en deux triangles s'écarte de la surface de h sin θ e² / 12, une corde de 1 - cos θ. *)
      let t = 5. *. Float.pi /. 180. and r = List.fold_left (fun m p -> Float.max m (V2.norm p)) 0. ps in
      near ~rel:0. ~abs:(h *. ((sin t *. 0.2 *. r *. perimeter ps /. 12.) +. (area ps *. (1. -. cos t)))) "volume"
        (sound "vrillée" (Shape.extrude ~twist ~h (poly ps))) (area ps *. h));
  prop "cylindre et disque extrudé : même prisme" ~print:(fun (r, h) -> Printf.sprintf "r=%h h=%h" r h) G.(pair (mm 0.05 300.) (mm 0.05 300.))
    (fun (r, h) ->
      let v = ngon_area r *. h in
      near "cylindre" (sound "cylindre" (Shape.cylinder ~r ~h ())) v;
      near "disque" (sound "disque" (Shape.extrude ~h (Profile.circle ~r))) v;
      between "corde" (0.95 *. Float.pi *. r *. r *. h) v (Float.pi *. r *. r *. h));
  prop "sphère : boîte et volume" ~print:string_of_float (mm 0.05 200.)
    (fun r ->
      let s = Shape.sphere ~r in
      let full = 4. /. 3. *. Float.pi *. (r ** 3.) in
      between "volume" ((if r > 5. then 0.99 else 0.85) *. full) (sound "sphère" s) full;
      bbox_near "sphère" (K.bbox (solid s)) { min = V3.v (-.r) (-.r) (-.r); max = V3.v r r r });
  prop "révolution : Guldin" ~print:(fun (ps, (g, deg)) -> Printf.sprintf "%s écart=%h deg=%h" (pts ps) g deg)
    G.(pair (star 1. 20.) (pair (mm 0.01 60.) (oneof [ return 360.; mm 1. 359.; map Float.neg (mm 1. 359.) ])))
    (fun (ps, (gap, deg)) ->
      let x0 = List.fold_left (fun m (p : V2.t) -> Float.min m p.x) infinity ps in
      let ps = List.map (V2.add (V2.v (gap -. x0) 0.)) ps in
      let r = List.fold_left (fun m p -> Float.max m (V2.norm p)) 0. ps in
      let full = moment_x ps *. Float.abs deg *. Float.pi /. 180. in
      let d = Float.abs deg *. Float.pi /. 180. /. float (Eval.segments Eval.default_quality ~r ~deg) in
      between "volume" (full *. (1. -. (d *. d /. 6.) -. 1e-6)) (sound "révolution" (Shape.revolve ~deg (poly ps))) (full *. (1. +. 1e-6)));
  prop "révolution partielle : du plan y = 0 vers l'angle demandé" ~print:string_of_float
    G.(oneof [ mm 5. 175.; map Float.neg (mm 5. 175.) ])
    (fun deg ->
      let s = Shape.revolve ~deg (Profile.translate (V2.v 5. 0.) (Profile.rect ~w:4. ~h:3. ())) in
      let b = K.bbox (solid s) in
      if deg > 0. then near "y min" b.min.y 0. else near "y max" b.max.y 0.);
  prop "dépouille : h (A - P d / 2 + K d² / 3)" ~print:(fun (ps, (h, u)) -> Printf.sprintf "%s h=%h u=%h" (pts ps) h u)
    G.(pair (convex 5. 50.) (pair (mm 1. 60.) (mm (-0.9) 0.98)))
    (fun (ps, (h, u)) ->
      let d = u *. (if u > 0. then max_inset ps else 10.) in
      let taper = Float.atan (d /. h) *. 180. /. Float.pi in
      let want = h *. (area ps -. (perimeter ps *. d /. 2.) +. (miter ps *. d *. d /. 3.)) in
      near ~rel:1e-5 ~abs:1e-2 "volume" (sound "dépouille" (Shape.extrude ~taper ~h (poly ps))) want);
  prop "dépouille excessive : jamais plus que le tronc possible" ~print:(fun (ps, (h, u)) -> Printf.sprintf "%s h=%h u=%h" (pts ps) h u)
    G.(pair (convex 5. 50.) (pair (mm 1. 60.) (mm 1.02 6.)))
    (fun (ps, (h, u)) ->
      let taper = Float.atan (u *. max_inset ps /. h) *. 180. /. Float.pi in
      let s = Shape.extrude ~taper ~h (poly ps) in
      if not (K.is_empty (solid s)) then between "volume" 0. (sound "dépouille" s) (area ps *. h);
      near ~rel:1e-5 ~abs:1e-2 "dans le prisme" (vol Shape.(s - extrude ~h (poly ps))) 0.);
  prop "décalage arrondi : A + P d + π d²" ~print:(fun (ps, d) -> Printf.sprintf "%s d=%h" (pts ps) d)
    G.(pair (convex 5. 50.) (mm 0.5 20.))
    (fun (ps, d) ->
      near ~rel:5e-3 "aire" (vol (Shape.extrude ~h:1. (Profile.offset d (poly ps)))) (area ps +. (perimeter ps *. d) +. (Float.pi *. d *. d)))
