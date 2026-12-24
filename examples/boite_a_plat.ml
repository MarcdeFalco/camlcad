(* Boîte cubique imprimée à plat : six plaques, cinq charnières imprimées en place, à replier. Les
   pièces sont dessinées là où on les imprime ; l'axe de chaque charnière est à mi-épaisseur.
   Le mur sud porte un taquet qui se serre dans un logement du couvercle. *)
open Cad
open Geom
open Cad_mech

let make ?(cote = 30.) ?(ep = 5.) ?(jeu = 0.3) ?(serrage = 0.1) ?(axe = 2.) () =
  let r = ep /. 2. in
  let d = r +. jeu (* une plaque s'arrête là, de part et d'autre de l'axe *) in
  let h = (cote /. 2.) -. r (* du centre du fond aux axes de ses charnières *) in
  let haut = cote -. ep (* d'un axe à l'autre sur un mur *) in
  let l = 0.55 *. h and c = 0.25 *. h (* demi-longueurs de la charnière et de son nœud central *) in
  let box x0 x1 y0 y1 z0 z1 = Shape.(cube (V3.v (x1 -. x0) (y1 -. y0) (z1 -. z0)) |> translate (V3.v x0 y0 z0)) in
  (* Dans le repère d'une charnière : axe le long de y, plaque portée du côté x > 0. *)
  let tige r y0 y1 = Shape.(cylinder ~r ~h:(y1 -. y0) () |> rotate ~axis:V3.ex ~deg:(-90.) |> translate (V3.v 0. y0 0.)) in
  let noeud y0 y1 bras = Shape.(tige r y0 y1 + box (Float.min 0. bras) (Float.max 0. bras) y0 y1 (-.r) r) in
  let porteur = Shape.(noeud (-.l) (-.c -. jeu) (-.d -. 1.) + noeud (c +. jeu) l (-.d -. 1.) + tige (axe /. 2.) (-.l) l) in
  let porte plaque = Shape.(plaque + noeud (-.c) c (d +. 1.) - tige ((axe /. 2.) +. jeu) (-.c -. 1.) (c +. 1.)) in
  let plaque x1 demi = box d x1 (-.demi) demi (-.r) r in
  (* Charnière à la distance [a] du centre, tournée de [deg] ; son port plie vers le haut. *)
  let pose a deg = Frame.rotate ~axis:V3.ez ~deg (Frame.at a 0. r) in
  let port f = Frame.compose f (Frame.make ~origin:V3.zero ~x:V3.ex ~z:(V3.neg V3.ey)) in
  let est = pose h 0. and nord = pose h 90. and ouest = pose h 180. and sud = pose h 270. and dessus = pose (h +. haut) 90. in
  let demi = h -. d in
  let taquet s x0 x1 z0 = box (haut -. r +. x0) (haut -. r +. x1) (-4. -. s) (4. +. s) z0 (-.z0) in
  let fond =
    Part.make "fond" ~color:(140, 154, 168)
      Shape.(union (box (-.demi) demi (-.demi) demi 0. ep :: List.map (fun f -> place f porteur) [ est; nord; ouest; sud ]))
      ~ports:[ ("est", port est); ("nord", port nord); ("ouest", port ouest); ("sud", port sud) ]
  in
  let mur nom color f s = Part.make nom ~color (Shape.place f (porte s)) in
  let est = mur "est" (220, 120, 40) est (plaque (haut -. d) demi) in
  let ouest = mur "ouest" (60, 130, 210) ouest (plaque (haut -. d) demi) in
  let sud = mur "sud" (80, 170, 90) sud Shape.(plaque (haut -. d) (cote /. 2.) + taquet 0. (-.jeu -. 1.) 1.7 (-1.)) in
  let nord =
    Part.make "nord" ~color:(200, 70, 70)
      Shape.(place nord (porte (plaque (haut -. d) (cote /. 2.))) + place dessus porteur)
      ~ports:[ ("dessus", port dessus) ]
  in
  let logement =
    (* en face du taquet une fois tout replié : il sort de la face du dessus, qui devient l'intérieur *)
    box (haut -. 1. +. serrage) (haut +. 1. -. serrage) (-4. -. jeu) (4. +. jeu) (r -. 2.) (r +. 1.)
  in
  let couvercle = mur "couvercle" (150, 100, 190) dessus Shape.(plaque (cote -. r) (cote /. 2.) - logement) in
  let charniere name a b = Joint.revolute ~name ~limits:(0., 90.) a (Part.in_place b a) in
  Assembly.assemble
    [ fond; est; nord; ouest; sud; couvercle ]
    Part.[ charniere "pli_est" (fond @: "est") est;
           charniere "pli_nord" (fond @: "nord") nord;
           charniere "pli_ouest" (fond @: "ouest") ouest;
           charniere "pli_sud" (fond @: "sud") sud;
           charniere "pli_couvercle" (nord @: "dessus") couvercle ]
    ~stages:[ [ ("pli_est", 90.); ("pli_ouest", 90.); ("pli_nord", 90.) ]; [ ("pli_sud", 90.) ]; [ ("pli_couvercle", 90.) ] ]

let model : Assembly.t Doc.t =
  let%param cote = 30. [@range 25., 80.] [@unit "mm"] in
  let%param epaisseur = 5. [@range 4., 8.] [@unit "mm"] in
  let%param jeu = 0.3 [@range 0.1, 0.6] [@unit "mm"] in
  let%param serrage = 0.1 [@range -0.3, 0.4] [@unit "mm"] in
  let%param axe = 2. [@range 1.5, 3.] [@unit "mm"] in
  Doc.return (make ~cote ~ep:epaisseur ~jeu ~serrage ~axe ())
