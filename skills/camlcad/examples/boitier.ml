(* Boîtier de carte électronique (ici 65 × 30 mm, type Raspberry Pi Zero) : bac à coins
   arrondis, quatre bossages pour visser la carte, grille d'aération, ouverture de
   connecteur, couvercle vissé dans quatre colonnes d'angle. Bac et couvercle s'impriment
   côte à côte, à plat, sans support. *)
open Cad
open Geom
open Cad_parts

let arrondi ~w ~h ~r = Profile.(offset r (rect ~center:true ~w:(w -. (2. *. r)) ~h:(h -. (2. *. r)) ()))

(* La même forme aux quatre coins d'un rectangle centré. *)
let aux_coins ~dx ~dy s =
  Shape.union (List.map (fun (i, j) -> Shape.translate (V3.v (i *. dx /. 2.) (j *. dy /. 2.) 0.) s) [ (-1., -1.); (1., -1.); (1., 1.); (-1., 1.) ])

let model : Shape.t Doc.t =
  let%param carte_l = 65. [@range 30., 120.] [@unit "mm"] in
  let%param carte_w = 30. [@range 20., 90.] [@unit "mm"] in
  let%param entraxe_l = 58. [@range 20., 112.] [@unit "mm"] in
  let%param entraxe_w = 23. [@range 12., 82.] [@unit "mm"] in
  let%param vis_carte = 2.5 [@range 2., 3.] [@unit "mm"] in
  let%param hauteur = 18. [@range 14., 60.] [@unit "mm"] in
  let%param paroi = 2. [@range 1.6, 4.] [@unit "mm"] in
  let%param vis = 3. [@range 2.5, 4.] [@unit "mm"] in
  let%param jeu = 0.5 [@range 0.2, 1.] [@unit "mm"] in
  let fond = 2. and pied = 4. in
  let r_colonne = Boss.outer ~wall:1.6 ~d:vis () /. 2. in
  let l_carte = carte_l +. (2. *. jeu) and w = carte_w +. (2. *. jeu) in
  (* Les colonnes d'angle sont au-delà des petits côtés de la carte. *)
  let l = l_carte +. (4. *. r_colonne) in
  let r_int = r_colonne in
  let ext_l = l +. (2. *. paroi) and ext_w = w +. (2. *. paroi) in
  let exterieur = arrondi ~w:ext_l ~h:ext_w ~r:(r_int +. paroi) and interieur = arrondi ~w:l ~h:w ~r:r_int in
  let dx = l -. (2. *. r_colonne) and dy = w -. (2. *. r_colonne) in
  let r_pied = Boss.outer ~wall:1.4 ~d:vis_carte () /. 2. in
  if entraxe_l > carte_l -. (2. *. vis_carte) || entraxe_w > carte_w -. (2. *. vis_carte) then
    Doc.fail "les trous de la carte sortent de la carte : réduisez l'entraxe ou agrandissez la carte"
  else
    let%feat bac = Shape.(extrude ~h:hauteur exterieur - (extrude ~h:hauteur interieur |> translate (V3.v 0. 0. fond))) in
    let%feat colonnes = aux_coins ~dx ~dy (Shape.translate (V3.v 0. 0. (fond -. 0.01)) (Boss.post ~wall:1.6 ~d:vis ~h:(hauteur -. fond) ())) in
    let%feat pieds = aux_coins ~dx:entraxe_l ~dy:entraxe_w (Shape.translate (V3.v 0. 0. (fond -. 0.01)) (Boss.post ~wall:1.4 ~d:vis_carte ~h:pied ())) in
    let%feat grille =
      let region = Profile.rect ~center:true ~w:(entraxe_l -. (2. *. r_pied)) ~h:(entraxe_w -. (2. *. r_pied)) () in
      Shape.(extrude ~h:(fond +. 2.) (Grid.holes ~size:4. ~wall:1.6 region) |> translate (V3.v 0. 0. (-1.)))
    in
    (* Connecteur au milieu du grand côté avant, ouvert vers le haut : pas de pont. *)
    let%feat connecteur =
      Shape.(cube (V3.v 12. (paroi +. 2.) hauteur) |> translate (V3.v (-6.) ((-.ext_w /. 2.) -. 1.) (fond +. pied)))
    in
    let%feat boitier = Shape.(bac + colonnes + pieds - grille - connecteur) in
    let%feat couvercle =
      let levre = Profile.(difference (offset (-.jeu /. 2.) interieur) (offset ((-.jeu /. 2.) -. 1.6) interieur)) in
      let passage = Shape.(cylinder ~r:(Boss.hole Clearance vis /. 2.) ~h:20. () |> translate (V3.v 0. 0. (-1.))) in
      let autour = Shape.(cylinder ~r:(r_colonne +. jeu) ~h:20. () |> translate (V3.v 0. 0. fond)) in
      Shape.(
        extrude ~h:fond exterieur
        + (extrude ~h:3. levre |> translate (V3.v 0. 0. (fond -. 0.01)))
        - aux_coins ~dx ~dy autour - aux_coins ~dx ~dy passage
        |> translate (V3.v 0. (ext_w +. 8.) 0.))
    in
    let%feat piece = Shape.(boitier + couvercle) in
    Doc.return piece
