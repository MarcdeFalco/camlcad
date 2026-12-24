open Cad
open Cad_mech

let model : Cad_mech.Assembly.t Doc.t =
  let%param cote = 30. [@range 7.5, 120.] [@unit "mm"] in
  let%param e = 5. [@range 1.25, 20.] [@unit "mm"] in
  let%param axe = 2. [@range 0.5, 8.] [@unit "mm"] in
  let%param jeu = 0.3 [@range 0.075, 1.2] [@unit "mm"] in
  let%param lang = 5. [@range 1.25, 20.] [@unit "mm"] in
  let%param taquet = 2. [@range 0.5, 8.] [@unit "mm"] in
  let%param prise = 10. [@range 2.5, 40.] [@unit "mm"] in
  let%param aisance = 0.6 [@range 0.15, 2.4] [@unit "mm"] in
  let%feat boite1 = Shape.(cube (Geom.V3.v (cote) (cote) (e)) |> translate (Geom.V3.v (-. (cote /. 2.)) (-. (cote /. 2.)) 0.)) in
  let%feat conge2 =
    let rayon = (e /. 2.) in
    let t = rayon in
    let repere = Edge.between boite1 "haut" "droite" in
    Shape.(extrude ~h:(Edge.length boite1 "haut" "droite" +. 0.02) (Profile.difference (Profile.polygon [ Geom.V2.v (-0.0141) (-0.0141); Geom.V2.v t (-0.01); Geom.V2.v t rayon; Geom.V2.v (-0.01) t ]) (Profile.translate (Geom.V2.v t rayon) (Profile.circle ~r:rayon))) |> translate (Geom.V3.v 0. 0. (-0.01)) |> place repere)
  in
  let%feat resultat2 = Shape.(boite1 - conge2) in
  let%feat conge3 =
    let rayon = (e /. 2.) in
    let t = rayon in
    let repere = Edge.between boite1 "haut" "arriere" in
    Shape.(extrude ~h:(Edge.length boite1 "haut" "arriere" +. 0.02) (Profile.difference (Profile.polygon [ Geom.V2.v (-0.0141) (-0.0141); Geom.V2.v t (-0.01); Geom.V2.v t rayon; Geom.V2.v (-0.01) t ]) (Profile.translate (Geom.V2.v t rayon) (Profile.circle ~r:rayon))) |> translate (Geom.V3.v 0. 0. (-0.01)) |> place repere)
  in
  let%feat resultat3 = Shape.(resultat2 - conge3) in
  let%feat conge4 =
    let rayon = (e /. 2.) in
    let t = rayon in
    let repere = Edge.between boite1 "haut" "gauche" in
    Shape.(extrude ~h:(Edge.length boite1 "haut" "gauche" +. 0.02) (Profile.difference (Profile.polygon [ Geom.V2.v (-0.0141) (-0.0141); Geom.V2.v t (-0.01); Geom.V2.v t rayon; Geom.V2.v (-0.01) t ]) (Profile.translate (Geom.V2.v t rayon) (Profile.circle ~r:rayon))) |> translate (Geom.V3.v 0. 0. (-0.01)) |> place repere)
  in
  let%feat resultat4 = Shape.(resultat3 - conge4) in
  let%feat conge5 =
    let rayon = (e /. 2.) in
    let t = rayon in
    let repere = Edge.between boite1 "avant" "haut" in
    Shape.(extrude ~h:(Edge.length boite1 "avant" "haut" +. 0.02) (Profile.difference (Profile.polygon [ Geom.V2.v (-0.0141) (-0.0141); Geom.V2.v t (-0.01); Geom.V2.v t rayon; Geom.V2.v (-0.01) t ]) (Profile.translate (Geom.V2.v t rayon) (Profile.circle ~r:rayon))) |> translate (Geom.V3.v 0. 0. (-0.01)) |> place repere)
  in
  let%feat resultat5 = Shape.(resultat4 - conge5) in
  let%feat boite6 = Shape.(cube (Geom.V3.v (e +. jeu +. 1.) (lang +. 2. *. jeu) (e +. 2.)) |> translate (Geom.V3.v (cote /. 2. -. e -. jeu) (-. lang /. 2. -. jeu) (-1.))) in
  let%feat resultat6 = Shape.(resultat5 - boite6) in
  let%feat reseau7 =
    Shape.(union (List.init 4 (fun i -> boite6 |> rotate ~axis:Geom.V3.ez ~deg:(float i *. 90.))))
  in
  let%feat resultat7 = Shape.(resultat6 - reseau7) in
  let%feat cylindre8 = Shape.(cylinder ~r:(axe /. 2.) ~h:(lang +. 2. *. jeu +. 1.) () |> rotate ~axis:Geom.V3.ex ~deg:(-90.) |> translate (Geom.V3.v (cote /. 2. -. e /. 2.) (-. lang /. 2. -. jeu -. 0.5) (e /. 2.))) in
  let%feat resultat8 = Shape.(resultat7 + cylindre8) in
  let%feat reseau9 =
    Shape.(union (List.init 4 (fun i -> cylindre8 |> rotate ~axis:Geom.V3.ez ~deg:(float i *. 90.))))
  in
  let%feat resultat9 = Shape.(resultat8 + reseau9) in
  let fond = Part.make ~color:(140, 154, 168) "fond" resultat9 in
  let%feat boite10 = Shape.(cube (Geom.V3.v (cote -. e -. jeu) (cote) (e)) |> translate (Geom.V3.v (cote /. 2. +. jeu) (-. (cote /. 2.)) 0.)) in
  let%feat conge11 =
    let rayon = (e /. 2.) in
    let t = rayon in
    let repere = Edge.between boite10 "droite" "haut" in
    Shape.(extrude ~h:(Edge.length boite10 "droite" "haut" +. 0.02) (Profile.difference (Profile.polygon [ Geom.V2.v (-0.0141) (-0.0141); Geom.V2.v t (-0.01); Geom.V2.v t rayon; Geom.V2.v (-0.01) t ]) (Profile.translate (Geom.V2.v t rayon) (Profile.circle ~r:rayon))) |> translate (Geom.V3.v 0. 0. (-0.01)) |> place repere)
  in
  let%feat resultat11 = Shape.(boite10 - conge11) in
  let%feat boite12 = Shape.(cube (Geom.V3.v (e +. jeu +. 1.) (lang) (e)) |> translate (Geom.V3.v (cote /. 2. -. e) (-. lang /. 2.) 0.)) in
  let%feat resultat12 = Shape.(resultat11 + boite12) in
  let%feat conge13 =
    let rayon = (e /. 2.) in
    let t = rayon in
    let repere = Edge.between boite12 "haut" "gauche" in
    Shape.(extrude ~h:(Edge.length boite12 "haut" "gauche" +. 0.02) (Profile.difference (Profile.polygon [ Geom.V2.v (-0.0141) (-0.0141); Geom.V2.v t (-0.01); Geom.V2.v t rayon; Geom.V2.v (-0.01) t ]) (Profile.translate (Geom.V2.v t rayon) (Profile.circle ~r:rayon))) |> translate (Geom.V3.v 0. 0. (-0.01)) |> place repere)
  in
  let%feat resultat13 = Shape.(resultat12 - conge13) in
  let%feat cylindre14 = Shape.(cylinder ~r:(axe /. 2. +. jeu) ~h:(lang +. 2.) () |> rotate ~axis:Geom.V3.ex ~deg:(-90.) |> translate (Geom.V3.v (cote /. 2. -. e /. 2.) (-. lang /. 2. -. 1.) (e /. 2.))) in
  let%feat resultat14 = Shape.(resultat13 - cylindre14) in
  let%feat boite15 = Shape.(cube (Geom.V3.v (e +. jeu +. 1.) (lang +. 2. *. jeu) (e +. 2.)) |> translate (Geom.V3.v (1.5 *. cote -. e -. e -. jeu) (-. lang /. 2. -. jeu) (-1.))) in
  let%feat resultat15 = Shape.(resultat14 - boite15) in
  let%feat cylindre16 = Shape.(cylinder ~r:(axe /. 2.) ~h:(lang +. 2. *. jeu +. 1.) () |> rotate ~axis:Geom.V3.ex ~deg:(-90.) |> translate (Geom.V3.v (1.5 *. cote -. e -. e /. 2.) (-. lang /. 2. -. jeu -. 0.5) (e /. 2.))) in
  let%feat resultat16 = Shape.(resultat15 + cylindre16) in
  let droite = Part.make ~color:(220, 120, 40) "droite" resultat16 in
  let%feat boite17 = Shape.(cube (Geom.V3.v (cote -. e -. jeu) (cote) (e)) |> translate (Geom.V3.v (1.5 *. cote -. e +. jeu) (-. (cote /. 2.)) 0.)) in
  let%feat boite18 = Shape.(cube (Geom.V3.v (e +. jeu +. 1.) (lang) (e)) |> translate (Geom.V3.v (1.5 *. cote -. e -. e) (-. lang /. 2.) 0.)) in
  let%feat resultat18 = Shape.(boite17 + boite18) in
  let%feat conge19 =
    let rayon = (e /. 2.) in
    let t = rayon in
    let repere = Edge.between boite18 "haut" "gauche" in
    Shape.(extrude ~h:(Edge.length boite18 "haut" "gauche" +. 0.02) (Profile.difference (Profile.polygon [ Geom.V2.v (-0.0141) (-0.0141); Geom.V2.v t (-0.01); Geom.V2.v t rayon; Geom.V2.v (-0.01) t ]) (Profile.translate (Geom.V2.v t rayon) (Profile.circle ~r:rayon))) |> translate (Geom.V3.v 0. 0. (-0.01)) |> place repere)
  in
  let%feat resultat19 = Shape.(resultat18 - conge19) in
  let%feat cylindre20 = Shape.(cylinder ~r:(axe /. 2. +. jeu) ~h:(lang +. 2.) () |> rotate ~axis:Geom.V3.ex ~deg:(-90.) |> translate (Geom.V3.v (1.5 *. cote -. e -. e /. 2.) (-. lang /. 2. -. 1.) (e /. 2.))) in
  let%feat resultat20 = Shape.(resultat19 - cylindre20) in
  let couvercle = Part.make ~color:(60, 130, 210) "couvercle" resultat20 in
  Doc.return
    (Assembly.assemble
       [ fond; droite; couvercle ]
       [])