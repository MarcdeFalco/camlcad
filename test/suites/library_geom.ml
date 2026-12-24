(* Bibliothèque de mécanismes imprimables : chaque pièce est un solide fermé d'un seul
   tenant, et rien ne se touche sur toute la course, y compris quand les paramètres varient.
   [full] : toutes les variantes et une course fine (noyau natif) ; sinon les valeurs par
   défaut et quelques poses (noyau JS, plus lent). [part] = (k, n) : ne passer que les modèles
   de rang k modulo n, pour répartir la suite sur plusieurs processus. *)
module type Mode = sig val full : bool val part : int * int end

module Make (K : Cad.Kernel.S) (M : Mode) = struct
  module E = Cad.Eval.Make (K)
  open Cad_mech
  module C = Assembly.Check (K)

  (* [range] absent : la course entière, d'une butée à l'autre. [folds] : des coordonnées à mener à
     leur butée haute dans l'ordre, celles d'un même groupe ensemble, au lieu du seul [driver]. *)
  type case = { name : string; model : Assembly.t Cad.Doc.t; driver : string; range : (float * float) option; steps : int; variants : (string * float) list list; folds : string list list }

  let case ?(steps = 24) ?(variants = []) ?range ?(folds = []) name driver =
    { name; model = List.assoc name Cad_examples.mechanisms; driver; range; steps; variants; folds }

  let fold a ~steps groups =
    let hi n = snd (Assembly.travel a n) in
    let n = max 2 (steps / List.length groups) in
    let phase (closed, out) g =
      let at t = closed @ List.map (fun c -> (c, t *. hi c)) g in
      let pose i = let t = float (i + 1) /. float n in Result.map (fun p -> (t *. hi (List.hd g), p)) (Assembly.solve a (at t)) in
      (at 1., out @ List.init n pose)
    in
    snd (List.fold_left phase ([], []) groups)

  let cases =
    [ case "cremaillere" "pignon" ~steps:36
        ~variants:[ [ ("dents_pignon", 12.); ("module_", 2.) ]; [ ("dents_pignon", 40.); ("dents_cremaillere", 21.); ("module_", 1.) ]; [ ("jeu", 0.1); ("epaisseur", 15.) ]; [ ("module_", 3.); ("axe", 5.); ("jeu", 0.5) ] ];
      case "reducteur" "entree" ~range:(0., 60.) ~steps:30
        ~variants:[ [ ("z1", 13.); ("z2", 31.); ("z3", 16.); ("z4", 45.) ]; [ ("epaisseur", 12.); ("axe", 2.); ("jeu", 0.1) ]; [ ("module_", 3.); ("axe", 6.) ] ];
      case "planetaire" "soleil" ~range:(0., 360.) ~steps:48
        ~variants:[ [ ("satellites", 4.); ("dents_soleil", 20.); ("dents_satellite", 14.) ]; [ ("helice", 0.); ("satellites", 2.) ]; [ ("dents_soleil", 30.); ("satellites", 5.); ("helice", 35.) ]; [ ("jeu", 0.1); ("module_", 2.) ] ];
      case "vis_sans_fin" "vis" ~range:(0., 360.) ~steps:24
        ~variants:[ [ ("filets", 2.) ]; [ ("filets", 3.); ("dents", 40.); ("diametre_vis", 24.) ]; [ ("module_", 3.); ("diametre_vis", 26.); ("epaisseur", 12.) ]; [ ("dents", 60.); ("module_", 1.5); ("jeu", 0.2) ] ];
      case "quatre_barres" "manivelle" ~range:(0., 360.) ~steps:36
        ~variants:[ [ ("manivelle", 12.); ("bielle", 60.); ("balancier", 35.) ]; [ ("epaisseur", 8.); ("axe", 4.); ("manivelle", 25.); ("bielle", 80.); ("balancier", 60.); ("entraxe", 80.) ]; [ ("jeu", 0.15); ("axe", 2.); ("epaisseur", 3.) ] ];
      case "cardan" "entree" ~range:(0., 360.) ~steps:36
        ~variants:[ [ ("angle", 0.) ]; [ ("angle", 40.) ]; [ ("angle", 40.); ("largeur", 20.); ("bras", 6.); ("axe", 5.) ]; [ ("largeur", 8.); ("bras", 2.5); ("jeu", 0.4) ] ];
      case "coffret" "ouverture" ~steps:36
        ~variants:[ [ ("noeuds", 9.); ("rayon", 3.) ]; [ ("noeuds", 4.); ("jeu", 0.5) ]; [ ("hauteur", 80.); ("rayon", 6.); ("paroi", 4.) ]; [ ("longueur", 150.); ("largeur", 20.); ("noeuds", 3.) ] ];
      case "came" "came" ~steps:36
        ~variants:[ [ ("levee", 25.); ("rayon", 50.) ]; [ ("palier", 0.); ("montee", 160.); ("jeu", 0.15) ]; [ ("doigt", 5.); ("rayon", 30.); ("axe", 5.) ]; [ ("levee", 3.); ("rayon", 14.); ("doigt", 2.) ] ];
      case "croix_de_malte" "plateau" ~range:(-180., 180.) ~steps:72
        ~variants:[ [ ("rainures", 5.); ("entraxe", 60.) ]; [ ("rainures", 6.); ("entraxe", 70.); ("jeu", 0.4) ]; [ ("rainures", 8.); ("entraxe", 90.); ("doigt", 4.) ]; [ ("epaisseur", 10.); ("doigt", 2.); ("jeu", 0.15) ] ];
      case "cliquet" "roue" ~range:(0., 60.) ~steps:60
        ~variants:[ [ ("dents", 8.); ("hauteur_dent", 6.) ]; [ ("dents", 30.); ("hauteur_dent", 2.) ]; [ ("rayon", 60.); ("dents", 20.); ("hauteur_dent", 6.); ("axe", 5.) ]; [ ("rayon", 18.); ("jeu", 0.15); ("axe", 2.) ] ];
      case "boite_vissee" "vissage" ~steps:24
        ~variants:[ [ ("diametre", 100.); ("pas", 5.) ]; [ ("diametre", 20.); ("pas", 2.); ("jeu", 0.25) ]; [ ("tours", 1.); ("paroi", 4.); ("jeu", 0.6) ] ];
      (* le passage des crochets touche exprès : seule la position fermée doit être libre *)
      case "clip" "enfoncement" ~range:(0., 0.) ~steps:1
        ~variants:[ [ ("longueur", 50.); ("lame", 4.); ("crochet", 3.) ]; [ ("largeur", 60.); ("epaisseur", 12.) ]; [ ("jeu", 0.15); ("lame", 1.2); ("crochet", 0.8); ("longueur", 12.); ("largeur", 14.) ] ];
      case "cube_pliant" "gauche" ~steps:120 ~folds:[ [ "gauche" ]; [ "avant"; "arriere" ]; [ "droite" ]; [ "couvercle" ] ]
        ~variants:[ [ ("cote", 24.) ]; [ ("cote", 80.); ("axe", 4.); ("marge", 3.) ]; [ ("jeu", 0.2) ]; [ ("jeu", 0.4); ("aisance", 0.5) ]; [ ("axe", 1.6); ("marge", 1.) ]; [ ("taquet", 3.); ("aisance", 0.5) ]; [ ("languette", 10.); ("taquet", 1.5) ] ] ]

  (* Nombre de morceaux d'un maillage : 1 pour une pièce d'un seul tenant. *)
  let pieces (m : Cad.Mesh.t) =
    let n = Array.length m.vertices / 3 in
    let up = Array.init n Fun.id in
    let rec find i = if up.(i) = i then i else (up.(i) <- up.(up.(i)); find up.(i)) in
    let k = ref 0 in
    Array.iteri (fun i v -> if i mod 3 > 0 then up.(find v) <- find m.triangles.(i - 1)) m.triangles;
    Array.iteri (fun i j -> if i = j then incr k) up;
    !k

  let run c overrides =
    let label = String.concat " " (c.name :: List.map (fun (n, v) -> Printf.sprintf "%s=%g" n v) overrides) in
    match Cad.Doc.run ~overrides c.model with
    | Error e -> Printf.printf "%s : ERREUR %s\n" label e.message
    | Ok (a, _) ->
        let cache = E.create () in
        let bad_part (p : Part.t) =
          let m = E.mesh cache p.shape in
          if not (Cad.Mesh.is_closed m) then Some (p.name ^ " ouvert")
          else match pieces m with 1 -> None | k -> Some (Printf.sprintf "%s en %d morceaux" p.name k)
        in
        let steps = if M.full then c.steps else min c.steps 6 in
        let range =
          match (c.range, List.find_opt (fun (k : Joint.coord) -> k.coord = c.driver) (Assembly.coords a)) with
          | Some r, _ -> r
          | None, Some { limits = Some r; _ } -> r
          | None, _ -> failwith (c.name ^ " : ni course ni butées")
        in
        let poses = if c.folds <> [] then fold a ~steps c.folds else Assembly.sweep ~steps a ~driver:c.driver range in
        let solid s = E.solid cache s in
        let bad =
          List.concat_map
            (function
              | Error e -> [ e ]
              | Ok (q, p) -> List.map (fun (x, y, v) -> Printf.sprintf "%g : %s/%s %.3f mm3" q x y v) (C.interferences ~solid a p))
            poses
        in
        (* Jeu le plus serré au repos (la pose d'impression du coffret), entre deux pièces quelconques. *)
        let tight =
          match Assembly.solve a [] with
          | Ok p -> (
              match List.sort (fun (_, _, g) (_, _, h) -> compare g h) (C.gaps ~solid ~search:1. a p) with
              | (x, y, g) :: _ -> Printf.sprintf "%.2f (%s/%s)" g x y
              | [] -> "> 1")
          | Error e -> e
        in
        let show = function [] -> "aucun" | b :: _ as l -> Printf.sprintf "%d (%s)" (List.length l) b in
        Printf.printf "%s : %d pièces, défauts %s ; %d poses, contacts %s ; jeu %s\n%!" label
          (List.length (Assembly.parts a)) (show (List.filter_map bad_part (Assembly.parts a))) (List.length poses) (show bad) tight

  (* Jeu de chaque denture à la pose de repos : de combien la roue menée peut tourner (ou
     coulisser) seule, dans chaque sens, avant de toucher. Une denture mal mise en phase
     donnerait deux valeurs différentes, une denture qui n'engrène pas n'en donnerait pas. *)
  let backlash name driver driven ~max =
    match Cad.Doc.run (List.assoc name Cad_examples.mechanisms) with
    | Error e -> print_endline e.message
    | Ok (a, _) ->
        let cache = E.create () in
        let rest = match Assembly.solve a [ (driver, 0.) ] with Ok p -> p | Error e -> failwith e in
        let free dq = C.interferences ~solid:(E.solid cache) a (List.map (fun (n, q) -> (n, if n = driven then q +. dq else q)) rest) = [] in
        let play s =
          if free (s *. max) then "aucun contact"
          else
            let rec go lo hi k = if k = 0 then lo else let m = (lo +. hi) /. 2. in if free (s *. m) then go m hi (k - 1) else go lo m (k - 1) in
            Printf.sprintf "%.1f" (go 0. max 8)
        in
        Printf.printf "%s : jeu de %s +%s / -%s\n%!" name driven (play 1.) (play (-1.))

  let mine i = i mod snd M.part = fst M.part

  let () =
    if mine 0 then begin
    backlash "cremaillere" "pignon" "cremaillere" ~max:2.4;
    backlash "reducteur" "entree" "sortie" ~max:5.;
    backlash "planetaire" "soleil" "satellite2" ~max:12.;
    backlash "vis_sans_fin" "vis" "roue" ~max:7.5
    end

  (* Clip : les crochets doivent toucher en passant (les languettes plient), être libres une
     fois en place, et retenir la fiche si on la tire. *)
  let () =
    if mine 1 then
      match Cad.Doc.run (List.assoc "clip" Cad_examples.mechanisms) with
      | Error e -> print_endline e.message
      | Ok (a, _) ->
          let cache = E.create () in
          let touch q =
            match Assembly.solve a [ ("enfoncement", q) ] with
            | Ok p -> C.interferences ~solid:(E.solid cache) a p <> []
            | Error e -> failwith e
          in
          Printf.printf "clip : contact en place %b, en tirant de 1 mm %b, à mi-course %b, à l'entrée %b\n%!" (touch 0.) (touch (-1.)) (touch (-10.)) (touch (-26.))

  let () = List.iteri (fun i c -> if mine i then (run c []; if M.full then List.iter (run c) c.variants)) cases
end
