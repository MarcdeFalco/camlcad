(* Noms de faces éprouvés par les paramètres, sur les pièces des exemples, des mécanismes et de la skill :
   les cotes vont en ligne droite de leur défaut à un tirage au hasard. Une face nommée se déplace alors
   sans saut ; un saut (retrouvé en resserrant le pas) voudrait dire que le nom est passé à une autre face. *)
open Cad
open Geom
module S = Camlcad_skill_examples

type model = M : 'a Doc.t -> model

let models =
  List.map (fun (n, m) -> (n, M m)) Cad_examples.all
  @ List.map (fun (n, m) -> (n, M m)) Cad_examples.mechanisms
  @ [ ("skill boitier", M S.Boitier.model); ("skill equerre", M S.Equerre.model); ("skill molette", M S.Molette.model);
      ("skill boite_clipsee", M S.Boite_clipsee.model); ("skill came", M S.Came.model) ]

let journal (M m) overrides = match Doc.run ~overrides m with Ok (_, j) -> Some j | Error _ -> None

(* Plan de chaque face nommée, par (étape, nom). *)
let faces (j : Doc.journal) =
  let t = Hashtbl.create 256 in
  List.iter
    (fun (f : Doc.feature_info) ->
      List.iter
        (function
          | Some n when n <> "" -> (
              match Face.on f.f_shape n with
              | r -> Hashtbl.replace t (f.f_name, n) { Face.normal = Frame.z_axis r; point = Frame.origin r }
              | exception Invalid_argument m -> if not (String.ends_with ~suffix:"se croise avec ces cotes" m) then Printf.printf "%s : %s\n" f.f_name m)
          | _ -> ())
        (List.filteri (fun i _ -> i < 24) (Face.names f.f_shape)) (* les roues dentées ont des centaines de flancs *))
    j.features;
  t

let jump (p : Face.plane) (q : Face.plane) =
  let d (p : Face.plane) = V3.dot p.normal p.point in
  V3.dist p.normal q.normal +. Float.abs (d p -. d q)

let run r (name, m) =
  match journal m [] with
  | None -> Printf.printf "%s : ne s'évalue pas\n" name; 0
  | Some j ->
      let target =
        List.map
          (fun (p : Doc.param_info) ->
            let lo, hi = Option.value p.p_range ~default:(p.p_default /. 2., p.p_default *. 2.) in
            let w = 0.35 *. Float.abs (hi -. lo) in
            let lo = Float.max lo (p.p_default -. w) and hi = Float.min hi (p.p_default +. w) in
            let v = lo +. Random.State.float r (Float.max 1e-9 (hi -. lo)) in
            (p, if p.p_integer then Float.max lo (Float.min hi (Float.round v)) else Float.min hi v))
          j.params
      in
      (* Les entiers sautent dès le départ ; les cotes bougent avec t. *)
      let at t =
        Option.map faces
          (journal m
             (List.map (fun ((p : Doc.param_info), v) -> (p.p_name, if p.p_integer then v else p.p_default +. (t *. (v -. p.p_default)))) target))
      in
      let seen = ref 0 and bad = Hashtbl.create 4 in
      let rec walk a fa b fb =
        match fa, fb with
        | Some x, Some y ->
            let far = Hashtbl.fold (fun k p acc -> match Hashtbl.find_opt y k with
              | Some q when jump p q > Float.max 1e-3 (200. *. (b -. a)) || (b -. a < 1e-5 && jump p q > 1e-2) -> k :: acc | _ -> acc) x [] in
            if far = [] && b -. a < 0.3 then seen := !seen + Hashtbl.length x
            else if b -. a < 1e-6 then List.iter (fun k -> Hashtbl.replace bad k a) far
            else let c = (a +. b) /. 2. in let fc = at c in walk a fa c fc; walk c fc b fb
        | None, None -> ()
        | _ -> (* cotes refusées par le modèle à partir d'un certain point *)
            if b -. a > 0.05 then let c = (a +. b) /. 2. in let fc = at c in walk a fa c fc; walk c fc b fb
      in
      walk 0. (at 0.) 1. (at 1.);
      Hashtbl.iter (fun (f, n) t ->
          Printf.printf "%s : « %s » de %s saute à t = %.6f (%s)\n" name n f t
            (String.concat ", " (List.map (fun ((p : Doc.param_info), v) -> Printf.sprintf "%s=%g" p.p_name v) target))) bad;
      !seen

let%expect_test "pièces des exemples, cotes au hasard : chaque nom garde sa face" =
  let r = Random.State.make [| 20261224 |] in
  let tours = match Sys.getenv_opt "PROPS_FACTOR" with Some s -> 4 * int_of_string s | None -> 4 in
  List.iter (fun m -> let n = List.fold_left ( + ) 0 (List.init tours (fun _ -> run r m)) in if n = 0 && not (List.mem (fst m) [ "bielle"; "engrenages" ]) (* sans étape nommée *) then Printf.printf "%s : rien vérifié\n" (fst m)) models;
  [%expect {| boite_a_plat : rien vérifié |}]
