open Geom

type coupling = { driver : string; driven : string; ratio : float }
type law = { input : string; output : string; f : float -> float }
type pose = (string * float) list

(* Liaison de l'arbre ; [rev] : parcourue de l'enfant vers le parent. *)
type edge = { j : Joint.t; rev : bool }

type t = {
  parts : Part.t list;
  roots : Part.t list;  (* la pièce fixe d'abord *)
  tree : edge list;  (* ordre BFS depuis les racines *)
  loops : Joint.t list;
  laws : law list;  (* les couplages d'abord, comme lois linéaires *)
  stages : Stages.t;
}

let pname ((p : Part.t), _) = p.name
let above e = if e.rev then e.j.Joint.child else e.j.Joint.parent
let below e = if e.rev then e.j.Joint.parent else e.j.Joint.child
let moving (j : Joint.t) = j.coords <> []
let names_of (j : Joint.t) = List.map (fun (c : Joint.coord) -> c.coord) j.coords

(* BFS : arêtes atteintes depuis [placed], dans l'ordre, et celles qui restent. *)
let rec bfs placed acc todo =
  let ready, rest = List.partition (fun e -> List.mem (pname (above e)) placed) todo in
  if ready = [] then (List.rev acc, rest) else bfs (List.map (fun e -> pname (below e)) ready @ placed) (List.rev_append ready acc) rest

let linear (c : coupling) = { input = c.driver; output = c.driven; f = (fun q -> c.ratio *. q) }

let check_names who tree laws stages =
  let coords = List.concat_map (fun e -> names_of e.j) tree in
  let known what l = List.iter (fun (text, n) -> if not (List.mem n coords) then invalid_arg (who ^ " : " ^ what ^ " sur une coordonnée inconnue : " ^ text)) l in
  known "couplage" (List.concat_map (fun c -> List.map (fun n -> (c.input ^ "/" ^ c.output, n)) [ c.input; c.output ]) laws);
  known "étape" (List.map (fun n -> (n, n)) (Stages.names stages))

let make ?(loops = []) ?(couplings = []) ?(laws = []) ?(stages = []) ~(ground : Part.t) joints =
  let laws = List.map linear couplings @ laws in
  List.iter
    (fun (j : Joint.t) ->
      match j.kind with
      | Prismatic -> invalid_arg ("Assembly.make : boucle prismatique non gérée : " ^ j.name)
      | Screw _ -> invalid_arg ("Assembly.make : boucle hélicoïdale non gérée : " ^ j.name)
      | Fixed | Revolute | Cylindrical | Pin_slot | Planar | Ball -> ())
    loops;
  let children = List.map (fun (j : Joint.t) -> pname j.child) joints in
  let rec dup = function [] -> () | x :: r -> if List.mem x r then invalid_arg ("Assembly.make : " ^ x ^ " a deux parents") else dup r in
  dup children;
  if List.mem ground.name children then invalid_arg "Assembly.make : la pièce fixe ne peut pas être enfant";
  let tree, rest = bfs [ ground.name ] [] (List.map (fun j -> { j; rev = false }) joints) in
  if rest <> [] then invalid_arg "Assembly.make : liaisons non reliées à la pièce fixe (ou cycle)";
  let known = ground.name :: children in
  List.iter
    (fun (j : Joint.t) ->
      if not (List.mem (pname j.parent) known && List.mem (pname j.child) known) then
        invalid_arg ("Assembly.make : boucle vers une pièce inconnue : " ^ j.name))
    loops;
  check_names "Assembly.make" tree laws stages;
  { parts = ground :: List.map (fun e -> fst (below e)) tree; roots = [ ground ]; tree; loops; laws; stages }

let assemble ?(couplings = []) ?(laws = []) ?(stages = []) ?ground (parts : Part.t list) (joints : Joint.t list) =
  let laws = List.map linear couplings @ laws in
  let fail fmt = Printf.ksprintf (fun s -> invalid_arg ("Assembly.assemble : " ^ s)) fmt in
  let rec dup what = function [] -> () | x :: r -> if List.mem x r then fail "deux %s « %s »" what x else dup what r in
  let names = List.map (fun (p : Part.t) -> p.name) parts in
  dup "pièces" names;
  dup "liaisons" (List.map (fun (j : Joint.t) -> j.name) joints);
  List.iter
    (fun (j : Joint.t) ->
      let a = pname j.parent and b = pname j.child in
      if a = b then fail "« %s » relie une pièce à elle-même" j.name;
      List.iter (fun n -> if not (List.mem n names) then fail "« %s » relie « %s », absente de la liste des pièces" j.name n) [ a; b ])
    joints;
  let ground =
    match (ground, parts) with
    | Some (g : Part.t), _ -> if List.mem g.name names then Some g.name else fail "la pièce fixe « %s » n'est pas dans la liste" g.name
    | None, (p : Part.t) :: _ -> Some p.name
    | None, [] -> None
  in
  let coupled n = List.exists (fun c -> c.input = n || c.output = n) laws in
  (* Pièces encastrées à la pièce fixe, de proche en proche : un coussinet dans son palier est le bâti. *)
  let rec weld held =
    let more = List.concat_map (fun (j : Joint.t) -> match (j.kind, List.mem (pname j.parent) held, List.mem (pname j.child) held) with Fixed, true, false -> [ pname j.child ] | Fixed, false, true -> [ pname j.parent ] | _ -> []) joints in
    if more = [] then held else weld (more @ held)
  in
  let held = weld (Option.to_list ground) in
  let rank (j : Joint.t) =
    match j.kind with
    | Fixed -> 0
    | Screw _ -> 1
    | _ when List.exists coupled (names_of j) -> 2
    | Prismatic -> 3
    | Revolute -> if List.mem (pname j.parent) held || List.mem (pname j.child) held then 4 else if List.exists (fun (c : Joint.coord) -> c.limits <> None) j.coords then 5 else 6
    | Cylindrical | Pin_slot | Planar | Ball -> 7
  in
  (* Forêt couvrante : groupes de pièces déjà reliées, fusionnés liaison après liaison. *)
  let group = Hashtbl.create 16 in
  List.iter (fun n -> Hashtbl.replace group n n) names;
  let rec root n = let p = Hashtbl.find group n in if p = n then n else root p in
  let kept, loops =
    List.partition
      (fun (j : Joint.t) ->
        let a = root (pname j.parent) and b = root (pname j.child) in
        if a <> b then Hashtbl.replace group a b;
        a <> b)
      (List.stable_sort (fun a b -> compare (rank a) (rank b)) joints)
  in
  List.iter (fun (j : Joint.t) -> match j.kind with Screw _ -> fail "la vis « %s » fermerait une boucle" j.name | _ -> ()) loops;
  let in_order l = List.filter (fun (j : Joint.t) -> List.exists (fun (k : Joint.t) -> k.name = j.name) l) joints in
  (* Une racine par groupe : la pièce fixe, sinon la première de la liste. *)
  let first = List.filter (fun n -> Some n = ground) names @ List.filter (fun n -> Some n <> ground) names in
  let roots =
    List.rev (List.fold_left (fun acc n -> if List.exists (fun m -> root m = root n) acc then acc else n :: acc) [] first)
  in
  (* Orientation : la liaison descend du côté déjà placé. *)
  let rec orient placed acc todo =
    let known n = List.mem n placed in
    let ready, rest = List.partition (fun (j : Joint.t) -> known (pname j.parent) || known (pname j.child)) todo in
    if ready = [] then List.rev acc
    else
      let es = List.map (fun (j : Joint.t) -> { j; rev = not (known (pname j.parent)) }) ready in
      orient (List.map (fun e -> pname (below e)) es @ placed) (List.rev_append es acc) rest
  in
  let tree = orient roots [] (in_order kept) in
  check_names "Assembly.assemble" tree laws stages;
  let part n = List.find (fun (p : Part.t) -> p.name = n) parts in
  { parts; roots = List.map part roots; tree; loops = in_order loops; laws; stages }

let parts a = a.parts
let joints a = List.map (fun e -> e.j) a.tree
let loops a = a.loops
let roots a = List.map (fun (p : Part.t) -> p.name) a.roots
let coords a = List.concat_map (fun (j : Joint.t) -> j.coords) (joints a)
let coordinates a = List.map (fun (c : Joint.coord) -> c.coord) (coords a)

let stages a = a.stages
let with_stages a stages = check_names "Assembly.with_stages" a.tree [] stages; { a with stages }

let stage a u =
  let l = coords a in
  Stages.at ~init:(fun n -> (List.find (fun (c : Joint.coord) -> c.coord = n) l).init) a.stages u

let welded a x y =
  let fixed = List.filter_map (fun (j : Joint.t) -> if j.kind = Fixed then Some (pname j.parent, pname j.child) else None) (joints a @ a.loops) in
  let rec spread seen = function
    | [] -> seen
    | n :: todo ->
        let next = List.concat_map (fun (p, q) -> if p = n then [ q ] else if q = n then [ p ] else []) fixed |> List.filter (fun m -> not (List.mem m seen)) in
        spread (next @ seen) (next @ todo)
  in
  List.mem y (spread [ x ] [ x ])

let rec driver_of a name =
  match List.find_opt (fun e -> pname (below e) = name) a.tree with
  | None -> None
  | Some e -> if moving e.j then Some e.j.name else driver_of a (pname (above e))

let value pose (c : Joint.coord) = Option.value (List.assoc_opt c.coord pose) ~default:c.init

let world_frames a pose =
  List.fold_left
    (fun acc e ->
      let (p : Part.t), pp = above e and (c : Part.t), cp = below e in
      let m = Joint.motion e.j.kind (List.map (value pose) e.j.coords) in
      let m = if e.rev then Frame.inverse m else m in
      let cw = Frame.compose (List.assoc p.name acc) (Frame.compose (Part.port p pp) (Frame.compose m (Frame.inverse (Part.port c cp)))) in
      (c.name, cw) :: acc)
    (List.map (fun (p : Part.t) -> (p.name, p.at)) a.roots)
    a.tree

let placements a pose =
  let w = world_frames a pose in
  List.map (fun (p : Part.t) -> (p, List.assoc p.name w)) (parts a)

let shapes a pose = List.map (fun ((p : Part.t), f) -> (p, Cad.Shape.place f p.shape)) (placements a pose)

let loop_residual w j = Closure.residual (fun n -> List.assoc n w) j

let law_residuals a pose =
  let get n = List.assoc n pose in
  List.map (fun c -> get c.output -. c.f (get c.input)) a.laws

(* Valeurs que les lois tirent directement de valeurs connues, dans leur sens ; [guess] donne
   celles des entrées que rien ne détermine. *)
let propagate a drivers guess =
  let rec go known = function
    | [] -> known
    | todo -> (
        let has n = List.mem_assoc n known in
        let todo = List.filter (fun c -> not (has c.output)) todo in
        let ready c = has c.input in
        let free c = guess <> [] && not (List.exists (fun d -> d.output = c.input) todo) in
        match (List.find_opt ready todo, List.find_opt free todo) with
        | Some c, _ | None, Some c -> go ((c.output, c.f (List.assoc c.input (known @ guess))) :: known) todo
        | None, None -> known)
  in
  (* Départ du solveur : une loi à paliers ou à sauts est ainsi suivie exactement, là où des
     pas de Newton pourraient s'arrêter. *)
  go drivers a.laws @ guess

let residuals a pose =
  let w = if a.loops = [] then [] else world_frames a pose in
  List.concat_map (loop_residual w) a.loops @ law_residuals a pose

let start a from = List.map (fun (c : Joint.coord) -> (c.coord, value from c)) (coords a)

(* Rotules à débattement borné : leur nom, leurs deux inclinaisons, la borne de l'angle du cône. *)
let cones a =
  List.filter_map
    (fun (j : Joint.t) ->
      match (j.kind, j.coords) with
      | Ball, [ _; { coord = x; limits = Some (_, t); _ }; { coord = y; _ } ] -> Some (j.name, x, y, t)
      | _ -> None)
    (joints a)

let rad d = d *. Float.pi /. 180.
let deg r = r *. 180. /. Float.pi
let lean x y = deg (Float.acos (Float.max (-1.) (Float.min 1. (cos (rad x) *. cos (rad y)))))

(* Bras ramené dans le cône de sa rotule : dans sa direction, ou le long du bord si l'une des
   inclinaisons est imposée ([keep]). *)
let within ?(keep = []) a pose =
  List.fold_left
    (fun pose (_, x, y, t) ->
      match (List.assoc_opt x pose, List.assoc_opt y pose) with
      | Some u, Some v when lean u v > t ->
          let set l = List.map (fun (n, q) -> (n, Option.value (List.assoc_opt n l) ~default:q)) pose in
          let edge q other = Float.copy_sign (deg (Float.acos (Float.min 1. (cos (rad t) /. cos (rad other))))) q in
          let kx = List.mem_assoc x keep and ky = List.mem_assoc y keep in
          if kx && ky then pose
          else if kx then set [ (y, if Float.abs u >= t then 0. else edge v u) ]
          else if ky then set [ (x, if Float.abs v >= t then 0. else edge u v) ]
          else
            let rec cut lo hi n = if n = 0 then lo else let k = (lo +. hi) /. 2. in if lean (k *. u) (k *. v) > t then cut lo k (n - 1) else cut k hi (n - 1) in
            let k = cut 0. 1. 50 in
            set [ (x, k *. u); (y, k *. v) ]
      | _ -> pose)
    pose (cones a)

let solve ?(from = []) a drivers =
  let all = coordinates a in
  List.iter (fun (n, _) -> if not (List.mem n all) then invalid_arg ("Assembly.solve : coordonnée inconnue " ^ n)) drivers;
  let init = within ~keep:drivers a (propagate a drivers (start a from)) in
  let unknowns = List.filter (fun n -> not (List.mem_assoc n drivers)) all in
  let pose_of x = drivers @ List.mapi (fun i n -> (n, x.(i))) unknowns in
  let f x = Array.of_list (residuals a (pose_of x)) in
  let x0 = Array.of_list (List.map (fun n -> List.assoc n init) unknowns) in
  let m = Array.length (f x0) in
  let run x0 = Cad.Nlsolve.solve ~tol:1e-7 ~n:(List.length unknowns) ~m f x0 in
  (* Première pose, sans mouvement à prolonger : un départ symétrique (pièces alignées) peut être
     un point mort du solveur ; on l'en écarte un peu, d'un côté puis de l'autre. *)
  let rec retry first = function
    | [] -> first
    | d :: rest ->
        let x, rep = run (Array.mapi (fun i q -> q +. (d *. (1. +. (0.37 *. float i)))) x0) in
        if rep.Cad.Nlsolve.converged then (x, rep) else retry first rest
  in
  let first = run x0 in
  let x, rep = if (snd first).converged || from <> [] || unknowns = [] then first else retry first [ 5.; -5.; 20. ] in
  if not rep.converged then
    (* La boucle la plus ouverte dit où chercher. *)
    let w = world_frames a (pose_of x) in
    let worst =
      List.fold_left
        (fun (n, m) (j : Joint.t) ->
          let r = List.fold_left (fun m v -> Float.max m (Float.abs v)) 0. (loop_residual w j) in
          if r > m then (Printf.sprintf " : « %s » ne se ferme pas" j.name, r) else (n, m))
        ("", 1e-7) a.loops
    in
    Error (Printf.sprintf "pose inaccessible (résidu %.3g)%s" rep.residual (fst worst))
  else
    let pose = List.map (fun n -> (n, List.assoc n (pose_of x))) all in
    let out =
      List.find_opt
        (fun (c : Joint.coord) ->
          match (c.limits, List.assoc_opt c.coord pose) with
          | Some (lo, hi), Some q -> q < lo -. 1e-5 || q > hi +. 1e-5 (* une coordonnée couplée est résolue à 1e-7 près *)
          | _ -> false)
        (coords a)
    in
    let wide = List.find_opt (fun (_, x, y, t) -> lean (List.assoc x pose) (List.assoc y pose) > t +. 1e-5) (cones a) in
    match (out, wide) with
    | Some c, _ -> Error (Printf.sprintf "%s hors butée (%g)" c.coord (List.assoc c.coord pose))
    | None, Some (n, x, y, _) -> Error (Printf.sprintf "%s hors butée (inclinée de %g)" n (lean (List.assoc x pose) (List.assoc y pose)))
    | None, None -> Ok pose

let clamp a pose =
  List.map
    (fun (n, q) ->
      match List.find_opt (fun (c : Joint.coord) -> c.coord = n) (coords a) with
      | Some { limits = Some (lo, hi); _ } -> (n, Float.min hi (Float.max lo q))
      | _ -> (n, q))
    pose
  |> within a

let travel a name =
  let all = List.concat_map (fun (j : Joint.t) -> List.map (fun c -> (c, Joint.span j.kind c)) j.coords) (joints a) in
  match List.find_opt (fun ((c : Joint.coord), _) -> c.coord = name) all with
  | None -> invalid_arg ("Assembly.travel : coordonnée inconnue " ^ name)
  | Some (c, (lo, hi)) ->
      let limited = List.filter_map (fun ((c : Joint.coord), _) -> Option.map (fun r -> (c.coord, r)) c.limits) all in
      let free q =
        propagate a [ (name, q) ] []
        |> List.for_all (fun (n, v) -> match List.assoc_opt n limited with Some (lo, hi) -> v >= lo -. 1e-9 && v <= hi +. 1e-9 | None -> true)
      in
      let start = Float.min hi (Float.max lo c.init) in
      let reach stop = (* de proche en proche jusqu'au premier refus, puis par dichotomie *)
        let at k = start +. ((stop -. start) *. float k /. 180.) in
        let rec edge ok bad k = if k = 0 then ok else let m = (ok +. bad) /. 2. in if free m then edge m bad (k - 1) else edge ok m (k - 1) in
        let rec go k = if k > 180 then stop else if free (at k) then go (k + 1) else edge (at (k - 1)) (at k) 30 in
        go 1 in
      if (start = lo && start = hi) || not (free start) then (lo, hi) else (reach lo, reach hi)

(* Une seule articulation suit la souris : balayage de sa course, puis dichotomie. Sans point
   mort, même vue de dessus, où le point part le long du regard. *)
let turn ~from a (c : Joint.coord) ~part ~point ~ray:(o, d) =
  let p0 = start a from and d = V3.normalize d and lo, hi = travel a c.coord in
  let pose q = List.map (fun (n, v) -> (n, if n = c.coord then q else v)) p0 in
  let far q =
    let e = V3.sub (Frame.apply (List.assoc part (world_frames a (pose q))) point) o in
    V3.norm (V3.sub e (V3.scale (V3.dot e d) d))
  in
  let now = value p0 c and step = (hi -. lo) /. 180. in
  (* À distance presque égale, la valeur la plus proche de l'actuelle : pas de saut. *)
  let cost q = far q +. (1e-3 *. Float.abs (q -. now) /. step) in
  let best = List.fold_left (fun m q -> if cost q < cost m then q else m) now (List.init 181 (fun k -> lo +. (step *. float k))) in
  let rec narrow a b n = if n = 0 then (a +. b) /. 2. else let x = a +. ((b -. a) /. 3.) and y = b -. ((b -. a) /. 3.) in if far x < far y then narrow a y (n - 1) else narrow x b (n - 1) in
  pose (Float.min hi (Float.max lo (narrow (Float.max lo (best -. step)) (Float.min hi (best +. step)) 20)))

let pull ?(from = []) ?(alone = false) a ~part ~point ~ray:(o, d) =
  let p0 = start a from in
  let names = List.map fst p0 and d = V3.normalize d in
  let pose_of x = List.mapi (fun i n -> (n, x.(i))) names in
  (* Écart du point à la droite, compté faiblement devant la fermeture des boucles. *)
  let w = 1e-2 in
  let f x =
    let pose = pose_of x in
    let frame = List.assoc part (world_frames a pose) in
    let e = V3.sub (Frame.apply frame point) o in
    let e = V3.scale w (V3.sub e (V3.scale (V3.dot e d) d)) in
    Array.of_list (e.x :: e.y :: e.z :: residuals a pose)
  in
  let n = List.length names in
  let nearest = match driver_of a part with Some c when alone && a.loops = [] && a.laws = [] -> List.find_opt (fun (x : Joint.coord) -> x.coord = c) (coords a) | _ -> None in
  if n = 0 then p0
  else if nearest <> None then turn ~from a (Option.get nearest) ~part ~point ~ray:(o, d)
  else
    let x0 = Array.of_list (List.map snd p0) in
    let x, _ = Cad.Nlsolve.solve ~tol:1e-6 ~max_iter:25 ~n ~m:(Array.length (f x0)) f x0 in
    let c = clamp a (pose_of x) in
    (* Butées atteintes : ces coordonnées y restent, les autres se referment autour. *)
    let held = List.filter (fun (n, q) -> Float.abs (q -. List.assoc n (pose_of x)) > 1e-9) c in
    match solve ~from:c a [] with
    | Ok p -> p
    | Error _ -> ( match solve ~from:c a held with Ok p -> p | Error _ -> p0)

let sweep ?(steps = 36) a ~driver (q0, q1) =
  let rec go i from acc =
    if i > steps then List.rev acc
    else
      let q = q0 +. ((q1 -. q0) *. float i /. float steps) in
      match solve ~from a [ (driver, q) ] with
      | Ok p -> go (i + 1) p (Ok (q, p) :: acc)
      | Error e -> go (i + 1) from (Error (Printf.sprintf "%s = %g : %s" driver q e) :: acc)
  in
  go 0 [] []

let interferences ~volume ?(tol = 1e-3) a pose =
  let rec pairs = function
    | [] -> []
    | ((p : Part.t), s) :: rest -> List.filter_map (fun ((q : Part.t), t) -> let v = volume Cad.Shape.(s * t) in if v > tol then Some (p.name, q.name, v) else None) rest @ pairs rest
  in
  pairs (shapes a pose)

module Check (K : Cad.Kernel.S) = struct
  module C = Clash.Make (K)

  let placed ~solid a pose = List.map (fun ((p : Part.t), f) -> (p.name, f, solid p.shape)) (placements a pose)
  let interferences ~solid ?(tol = 1e-3) a pose = C.interferences ~tol (placed ~solid a pose)
  let gaps ~solid ~search a pose = C.gaps ~search (placed ~solid a pose)
  let items ~solid ?(tol = 1e-3) ?(all = false) ~search a pose = C.items ~skip:(if all then fun _ _ -> false else welded a) ~tol ~search (placed ~solid a pose)

  let along ~solid ?tol ?(steps = 18) ~search a =
    let n = steps * List.length a.stages in
    let rec go k from acc =
      if k > n then Ok (List.sort compare acc)
      else
        let u = float k /. float steps in
        match solve ~from a (stage a u) with
        | Error e -> Error (Printf.sprintf "étape %d : %s" (min (List.length a.stages) (1 + (k / steps))) e)
        | Ok pose -> go (k + 1) pose (Clash.follow u (items ~solid ?tol ~search a pose) acc)
    in
    go 0 [] []
end
