open Cad
module K = Kernel_manifold_native
module E = Eval.Make (K)
module A = Cad_mech.Assembly
module C = A.Check (K)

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

(* Course du pilote : celle que propose l'éditeur, un tour pour un pivot libre. *)
let course a driver = match A.travel a driver with -180., 180. -> (0., 360.) | r -> r

let mech_defects cache ~steps ~verbose a =
  let parts =
    List.concat_map
      (fun (p : Cad_mech.Part.t) ->
        let bad, m = solid_defects cache ("pièce " ^ p.name) p.shape in
        let n = List.length (Mesh.split m) in
        if verbose then Printf.printf "  pièce %s : %s\n" p.name (box (Mesh.bbox m));
        if n > 1 then Printf.sprintf "pièce %s en %d morceaux" p.name n :: bad else bad)
      (A.parts a)
  in
  let solid = E.solid cache in
  match A.coordinates a with
  | [] -> "aucune liaison mobile" :: parts
  | driver :: _ as coords ->
      let r = course a driver in
      let poses = A.sweep ~steps a ~driver r in
      if verbose then begin
        Printf.printf "  coordonnées %s ; pilote %s de %g à %g\n" (String.concat ", " coords) driver (fst r) (snd r);
        match poses with
        | Ok (_, p) :: _ ->
            List.iter (fun (x, y, d) -> Printf.printf "  jeu %s / %s : %.2f mm\n" x y d) (C.gaps ~solid ~search:1. a p)
        | _ -> ()
      end;
      let bad =
        List.concat_map
          (function
            | Error e -> [ e ]
            | Ok (q, p) ->
                List.map (fun (x, y, v) -> Printf.sprintf "à %g : %s et %s se pénètrent (%.2f mm3)" q x y v)
                  (C.interferences ~solid a p))
          poses
      in
      let rec first n = function x :: l when n > 0 -> x :: first (n - 1) l | [] -> [] | l -> [ Printf.sprintf "… et %d autres" (List.length l) ] in
      parts @ first 4 bad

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
