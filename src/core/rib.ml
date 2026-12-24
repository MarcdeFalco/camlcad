open Geom

let section m f =
  let inv = Frame.inverse f and n = Mesh.n_vertices m in
  let p = Array.init n (fun i -> Frame.apply inv (Mesh.vertex m i)) in
  let lo = Array.fold_left (fun a (v : V3.t) -> Float.min a v.z) 0. p
  and hi = Array.fold_left (fun a (v : V3.t) -> Float.max a v.z) 0. p in
  if not (lo < -1e-6 && hi > 1e-6) then []
  else begin
    let out = ref [] in
    for t = 0 to Mesh.n_triangles m - 1 do
      let i, j, k = Mesh.triangle m t in
      (* Un sommet dans le plan compte comme au-dessus : la coupe se referme toujours. Interpolée du
         dessous vers le dessus, une arête donne le même point dans ses deux triangles. *)
      let cut i j =
        let a = p.(i) and b = p.(j) in
        if a.z < 0. = (b.z < 0.) then None
        else
          let a, b = if a.z < 0. then (a, b) else (b, a) in
          let s = a.z /. (a.z -. b.z) in
          Some (V2.v (a.x +. (s *. (b.x -. a.x))) (a.y +. (s *. (b.y -. a.y))))
      in
      match List.filter_map (fun (i, j) -> cut i j) [ (i, j); (j, k); (k, i) ] with
      | [ a; b ] when V2.dist a b > 1e-9 -> out := (a, b) :: !out
      | _ -> ()
    done;
    List.rev !out
  end

(* Distances des bords de la coupe le long du rayon o + s n (s > 0), croissantes, sans doublons. *)
let hits segs o n =
  let one ((p : V2.t), q) =
    let e = V2.sub q p in
    let den = V2.cross n e in
    if Float.abs den < 1e-12 then None
    else
      let w = V2.sub p o in
      let s = V2.cross w e /. den and u = V2.cross w n /. den in
      if s > 1e-7 && u >= -1e-9 && u <= 1. +. 1e-9 then Some s else None
  in
  let rec dedup = function a :: b :: r when b -. a <= 1e-7 -> dedup (a :: r) | a :: r -> a :: dedup r | [] -> [] in
  dedup (List.sort compare (List.filter_map one segs))

(* Sommets confondus (au millième) ou alignés retirés ; sens direct. *)
let simplify ps =
  let r x = (Float.round (x *. 1e3) /. 1e3) +. 0. in
  let useless (a : V2.t) (b : V2.t) (c : V2.t) =
    V2.dist a b < 1e-6 || Float.abs (V2.cross (V2.sub b a) (V2.sub c a)) < 1e-6 *. Float.max 1. (V2.dist a c)
  in
  let rec go ps =
    let a = Array.of_list ps in
    let n = Array.length a in
    if n < 3 then []
    else
      let rec find i = if i = n then None else if useless a.((i + n - 1) mod n) a.(i) a.((i + 1) mod n) then Some i else find (i + 1) in
      match find 0 with None -> ps | Some i -> go (List.filteri (fun j _ -> j <> i) ps)
  in
  match go (List.map (fun (p : V2.t) -> V2.v (r p.x) (r p.y)) ps) with
  | [] -> None
  | l -> Some (if Loft.area (Array.of_list l) < 0. then List.rev l else l)

(* Ce qu'une perpendiculaire rencontre à partir de la ligne : le vide de [v0] à [v1], et où l'on
   part ([Solid] : dans la matière, avec du vide plus loin ; [Buried] : dans la matière, de la
   ligne à sa sortie). [near], [far] : les mêmes bornes, reculées dans la matière. *)
type start = Air | Solid | Buried
type span = { v0 : float; v1 : float; from : start; near : float; far : float }

