(* Géométrie des pièces de référence avec un noyau : maillage fermé,
   volume, genre. Avec CAMLCAD_OUT=dossier, écrit aussi les 3MF. *)
module Make (K : Cad.Kernel.S) = struct
  module E = Cad.Eval.Make (K)
  open Cad

  let () =
    let out = Sys.getenv_opt "CAMLCAD_OUT" in
    List.iter
      (fun (name, model) ->
        match Doc.run model with
        | Error e -> Printf.printf "%s : erreur %s\n" name e.message
        | Ok (s, j) ->
            let solid = E.solid (E.create ()) s in
            let mesh = K.to_mesh solid in
            let b = Mesh.bbox mesh in
            Printf.printf "%s : volume %.0f mm3, fermé %b, genre %d, boîte %.1f x %.1f x %.1f\n" name
              (Mesh.volume mesh) (Mesh.is_closed mesh) (K.genus solid)
              (b.max.x -. b.min.x) (b.max.y -. b.min.y) (b.max.z -. b.min.z);
            (* Surface totale : une pellicule sans épaisseur (faces presque confondues mal retranchées)
               ne change ni le volume ni la fermeture, mais compte ici deux fois. *)
            let area =
              List.init (Mesh.n_triangles mesh) (Mesh.triangle mesh)
              |> List.fold_left (fun s (i, j, k) -> let p = Mesh.vertex mesh in Geom.V3.(s +. (norm (cross (sub (p j) (p i)) (sub (p k) (p i))) /. 2.))) 0.
            in
            Printf.printf "  surface %.1f mm2\n" area;
            (* Pièces imprimées en place : les features « aile_* » ne se touchent pas. *)
            let shape n = (List.find (fun (f : Doc.feature_info) -> f.f_name = n) j.features).f_shape in
            if name = "charniere" then
              Printf.printf "  interférence aile_a * aile_b : %.3f mm3\n"
                (K.volume (E.solid (E.create ()) Shape.(shape "aile_a" * shape "aile_b")));
            Option.iter
              (fun d -> Cad_export.Threemf.(to_file (Filename.concat d (name ^ ".3mf")) [ obj name mesh ]))
              out)
      Cad_examples.all

end
