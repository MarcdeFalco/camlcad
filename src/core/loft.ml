open Geom

(* Contour sans sommets consécutifs confondus. *)
let distinct ps =
  let same a b = V2.dist a b < 1e-9 in
  match List.rev (List.fold_left (fun acc p -> match acc with q :: _ when same p q -> acc | _ -> p :: acc) [] ps) with
  | p0 :: _ :: _ as l -> (match List.rev l with q :: r when same p0 q -> List.rev r | _ -> l)
  | l -> l

(* Contour convexe élargi de [d], coins arrondis ; [None] s'il n'est pas convexe. *)
let round ~segments d ps =
  let a = Array.of_list ps in
  let n = Array.length a in
  let turn = Array.fold_left ( +. ) 0. (Array.mapi (fun i p -> V2.cross p a.((i + 1) mod n)) a) in
  let a = if turn < 0. then Array.init n (fun i -> a.(n - 1 - i)) else a in
  let dir i = V2.normalize (V2.sub a.((i + 1) mod n) a.(i)) in
  let bend i = let u = dir ((i + n - 1) mod n) and v = dir i in Float.atan2 (V2.cross u v) (V2.dot u v) in
  let bends = List.init (max n 0) (fun i -> if n < 3 then -1. else bend i) in
  if n < 3 || List.exists (fun b -> b < -1e-9) bends || List.fold_left ( +. ) 0. bends > (2. *. Float.pi) +. 1e-6 then None
  else
    let corner i b =
      let u = dir ((i + n - 1) mod n) in
      let out = V2.v u.y (-.u.x) and k = max 1 (int_of_float (Float.ceil ((float segments *. b /. (2. *. Float.pi)) -. 1e-9))) in
      let k = if b < 1e-9 then 0 else k in
      List.init (k + 1) (fun j ->
          let t = if k = 0 then 0. else b *. float j /. float k *. 180. /. Float.pi in
          V2.add a.(i) (V2.scale d (V2.rotate ~deg:t out)))
    in
    Some (distinct (List.concat (List.mapi corner bends)))

let rec outline ~segments p =
  let ( >>| ) o f = Option.map f o in
  match Profile.view p with
  | Profile.Polygon ps -> Some (distinct ps)
  | Circle r when not (r > 0.) -> Some []
  | Circle r ->
      Some
        (List.init segments (fun i ->
             let a = 2. *. Float.pi *. float i /. float segments in
             V2.v (r *. Float.cos a) (r *. Float.sin a)))
  | Translate (v, a) -> outline ~segments a >>| List.map (V2.add v)
  | Rotate (d, a) -> outline ~segments a >>| List.map (V2.rotate ~deg:d)
  | Offset (d, a) -> (
      match Profile.view a with
      | Offset (e, b) when e > 0. && d < 0. -> outline ~segments (Profile.offset (d +. e) b)
      | Circle r -> outline ~segments (Profile.circle ~r:(r +. d))
      | _ when d = 0. -> outline ~segments a
      | _ when d > 0. -> Option.bind (outline ~segments a) (round ~segments d)
      | _ -> None)
  | Union _ | Difference _ | Intersection _ -> None

let area (ps : V2.t array) =
  let n = Array.length ps in
  let s = ref 0. in
  for i = 0 to n - 1 do s := !s +. V2.cross ps.(i) ps.((i + 1) mod n) done;
  !s /. 2.

let ccw ps = if area ps < 0. then Array.of_list (List.rev (Array.to_list ps)) else ps

(* Contours de tailles différentes : même abscisse curviligne depuis l'axe x vu du centre, à
   toutes les abscisses où l'un d'eux a un sommet. *)
let resample secs =
  let secs = List.map (Contour.start_at (V2.v 1. 0.)) secs in
  let s = List.map Contour.params secs in
  let ts = Contour.thin 1e-6 (List.concat_map (fun s -> List.filter (fun t -> t < 1. -. 1e-6) (Array.to_list s)) s) in
  List.map2 (fun ps s -> Contour.sample ps s (Array.of_list ts)) secs s

