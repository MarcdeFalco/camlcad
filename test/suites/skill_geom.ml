(* Pièces de la skill (skills/camlcad/examples) et extraits de sa documentation avec un noyau :
   solides fermés, volume, genre, encombrement. Ses mécanismes sont ceux de la bibliothèque,
   vérifiés par library_geom.ml. *)
module Make (K : Cad.Kernel.S) = struct
  module E = Cad.Eval.Make (K)
  open Cad
  module S = Camlcad_skill_examples
  module B = Camlcad_skill_doc.Blocs
  module X = B.Extraits

  let cache = E.create ()

  let show name s =
    let solid = E.solid cache s in
    let mesh = K.to_mesh solid in
    let b = Mesh.bbox mesh in
    Printf.printf "%s : volume %.0f mm3, fermé %b, genre %d, boîte %.1f x %.1f x %.1f, zmin %.1f\n" name
      (Mesh.volume mesh) (Mesh.is_closed mesh) (K.genus solid) (b.max.x -. b.min.x) (b.max.y -. b.min.y)
      (b.max.z -. b.min.z) b.min.z

  let () =
    List.iter
      (fun (name, overrides, model) ->
        match Doc.run ~overrides model with
        | Error e -> Printf.printf "%s : erreur %s\n" name e.message
        | Ok (s, _) -> show name s)
      [ ("boitier", [], S.Boitier.model); ("boitier haut, vis M4", [ ("hauteur", 40.); ("vis", 4.) ], S.Boitier.model);
        ("equerre", [], S.Equerre.model); ("molette", [], S.Molette.model);
        ("molette M8", [ ("filetage", 8.) ], S.Molette.model); ("SKILL.md, plaque", [], B.Fichier0.model) ]

  (* Couvercle à clips : libre une fois fermé, dents engagées si on le soulève, à toutes les tailles. *)
  let () =
    List.iter
      (fun overrides ->
        match Doc.run ~overrides S.Boite_clipsee.model with
        | Error e -> Printf.printf "boite_clipsee : erreur %s\n" e.message
        | Ok (a, _) ->
            let module C = Cad_mech.Assembly.Check (K) in
            let contact q = C.interferences ~solid:(E.solid cache) a [ ("couvercle", q) ] <> [] in
            Printf.printf "boite_clipsee %s : contact fermé %b, soulevé de 1 mm %b, ouvert %b\n"
              (String.concat " " (List.map (fun (n, v) -> Printf.sprintf "%s=%g" n v) overrides)) (contact 0.) (contact 1.) (contact 15.);
            List.iter (fun (p : Cad_mech.Part.t) -> show p.name p.shape) (Cad_mech.Assembly.parts a))
      [ []; [ ("piles", 2.); ("jeu_clip", 0.35); ("paroi", 1.2) ]; [ ("piles", 6.); ("couvercle_e", 2.); ("jeu_clip", 0.15) ] ]

  let () =
    let plat p = Shape.extrude ~h:2. p in
    show "arrondi" (plat (X.arrondi ~w:30. ~h:20. ~r:4.));
    show "oblong" (plat (X.oblong ~l:20. ~d:5.));
    show "hexagone" (plat (X.hexagone 5.5));
    show "percage" (X.percage ~x:5. ~y:5. ~d:3. ~e:4.);
    show "fraise" (X.fraise ~x:5. ~y:5. ~d:3. ~e:4.);
    show "tube_x" (X.tube_x ~r:2. ~x0:3. ~x1:13. ~z:2.);
    show "nervure" (X.nervure ~l:20. ~h:15. ~t:3.);
    show "bossage" (X.bossage ~longueur:40. ~largeur:30. ~epaisseur:5.);
    match Sketch.solve (X.patte ~entraxe:30. ~r:8. ~d:5.) with
    | Error e -> print_endline e
    | Ok s -> show (Printf.sprintf "patte (dof %d, redondantes %d)" s.dof s.redundant) (plat s.profile)

  (* Montages décrits par la documentation : rien ne se pénètre, et ce qui doit retenir retient. *)
  let () =
    let entonnoir = X.entonnoir ~cote:60. ~d:20. ~h:40. ~paroi:2. in
    show "entonnoir" entonnoir;
    show "etiquette" (X.etiquette ~y0:0. ~x:10. ~z:5. ~size:6. ~t:0.8 "M3");
    show "joues" (X.joues ~l:30. ~w:10. ~h:5. ~jeu:0.3 ~t:2.);
    let commun a b = K.volume (E.solid cache Shape.(a * b)) in
    let crochet, logement = X.clip_monte ~h:20. in
    let boitier = Shape.((cube ~center:true (Geom.V3.v 20. 12. 20.) |> translate (Geom.V3.v 0. 0. 10.)) - logement) in
    let pose dz = Shape.(crochet |> rotate ~axis:Geom.V3.ey ~deg:180. |> translate (Geom.V3.v 0. 0. (20. +. dz))) in
    Printf.printf "clip : en place %.3f mm3, tiré de 1 mm %b\n" (commun boitier (pose 0.)) (commun boitier (pose 1.) > 0.1);
    let open Cad_mech in
    let module C = Assembly.Check (K) in
    let z1 = 12 and z2 = 24 and module_ = 2. in
    let roue, pignon = Cad_parts.Gear.bevel_ports ~module_ ~teeth:z2 ~mate:z1 () in
    let bati = Part.make "bati" (Shape.cube (Geom.V3.v 1. 1. 1.)) ~ports:[ ("roue", roue); ("pignon", pignon) ] in
    let conique n teeth mate = Part.make n (Cad_parts.Gear.bevel ~backlash:0.15 ~module_ ~teeth ~mate ~width:8. ()) ~ports:[ ("axe", Geom.Frame.world) ] in
    let r = conique "roue" z2 z1 and p = conique "pignon" z1 z2 in
    let a =
      Assembly.assemble [ bati; r; p ]
        [ Joint.revolute ~name:"pignon" Part.(bati @: "pignon") Part.(p @: "axe"); Joint.revolute ~name:"roue" Part.(bati @: "roue") Part.(r @: "axe") ]
        ~couplings:[ { driver = "pignon"; driven = "roue"; ratio = -0.5 } ]
    in
    let controle nom ~driver ~course ~decale a =
      let poses = Assembly.sweep ~steps:10 a ~driver (0., course) in
      let contact pose = C.interferences ~solid:(E.solid cache) a pose <> [] in
      let touche = function Ok (_, pose) -> contact pose | Error _ -> true in
      let bouge = match poses with Ok (_, pose) :: _ -> contact (List.map (fun (n, q) -> (n, if n = "roue" then q +. decale else q)) pose) | _ -> false in
      Printf.printf "%s : %d poses en contact sur %d ; roue décalée de %g° : %b\n" nom (List.length (List.filter touche poses)) (List.length poses) decale bouge
    in
    controle "coniques" ~driver:"pignon" ~course:60. ~decale:4. a;
    let ports, v, r = X.vis_et_roue ~module_:1.5 ~d:16. ~teeth:24 ~h:30. ~centre:(Geom.V3.v 10. 5. 20.) in
    let bati = Part.make "bati" (Shape.cube (Geom.V3.v 1. 1. 1.)) ~ports in
    let ratio = Cad_parts.Worm.ratio ~starts:1 ~teeth:24 in
    controle "vis sans fin" ~driver:"vis" ~course:360. ~decale:4.
      (Assembly.assemble [ bati; v; r ]
         [ Joint.revolute ~name:"vis" Part.(bati @: "vis") Part.(v @: "axe"); Joint.revolute ~name:"roue" Part.(bati @: "roue") Part.(r @: "axe") ]
         ~couplings:[ { driver = "vis"; driven = "roue"; ratio } ]);
    (* Les mêmes montages, autres directions, filets et rapports. *)
    let essai nom pieces (p1, s1) (p2, s2) =
      let v = E.solid cache Shape.(place p1 s1 * place p2 s2) in
      Printf.printf "%s %s : %.3f mm3\n" nom pieces (K.volume v)
    in
    let open Cad_parts in
    List.iter
      (fun (dir, starts, teeth, h) ->
        let d = 16. and module_ = 1.5 and backlash = 0.2 in
        let v, r = Worm.ports ~module_ ~d ~teeth ~dir ~h () in
        essai "vis sans fin" (Printf.sprintf "dir %g, %d filets, %d dents, longueur %g" dir starts teeth h)
          (v, Worm.shape ~backlash ~module_ ~starts ~d ~h ()) (r, Worm.wheel ~backlash ~module_ ~starts ~d ~teeth ~h:8. ()))
      [ (0., 1, 24, 30.); (37., 2, 25, 33.); (200., 3, 30, 41.) ];
    List.iter
      (fun (teeth, mate) ->
        let r, p = Gear.bevel_ports ~mount:40. ~module_ ~teeth ~mate () in
        essai "coniques" (Printf.sprintf "%d/%d dents" teeth mate)
          (r, Gear.bevel ~backlash:0.15 ~mount:40. ~module_ ~teeth ~mate ~width:6. ())
          (p, Gear.bevel ~backlash:0.15 ~module_ ~teeth:mate ~mate:teeth ~width:6. ()))
      [ (15, 15); (17, 24); (30, 13) ];
    let pas = 3. in
    let ecrou = Shape.(cylinder ~r:15. ~h:10. () - Cad_parts.Thread.tap ~clearance:0.3 ~d:20. ~pitch:pas ~h:10. ()) in
    let vis f = Shape.(Cad_parts.Thread.rod ~d:20. ~pitch:pas ~h:30. () |> place f) in
    Printf.printf "filet décalé de -7 mm : en phase %.3f mm3, sans le tour %b\n" (commun ecrou (vis (X.port_filet ~dz:(-7.) ~pas)))
      (commun ecrou (vis (Geom.Frame.at 0. 0. (-7.))) > 1.);
    (* Deux couleurs : le motif et le corps se partagent la matière, au-dessus comme au-dessous. *)
    let corps = Shape.(cube ~center:true (Geom.V3.v 40. 20. 4.) |> translate (Geom.V3.v 0. 0. 2.)) in
    let dessin = Profile.(rect ~w:6. ~h:10. () |> translate (Geom.V2.v 5. (-5.))) in
    List.iter
      (fun (nom, motif) ->
        let p, e, collage = X.incruste "plaque" ~color:(0, 0, 0) ~encre:(255, 0, 0) corps motif in
        let a = Assembly.assemble [ p; e ] [ collage ] in
        let b = Mesh.bbox (E.mesh cache e.Part.shape) in
        Printf.printf "incrustation %s : %.2f + %.2f mm3, commun %.3f, encre x de %g à %g, z de %g à %g, liaisons mobiles %d\n" nom
          (K.volume (E.solid cache p.Part.shape)) (K.volume (E.solid cache e.Part.shape)) (commun p.Part.shape e.Part.shape)
          b.min.x b.max.x b.min.z b.max.z (List.length (Assembly.coords a)))
      [ ("dessus", X.motif_dessus ~e:4. ~prof:0.6 dessin); ("dessous", X.motif_dessous ~prof:0.6 dessin) ];
    show "vase" (X.vase ~cote:50. ~h:80. ~twist:60. ~evase:1.3 ~paroi:2. ~fond:3.)
end
