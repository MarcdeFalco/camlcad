open Geom

type takeoff = { weight : float; angle : float }

(* Système tridiagonal de la spline (algorithme de Thomas), par coordonnée. Bout libre :
   dérivée seconde nulle ; bout imposé ([d0], [d1]) : dérivée première donnée. *)
let spline ?d0 ?d1 u (p : V3.t array) =
  let n = Array.length p in
  let m = Array.make n V3.zero in
  if n > 2 || (n = 2 && (d0 <> None || d1 <> None)) then begin
    let h i = u.(i + 1) -. u.(i) in
    let slope i = V3.scale (1. /. h i) (V3.sub p.(i + 1) p.(i)) in
    let c = Array.make n 0. and d = Array.make n V3.zero in
    Option.iter (fun v -> c.(0) <- 0.5; d.(0) <- V3.scale (3. /. h 0) (V3.sub (slope 0) v)) d0;
    for i = 1 to n - 2 do
      let a = h (i - 1) in
      let den = (2. *. (a +. h i)) -. (a *. c.(i - 1)) in
      c.(i) <- h i /. den;
      let r = V3.scale 6. (V3.sub (slope i) (slope (i - 1))) in
      d.(i) <- V3.scale (1. /. den) (V3.sub r (V3.scale a d.(i - 1)))
    done;
    Option.iter
      (fun v ->
        let a = h (n - 2) in
        let r = V3.scale 6. (V3.sub v (slope (n - 2))) in
        m.(n - 1) <- V3.scale (1. /. (a *. (2. -. c.(n - 2)))) (V3.sub r (V3.scale a d.(n - 2))))
      d1;
    for i = n - 2 downto 0 do m.(i) <- V3.sub d.(i) (V3.scale c.(i) m.(i + 1)) done
  end;
  m

let eval u p m i t =
  let h = u.(i + 1) -. u.(i) in
  let a = 1. -. t and b = t in
  let k = h *. h /. 6. in
  V3.add
    (V3.add (V3.scale a p.(i)) (V3.scale b p.(i + 1)))
    (V3.add (V3.scale (((a *. a *. a) -. a) *. k) m.(i)) (V3.scale (((b *. b *. b) -. b) *. k) m.(i + 1)))

let centroid (ps : V2.t array) =
  let n = Array.length ps in
  let a = ref 0. and x = ref 0. and y = ref 0. in
  Array.iteri
    (fun i (p : V2.t) ->
      let q = ps.((i + 1) mod n) in
      let c = V2.cross p q in
      a := !a +. c; x := !x +. (c *. (p.x +. q.x)); y := !y +. (c *. (p.y +. q.y)))
    ps;
  if Float.abs !a < 1e-12 then ps.(0) else V2.v (!x /. (3. *. !a)) (!y /. (3. *. !a))

