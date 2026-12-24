(* Boîte pour piles AA debout, couvercle tenu par deux clips à crochet démontables.
   Boîte : imprimée debout. Couvercle : à plat, face gravée sur le plateau, crochets vers le haut.
   Sans support. Le curseur « couvercle » le soulève (mm) ; 0 = fermé. Le contact signalé au
   passage des dents est voulu : ce sont les lames qui plient. *)
open Cad
open Geom
open Cad_mech
open Cad_parts

let arrondi ~w ~h ~r = Profile.(offset r (rect ~center:true ~w:(w -. (2. *. r)) ~h:(h -. (2. *. r)) ()))

let model : Assembly.t Doc.t =
  let%param piles = 4 [@range 2, 6] in
  let%param diametre_pile = 14.5 [@range 13.5, 15.] [@unit "mm"] in
  let%param longueur_pile = 50.5 [@range 49., 51.] [@unit "mm"] in
  let%param jeu_pile = 0.5 [@range 0.2, 1.] [@unit "mm"] in
  let%param paroi = 1.6 [@range 1.2, 4.] [@unit "mm"] in
  let%param couvercle_e = 3. [@range 2., 5.] [@unit "mm"] in
  let%param jeu_clip = 0.2 [@range 0.15, 0.35] [@unit "mm"] in
  let%param course = 25. [@range 15., 40.] [@unit "mm"] in
  (* clip : largeur, hauteur, épaisseur de lame, saillie de la dent *)
  let w = 8. and l = 12. and t = 1.6 and d = 0.6 in
  let fond = 2. and cloison = 1.6 and rayon_coin = 4. in
  let trou = diametre_pile +. (2. *. jeu_pile) in
  let pas = trou +. cloison in
  let haut = fond +. longueur_pile +. 1. in
  (* axe des lames : 1,2 mm de matière entre le logement et les alvéoles *)
  let yc = (trou /. 2.) +. 1.2 +. (t /. 2.) +. d +. jeu_clip in
  let demi_l = (float (piles - 1) *. pas /. 2.) +. (trou /. 2.) +. 2. in
  (* le logement va jusqu'à t + jeu au-delà de l'axe ; la paroi vient après *)
  let demi_w = yc +. t +. jeu_clip +. paroi in
  let contour = arrondi ~w:(2. *. demi_l) ~h:(2. *. demi_w) ~r:rayon_coin in
  (* les deux clips, dent vers l'extérieur : le second est tourné d'un demi-tour *)
  let deux_clips ~z s =
    Shape.union
      [ Shape.translate (V3.v 0. yc z) s;
        Shape.(s |> rotate ~axis:V3.ez ~deg:180. |> translate (V3.v 0. (-.yc) z)) ]
  in
  let%feat bloc = Shape.extrude ~h:haut contour in
  let%feat alveoles =
    let alveole i =
      let x = (float i -. (float (piles - 1) /. 2.)) *. pas in
      Shape.(cylinder ~r:(trou /. 2.) ~h:(haut -. fond +. 1.) () |> translate (V3.v x 0. fond))
    in
    Shape.union (List.init piles alveole)
  in
  let%feat logements = deux_clips ~z:haut (Snap.socket ~clearance:jeu_clip ~w ~l ~t ~d ()) in
  let%feat boite = Shape.(bloc - alveoles - logements) in
  let%feat plaque = Shape.extrude ~h:couvercle_e contour in
  let%feat crochets = deux_clips ~z:(couvercle_e -. 0.01) (Snap.hook ~w ~l ~t ~d ()) in
  let%feat gravure =
    let texte = Printf.sprintf "%d AA" piles in
    (* taille 8, réduite si le texte dépasse la longueur du couvercle *)
    let taille = Float.min 8. (8. *. ((2. *. demi_l) -. 6.) /. Text.width ~size:8. texte) in
    (* en miroir : le couvercle est retourné au montage *)
    Shape.(
      extrude ~h:1.6 (Text.profile ~center:true ~size:taille texte)
      |> mirror ~normal:V3.ex
      |> translate (V3.v 0. 0. (-1.)))
  in
  let%feat couvercle = Shape.(plaque + crochets - gravure) in
  (* Pose montée : demi-tour autour de y, face intérieure du couvercle sur le dessus de la boîte. *)
  let port_couvercle =
    Frame.make ~origin:(V3.v 0. 0. couvercle_e) ~x:(V3.v (-1.) 0. 0.) ~z:(V3.v 0. 0. (-1.))
  in
  let b = Part.make "boite" ~color:(60, 130, 210) boite ~ports:[ ("dessus", Frame.at 0. 0. haut) ] in
  let c = Part.make "couvercle" ~color:(220, 120, 40) couvercle ~ports:[ ("dessous", port_couvercle) ] in
  Doc.return
    (Assembly.assemble [ b; c ]
       [ Joint.prismatic ~name:"couvercle" ~limits:(0., course) ~init:course Part.(b @: "dessus") Part.(c @: "dessous") ])
