(* Roue à rochet et cliquet : la roue tourne dans un sens, le cliquet la bloque dans l'autre.
   Un élastique tendu entre les deux ergots ramène le cliquet dans les dents. *)
open Cad
open Geom
open Cad_mech
open Cad_parts

let deg = 180. /. Float.pi

let model : Assembly.t Doc.t =
  let%param dents = 14. [@range 8., 30.] in
  let%param rayon = 26. [@range 18., 60.] [@unit "mm"] in
  let%param hauteur_dent = 4. [@range 2., 6.] [@unit "mm"] in
  let%param epaisseur = 6. [@range 4., 12.] [@unit "mm"] in
  let%param axe = 3. [@range 2., 5.] [@unit "mm"] in
  let%param jeu = 0.3 [@range 0.15, 0.5] [@unit "mm"] in
  let n = Float.to_int (Float.round dents) and e = epaisseur and h = hauteur_dent in
  let pas = 360. /. float n in
  let r0 = rayon -. h in
  let moyeu = Pivot.head_radius ~clearance:jeu axe +. 1.8 in
  (* Pivot du cliquet : assez haut pour que le bras passe au-dessus des dents, et que l'effort
     de la roue bloquée plaque le bec au fond de la denture. *)
  let xc = Float.max (0.9 *. rayon) (rayon *. sin (pas /. deg) +. axe +. 4.) in
  let yc = r0 +. (xc *. ((h /. (r0 *. pas /. deg)) +. 0.2)) +. (0.8 *. moyeu) in
  let bec = V2.v 0. (r0 +. jeu) in
  (* Denture : au repos, un flanc droit un peu à gauche du bec, le creux sous lui ; en tournant
     dans le sens direct, le rayon monte doucement puis retombe. Relevé d'une dent, le bec
     recule de [h (yc - r0) / xc] : le flanc doit être au-delà pour qu'il retombe. *)
  let recul = (jeu +. 0.3 +. (h *. (yc -. r0) /. xc)) /. r0 *. deg in
  let rayon_a phi =
    let u = (90. +. recul -. phi) /. pas in
    r0 +. (h *. (u -. Float.floor u))
  in
  let profil =
    let polaire r a = V2.rotate ~deg:a (V2.v r 0.) in
    Profile.polygon
      (List.concat (List.init n (fun i ->
           let a0 = 90. +. recul +. (pas *. float i) in
           (* sens direct : du sommet (juste après le flanc) au creux suivant *)
           List.init 9 (fun k -> let u = float k /. 8. in polaire (rayon -. (h *. u)) (a0 +. (pas *. u))))))
  in
  let%feat roue = Shape.(extrude ~h:e profil - Pivot.bore ~clearance:jeu ~r:axe ~e ()) in
  let ergot = 10. in
  let%feat cliquet =
    (* repère du cliquet : son pivot *)
    let p x y = V2.v (x -. xc) (y -. yc) in
    let bras = Profile.polygon [ p bec.x bec.y; p xc (yc -. (moyeu *. 0.8)); p xc (yc +. (moyeu *. 0.8)); p 3. (r0 +. h +. 5.); p 0.6 (r0 +. h +. 3.) ] in
    Shape.(
      extrude ~h:e bras + cylinder ~r:moyeu ~h:e ()
      + (Pivot.link ~l:(moyeu +. 4.) ~w:5. ~h:e)
      + (cylinder ~r:1.5 ~h:4. () |> translate (V3.v (moyeu +. 4.) 0. e))
      - Pivot.bore ~clearance:jeu ~r:axe ~e ())
  in
  let%feat socle =
    let x1 = xc +. moyeu +. 4. in
    let pivot = Pivot.axle ~clearance:jeu ~r:axe ~e () in
    Shape.(
      (cube (V3.v (x1 +. 8. +. axe) (yc +. ergot +. moyeu +. 8. +. axe) 3.) |> translate (V3.v (-.axe -. 4.) (-.axe -. 4.) (-3.)))
      + pivot
      + (pivot |> translate (V3.v xc yc 0.))
      + (cylinder ~r:2.5 ~h:(jeu +. e +. 4.) () |> translate (V3.v x1 (yc +. ergot +. moyeu) 0.)))
  in
  (* Loi : le cliquet descend jusqu'à ce que son bec soit à [jeu] de la denture. Relever le
     cliquet, c'est tourner dans le sens indirect. *)
  let q_max = 40. in
  let releve t =
    let libre q =
      let c = V2.v xc yc in
      let b = V2.add c (V2.rotate ~deg:(-.q) (V2.sub bec c)) in
      V2.norm b >= rayon_a ((atan2 b.y b.x *. deg) -. t) +. jeu -. 1e-6
    in
    let rec affine bas haut k =
      if k = 0 then haut else let m = (bas +. haut) /. 2. in if libre m then affine bas m (k - 1) else affine m haut (k - 1)
    in
    let rec descend q = if q <= 0. then 0. else if libre (Float.max 0. (q -. 0.5)) then descend (q -. 0.5) else affine (Float.max 0. (q -. 0.5)) q 30 in
    -.descend q_max
  in
  if r0 < Pivot.head_radius ~clearance:jeu axe +. 1.5 then Doc.fail "roue trop petite pour son axe"
  else if h > 0.6 *. rayon *. pas /. deg then Doc.fail "dents trop hautes pour leur nombre : réduisez l'un ou l'autre"
  else
    let bati = Part.make "socle" ~color:(90, 90, 90) socle ~ports:[ ("roue", Frame.at 0. 0. jeu); ("cliquet", Frame.at xc yc jeu) ] in
    let r = Part.make "roue" ~color:(60, 130, 210) roue ~ports:[ ("axe", Frame.world) ] in
    let c = Part.make "cliquet" ~color:(220, 120, 40) cliquet ~ports:[ ("axe", Frame.world) ] in
    Doc.return
      (Assembly.make ~ground:bati
         [ Joint.revolute ~name:"roue" ~limits:(0., 360.) Part.(bati @: "roue") Part.(r @: "axe");
           Joint.revolute ~name:"cliquet" ~limits:(-.q_max, 0.) Part.(bati @: "cliquet") Part.(c @: "axe") ]
         ~laws:[ { input = "roue"; output = "cliquet"; f = releve } ])
