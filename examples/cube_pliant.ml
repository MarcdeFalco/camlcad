(* Dé pliant imprimé en place : le patron sort du plateau à plat, six plaques reliées par cinq
   charnières dont l'axe est pris dans une poche. On relève les côtés, puis le grand côté et son
   couvercle ; des taquets tiennent le cube fermé. Les chiffres, sur la face posée, sont des pièces
   d'une autre couleur. Ordre de fermeture : gauche, avant et arriere, droite, couvercle. *)
open Cad
open Geom
open Cad_mech
open Cad_parts

let model : Assembly.t Doc.t =
  let%param cote = 30. [@range 24., 80.] [@unit "mm"] in
  let%param axe = 2. [@range 1.6, 4.] [@unit "mm"] in
  let%param marge = 1.5 [@range 1., 3.] [@unit "mm"] in
  let%param jeu = 0.3 [@range 0.2, 0.4] [@unit "mm"] in
  let%param languette = 5. [@range 4., 10.] [@unit "mm"] in
  let%param taquet = 2. [@range 1.5, 3.] [@unit "mm"] in
  let%param aisance = 0.6 [@range 0.5, 1.] [@unit "mm"] in
  (* Épaisseur des plaques : l'axe et sa marge de chaque côté. L'axe est à mi-épaisseur, à [e / 2]
     du bord : une fois relevée, une plaque affleure le bord du fond. *)
  let e = axe +. (2. *. marge) in
  let v = V3.v in
  let c = cote /. 2. in
  let a = c -. (e /. 2.) in
  (* Boîte donnée par ses bornes. *)
  let bloc (x0, x1) (y0, y1) (z0, z1) = Shape.(cube (v (x1 -. x0) (y1 -. y0) (z1 -. z0)) |> translate (v x0 y0 z0)) in
  let tour k s = if k = 0 then s else Shape.rotate ~axis:V3.ez ~deg:(90. *. float k) s in
  let cylindre_y ~r x l = Shape.(cylinder ~center:true ~r ~h:l () |> rotate ~axis:V3.ex ~deg:90. |> translate (v x 0. (e /. 2.))) in
  (* Bord x = [x] tourné vers les x croissants (ou décroissants, [sens] = -1) : arrondi du dessus,
     de rayon e / 2, pour qu'il ne frotte pas quand la voisine tourne autour de son axe. *)
  let arrondi ?(sens = 1.) x l =
    let r = e /. 2. in
    let coin = bloc (0., r +. 1.) (-.l /. 2., l /. 2.) (0., r +. 1.) in
    let coin = if sens > 0. then coin else Shape.mirror ~normal:V3.ex coin in
    Shape.(translate (v (x -. (sens *. r)) 0. r) coin - cylindre_y ~r (x -. (sens *. r)) (l +. 1.))
  in
  (* Poche au bord x = [bord], traversée par son axe ; la languette de la voisine y tourne. *)
  let demi = (languette /. 2.) +. jeu in
  let poche bord = bloc (bord -. e -. jeu, bord +. 1.) (-.demi, demi) (-1., e +. 1.) in
  let axe_de bord = cylindre_y ~r:(axe /. 2.) (bord -. (e /. 2.)) (2. *. demi +. 1.) in
  (* Plaque articulée au bord x = [bord], jusqu'à x = [fin], entre y0 et y1. *)
  let plaque bord fin ys =
    let bout = bord -. e in
    let langue = Shape.(bloc (bout, bord +. jeu +. 1.) (-.languette /. 2., languette /. 2.) (0., e) - arrondi ~sens:(-1.) bout (languette +. 1.)) in
    Shape.(bloc (bord +. jeu, fin) ys (0., e) + langue - cylindre_y ~r:((axe /. 2.) +. jeu) (bord -. (e /. 2.)) (languette +. 1.))
  in
  (* Hauteurs une fois fermé : le dessous du couvercle est à [cote - e]. *)
  let haut = cote -. e -. jeu in
  let long = c +. ((e +. jeu +. haut) /. 2.) -. e (* milieu d'un petit côté, à plat *) in
  let fin = c +. haut -. e in
  let large = c -. e -. jeu in
  let prise = Float.min (2. *. taquet +. 6.) (haut -. e -. 4.) in
  (* Taquet debout sur le dessus en (x, y), long de [prise] selon x ; son logement est un
     peu plus long : en se fermant, le taquet arrive de biais. Dans l'autre sens, il serre
     (0,02 mm de chaque côté) : c'est ce qui tient le cube fermé. Les plaques, elles, gardent [jeu]. *)
  let taquet_x x y = Shape.(extrude ~taper:3. ~h:taquet (Profile.rect ~center:true ~w:prise ~h:taquet ()) |> translate (v x y e)) in
  let taquet_y x y = Shape.(extrude ~taper:3. ~h:taquet (Profile.rect ~center:true ~w:taquet ~h:prise ()) |> translate (v x y e)) in
  let jeu_taquet = aisance *. taquet /. 2. in
  let creux = taquet -. jeu +. 0.1 and l = prise +. jeu_taquet in
  let m0 = (e -. taquet) /. 2. and m1 = (e +. taquet) /. 2. in
  (* Chiffre incrusté à fleur du plateau, au milieu d'une plaque ; lisible de dehors. *)
  let chiffre x s =
    let vu = Frame.make ~origin:(v x 0. 0.) ~x:V3.ey ~z:(V3.neg V3.ez) in
    let h = Float.min (3. *. jeu) (Float.max 0.3 (m0 -. (jeu_taquet /. 2.) -. 0.4)) and size = 6. *. (large -. 1.) /. 3.9 (* entre deux poches *) in
    Shape.(extrude ~h (Text.profile ~center:true ~size ~stroke:(size /. 6.) s) |> translate (v 0. 0. (-.h)) |> place vu)
  in
  if haut -. e < 10. then Doc.fail "cube trop petit pour ces charnières et ces taquets"
  else
    let%feat c6 = chiffre 0. "6" in
    let%feat fond =
      let bords = List.init 4 (fun k -> tour k Shape.(arrondi c (cote +. 1.) + poche c)) in
      let axes = List.init 4 (fun k -> tour k (axe_de c)) in
      Shape.(bloc (-.c, c) (-.c, c) (0., e) - union bords + union axes - c6)
    in
    (* Grand côté : il porte le couvercle à son autre bord. *)
    let bord2 = c +. cote -. e in
    let%feat c3 = chiffre ((c +. bord2 -. e) /. 2.) "3" in
    let%feat droite =
      Shape.(plaque c bord2 (-.c, c) - arrondi bord2 (cote +. 1.) - poche bord2 + axe_de bord2 + taquet_x long a + taquet_x long (-.a) - c3)
    in
    let%feat c1 = chiffre (bord2 +. (cote /. 2.)) "1" in
    let%feat couvercle = Shape.(plaque bord2 (bord2 +. cote -. e) (-.c, c) + taquet_y (bord2 -. (e /. 2.) +. (2. *. a)) 0. - c1) in
    (* Petits côtés, dessinés vers +x puis tournés. Avant et arrière reçoivent les taquets du
       grand côté et tiennent celui de gauche. *)
    let%feat c4 = chiffre long "4" in
    let%feat gauche =
      Shape.(
        plaque c fin (-.large, large)
        - bloc (long -. (l /. 2.), long +. (l /. 2.)) (large -. creux, large +. 1.) (m0, m1)
        - bloc (long -. (l /. 2.), long +. (l /. 2.)) (-.large -. 1., -.large +. creux) (m0, m1)
        - bloc (fin -. creux, fin +. 1.) (-.l /. 2., l /. 2.) (m0 -. (jeu_taquet /. 2.), m1)
        - c4 |> tour 2)
    in
    let%feat c2 = chiffre long "2" in
    let%feat c5 = chiffre long "5" in
    (* [s] : le côté de la plaque tourné vers le grand côté. *)
    let petit s chiffre =
      let bas = -.large and loin = c in
      let ys = if s > 0. then (bas -. (loin -. large), large) else (-.large, loin) in
      let y0 = if s > 0. then large -. creux else -.large -. 1. in
      Shape.(plaque c fin ys - bloc (long -. (l /. 2.), long +. (l /. 2.)) (y0, y0 +. creux +. 1.) (m0, m1) + taquet_x long (-.s *. a) - chiffre)
    in
    let%feat arriere = tour 1 (petit (-1.) c2) in
    let%feat avant = tour 3 (petit 1. c5) in
    let charniere k bord =
      let f = Frame.make ~origin:(v (bord -. (e /. 2.)) 0. (e /. 2.)) ~x:V3.ex ~z:(V3.neg V3.ey) in
      Frame.rotate ~axis:V3.ez ~deg:(90. *. float k) f
    in
    let monde = ("plat", Frame.world) in
    let blanc = (235, 235, 230) and rouge = (200, 40, 40) in
    let plate nom ?(ports = []) s = Part.make nom ~color:blanc ~ports:(monde :: ports) s in
    let num nom k s = Part.make nom ~color:rouge ~ports:[ monde ] (tour k s) in
    let pf = plate "fond" fond ~ports:(List.init 4 (fun k -> (Printf.sprintf "charniere%d" k, charniere k c))) in
    let pd = plate "droite" droite ~ports:[ ("fond", charniere 0 c); ("couvercle", charniere 0 bord2) ] in
    let pc = plate "couvercle" couvercle ~ports:[ ("droite", charniere 0 bord2) ] in
    let pr = plate "arriere" arriere ~ports:[ ("fond", charniere 1 c) ] in
    let pg = plate "gauche" gauche ~ports:[ ("fond", charniere 2 c) ] in
    let pa = plate "avant" avant ~ports:[ ("fond", charniere 3 c) ] in
    let n1 = num "1" 0 c1 and n2 = num "2" 1 c2 and n3 = num "3" 0 c3 and n4 = num "4" 2 c4 and n5 = num "5" 3 c5 and n6 = num "6" 0 c6 in
    let pivot nom a b = Joint.revolute ~name:nom ~limits:(0., 90.) a b in
    let colle a b = Joint.fixed ~name:("encre_" ^ b.Part.name) Part.(a @: "plat") Part.(b @: "plat") in
    Doc.return
      (Assembly.assemble ~ground:pf
         ~stages:[ [ ("gauche", 90.) ]; [ ("arriere", 90.); ("avant", 90.) ]; [ ("droite", 90.) ]; [ ("couvercle", 90.) ] ]
         [ pf; pd; pc; pr; pg; pa; n1; n2; n3; n4; n5; n6 ]
         [ pivot "droite" Part.(pf @: "charniere0") Part.(pd @: "fond");
           pivot "couvercle" Part.(pd @: "couvercle") Part.(pc @: "droite");
           pivot "arriere" Part.(pf @: "charniere1") Part.(pr @: "fond");
           pivot "gauche" Part.(pf @: "charniere2") Part.(pg @: "fond");
           pivot "avant" Part.(pf @: "charniere3") Part.(pa @: "fond");
           colle pc n1; colle pr n2; colle pd n3; colle pg n4; colle pa n5; colle pf n6 ])
