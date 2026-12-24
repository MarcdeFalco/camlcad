open Geom

(* Distance parcourue depuis [o] selon [d] jusqu'au triangle (Möller-Trumbore). *)
let hit o d (a, b, c) =
  let e1 = V3.sub b a and e2 = V3.sub c a in
  let p = V3.cross d e2 in
  let det = V3.dot e1 p in
  if Float.abs det < 1e-12 then None
  else
    let s = V3.sub o a in
    let u = V3.dot s p /. det and q = V3.cross s e1 in
    let v = V3.dot d q /. det in
    if u < -1e-9 || v < -1e-9 || u +. v > 1. +. 1e-9 then None else Some (V3.dot e2 q /. det)

let thickness m =
  let tris = List.init (Cad.Mesh.n_triangles m) (fun i -> let a, b, c = Cad.Mesh.triangle m i in Cad.Mesh.(vertex m a, vertex m b, vertex m c)) in
  let area (a, b, c) = V3.norm (V3.cross (V3.sub b a) (V3.sub c a)) /. 2. in
  (* Les plus grandes faces suffisent, et bornent le calcul. *)
  let big = List.filteri (fun i _ -> i < 120) (List.sort (fun x y -> compare (snd y) (snd x)) (List.map (fun t -> (t, area t)) tris)) in
  List.fold_left
    (fun best (((a, b, c) as t), s) ->
      if s < 1e-9 then best
      else
        let o = V3.scale (1. /. 3.) (V3.add a (V3.add b c)) in
        let d = V3.neg (V3.normalize (V3.cross (V3.sub b a) (V3.sub c a))) in
        let far = List.fold_left (fun m x -> if x == t then m else match hit o d x with Some k when k > 1e-6 && k < m -> k | _ -> m) infinity tris in
        if far = infinity || far <= best then best else Float.max best (2. *. Cad.Mesh.distance m (V3.add o (V3.scale (far /. 2.) d))))
    0. big

type pass = { pair : string * string; gap : float; volume : float; thickness : float; first : float; last : float; worst : float }
type item = { a : string; b : string; g : float; v : float; t : float }

let follow u items passes =
  let seen p = List.exists (fun i -> (i.a, i.b) = p.pair) items in
  let add i =
    match List.find_opt (fun p -> p.pair = (i.a, i.b)) passes with
    | None -> { pair = (i.a, i.b); gap = i.g; volume = i.v; thickness = i.t; first = u; last = u; worst = u }
    | Some p ->
        (* L'étendue est celle des recouvrements dès qu'il y en a un ; sinon celle du jeu minimal. *)
        let over = i.v > 0. and had = p.volume > 0. in
        let near = i.g < p.gap -. 1e-4 in
        let restart = (over && not had) || ((not over) && (not had) && near) in
        let extend = over || ((not had) && i.g < p.gap +. 1e-4) in
        let worse = if over then (not had) || i.t > p.thickness else (not had) && near in
        { p with
          gap = Float.min p.gap i.g;
          volume = Float.max p.volume i.v;
          thickness = Float.max p.thickness i.t;
          first = (if restart then u else if extend then Float.min p.first u else p.first);
          last = (if restart then u else if extend then Float.max p.last u else p.last);
          worst = (if worse then u else p.worst) }
  in
  List.filter (fun p -> not (seen p)) passes @ List.map add items

let around ~step passes =
  let near u = List.init 9 (fun k -> u +. (step *. float (k - 4) /. 5.)) in
  List.concat_map (fun p -> List.concat_map near (if p.volume > 0. then [ p.first; p.last; p.worst ] else [ p.worst ])) passes
  |> List.map (fun u -> Float.round (u *. 1e6) /. 1e6)
  |> List.sort_uniq compare

let rec pairs f = function
  | [] -> []
  | (n, x) :: rest -> List.filter_map (fun (m, y) -> f n x m y) rest @ pairs f rest

(* Distance entre deux boîtes selon l'axe où elles sont le plus séparées. *)
let apart (a : Bbox.t) (b : Bbox.t) =
  let sep l1 h1 l2 h2 = Float.max (l2 -. h1) (l1 -. h2) in
  Float.max (sep a.min.x a.max.x b.min.x b.max.x) (Float.max (sep a.min.y a.max.y b.min.y b.max.y) (sep a.min.z a.max.z b.min.z b.max.z))

(* Position relative de deux pièces solidaires, débarrassée de l'arrondi (1e-10). *)
let relative fa fb =
  let clean (v : V3.t) = let r x = Float.round (x *. 1e10) /. 1e10 in V3.v (r v.x) (r v.y) (r v.z) in
  let f = Frame.compose (Frame.inverse fa) fb in
  Frame.make ~origin:(clean (Frame.origin f)) ~x:(clean (Frame.x_axis f)) ~z:(clean (Frame.z_axis f))

let never _ _ = false

module Make (K : Cad.Kernel.S) = struct
  type placed = string * Frame.t * K.solid

  (* Solide dans son repère et dans le monde, avec sa boîte dans le monde. *)
  type one = { at : Frame.t; own : K.solid; s : K.solid; b : Bbox.t }

  (* Les pièces vides n'entrent dans aucune paire. *)
  let over f l =
    let l =
      List.filter_map
        (fun (n, at, own) ->
          let s = K.transform at own in
          let b = K.bbox s in
          if Bbox.is_empty b then (K.free s; None) else Some (n, { at; own; s; b }))
        l
    in
    let r = pairs f l in
    List.iter (fun (_, x) -> K.free x.s) l;
    r

  (* Recouvrement de deux solides placés : volume, et mesure [f] du solide commun. Solidaires,
     ils se comparent dans le repère du premier. *)
  let common ~tol ~together f x y =
    if apart x.b y.b >= 0. then None
    else
      let i =
        if together then begin
          let u = K.transform (relative x.at y.at) y.own in
          let i = K.intersection x.own u in
          K.free u;
          i
        end
        else K.intersection x.s y.s
      in
      let v = K.volume i in
      let r = if v > tol then Some (v, f i) else None in
      K.free i;
      r

  let interferences ?(welded = never) ~tol = over (fun n x m y -> Option.map (fun (v, ()) -> (n, m, v)) (common ~tol ~together:(welded n m) ignore x y))
  let near ~search x y = if search <= 0. || apart x.b y.b >= search then None else let g = K.min_gap ~search x.s y.s in if g < search then Some g else None
  let gaps ~search = over (fun n x m y -> Option.map (fun g -> (n, m, g)) (near ~search x y))

  let items ?(welded = never) ?(skip = never) ~tol ~search =
    over (fun a x b y ->
        if skip a b then None
        else
          match common ~tol ~together:(welded a b) (fun i -> thickness (K.to_mesh i)) x y with
          | Some (v, t) -> Some { a; b; g = 0.; v; t }
          | None -> Option.map (fun g -> { a; b; g; v = 0.; t = 0. }) (near ~search x y))
end