(* Contour refermé qui commence là où la demi-droite (centre, dir) le coupe, le plus loin. *)
let start_at dir (ps : V2.t array) =
  let n = Array.length ps and c = centroid ps in
  let best = ref None in
  for i = 0 to n - 1 do
    let a = V2.sub ps.(i) c and b = V2.sub ps.((i + 1) mod n) c in
    let ca = V2.cross dir a and cb = V2.cross dir b in
    if (ca <= 0. && cb > 0.) || (ca > 0. && cb <= 0.) then begin
      let t = ca /. (ca -. cb) in
      let q = V2.add a (V2.scale t (V2.sub b a)) in
      let d = V2.dot q dir in
      match !best with Some (d', _, _) when d' >= d -> () | _ -> if d > 0. then best := Some (d, i, V2.add c q)
    end
  done;
  match !best with
  | None -> ps
  | Some (_, i, q) ->
      let rest = List.init n (fun k -> ps.((i + 1 + k) mod n)) in
      Array.of_list (q :: List.filter (fun p -> V2.dist p q > 1e-7) rest)

(* Abscisses curvilignes réduites des sommets, 0 pour le premier. *)
let params (ps : V2.t array) =
  let n = Array.length ps in
  let s = Array.make (n + 1) 0. in
  for i = 0 to n - 1 do s.(i + 1) <- s.(i) +. V2.dist ps.(i) ps.((i + 1) mod n) done;
  Array.map (fun x -> x /. s.(n)) s

let corners (ps : V2.t array) s =
  let n = Array.length ps in
  List.filter_map
    (fun i ->
      let p = ps.(i) in
      let a = V2.sub p ps.((i + n - 1) mod n) and b = V2.sub ps.((i + 1) mod n) p in
      if i > 0 && Float.abs (Float.atan2 (V2.cross a b) (V2.dot a b)) > 35. *. Float.pi /. 180. then Some s.(i) else None)
    (List.init n Fun.id)

let sample (ps : V2.t array) s ts =
  let n = Array.length ps and i = ref 0 in
  Array.map
    (fun t ->
      while !i < n - 1 && s.(!i + 1) <= t do incr i done;
      let a = ps.(!i) and b = ps.((!i + 1) mod n) in
      let l = s.(!i + 1) -. s.(!i) in
      if l < 1e-15 then a else V2.add a (V2.scale ((t -. s.(!i)) /. l) (V2.sub b a)))
    ts

(* Dérivées des lignes au contour [i] : normale du plan, vers l'autre contour, inclinée vers
   l'extérieur (depuis le centre du contour) de [angle] degrés. [leave] : 1 au départ, -1 à l'arrivée. *)
let tangents { weight; angle } leave (f, (ps : V2.t array)) toward =
  let c = centroid ps and a = angle *. Float.pi /. 180. in
  let z = Frame.z_axis f in
  let n = if V3.dot z (V3.sub toward (Frame.apply f (V3.v c.x c.y 0.))) >= 0. then z else V3.neg z in
  Array.map
    (fun (p : V2.t) ->
      let r = V2.sub p c in
      let r = if V2.norm r < 1e-9 then V3.zero else let r = V2.normalize r in Frame.apply_dir f (V3.v r.x r.y 0.) in
      V3.scale (leave *. weight) (V3.add (V3.scale (Float.cos a) n) (V3.scale (Float.sin a) r)))
    ps

let mesh ?(tol = 0.02) ?start ?finish sections =
  let secs = List.map (fun (f, ps) -> (f, Array.of_list ps)) sections in
  if List.length secs < 2 || List.exists (fun (_, ps) -> Array.length ps < 3) secs then Mesh.empty
  else begin
    let secs = Array.of_list secs in
    let k = Array.length secs in
    let f0, _ = secs.(0) in
    (* Contours tous directs vus du haut du premier plan, départs dans la même direction. *)
    let dir = ref (Frame.x_axis f0) in
    let secs =
      Array.map
        (fun (f, ps) ->
          let up = V3.dot (Frame.z_axis f) (Frame.z_axis f0) >= 0. in
          let ps = if Loft.area ps > 0. = up then ps else Array.of_list (List.rev (Array.to_list ps)) in
          let d = V2.v (V3.dot !dir (Frame.x_axis f)) (V3.dot !dir (Frame.y_axis f)) in
          let d = if V2.norm d < 1e-6 then V2.v 1. 0. else V2.normalize d in
          dir := Frame.apply_dir f (V3.v d.x d.y 0.);
          (f, start_at d ps))
        secs
    in
    let s = Array.map (fun (_, ps) -> params ps) secs in
    let n = Array.fold_left (fun m (_, ps) -> max m (Array.length ps)) 48 secs |> min 240 in
    let cs = List.concat (List.init k (fun i -> corners (snd secs.(i)) s.(i))) in
    let cs = List.sort_uniq compare cs in
    let cs = List.rev (List.fold_left (fun acc c -> match acc with b :: _ when c -. b < 1e-6 -> acc | _ -> c :: acc) [] cs) in
    let step = 1. /. float n in
    let grid =
      List.filter (fun t -> t = 0. || List.for_all (fun c -> Float.abs (c -. t) > 0.35 *. step) cs)
        (List.init n (fun i -> float i *. step))
    in
    let ts = Array.of_list (List.sort compare (grid @ cs)) in
    let n = Array.length ts in
    let flat = Array.mapi (fun i (_, ps) -> sample ps s.(i) ts) secs in
    let pts = Array.mapi (fun i (f, _) -> Array.map (fun (p : V2.t) -> Frame.apply f (V3.v p.x p.y 0.)) flat.(i)) secs in
    (* Nœuds communs à toutes les lignes : cordes moyennes entre sections. *)
    let u = Array.make k 0. in
    for i = 1 to k - 1 do
      let d = ref 0. in
      for j = 0 to n - 1 do d := !d +. V3.dist pts.(i).(j) pts.(i - 1).(j) done;
      u.(i) <- u.(i - 1) +. Float.max 1e-6 (!d /. float n)
    done;
    let cols = Array.init n (fun j -> Array.init k (fun i -> pts.(i).(j))) in
    let ends t leave i j =
      Option.map (fun t ->
          let c = centroid flat.(j) in
          tangents t leave (fst secs.(i), flat.(i)) (Frame.apply (fst secs.(j)) (V3.v c.x c.y 0.))) t
    in
    let d0 = ends start 1. 0 1 and d1 = ends finish (-1.) (k - 1) (k - 2) in
    let at j = Option.map (fun d -> d.(j)) in
    let ms = Array.mapi (fun j col -> spline ?d0:(at j d0) ?d1:(at j d1) u col) cols in
    let rings = ref [ pts.(0) ] in
    for i = 0 to k - 2 do
      let h = u.(i + 1) -. u.(i) in
      let bend = Array.fold_left (fun b m -> Float.max b (Float.max (V3.norm m.(i)) (V3.norm m.(i + 1)))) 0. ms in
      let q = max 1 (min 48 (int_of_float (Float.ceil (h *. Float.sqrt (bend /. (8. *. tol)))))) in
      for r = 1 to q do
        rings := (if r = q then pts.(i + 1) else Array.init n (fun j -> eval u cols.(j) ms.(j) i (float r /. float q))) :: !rings
      done
    done;
    let rings = Array.of_list (List.rev !rings) in
    let nr = Array.length rings in
    let vertices = Array.make (3 * nr * n) 0. in
    Array.iteri
      (fun i r -> Array.iteri (fun j (q : V3.t) ->
           let o = 3 * ((i * n) + j) in
           vertices.(o) <- q.x; vertices.(o + 1) <- q.y; vertices.(o + 2) <- q.z) r)
      rings;
    let tris = ref [] in
    let add a b c = tris := c :: b :: a :: !tris in
    let vtx i = V3.v vertices.(3 * i) vertices.((3 * i) + 1) vertices.((3 * i) + 2) in
    for i = 0 to nr - 2 do
      for j = 0 to n - 1 do
        let a = (i * n) + j and b = (i * n) + ((j + 1) mod n) in
        let c = b + n and d = a + n in
        (* Diagonale la plus courte : pas de crénelage là où les sections tournent. *)
        if V3.dist (vtx a) (vtx c) <= V3.dist (vtx b) (vtx d) then (add a b c; add a c d) else (add a b d; add b c d)
      done
    done;
    (* Bouts plans : triangulés dans leur plan, contour remis dans le sens direct du plan. *)
    let cap i base inward =
      let ps = flat.(i) in
      let direct = Loft.area ps > 0. in
      let idx = if direct then Fun.id else fun j -> n - 1 - j in
      List.iter
        (fun (a, b, c) ->
          let a = base + idx a and b = base + idx b and c = base + idx c in
          if direct = inward then add a c b else add a b c)
        (Loft.triangulate (Array.init n (fun j -> ps.(idx j))))
    in
    cap 0 0 true;
    cap (k - 1) ((nr - 1) * n) false;
    let m = { Mesh.vertices; triangles = Array.of_list (List.rev !tris) } in
    if Mesh.volume m >= 0. then m
    else begin
      let t = Array.copy m.triangles in
      for i = 0 to (Array.length t / 3) - 1 do
        let x = t.((3 * i) + 1) in
        t.((3 * i) + 1) <- t.((3 * i) + 2);
        t.((3 * i) + 2) <- x
      done;
      { m with triangles = t }
    end
  end
