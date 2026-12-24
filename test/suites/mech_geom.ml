(* Mécanismes avec un noyau : interférences sur toute la course. *)
module Make (K : Cad.Kernel.S) = struct
  module E = Cad.Eval.Make (K)
  open Cad_mech

  let cache = E.create ()
  let volume s = K.volume (E.solid cache s)

  let () =
    let check ?(driver = "manivelle") ?(range = (0., 360.)) name a =
      let poses = Assembly.sweep ~steps:24 a ~driver range in
      let bad =
        List.concat_map
          (function
            | Ok (q, p) -> List.map (fun (x, y, v) -> Printf.sprintf "%g° %s/%s %.1f mm3" q x y v) (Assembly.interferences ~volume a p)
            | Error e -> [ e ])
          poses
      in
      Printf.printf "%s : %d poses, %d interférences%s\n" name (List.length poses) (List.length bad)
        (match bad with [] -> "" | b :: _ -> " (ex. " ^ b ^ ")")
    in
    check "bielle (jeu 0.5)" (Cad_examples.Bielle.make ());
    check "bielle (jeu -0.5)" (Cad_examples.Bielle.make ~jeu:(-0.5) ())

  let () =
    (* un pas de dent de la petite roue, finement échantillonné *)
    let range = (0., 30.) and driver = "roue1" in
    let sweep name a =
      let n =
        List.fold_left
          (fun n -> function
            | Ok (_, p) -> n + List.length (List.filter (fun (x, y, _) -> x <> "bati" && y <> "bati") (Assembly.interferences ~volume a p))
            | Error _ -> n + 1000)
          0 (Assembly.sweep ~steps:15 a ~driver range)
      in
      Printf.printf "%s : %d poses en interférence sur 16\n" name n
    in
    sweep "engrenages 12/20, jeu 0.15" (Cad_examples.Engrenages.make ());
    sweep "engrenages 13/31, jeu 0.15" (Cad_examples.Engrenages.make ~z1:13 ~z2:31 ());
    sweep "engrenages 12/20, jeu -0.3" (Cad_examples.Engrenages.make ~jeu:(-0.3) ());
    (* Renvoi d'angle : axes perpendiculaires qui se coupent au sommet des cônes. *)
    let renvoi ?(phase = 1.) ~jeu z1 z2 =
      let open Geom in
      let roue teeth mate = Cad_parts.Gear.bevel ~module_:1.25 ~teeth ~mate ~width:5. ~backlash:jeu ~bore:5. ~mount:30. ~hub:10. () in
      let bati =
        Part.make "bati" (Cad.Shape.cube (V3.v 1. 1. 1.) |> Cad.Shape.translate (V3.v 200. 0. 0.))
          ~ports:
            [ ("a1", Frame.at 0. 0. (-30.));
              ("a2", Frame.make ~origin:(V3.v (-30.) 0. 0.) ~x:(V3.v 0. 0. (-1.)) ~z:V3.ex |> Frame.shift ~deg:(phase *. 180. /. float z2)) ]
      in
      let part n s = Part.make n s ~ports:[ ("axe", Frame.world) ] in
      Assembly.make ~ground:bati
        [ Joint.revolute ~name:"roue1" Part.(bati @: "a1") Part.(part "r1" (roue z1 z2) @: "axe");
          Joint.revolute ~name:"roue2" Part.(bati @: "a2") Part.(part "r2" (roue z2 z1) @: "axe") ]
        ~couplings:[ { driver = "roue1"; driven = "roue2"; ratio = -.float z1 /. float z2 } ]
    in
    sweep "renvoi d'angle 16/16, jeu 0.15" (renvoi ~jeu:0.15 16 16);
    sweep "renvoi d'angle 12/24, jeu 0.15" (renvoi ~jeu:0.15 12 24);
    sweep "renvoi d'angle 16/16, dent sur dent" (renvoi ~phase:0. ~jeu:0.15 16 16)

  (* Contrôles sur les solides du noyau : mêmes interférences, et jeux entre pièces. *)
  module C = Assembly.Check (K)
  module F = Folding.Make (K)

  let () =
    let solid s = E.solid cache s in
    let show l = String.concat ", " (List.map (fun (x, y, v) -> Printf.sprintf "%s/%s %.2f" x y v) l) in
    let a = Cad_examples.Bielle.make ~jeu:(-0.5) () in
    let pose = match Assembly.solve a [ ("manivelle", 30.) ] with Ok p -> p | Error e -> failwith e in
    let slow = Assembly.interferences ~volume a pose and fast = C.interferences ~solid a pose in
    Printf.printf "contrôle direct = contrôle par termes : %b\n"
      (List.length slow = List.length fast && List.for_all2 (fun (a, b, v) (c, d, w) -> a = c && b = d && Float.abs (v -. w) < 1e-3) slow fast);
    let a = Cad_examples.Bielle.make () in
    Printf.printf "jeux sous 1 mm : %s\n" (show (C.gaps ~solid ~search:1. a []))

  (* Épaisseur d'un recouvrement : connue pour des formes simples. *)
  let () =
    let open Geom in
    let t s = Clash.thickness (E.mesh cache s) in
    let anneau = Cad.Shape.(cylinder ~r:5. ~h:20. () - (cylinder ~r:4.8 ~h:30. () |> translate (V3.v 0. 0. (-5.)))) in
    Printf.printf "épaisseur : lame %.2f, lame tournée %.2f, anneau %.2f, cube de 3 entre 2 et 3 %b\n"
      (t (Cad.Shape.cube (V3.v 8. 0.1 2.)))
      (t (Cad.Shape.cube (V3.v 8. 0.1 2.) |> Cad.Shape.rotate ~axis:(V3.v 1. 2. 3.) ~deg:33.))
      (t anneau)
      (let c = t (Cad.Shape.cube (V3.v 3. 3. 3.)) in c >= 1.99 && c <= 3.)

  (* Cube imprimé à plat, replié en trois étapes. *)
  let () =
    let solid s = E.solid cache s in
    let show name a =
      Printf.printf "%s : %s\n" name
        (match F.along ~solid ~search:0.25 a with
        | Error e -> e
        | Ok l ->
            let over = List.filter (fun (p : Clash.pass) -> p.volume > 0.) l in
            Printf.sprintf "%d paires sous 0.25 mm ; %s" (List.length l - List.length over)
              (String.concat ", " (List.map (fun (p : Clash.pass) -> Printf.sprintf "%s/%s épaisseur %.2f mm de %.2f à %.2f" (fst p.pair) (snd p.pair) p.thickness p.first p.last) over)))
    in
    let make = Cad_examples.Boite_a_plat.make in
    show "boîte à plat" (make ());
    show "taquet libre" (make ~serrage:(-0.3) ());
    show "taquet serré de 0.3" (make ~serrage:0.3 ());
    show "jeu de 0.2" (make ~jeu:0.2 ~serrage:(-0.3) ());
    (* Le couvercle fermé avant le mur sud : le taquet bute dessus. *)
    let s = [ [ ("pli_est", 90.); ("pli_ouest", 90.); ("pli_nord", 90.) ]; [ ("pli_couvercle", 90.) ]; [ ("pli_sud", 90.) ] ] in
    show "couvercle fermé trop tôt" (Assembly.with_stages (make ()) s)

  (* Ordre trouvé, puis contrôlé sur tout le trajet : la boîte, libre au serrage du taquet près ;
     sans aucun serrage admis, le taquet interdit tout ordre ; le cube à chiffres incrustés, dont
     le couvercle ne touche un mur qu'entre 88 et 89° s'ils plient ensemble. *)
  let () =
    let solid s = E.solid cache s in
    let cube = match Cad.Doc.run Cad_examples.Cube_pliant.model with Ok (a, _) -> a | Error _ -> failwith "cube_pliant" in
    let goals a = List.map (fun (c : Joint.coord) -> (c.coord, match c.limits with Some (_, h) -> h | None -> 90.)) (Assembly.coords a) in
    List.iter
      (fun (n, a, grip) ->
        match F.order ~solid ~grip a (List.rev (goals a)) with
        | None -> Printf.printf "ordre de pliage, %s, serrage %g : aucun\n" n grip
        | Some s ->
            let l = match F.along ~solid ~search:0.2 (Assembly.with_stages a s) with Ok l -> l | Error e -> failwith e in
            Printf.printf "ordre de pliage, %s, serrage %g : %s ; %d collision\n" n grip
              (String.concat " puis " (List.map (fun l -> String.concat "+" (List.map fst l)) s))
              (List.length (List.filter (fun (p : Clash.pass) -> p.thickness > grip) l)))
      (let boite = Cad_examples.Boite_a_plat.make () in
       [ ("boîte", boite, 0.2); ("boîte", boite, 0.05); ("cube", cube, 0.2) ])
end
