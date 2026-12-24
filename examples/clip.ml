(* Fermeture à clip : la fiche entre dans la prise, ses deux languettes plient puis se
   referment derrière les fenêtres ; on les pince par les fenêtres pour ressortir. Le
   passage des crochets est un contact voulu : c'est la flexion des languettes. *)
open Cad
open Geom
open Cad_mech
open Cad_parts

let model : Assembly.t Doc.t =
  let%param longueur = 22. [@range 12., 50.] [@unit "mm"] in
  let%param lame = 2. [@range 1.2, 4.] [@unit "mm"] in
  let%param crochet = 1.6 [@range 0.8, 3.] [@unit "mm"] in
  let%param largeur = 24. [@range 14., 60.] [@unit "mm"] in
  let%param epaisseur = 6. [@range 4., 12.] [@unit "mm"] in
  let%param jeu = 0.25 [@range 0.15, 0.5] [@unit "mm"] in
  let e = epaisseur and paroi = 2.4 and semelle = 8. in
  let demi = largeur /. 2. in
  let bout = Snap.reach ~l:longueur ~hook:crochet () in
  let plat = V3.v 0. 0. 0. in
  let%feat fiche =
    let languette = Shape.(Snap.arm ~l:longueur ~t:lame ~w:e ~hook:crochet () |> translate (V3.v 0. demi 0.)) in
    Shape.(
      (cube (V3.v semelle (largeur +. (2. *. (paroi +. jeu))) e) |> translate (V3.v (-.semelle) (-.demi -. paroi -. jeu) 0.))
      + languette + mirror ~normal:V3.ey languette
      (* guide central, qui garde la fiche droite *)
      + (cube (V3.v (0.7 *. longueur) 3. e) |> translate (V3.v 0. (-1.5) 0.)))
  in
  let long = bout +. jeu +. paroi in
  (* La prise se dessine couchée, entrée en x = 0, et s'imprime debout sur son fond : seules les
     fenêtres sont à franchir, pas toute la largeur. *)
  let debout = Frame.make ~origin:(V3.v 0. 0. long) ~x:(V3.neg V3.ez) ~z:V3.ex in
  let%feat prise =
    (* étui de section intérieure largeur × e, plus le jeu *)
    let dy = demi +. jeu in
    Shape.(
      (cube (V3.v long (2. *. (dy +. paroi)) (e +. (2. *. (jeu +. paroi)))) |> translate (V3.v 0. (-.dy -. paroi) (-.jeu -. paroi)))
      - (cube (V3.v (long -. paroi +. 1.) (2. *. dy) (e +. (2. *. jeu))) |> translate (V3.v (-1.) (-.dy) (-.jeu)))
      - (cube (V3.v (bout -. longueur +. (3. *. jeu)) (2. *. (dy +. paroi +. 1.)) (e +. (2. *. jeu)))
        |> translate (V3.v (longueur -. (2. *. jeu)) (-.dy -. paroi -. 1.) (-.jeu)))
      |> place debout)
  in
  let allongement = Snap.strain ~l:longueur ~t:lame ~hook:crochet in
  if allongement > 0.04 then
    Doc.fail (Printf.sprintf "les languettes casseraient (allongement %.1f %%, 4 %% au plus) : allongez-les, ou réduisez la lame ou le crochet" (100. *. allongement))
  else if demi -. lame < 1.5 +. crochet +. jeu then Doc.fail "pas la place de plier les languettes : augmentez la largeur"
  else if crochet < 2. *. jeu +. 0.2 then Doc.fail "crochet trop petit pour ce jeu"
  else
    let axe o = Frame.make ~origin:o ~x:V3.ey ~z:V3.ex in
    let p = Part.make "prise" ~color:(60, 130, 210) prise ~ports:[ ("entree", Frame.compose debout (axe (V3.v (-.jeu) 0. 0.))) ] in
    let f = Part.make "fiche" ~color:(220, 120, 40) fiche ~ports:[ ("bout", axe plat) ] in
    Doc.return (Assembly.make ~ground:p [ Joint.prismatic ~name:"enfoncement" ~limits:(-.bout -. 5., 0.) Part.(p @: "entree") Part.(f @: "bout") ])