let region ?(extend = false) ?(bite = 0.01) segs a b =
  let reach o d = match hits segs o d with s :: _ as l when List.length l mod 2 = 0 -> V2.add o (V2.scale s d) | _ -> o in
  let a, b =
    if extend && V2.dist a b > 1e-6 then
      let d = V2.scale (1. /. V2.dist a b) (V2.sub b a) in
      (reach a (V2.scale (-1.) d), reach b d)
    else (a, b)
  in
  let d = V2.sub b a in
  let len = V2.norm d in
  if len < 1e-6 || segs = [] then None
  else
    let n = V2.v (-.d.y /. len) (d.x /. len) and eps = 1e-6 in
    let at t s = V2.add a (V2.add (V2.scale t d) (V2.scale s n)) in
    let ts =
      List.concat_map
        (fun (p, q) -> List.concat_map (fun v -> let t = V2.dot (V2.sub v a) d /. (len *. len) in [ t -. eps; t +. eps ]) [ p; q ])
        segs
    in
    (* Un bout dans la matière ou contre elle : la région y entre de [bite], au plus à mi-épaisseur. *)
    let into depth = Float.min bite (depth /. 2.) in
    let enter o dir = match hits segs (V2.add o (V2.scale 1e-4 dir)) dir with h :: _ as l when List.length l mod 2 = 1 -> into h | _ -> 0. in
    let u = V2.scale (1. /. len) d in
    let t0 = -.enter a (V2.scale (-1.) u) /. len and t1 = 1. +. (enter b u /. len) in
    (* Là où la ligne prolongée entre dans la pièce ou en sort. *)
    let along o dir sign from = List.concat_map (fun h -> let t = from +. (sign *. h /. len) in [ t -. eps; t +. eps ]) (hits segs o dir) in
    let ts = along b u 1. 1. @ along a (V2.scale (-1.) u) (-1.) 0. @ ts in
    let ts = List.sort_uniq compare ([ eps; 1. -. eps; -.eps; 1. +. eps; t0; t1 ] @ ts) in
    let span t =
      let sunk g = function next :: _ -> g +. into (next -. g) | [] -> g in
      match hits segs (at t 0.) n with
      | [] -> None
      | g :: r when List.length r mod 2 = 1 -> Some { v0 = 0.; v1 = g; from = Air; near = 0.; far = sunk g r }
      | h :: g :: r -> Some { v0 = h; v1 = g; from = Solid; near = h -. into h; far = sunk g r }
      | [ h ] -> Some { v0 = 0.; v1 = h; from = Buried; near = 0.; far = h -. into h }
    in
    let under = List.filter (fun t -> t >= eps && t <= 1. -. eps) ts in
    let back = List.rev_map (fun t -> Option.map (fun s -> at t s.far) (span t)) under in
    if List.exists Option.is_none back then None
    else
      (* Au-delà d'un bout : jusqu'à la profondeur voulue dans la matière, et tant qu'il reste du
         vide entre elle et la région (paroi qui s'écarte sous la ligne). *)
      let beyond ts from =
        let rec go prev near far = function
          | [] -> (near, far)
          | t :: r -> (
              let gap = Float.max (-.t) (t -. 1.) *. len in
              match span t with
              | Some s
                when (not (s.from = Air && gap > 0.05))
                     && (not (s.from = Buried && (t < t0 || t > t1)))
                     && prev.v1 -. prev.v0 >= 1e-3
                     && Float.min s.v1 prev.v1 -. Float.max s.v0 prev.v0 >= -1e-3 ->
                  go s (at t s.near :: near) (at t s.far :: far) r
              | _ -> (near, far))
        in
        match span from with None -> [] | Some s -> let near, far = go s [] [] ts in List.rev_append near far
      in
      let after = beyond (List.filter (fun t -> t > 1.) ts) (1. -. eps)
      and before = beyond (List.rev (List.filter (fun t -> t < 0.) ts)) eps in
      simplify ((a :: b :: after) @ List.filter_map Fun.id back @ List.rev before)
