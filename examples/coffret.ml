(* Coffret à charnière imprimé en place : les deux coques sortent du plateau ouvertes à plat,
   reliées par des pointes captives. Aucun montage. *)
open Cad
open Geom
open Cad_mech
open Cad_parts

let model : Assembly.t Doc.t =
  let%param longueur = 60. [@range 30., 150.] [@unit "mm"] in
  let%param largeur = 40. [@range 20., 120.] [@unit "mm"] in
  let%param hauteur = 24. [@range 16., 80.] [@unit "mm"] in
  let%param paroi = 2. [@range 1.2, 4.] [@unit "mm"] in
  let%param rayon = 4. [@range 3., 6.] [@unit "mm"] in
  let%param noeuds = 5. [@range 3., 9.] in
  let%param jeu = 0.3 [@range 0.15, 0.5] [@unit "mm"] in
  let n = Float.to_int (Float.round noeuds) in
  let h = hauteur /. 2. (* hauteur d'une coque, et de l'axe de charnière *) in
  let d = rayon +. jeu in
  let pas = longueur /. float n in
  let coque =
    let v x y z = V3.v x y z in
    Shape.(
      (cube (v longueur largeur (h -. (jeu /. 4.))) |> translate (v 0. d 0.))
      - (cube (v (longueur -. (2. *. paroi)) (largeur -. (2. *. paroi)) h) |> translate (v paroi (d +. paroi) paroi)))
  in
  (* Nœuds d'axe x, portés par une jambe à 45° partant de la paroi (rien à soutenir). *)
  let jambe =
    let s = rayon *. Float.sqrt 0.5 in
    Profile.(union (translate (V2.v 0. h) (circle ~r:rayon)) (polygon V2.[ v (-.s) (h -. s); v (d +. 0.01) (h -. (2. *. s) -. d -. 0.01); v (d +. 0.01) h; v 0. h ]))
  in
  let vers_x = Frame.make ~origin:V3.zero ~x:V3.ey ~z:V3.ex in
  let r_pointe = rayon -. 1.2 in
  let pointe x s = Shape.(s |> rotate ~axis:V3.ey ~deg:90. |> translate (V3.v x 0. h)) in
  let noeuds_de parite =
    Shape.union
      (List.filter_map
         (fun i ->
           if i mod 2 <> parite then None
           else
             let x0 = (float i *. pas) +. (if i = 0 then 0. else jeu /. 2.) in
             let x1 = (float (i + 1) *. pas) -. if i = n - 1 then 0. else jeu /. 2. in
             let corps = Shape.(extrude ~h:(x1 -. x0) jambe |> place vers_x |> translate (V3.v x0 0. 0.)) in
             (* une pointe au bout, une empreinte au départ *)
             let corps = if i = n - 1 then corps else Shape.(corps + pointe x1 (Pivot.cone ~r:r_pointe)) in
             Some (if i = 0 then corps else Shape.(corps - pointe (x0 -. jeu) (Pivot.socket ~clearance:jeu ~r:r_pointe ()))))
         (List.init n Fun.id))
  in
  let%feat boite = Shape.(coque + noeuds_de 0) in
  let%feat couvercle = Shape.(mirror ~normal:V3.ey (coque + noeuds_de 1)) in
  if h < (2. *. Float.sqrt 0.5 *. rayon) +. d then Doc.fail "coffret trop bas pour cette charnière"
  else if pas < r_pointe +. 2. then Doc.fail "trop de nœuds pour cette longueur"
  else
    let axe = Frame.make ~origin:(V3.v 0. 0. h) ~x:V3.ey ~z:V3.ex in
    let b = Part.make "boite" ~color:(60, 130, 210) boite ~ports:[ ("charniere", axe) ] in
    let c = Part.make "couvercle" ~color:(220, 120, 40) couvercle ~ports:[ ("charniere", axe) ] in
    Doc.return
      (Assembly.make ~ground:b
         [ Joint.revolute ~name:"ouverture" ~limits:(-180., 0.) Part.(b @: "charniere") Part.(c @: "charniere") ])
