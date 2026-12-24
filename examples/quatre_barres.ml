(* Quatre barres, manivelle-balancier : la manivelle fait des tours complets, le balancier
   oscille. Les barres se clipsent l'une sur l'autre, rien ne dépasse des articulations. *)
open Cad
open Geom
open Cad_mech
open Cad_parts

(* Angle de transmission (bielle, balancier) quand les points A-B..D sont à la distance [f]. *)
let transmission ~bielle:b ~balancier:c f = acos (((b *. b) +. (c *. c) -. (f *. f)) /. (2. *. b *. c)) *. 180. /. Float.pi

let model : Assembly.t Doc.t =
  let%param manivelle = 18. [@range 12., 40.] [@unit "mm"] in
  let%param bielle = 50. [@range 25., 120.] [@unit "mm"] in
  let%param balancier = 40. [@range 25., 120.] [@unit "mm"] in
  let%param entraxe = 55. [@range 30., 150.] [@unit "mm"] in
  let%param epaisseur = 4. [@range 3., 8.] [@unit "mm"] in
  let%param axe = 2.5 [@range 2., 4.] [@unit "mm"] in
  let%param jeu = 0.3 [@range 0.15, 0.5] [@unit "mm"] in
  let e = epaisseur in
  let w = 2. *. (Pivot.head_radius ~clearance:jeu axe +. 1.6) in
  let bore = Pivot.bore ~clearance:jeu ~r:axe ~e () and axle = Pivot.axle ~clearance:jeu ~r:axe ~e () in
  let a_droite l s = Shape.translate (V3.v l 0. 0.) s in
  let%feat socle =
    Shape.((Pivot.link ~l:entraxe ~w ~h:e |> translate (V3.v 0. 0. (-.e))) + axle + a_droite entraxe axle)
  in
  let barre l = Shape.(Pivot.link ~l ~w ~h:e - bore + (axle |> translate (V3.v l 0. e))) in
  let%feat barre_manivelle = barre manivelle in
  let%feat barre_balancier = barre balancier in
  let%feat barre_bielle = Shape.(Pivot.link ~l:bielle ~w ~h:e - bore - a_droite bielle bore) in
  let court = manivelle +. w and mu0 = transmission ~bielle ~balancier (entraxe -. manivelle) in
  let mu1 = transmission ~bielle ~balancier (entraxe +. manivelle) in
  if Float.is_nan mu0 || Float.is_nan mu1 || manivelle > Float.min bielle (Float.min balancier entraxe) then
    Doc.fail "la manivelle ne peut pas faire un tour : raccourcissez-la (règle de Grashof)"
  else if mu0 < 25. || mu1 > 155. then Doc.fail "bielle et balancier presque alignés : le mécanisme coincerait"
  else if entraxe < court +. jeu then Doc.fail "la manivelle touche le pivot du balancier : augmentez l'entraxe"
  else
    let bas = Frame.world and haut l = Frame.at l 0. (e +. jeu) in
    let bati = Part.make "socle" ~color:(90, 90, 90) socle ~ports:[ ("A", Frame.at 0. 0. jeu); ("D", Frame.at entraxe 0. jeu) ] in
    let m = Part.make "manivelle" ~color:(220, 120, 40) barre_manivelle ~ports:[ ("A", bas); ("B", haut manivelle) ] in
    let b = Part.make "bielle" ~color:(60, 130, 210) barre_bielle ~ports:[ ("B", bas); ("C", Frame.at bielle 0. 0.) ] in
    let c = Part.make "balancier" ~color:(80, 170, 90) barre_balancier ~ports:[ ("D", bas); ("C", haut balancier) ] in
    (* Départ manivelle à 0° : triangle B-C-D, coude vers le haut. *)
    let deg x = x *. 180. /. Float.pi in
    let f = entraxe -. manivelle in
    let au_sommet x y z = deg (acos (((x *. x) +. (y *. y) -. (z *. z)) /. (2. *. x *. y))) in
    Doc.return
      (Assembly.make ~ground:bati
         [ Joint.revolute ~name:"manivelle" Part.(bati @: "A") Part.(m @: "A");
           Joint.revolute ~name:"bielle" ~init:(au_sommet f bielle balancier) Part.(m @: "B") Part.(b @: "B");
           Joint.revolute ~name:"balancier" ~init:(180. -. au_sommet f balancier bielle) Part.(bati @: "D") Part.(c @: "D") ]
         ~loops:[ Joint.revolute ~name:"C" Part.(c @: "C") Part.(b @: "C") ])
