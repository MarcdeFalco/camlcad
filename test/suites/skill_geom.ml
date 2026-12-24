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
end