(* Deux côtés qui se correspondent sans être coplanaires tendent une surface réglée gauche ; deux
   triangles s'en écartent du quart de la distance entre leurs diagonales. Côtés découpés
   jusqu'à [tol], en 48 au plus. *)
let refine tol secs =
  let n = Array.length (snd secs.(0)) in
  let at (f, ps) j = let p : V2.t = ps.(j mod n) in Frame.apply f (V3.v p.x p.y 0.) in
  let cuts j =
    let gap = ref 0. in
    for i = 0 to Array.length secs - 2 do
      let a = at secs.(i) j and b = at secs.(i) (j + 1) and d = at secs.(i + 1) j and c = at secs.(i + 1) (j + 1) in
      let w = V3.cross (V3.sub c a) (V3.sub d b) in
      if V3.norm w > 1e-12 then gap := Float.max !gap (Float.abs (V3.dot (V3.sub b a) (V3.normalize w)))
    done;
    max 1 (min 48 (int_of_float (Float.ceil (!gap /. (4. *. tol)))))
  in
  let k = Array.init n cuts in
  Array.map
    (fun (f, (ps : V2.t array)) ->
      (f, Array.concat (List.init n (fun j ->
              let a = ps.(j) and b = ps.((j + 1) mod n) in
              Array.init k.(j) (fun r -> V2.add a (V2.scale (float r /. float k.(j)) (V2.sub b a)))))))
    secs

(* Départ au sommet le plus proche de l'axe x vu du centre (moyenne des sommets). *)
let align (ps : V2.t array) =
  let n = Array.length ps in
  let c = V2.scale (1. /. float n) (Array.fold_left V2.add V2.zero ps) in
  let best = ref 0 and ba = ref infinity in
  Array.iteri (fun i p -> let d = V2.sub p c in let a = Float.abs (Float.atan2 d.y d.x) in if a < !ba -. 1e-9 then (ba := a; best := i)) ps;
  Array.init n (fun i -> ps.((i + !best) mod n))

(* Triangulation par oreilles d'un polygone simple direct ; indices dans [ps]. *)
let ears (ps : V2.t array) =
  let idx = ref (List.init (Array.length ps) Fun.id) and out = ref [] in
  let cross a b c = V2.cross (V2.sub ps.(b) ps.(a)) (V2.sub ps.(c) ps.(b)) in
  let inside p a b c =
    let s1 = V2.cross (V2.sub ps.(b) ps.(a)) (V2.sub p ps.(a))
    and s2 = V2.cross (V2.sub ps.(c) ps.(b)) (V2.sub p ps.(b))
    and s3 = V2.cross (V2.sub ps.(a) ps.(c)) (V2.sub p ps.(c)) in
    s1 >= -1e-12 && s2 >= -1e-12 && s3 >= -1e-12
  in
  while List.length !idx > 3 do
    let l = Array.of_list !idx in
    let n = Array.length l in
    let tri i = (l.((i + n - 1) mod n), l.(i), l.((i + 1) mod n)) in
    let is_ear i =
      let a, b, c = tri i in
      cross a b c > 1e-12
      && Array.for_all (fun j -> j = a || j = b || j = c || not (inside ps.(j) a b c)) l
    in
    let pick =
      match List.find_opt is_ear (List.init n Fun.id) with
      | Some i -> i
      | None ->
          (* Repli (polygone presque dégénéré) : l'angle le plus convexe. *)
          let best = ref 0 in
          for i = 1 to n - 1 do
            let a, b, c = tri i and a', b', c' = tri !best in
            if cross a b c > cross a' b' c' then best := i
          done;
          !best
    in
    let a, b, c = tri pick in
    out := (a, b, c) :: !out;
    idx := List.filter (fun j -> j <> b) !idx
  done;
  (match !idx with [ a; b; c ] -> out := (a, b, c) :: !out | _ -> ());
  List.rev !out

let triangulate = ears

let offset_outline d c =
  let ps = ccw (Array.of_list (distinct c)) in
  let n = Array.length ps in
  if n < 3 then c
  else
    let normal a b = let e = V2.normalize (V2.sub b a) in V2.v e.y (-.e.x) in
    Array.to_list
      (Array.init n (fun i ->
           let p = ps.(i) in
           let n1 = normal ps.((i + n - 1) mod n) p and n2 = normal p ps.((i + 1) mod n) in
           let k = 1. +. V2.dot n1 n2 in
           if k < 1e-9 then p else V2.add p (V2.scale (d /. k) (V2.add n1 n2))))

(* Deux côtés d'un contour fermé se coupent-ils en leur intérieur ? *)
let crosses c =
  let b = Array.of_list c in
  let n = Array.length b in
  let left p q r = V2.cross (V2.sub q p) (V2.sub r p) in
  let cut i j =
    let p = b.(i) and q = b.((i + 1) mod n) and r = b.(j) and s = b.((j + 1) mod n) in
    left p q r *. left p q s < 0. && left r s p *. left r s q < 0.
  in
  let rec go i j = i < n && if j >= n then go (i + 1) (i + 3) else cut i j || go i (j + 1) in
  go 0 2

let offset_valid c c' =
  let a = ccw (Array.of_list c) and b = Array.of_list c' in
  let n = Array.length a in
  let side t i = V2.sub t.((i + 1) mod n) t.(i) in
  n >= 3 && Array.length b = n
  && List.for_all (fun i -> V2.dot (side a i) (side b i) > 0.) (List.init n Fun.id)
  && not (crosses c')

let mesh ?(matched = false) sections =
  let secs = List.map (fun (f, ps) -> (f, ccw (Array.of_list ps))) sections in
  if List.length secs < 2 || List.exists (fun (_, ps) -> Array.length ps < 3) secs then Mesh.empty
  else begin
    let sizes = List.sort_uniq compare (List.map (fun (_, ps) -> Array.length ps) secs) in
    let secs =
      if matched then secs
      else if List.length sizes = 1 then List.map (fun (f, ps) -> (f, align ps)) secs
      else List.map2 (fun (f, _) ps -> (f, ps)) secs (resample (List.map snd secs))
    in
    let secs = Array.of_list secs in
    let secs = if List.length sizes = 1 || not matched then refine 0.02 secs else secs in
    let k = Array.length secs in
    let n = Array.length (snd secs.(0)) in
    if Array.exists (fun (_, ps) -> Array.length ps <> n) secs then Mesh.empty
    else begin
      let vertices = Array.make (3 * k * n) 0. in
      Array.iteri
        (fun i (f, ps) ->
          Array.iteri
            (fun j (p : V2.t) ->
              let q = Frame.apply f (V3.v p.x p.y 0.) in
              let o = 3 * ((i * n) + j) in
              vertices.(o) <- q.x; vertices.(o + 1) <- q.y; vertices.(o + 2) <- q.z)
            ps)
        secs;
      let tris = ref [] in
      for i = 0 to k - 2 do
        for j = 0 to n - 1 do
          let a = (i * n) + j and b = (i * n) + ((j + 1) mod n) in
          let c = b + n and d = a + n in
          tris := (a, b, c) :: (a, c, d) :: !tris
        done
      done;
      let cap = ears (snd secs.(0)) in
      List.iter (fun (a, b, c) -> tris := (a, c, b) :: !tris) cap;
      List.iter (fun (a, b, c) -> tris := (a + ((k - 1) * n), b + ((k - 1) * n), c + ((k - 1) * n)) :: !tris) (ears (snd secs.(k - 1)));
      let flat flip = Array.of_list (List.concat_map (fun (a, b, c) -> if flip then [ a; c; b ] else [ a; b; c ]) (List.rev !tris)) in
      let m = { Mesh.vertices; triangles = flat false } in
      if Mesh.volume m < 0. then { m with triangles = flat true } else m
    end
  end

let sweep_sections profile path =
  let pts = Array.of_list path in
  (* Points confondus consécutifs retirés. *)
  let pts = Array.of_list (List.rev (Array.fold_left (fun acc p -> match acc with q :: _ when V3.dist p q < 1e-9 -> acc | _ -> p :: acc) [] pts)) in
  let n = Array.length pts in
  let turns_back =
    List.exists (fun i -> V3.dot (V3.normalize (V3.sub pts.(i) pts.(i - 1))) (V3.normalize (V3.sub pts.(i + 1) pts.(i))) < -1. +. 1e-6)
      (List.init (max 0 (n - 2)) succ)
  in
  if n < 2 || profile = [] || turns_back then []
  else begin
    let fold f = List.fold_left (fun a (p : V2.t) -> f a p) in
    let lo = fold (fun (a : V2.t) p -> V2.v (Float.min a.x p.x) (Float.min a.y p.y)) (List.hd profile) profile
    and hi = fold (fun (a : V2.t) p -> V2.v (Float.max a.x p.x) (Float.max a.y p.y)) (List.hd profile) profile in
    let profile = List.map (fun p -> V2.sub p (V2.scale 0.5 (V2.add lo hi))) profile in
    let d = Array.init (n - 1) (fun i -> V3.normalize (V3.sub pts.(i + 1) pts.(i))) in
    let tangent i = if i = 0 then d.(0) else if i = n - 1 then d.(n - 2) else V3.normalize (V3.add d.(i - 1) d.(i)) in
    let x0 =
      let c = V3.cross d.(0) V3.ez in
      if V3.norm c < 1e-9 then V3.ex else V3.normalize c
    in
    (* Transport parallèle : la rotation d'axe [a × b] qui amène la direction [a] sur [b]. *)
    let transport a b v =
      let w = V3.cross a b in
      let k = 1. +. V3.dot a b in
      if k < 1e-9 then v
      else V3.add (V3.add (V3.scale (V3.dot a b) v) (V3.cross w v)) (V3.scale (V3.dot w v /. k) w)
    in
    (* [x] : axe x du profil dans le plan normal au tronçon courant. *)
    let x = ref x0 in
    List.init n (fun i ->
        let t = tangent i in
        let before = d.(max 0 (i - 1)) in
        let xi = V3.normalize (transport before t !x) in
        if i > 0 && i < n - 1 then x := transport before d.(i) !x;
        let yi = V3.cross t xi in
        (* Coude : étirement 1 / cos(φ/2) selon la direction du coude dans le plan de coupe. *)
        let stretch v =
          if i = 0 || i = n - 1 then v
          else
            let bend = V3.sub d.(i) d.(i - 1) in
            let b = V3.sub bend (V3.scale (V3.dot bend t) t) in
            if V3.norm b < 1e-9 then v
            else
              let b = V3.normalize b and c = V3.dot d.(i - 1) t in
              V3.add v (V3.scale (((1. /. c) -. 1.) *. V3.dot v b) b)
        in
        let section =
          List.map
            (fun (p : V2.t) ->
              let v = stretch (V3.add (V3.scale p.x xi) (V3.scale p.y yi)) in
              V2.v (V3.dot v xi) (V3.dot v yi))
            profile
        in
        (Frame.make ~origin:pts.(i) ~x:xi ~z:t, section))
  end
