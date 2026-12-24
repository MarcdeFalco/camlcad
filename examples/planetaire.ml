(* Train planétaire à chevrons : soleil, satellites et couronne s'impriment en place, d'un
   bloc, sans support ; le porte-satellites, imprimé à part, se clipse par-dessus. *)
open Cad
open Geom
open Cad_mech
open Cad_parts

let model : Assembly.t Doc.t =
  let%param module_ = 1.5 [@range 1., 3.] [@unit "mm"] in
  let%param dents_soleil = 12. [@range 10., 30.] in
  let%param dents_satellite = 15. [@range 12., 30.] in
  let%param satellites = 3. [@range 2., 6.] in
  let%param epaisseur = 10. [@range 6., 25.] [@unit "mm"] in
  let%param helice = 25. [@range 0., 35.] [@unit "°"] in
  let%param axe = 3. [@range 2., 6.] [@unit "mm"] in
  let%param jeu = 0.25 [@range 0.1, 0.5] [@unit "mm"] in
  let entier x = Float.to_int (Float.round x) in
  let zs = entier dents_soleil and zp = entier dents_satellite and n = entier satellites in
  let zc = zs + (2 * zp) in
  let a = Gear.center_distance ~module_ zs zp in
  let deg i = V2.rotate ~deg:i (V2.v a 0.) in
  (* Un satellite n'entre qu'aux multiples de 360 / (zs + zc) : au plus près du partage égal. *)
  let angle i =
    let t = float (zs + zc) in
    Float.round (float i *. t /. float n) *. 360. /. t
  in
  let angles = List.init n angle in
  let voisins = List.init n (fun i -> let s = if i = n - 1 then 360. -. angle i else angle (i + 1) -. angle i in 2. *. a *. sin (s *. Float.pi /. 360.)) in
  let roue ~helix ~teeth = Gearing.chevron ~helix ~module_ ~teeth ~h:epaisseur (Gear.spur ~backlash:jeu ~module_ ~teeth ()) in
  let phase t = Gearing.phase ~dir:t zs zp in
  let phase_couronne = Gearing.cavity_phase ~from:(phase 0.) ~dir:0. zp zc in
  let e_porte = 4. and tige = Gear.root_radius ~module_ ~teeth:zs -. 0.5 in
  let%feat couronne =
    Shape.(
      cylinder ~r:(Gear.pitch_radius ~module_ ~teeth:zc +. (1.25 *. module_) +. 4.) ~h:epaisseur ()
      - Gearing.chevron ~helix:(-.helice) ~module_ ~teeth:zc ~h:epaisseur
          (Profile.rotate ~deg:phase_couronne (Gearing.cavity ~backlash:jeu ~module_ ~teeth:zc ())))
  in
  let%feat soleil =
    (* la tige traverse le porte-satellites ; six pans creux pour l'entraîner *)
    Shape.(
      roue ~helix:helice ~teeth:zs
      + (cylinder ~r:tige ~h:(jeu +. e_porte +. 4.) () |> translate (V3.v 0. 0. epaisseur))
      - (extrude ~h:(epaisseur +. e_porte +. 4.) (Profile.polygon (List.init 6 (fun i -> V2.rotate ~deg:(60. *. float i) (V2.v (tige *. 0.6) 0.))))
        |> translate (V3.v 0. 0. (jeu +. 4.))))
  in
  let%feat satellite =
    (* l'axe vient du dessus, face plane côté plateau *)
    Shape.(
      roue ~helix:(-.helice) ~teeth:zp
      - (Pivot.bore ~clearance:jeu ~r:axe ~e:epaisseur () |> rotate ~axis:V3.ex ~deg:180. |> translate (V3.v 0. 0. epaisseur)))
  in
  let%feat porte =
    (* dans sa position d'impression : plateau à plat, axes vers le haut *)
    let sur f = Shape.union (List.map (fun t -> let p = deg (-.t) in Shape.translate (V3.v p.x p.y e_porte) f) angles) in
    Shape.(
      cylinder ~r:(a +. axe +. 3.) ~h:e_porte ()
      - cylinder ~r:(tige +. jeu) ~h:e_porte ()
      + sur (Pivot.axle ~clearance:jeu ~r:axe ~e:epaisseur ()))
  in
  if List.exists (fun d -> d < 2. *. (Gear.tip_radius ~module_ ~teeth:zp +. jeu)) voisins then
    Doc.fail "trop de satellites : ils se touchent"
  else if Gear.root_radius ~module_ ~teeth:zp < Pivot.head_radius ~clearance:jeu axe +. 1. then
    Doc.fail "satellites trop petits pour cet axe : augmentez leurs dents ou le module"
  else if a -. axe < tige +. jeu +. 1. then Doc.fail "axes trop gros : ils mordent sur le passage du soleil"
  else
    let c =
      Part.make "couronne" ~color:(90, 90, 90) couronne
        ~ports:[ ("axe", Frame.world); ("porte", Frame.at 0. 0. (epaisseur +. jeu)) ]
    in
    let s = Part.make "soleil" ~color:(220, 170, 40) soleil ~ports:[ ("axe", Frame.world) ] in
    (* Le porte-satellites est retourné : son port regarde vers le bas de la pièce. *)
    let retourne = Frame.make ~origin:(V3.v 0. 0. e_porte) ~x:V3.ex ~z:(V3.neg V3.ez) in
    let place_satellite t =
      let p = deg t in
      Frame.compose retourne (Frame.rotate ~axis:V3.ez ~deg:(phase t) Frame.world |> Frame.translate (V3.v p.x p.y (-.epaisseur -. jeu)))
    in
    let nom i = Printf.sprintf "satellite%d" (i + 1) in
    let p =
      Part.make "porte" ~color:(80, 170, 90) porte
        ~ports:(("axe", retourne) :: List.mapi (fun i t -> (nom i, place_satellite t)) angles)
    in
    let sat i = Part.make (nom i) ~color:(60, 130, 210) satellite ~ports:[ ("axe", Frame.world) ] in
    let r x y = float x /. float y in
    Doc.return
      (Assembly.make ~ground:c
         (Joint.revolute ~name:"soleil" Part.(c @: "axe") Part.(s @: "axe")
         :: Joint.revolute ~name:"porte" Part.(c @: "porte") Part.(p @: "axe")
         :: List.init n (fun i -> Joint.revolute ~name:(nom i) Part.(p @: nom i) Part.(sat i @: "axe")))
         ~couplings:
           ({ Assembly.driver = "soleil"; driven = "porte"; ratio = r zs (zs + zc) }
           :: List.init n (fun i -> { Assembly.driver = "porte"; driven = nom i; ratio = -.r zc zp })))
