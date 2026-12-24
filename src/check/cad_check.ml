open Cad
module K = Kernel_manifold_native
module E = Eval.Make (K)
module A = Cad_mech.Assembly
module C = A.Check (K)
module F = Cad_mech.Folding.Make (K)

type model = Piece of Shape.t Doc.t | Mecanisme of A.t Doc.t

let starts p s = String.length s >= String.length p && String.sub s 0 (String.length p) = p

(* Une exception de la bibliothèque rendue par [Doc.run], par opposition à un [Doc.fail]. *)
let is_exception (e : Doc.error) = starts "exception : " e.message

let solid_defects cache name shape =
  let m = E.mesh cache shape in
  if Mesh.n_triangles m = 0 then ([ name ^ " vide" ], m)
  else if not (Mesh.is_closed m) then ([ name ^ " ouvert" ], m)
  else ([], m)

let box (b : Geom.Bbox.t) =
  let s = Geom.Bbox.size b in
  Printf.sprintf "%.1f x %.1f x %.1f, z de %.2f à %.2f" s.x s.y s.z b.min.z b.max.z

(* Course d'une coordonnée : celle que propose l'éditeur, un tour pour un pivot libre. *)
let course a (c : Cad_mech.Joint.coord) =
  match (c.limits, A.travel a c.coord) with None, (-180., 180.) -> (0., 360.) | _, r -> r

