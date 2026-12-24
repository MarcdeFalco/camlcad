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

  let () =
    let plat p = Shape.extrude ~h:2. p in
    show "arrondi" (plat (X.arrondi ~w:30. ~h:20. ~r:4.));
    show "oblong" (plat (X.oblong ~l:20. ~d:5.));
    show "hexagone" (plat (X.hexagone 5.5));
    show "percage" (X.percage ~x:5. ~y:5. ~d:3. ~e:4.);
    show "fraise" (X.fraise ~x:5. ~y:5. ~d:3. ~e:4.);
    show "tube_x" (X.tube_x ~r:2. ~x0:3. ~x1:13. ~z:2.);
    show "nervure" (X.nervure ~l:20. ~h:15. ~t:3.);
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
    let roue, pignon = X.coniques ~module_ ~z1 ~z2 ~sommet:(Geom.V3.v 5. 0. 40.) in
    let bati = Part.make "bati" (Shape.cube (Geom.V3.v 1. 1. 1.)) ~ports:[ ("roue", roue); ("pignon", pignon) ] in
    let conique n teeth mate = Part.make n (Cad_parts.Gear.bevel ~backlash:0.15 ~module_ ~teeth ~mate ~width:8. ()) ~ports:[ ("axe", Geom.Frame.world) ] in
    let r = conique "roue" z2 z1 and p = conique "pignon" z1 z2 in
    let a =
      Assembly.assemble [ bati; r; p ]
        [ Joint.revolute ~name:"pignon" Part.(bati @: "pignon") Part.(p @: "axe"); Joint.revolute ~name:"roue" Part.(bati @: "roue") Part.(r @: "axe") ]
        ~couplings:[ { driver = "pignon"; driven = "roue"; ratio = -0.5 } ]
    in
    let poses = Assembly.sweep ~steps:10 a ~driver:"pignon" (0., 60.) in
    let touche = function Ok (_, pose) -> C.interferences ~solid:(E.solid cache) a pose <> [] | Error _ -> true in
    let decale = match poses with Ok (_, pose) :: _ -> C.interferences ~solid:(E.solid cache) a (List.map (fun (n, q) -> (n, if n = "roue" then q +. 4. else q)) pose) <> [] | _ -> false in
    Printf.printf "coniques : %d poses en contact sur %d ; roue décalée de 4° : %b\n" (List.length (List.filter touche poses)) (List.length poses) decale
end
