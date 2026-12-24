(* Boîte cubique imprimée à plat, axes de charnière en place, pas encore articulée. *)
open Cad
open Cad_mech
open Geom

let model : Cad_mech.Assembly.t Doc.t =
  let%param cote = 30. [@unit "mm"] in
  let%param ep = 5. [@unit "mm"] in
  let%param jeu = 0.3 [@unit "mm"] in
  let%param serrage = 0.1 [@unit "mm"] in
  let r = ep /. 2. in
  let d = r +. jeu and h = (cote /. 2.) -. r and haut = cote -. ep in
  let l = 0.55 *. h and c = 0.25 *. h and demi = h -. d in
  let box x0 x1 y0 y1 z0 z1 = Shape.(cube (V3.v (x1 -. x0) (y1 -. y0) (z1 -. z0)) |> translate (V3.v x0 y0 z0)) in
  let tige r y0 y1 = Shape.(cylinder ~r ~h:(y1 -. y0) () |> rotate ~axis:V3.ex ~deg:(-90.) |> translate (V3.v 0. y0 0.)) in
  let noeud y0 y1 bras = Shape.(tige r y0 y1 + box (Float.min 0. bras) (Float.max 0. bras) y0 y1 (-.r) r) in
  let porteur = Shape.(noeud (-.l) (-.c -. jeu) (-.d -. 1.) + noeud (c +. jeu) l (-.d -. 1.) + tige 1. (-.l) l) in
  let porte plaque = Shape.(plaque + noeud (-.c) c (d +. 1.) - tige (1. +. jeu) (-.c -. 1.) (c +. 1.)) in
  let plaque x1 demi = box d x1 (-.demi) demi (-.r) r in
  let pose a deg s = Shape.place (Frame.rotate ~axis:V3.ez ~deg (Frame.at a 0. r)) s in
  let%feat fond1 = Shape.(box (-.demi) demi (-.demi) demi 0. ep + pose h 0. porteur + pose h 90. porteur + pose h 180. porteur + pose h 270. porteur) in
  let fond = Part.make ~color:(140, 154, 168) "fond" fond1 in
  let%feat est1 = pose h 0. (porte (plaque (haut -. d) demi)) in
  let est = Part.make ~color:(220, 120, 40) "est" est1 in
  let%feat ouest1 = pose h 180. (porte (plaque (haut -. d) demi)) in
  let ouest = Part.make ~color:(60, 130, 210) "ouest" ouest1 in
  let%feat sud1 = pose h 270. (porte Shape.(plaque (haut -. d) (cote /. 2.) + box (haut -. d -. 1.) (haut -. r +. 1.7) (-4.) 4. (-1.) 1.)) in
  let sud = Part.make ~color:(80, 170, 90) "sud" sud1 in
  let%feat nord1 = Shape.(pose h 90. (porte (plaque (haut -. d) (cote /. 2.))) + pose (h +. haut) 90. porteur) in
  let nord = Part.make ~color:(200, 70, 70) "nord" nord1 in
  let%feat couvercle1 =
    pose (h +. haut) 90.
      (porte Shape.(plaque (cote -. r) (cote /. 2.) - box (haut -. 1. +. serrage) (haut +. 1. -. serrage) (-4. -. jeu) (4. +. jeu) (r -. 2.) (r +. 1.)))
  in
  let couvercle = Part.make ~color:(150, 100, 190) "couvercle" couvercle1 in
  Doc.return
    (Assembly.assemble
       [ fond; est; nord; ouest; sud; couvercle ]
       [])