(* Les coordonnées que la première n'entraîne pas : seconde liaison indépendante, inclinaisons
   d'une rotule. Elles se balaient à leur tour, les autres restant au repos. Une coordonnée
   entraînée mais immobile (cardan d'angle nul) en fait partie : la piloter mène à des poses
   inaccessibles, qui ne sont donc pas des défauts, au contraire des interférences. *)
let free poses coords =
  let still (c : Cad_mech.Joint.coord) =
    match List.filter_map (function Ok (_, p) -> List.assoc_opt c.coord p | Error _ -> None) poses with
    | [] -> false
    | q :: l -> List.for_all (fun r -> Float.abs (r -. q) < 1e-6) l
  in
  List.filter still coords

(* Pliage par étapes, comme « Replier » : un taquet peut serrer de 0,2 mm, pas plus. *)
let folding cache a =
  if A.stages a = [] then []
  else
    match F.along ~solid:(E.solid cache) ~search:0.05 a with
    | Error e -> [ "pliage : " ^ e ]
    | Ok passes ->
        List.filter_map
          (fun (p : Cad_mech.Clash.pass) ->
            if p.thickness <= 0.205 then None
            else
              let x, y = p.pair in
              Some (Printf.sprintf "pliage, étape %.2f : %s et %s se pénètrent (%.2f mm d'épaisseur)" p.worst x y p.thickness))
          passes

(* Les morceaux d'une incrustation (des lettres) tiennent si chacun est pris dans l'encombrement
   d'une pièce encastrée avec elle. *)
let held cache a (p : Cad_mech.Part.t) pieces =
  let inside (b : Geom.Bbox.t) (c : Geom.Bbox.t) =
    let le x y = x <= y +. 0.05 in
    let open Geom.V3 in
    le c.min.x b.min.x && le c.min.y b.min.y && le c.min.z b.min.z && le b.max.x c.max.x && le b.max.y c.max.y && le b.max.z c.max.z
  in
  match A.solve a [] with
  | Error _ -> false
  | Ok pose ->
      List.exists
        (fun group ->
          match List.partition (fun ((q : Cad_mech.Part.t), _) -> q.name = p.name) group with
          | [ (_, f) ], mates ->
              let into (q : Cad_mech.Part.t) g =
                Mesh.bbox (E.mesh cache (Shape.place (Geom.Frame.compose (Geom.Frame.inverse f) g) q.shape))
              in
              let boxes = List.map (fun (q, g) -> into q g) mates in
              List.for_all (fun m -> List.exists (inside (Mesh.bbox m)) boxes) pieces
          | _ -> false)
        (Cad_mech.Rigid.placed a pose)

(* Un pliage s'imprime en place, d'un bloc : chaque groupe de pièces encastrées part du même z. *)
let off_bed cache a =
  match (A.stages a, A.solve a []) with
  | [], _ | _, Error _ -> []
  | _, Ok pose ->
      let bottom group =
        List.fold_left (fun z ((p : Cad_mech.Part.t), f) -> Float.min z (Mesh.bbox (E.mesh cache (Shape.place f p.shape))).min.z) infinity group
      in
      let l = List.map (fun g -> ((fst (List.hd g)).Cad_mech.Part.name, bottom g)) (Cad_mech.Rigid.placed a pose) in
      let low = List.fold_left (fun z (_, b) -> Float.min z b) infinity l in
      List.filter_map
        (fun (n, b) -> if b > low +. 0.01 then Some (Printf.sprintf "à plat, %s commence à z = %.2f et une autre pièce à %.2f" n b low) else None)
        l

let mech_defects cache ~steps ~verbose a =
  let parts =
    List.concat_map
      (fun (p : Cad_mech.Part.t) ->
        let bad, m = solid_defects cache ("pièce " ^ p.name) p.shape in
        let pieces = Mesh.split m in
        let n = List.length pieces in
        if verbose then Printf.printf "  pièce %s : %s\n" p.name (box (Mesh.bbox m));
        if n > 1 && not (held cache a p pieces) then Printf.sprintf "pièce %s en %d morceaux" p.name n :: bad else bad)
      (A.parts a)
  in
  let solid = E.solid cache in
  match A.coords a with
  | [] when A.joints a = [] -> "aucune liaison" :: parts
  | [] -> (
      (* Pièce en plusieurs couleurs : tout est encastré, rien ne bouge. *)
      match A.solve a [] with
      | Error e -> e :: parts
      | Ok p -> parts @ List.map (fun (x, y, v) -> Printf.sprintf "%s et %s se pénètrent (%.2f mm3)" x y v) (C.interferences ~solid a p))
  | driver :: others ->
      let sweep (c : Cad_mech.Joint.coord) =
        let lo, hi = course a c in
        if verbose then Printf.printf "  course %s de %g à %g\n" c.coord lo hi;
        A.sweep ~steps a ~driver:c.coord (lo, hi)
      in
      let poses = sweep driver in
      let bad name =
        List.concat_map (function
          | Error e -> [ e ]
          | Ok (q, p) ->
              List.map (fun (x, y, v) -> Printf.sprintf "%s = %g : %s et %s se pénètrent (%.2f mm3)" name q x y v)
                (C.interferences ~solid a p))
      in
      let bad =
        bad driver.coord poses
        @ List.concat_map
            (fun (c : Cad_mech.Joint.coord) -> bad c.coord (List.filter Result.is_ok (sweep c)))
            (free poses others)
      in
      (if verbose then
         match poses with
         | Ok (_, p) :: _ ->
             List.iter (fun (x, y, d) -> Printf.printf "  jeu %s / %s : %.2f mm\n" x y d) (C.gaps ~solid ~search:1. a p)
         | _ -> ());
      let tight = folding cache a in
      (* Aux bornes, serrer plus fort est un choix de l'utilisateur : dit, sans être un défaut. *)
      if not verbose then List.iter (Printf.printf "  à surveiller : %s\n") tight;
      let bad = if verbose then bad @ tight else bad in
      let rec first n = function x :: l when n > 0 -> x :: first (n - 1) l | [] -> [] | l -> [ Printf.sprintf "… et %d autres" (List.length l) ] in
      parts @ off_bed cache a @ first 4 bad

let journal (j : Doc.journal) = j.params

let report name model =
  let ok = ref true in
  let say label defects =
    List.iter (fun d -> ok := false; Printf.printf "  DÉFAUT %s : %s\n" label d) defects
  in
  let error label (e : Doc.error) = say label [ Format.asprintf "%s (%a)" e.message Loc.pp e.loc ] in
  let bodies = ref 0 in
  (* Évalue une variante ; [verbose] : les valeurs par défaut. *)
  let eval ?(verbose = false) label overrides =
    let cache = E.create () in
    let refused e = if verbose || is_exception e then error label e else Printf.printf "  %s : refusé, « %s »\n" label e.message in
    match model with
    | Piece m -> (
        match Doc.run ~overrides m with
        | Error e -> refused e; []
        | Ok (s, j) ->
            let bad, mesh = solid_defects cache "pièce" s in
            say label bad;
            let parts = Mesh.split mesh in
            let n = List.length parts in
            if verbose then begin
              bodies := n;
              Printf.printf "  volume %.0f mm3, boîte %s, corps %d, genre %d\n" (Mesh.volume mesh) (box (Mesh.bbox mesh)) n (K.genus (E.solid cache s));
              if n > 1 then List.iter (fun b -> Printf.printf "    corps : %s\n" (box (Mesh.bbox b))) parts
            end
            else if n <> !bodies then say label [ Printf.sprintf "%d corps au lieu de %d" n !bodies ];
            List.iter
              (fun b ->
                let z = (Mesh.bbox b).min.z in
                if bad = [] && Float.abs z > 0.01 then say label [ Printf.sprintf "un corps commence à z = %.2f, pas sur le plateau" z ])
              parts;
            journal j)
    | Mecanisme m -> (
        match Doc.run ~overrides m with
        | Error e -> refused e; []
        | Ok (a, j) ->
            say label (mech_defects cache ~steps:(if verbose then 36 else 8) ~verbose a);
            journal j)
  in
  Printf.printf "== %s\n" name;
  (try
     let params = eval ~verbose:true "par défaut" [] in
     if not !ok then Printf.printf "  (bornes des paramètres non essayées : corriger d'abord)\n"
     else List.iter
       (fun (p : Doc.param_info) ->
         match p.p_range with
         | None -> Printf.printf "  %s=%g : sans bornes\n" p.p_name p.p_value
         | Some (lo, hi) ->
             List.iter (fun v -> ignore (eval (Printf.sprintf "%s=%g" p.p_name v) [ (p.p_name, v) ])) [ lo; hi ])
       params
   with e -> say "exécution" [ Printexc.to_string e ]);
  Printf.printf "%s : %s\n%!" name (if !ok then "RIEN À SIGNALER" else "À CORRIGER");
  !ok
