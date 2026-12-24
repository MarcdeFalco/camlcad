open Sketch_eq

type point = Sketch_eq.point
type line = Sketch_eq.line
type circle = Sketch_eq.circle

(* Une contrainte : son nom, ses références et sa valeur (pour l'éditeur, voir [Drawn]), et la
   liste de ses résidus évalués sur le vecteur des inconnues. *)
type constr = { info : Drawn.constr; f : float array -> float list }

type state = {
  vars_rev : float list;
  nvars : int;
  points_rev : point list;
  lines_rev : line list;
  circles_rev : circle list;
  arcs_rev : (int * int * int * int option) list;
  ellipses_rev : (int * int * float) list;
  constrs_rev : (float array -> float list) list;
  infos_rev : Drawn.constr list;
  n : Drawn.counts;
  marks_rev : Drawn.mark list;
  inside : bool;  (* dans une liaison déjà notée *)
  on_ovals : (int * int * int) list;  (* point, centre et bout d'une ellipse : appartenance déjà posée *)
}
type 'a t = state -> 'a * state

let return x s = (x, s)
let bind m f s = let x, s = m s in f x s
let map f m = bind m (fun x -> return (f x))

module Syntax = struct
  let ( let* ) = bind
  let ( let+ ) m f = map f m
  let ( and* ) a b = bind a (fun x -> bind b (fun y -> return (x, y)))
  let ( and+ ) = ( and* )
end

let new_var v s = (Var s.nvars, { s with vars_rev = v :: s.vars_rev; nvars = s.nvars + 1 })

let point ?(fixed = false) x y s =
  let x, s = if fixed then (Const x, s) else new_var x s in
  let y, s = if fixed then (Const y, s) else new_var y s in
  let p = { id = s.n.p; x; y } in
  (p, { s with points_rev = p :: s.points_rev; n = { s.n with p = s.n.p + 1 } })

let line a b s =
  let l = { li = s.n.l; a; b } in
  (l, { s with lines_rev = l :: s.lines_rev; n = { s.n with l = s.n.l + 1 } })

let info s i = { s with infos_rev = i :: s.infos_rev; n = { s.n with k = s.n.k + 1 } }
let traced loc m s =
  if s.inside then m s
  else
    let x, s' = m { s with inside = true } in
    (x, { s' with inside = false; marks_rev = { loc; first = s.n; last = s'.n } :: s'.marks_rev })

let circle ?(fixed_radius = false) c r s =
  let ci = s.n.c in
  let s = { s with n = { s.n with c = ci + 1 } } in
  let r, s = if fixed_radius then (Const r, info s { kind = "radius"; refs = [ ci ]; value = Some r }) else new_var r s in
  let k = { ci; c; r } in
  (k, { s with circles_rev = k :: s.circles_rev })

type ellipse = { ei : int; ec : point; ea : point; ery : float }
type arc = { ai : int; ac : point; as_ : point; ae : point; on : ellipse option }

let start_ l = l.a
let end_ l = l.b
let center c = c.c
let constrain cs s =
  ((), List.fold_left (fun s c -> info { s with constrs_rev = c.f :: s.constrs_rev } c.info) s cs)

let arc_r v a = Float.hypot (px v a.as_ -. px v a.ac) (py v a.as_ -. py v a.ac)

let new_arc c a b on s =
  let r = { ai = s.n.a; ac = c; as_ = a; ae = b; on } in
  (r, { s with arcs_rev = (c.id, a.id, b.id, Option.map (fun e -> e.ei) on) :: s.arcs_rev; n = { s.n with a = s.n.a + 1 } })

let arc c a b s =
  let same_r v = [ Float.hypot (px v b -. px v c) (py v b -. py v c) -. Float.hypot (px v a -. px v c) (py v a -. py v c) ] in
  new_arc c a b None { s with constrs_rev = same_r :: s.constrs_rev }

let ellipse c a ry s =
  if ry <= 0. then invalid_arg "Sketch.ellipse : demi-petit axe négatif ou nul"
  else
    ( { ei = s.n.e; ec = c; ea = a; ery = ry },
      { s with ellipses_rev = (c.id, a.id, ry) :: s.ellipses_rev; n = { s.n with e = s.n.e + 1 } } )

(* Repère de l'ellipse : direction du grand axe et demi-grand axe. *)
let axes v e =
  let x = px v e.ea -. px v e.ec and y = py v e.ea -. py v e.ec in
  let rx = Float.hypot x y in
  if rx < 1e-12 then (1., 0., 1e-12) else (x /. rx, y /. rx, rx)

(* Coordonnées de p réduites aux demi-axes : l'ellipse est le cercle unité. *)
let reduced v e p =
  let ux, uy, rx = axes v e in
  let x = px v p -. px v e.ec and y = py v p -. py v e.ec in
  (((x *. ux) +. (y *. uy)) /. rx, ((y *. ux) -. (x *. uy)) /. e.ery)

let on_ellipse p e v = let x, y = reduced v e p in [ e.ery *. (Float.hypot x y -. 1.) ]

(* Normale à l'ellipse en p, perpendiculaire à la ligne. *)
let tangent_ellipse l e p v =
  let ux, uy, rx = axes v e and x, y = reduced v e p in
  let nx = x /. rx and ny = y /. e.ery in
  let tx = (dx v l *. ux) +. (dy v l *. uy) and ty = (dy v l *. ux) -. (dx v l *. uy) in
  [ ((nx *. tx) +. (ny *. ty)) /. safe (Float.hypot nx ny *. len v l) ]

let oval_arc e a b s =
  let hold s p =
    let k = (p.id, e.ec.id, e.ea.id) in
    if p.id = e.ea.id || List.mem k s.on_ovals then s
    else { s with on_ovals = k :: s.on_ovals; constrs_rev = on_ellipse p e :: s.constrs_rev }
  in
  new_arc e.ec a b (Some e) (List.fold_left hold s [ a; b ])

let arc_center a = a.ac
let arc_start a = a.as_
let arc_end a = a.ae
let arc_radius a r v = [ arc_r v a -. r ]

(* Si la ligne s'arrête à une extrémité de l'arc, la tangence s'écrit en ce point (rayon
   perpendiculaire à la ligne) : la forme « distance = rayon » y a un gradient nul. *)
let tangent_arc l a v =
  match List.find_opt (fun p -> p.id = l.a.id || p.id = l.b.id) [ a.as_; a.ae ] with
  | Some p when a.on <> None -> tangent_ellipse l (Option.get a.on) p v
  | Some p -> [ (((px v a.ac -. px v p) *. dx v l) +. ((py v a.ac -. py v p) *. dy v l)) /. safe (len v l) ]
  | None ->
      (* Demi-largeur de la courbe perpendiculairement à la ligne : le rayon d'un cercle. *)
      let half =
        match a.on with
        | None -> arc_r v a
        | Some e ->
            let ux, uy, rx = axes v e and n = safe (len v l) in
            let nx = -.dy v l /. n and ny = dx v l /. n in
            Float.hypot (rx *. ((nx *. ux) +. (ny *. uy))) (e.ery *. ((ny *. ux) -. (nx *. uy)))
      in
      ( match on_line a.ac l v with [ d ] -> [ Float.abs d -. half ] | _ -> assert false)
(* Courbes tangentes : centre et rayon de chacune ; extérieur ou intérieur, le plus proche. *)
let curves_tangent (c1, r1) (c2, r2) v =
  let d = Float.hypot (px v c2 -. px v c1) (py v c2 -. py v c1) and r1 = r1 v and r2 = r2 v in
  let e = d -. (r1 +. r2) and i = d -. Float.abs (r1 -. r2) in
  [ (if Float.abs e <= Float.abs i then e else i) ]

let tangent_circle_arc c a = curves_tangent (c.c, fun v -> get v c.r) (a.ac, fun v -> arc_r v a)
let tangent_arcs a b = curves_tangent (a.ac, fun v -> arc_r v a) (b.ac, fun v -> arc_r v b)
let tangent_circles c d = curves_tangent (c.c, fun v -> get v c.r) (d.c, fun v -> get v d.r)

let symmetric p q l v =
  let mx = (px v p +. px v q) /. 2. and my = (py v p +. py v q) /. 2. in
  [ ((dx v l *. (my -. py v l.a)) -. (dy v l *. (mx -. px v l.a))) /. safe (len v l);
    (((px v q -. px v p) *. dx v l) +. ((py v q -. py v p) *. dy v l)) /. safe (len v l) ]

let hdistance p q d v = [ px v q -. px v p -. d ]
let vdistance p q d v = [ py v q -. py v p -. d ]

(* Contraintes nommées : les résidus ci-dessus, avec ce que l'éditeur doit en savoir. *)
let named ?value kind refs f = { info = { Drawn.kind; refs; value }; f }
let on_points kind g p q = named kind [ p.id; q.id ] (g p q)
let on_points_v kind g p q d = named ~value:d kind [ p.id; q.id ] (g p q d)
let on_lines kind g l m = named kind [ l.li; m.li ] (g l m)
let on_circles kind g c d = named kind [ c.ci; d.ci ] (g c d)
let fix p x y = named "fix" [ p.id ] (fix p x y)
let coincident = on_points "coincident" coincident
let distance = on_points_v "distance" distance
let hdistance = on_points_v "hdistance" hdistance
let vdistance = on_points_v "vdistance" vdistance
let horizontal l = named "horizontal" [ l.li ] (horizontal l)
let vertical l = named "vertical" [ l.li ] (vertical l)
let length l d = named ~value:d "length" [ l.li ] (length l d)
let equal_length = on_lines "equal_length" equal_length
let parallel = on_lines "parallel" parallel
let perpendicular = on_lines "perpendicular" perpendicular
let angle l m d = named ~value:d "angle" [ l.li; m.li ] (angle l m d)
let on_line p l = named "on_line" [ p.id; l.li ] (on_line p l)
let point_line_distance p l d = named ~value:d "point_line_distance" [ p.id; l.li ] (point_line_distance p l d)
let midpoint p l = named "midpoint" [ p.id; l.li ] (midpoint p l)
let radius c r = named ~value:r "radius" [ c.ci ] (radius c r)
let equal_radius = on_circles "equal_radius" equal_radius
let concentric = on_circles "concentric" concentric
let tangent_circles = on_circles "tangent_circles" tangent_circles
let on_circle p c = named "on_circle" [ p.id; c.ci ] (on_circle p c)
let tangent l c = named "tangent" [ l.li; c.ci ] (tangent l c)
let arc_radius a r = named ~value:r "arc_radius" [ a.ai ] (arc_radius a r)
let tangent_arc l a = named "tangent_arc" [ l.li; a.ai ] (tangent_arc l a)
let tangent_circle_arc c a = named "tangent_circle_arc" [ c.ci; a.ai ] (tangent_circle_arc c a)
let tangent_arcs a b = named "tangent_arcs" [ a.ai; b.ai ] (tangent_arcs a b)
let on_ellipse p e = named "on_ellipse" [ p.id; e.ei ] (on_ellipse p e)
let tangent_ellipse l e p = named "tangent_ellipse" [ l.li; e.ei; p.id ] (tangent_ellipse l e p)
let symmetric p q l = named "symmetric" [ p.id; q.id; l.li ] (symmetric p q l)

(* Régions *)
type edge = Pt of point | Along of arc | Back of arc | Spline of point list
type region = Path of edge list | Disk of circle | Oval of ellipse | Union of region * region | Diff of region * region

let pt p = Pt p
let along a = Along a
let back a = Back a
let spline ps = if List.length ps < 2 then invalid_arg "Sketch.spline : au moins deux points" else Spline ps
let path es = Path es
let oval e = Oval e
let loop ps = Path (List.map pt ps)

(* Sommets d'un contour : un arc devient des points de son début à sa fin (sens trigonométrique).
   Chaque sommet porte les points de l'esquisse qui s'y trouvent, dans l'ordre du parcours ([] : facette). *)
let vertices v es =
  let p2 p = Geom.V2.v (px v p) (py v p) in
  let ends a b l = let n = List.length l in List.mapi (fun i q -> (q, if i = 0 then [ a.id ] else if i = Int.pred n then [ b.id ] else [])) l in
  let rec expand = function
    | Pt p -> [ (p2 p, [ p.id ]) ]
    | Back a -> List.rev (expand (Along a))
    | Spline ps as e -> ends (List.hd ps) (List.nth ps (Int.pred (List.length ps))) (facets e)
    | Along a as e -> ends a.as_ a.ae (facets e)
  and facets = function
    | Pt _ | Back _ -> []
    | Spline ps ->
        let a = Array.of_list (List.map p2 ps) in
        let n = Array.length a in
        let closed = n > 2 && List.hd ps == List.nth ps (n - 1) in
        (* Voisins : rebouclés si la courbe est fermée, sinon le point de bout répété. *)
        let at i = if closed then a.(((i mod (n - 1)) + (n - 1)) mod (n - 1)) else a.(max 0 (min (n - 1) i)) in
        let cr (p0 : Geom.V2.t) (p1 : Geom.V2.t) (p2 : Geom.V2.t) (p3 : Geom.V2.t) t =
          let t2 = t *. t in
          let t3 = t2 *. t in
          let f a b c d = 0.5 *. ((2. *. b) +. ((c -. a) *. t) +. (((2. *. a) -. (5. *. b) +. (4. *. c) -. d) *. t2) +. ((3. *. b) -. a -. (3. *. c) +. d) *. t3) in
          Geom.V2.v (f p0.x p1.x p2.x p3.x) (f p0.y p1.y p2.y p3.y)
        in
        a.(0) :: List.concat (List.init (n - 1) (fun i -> List.init 8 (fun k -> cr (at (i - 1)) (at i) (at (i + 1)) (at (i + 2)) (float_of_int (k + 1) /. 8.))))
    | Along { on = Some e; as_; ae; _ } ->
        let ux, uy, rx = axes v e in
        let angle p = let x, y = reduced v e p in Float.atan2 y x in
        let t0 = angle as_ in
        let sweep = let d = angle ae -. t0 in if d <= 1e-9 then d +. (2. *. Float.pi) else d in
        let n = max 2 (int_of_float (Float.ceil (sweep /. rad 5.))) in
        List.init (n + 1) (fun k ->
            let t = t0 +. (sweep *. float_of_int k /. float_of_int n) in
            let x = rx *. cos t and y = e.ery *. sin t in
            Geom.V2.v (px v e.ec +. (x *. ux) -. (y *. uy)) (py v e.ec +. (x *. uy) +. (y *. ux)))
    | Along a ->
        let cx = px v a.ac and cy = py v a.ac and r = arc_r v a in
        let t0 = Float.atan2 (py v a.as_ -. cy) (px v a.as_ -. cx) in
        let t1 = Float.atan2 (py v a.ae -. cy) (px v a.ae -. cx) in
        let sweep = let d = t1 -. t0 in if d <= 1e-9 then d +. (2. *. Float.pi) else d in
        let n = max 2 (int_of_float (Float.ceil (sweep /. rad 5.))) in
        List.init (n + 1) (fun k ->
            let t = t0 +. (sweep *. float_of_int k /. float_of_int n) in
            Geom.V2.v (cx +. (r *. cos t)) (cy +. (r *. sin t)))
  in
  let close (a : Geom.V2.t) (b : Geom.V2.t) = Float.abs (a.x -. b.x) < 1e-9 && Float.abs (a.y -. b.y) < 1e-9 in
  let rec dedup = function
    | (a, i) :: (b, j) :: r when close a b -> dedup ((b, i @ j) :: r)
    | a :: r -> a :: dedup r
    | [] -> []
  in
  match dedup (List.concat_map expand es) with
  | (first, i) :: (_ :: _ as r) as l -> (
      match List.rev r with (last, j) :: m when close first last -> (first, j @ i) :: List.rev m | _ -> l)
  | l -> l

(* Nom du côté entre deux sommets : ses deux points, dans l'ordre des numéros ; "" pour une facette. *)
let side_name (_, i) (_, j) =
  match (List.rev i, j) with a :: _, b :: _ when a <> b -> Printf.sprintf "p%d-p%d" (min a b) (max a b) | _ -> ""
let disk c = Disk c
let ( + ) a b = Union (a, b)
let ( - ) a b = Diff (a, b)

let rec profile v = function
  | Path es ->
      let vs = vertices v es in
      let pts = List.map fst vs in
      let area =
        match pts with
        | [] -> 0.
        | p0 :: _ ->
            let rec go acc = function
              | a :: (b :: _ as rest) -> go (acc +. Geom.V2.cross a b) rest
              | [ a ] -> acc +. Geom.V2.cross a p0
              | [] -> acc
            in
            go 0. pts
      in
      let vs = if area < 0. then List.rev_map (fun (p, i) -> (p, List.rev i)) vs else vs in
      let next = match vs with [] -> [] | a :: r -> r @ [ a ] in
      Profile.named_polygon ~sides:(List.map2 side_name vs next) (List.map fst vs)
  | Disk c -> Profile.translate (Geom.V2.v (px v c.c) (py v c.c)) (Profile.circle ~r:(get v c.r))
  | Oval e ->
      let cx = px v e.ec and cy = py v e.ec in
      let ux = px v e.ea -. cx and uy = py v e.ea -. cy in
      let rx = Float.hypot ux uy in
      let ux, uy = if rx < 1e-12 then (1., 0.) else (ux /. rx, uy /. rx) in
      Profile.polygon
        (List.init 64 (fun k ->
             let t = 2. *. Float.pi *. float_of_int k /. 64. in
             let a = rx *. cos t and b = e.ery *. sin t in
             Geom.V2.v (cx +. (a *. ux) -. (b *. uy)) (cy +. (a *. uy) +. (b *. ux))))
  | Union (a, b) -> Profile.union (profile v a) (profile v b)
  | Diff (a, b) -> Profile.difference (profile v a) (profile v b)

type solved = {
  profile : Profile.t;
  dof : int;
  redundant : int;
  points : Geom.V2.t array;
  radii : float array;
}

let pos s p = s.points.(p.id)

let start =
  { vars_rev = []; nvars = 0; points_rev = []; lines_rev = []; circles_rev = []; arcs_rev = []; ellipses_rev = [];
    constrs_rev = []; infos_rev = []; n = Drawn.zero; marks_rev = []; inside = false; on_ovals = [] }

let drawn_of (region, st) solved : Drawn.t =
  let arr l = Array.of_list (List.rev l) in
  let v0 = arr st.vars_rev in
  let infos = arr st.infos_rev in
  let fixed p = match p.x with Const _ -> true | Var _ -> false in
  let edge : edge -> Drawn.item = function
    | Pt p -> P p.id | Along a -> A a.ai | Back a -> Rev a.ai | Spline ps -> S (List.map (fun p -> p.id) ps)
  in
  let rec reg : region -> Drawn.region = function
    | Path es -> Path (List.map edge es)
    | Disk c -> Disk c.ci
    | Oval e -> Oval e.ei
    | Union (a, b) -> Union (reg a, reg b)
    | Diff (a, b) -> Diff (reg a, reg b)
  in
  { points = Array.map (fun p -> (px v0 p, py v0 p, fixed p)) (arr st.points_rev);
    lines = Array.map (fun l -> (l.a.id, l.b.id)) (arr st.lines_rev);
    circles = Array.map (fun c -> (c.c.id, get v0 c.r)) (arr st.circles_rev);
    arcs = arr st.arcs_rev; ellipses = arr st.ellipses_rev; constraints = infos; region = reg region;
    marks = List.rev st.marks_rev; solved }

let solve_state (region, st) =
  let x0 = Array.of_list (List.rev st.vars_rev) in
  let cs = List.rev st.constrs_rev in
  let f v = Array.of_list (List.concat_map (fun c -> c v) cs) in
  let neq = Array.length (f x0) in
  let ok (_, (rep : Nlsolve.report)) = rep.converged || rep.residual <= 1e-6 in
  let run = Nlsolve.solve ~n:st.nvars ~m:neq f in
  let first = run x0 in
  let x, rep =
    if ok first then first
    else
      (* Points de départ confondus ou figure symétrique : le gradient d'une distance y est nul et
         le solveur ne part pas. Seconde tentative, points écartés de quelques centièmes. *)
      let second = run (Array.mapi (fun i v -> v +. (0.01 *. (1. +. Float.rem (float i *. 0.618) 1.)) +. (0.001 *. float i)) x0) in
      if ok second then second else first
  in
  if not (ok (x, rep)) then
    Error
      (Printf.sprintf "esquisse : contraintes incompatibles (résidu %.3g après %d itérations)" rep.residual
         rep.iterations)
  else
    let points = Array.of_list (List.rev_map (fun p -> Geom.V2.v (px x p) (py x p)) st.points_rev) in
    let radii = Array.of_list (List.rev_map (fun c -> get x c.r) st.circles_rev) in
    Ok { profile = profile x region; dof = Int.sub st.nvars rep.rank; redundant = Int.sub neq rep.rank; points; radii }

let solve m = solve_state (m start)

let drawn_with r s = drawn_of r (match s with Ok s -> Some (s.points, s.radii) | Error _ -> None)
let drawn m = let r = m start in drawn_with r (solve_state r)

let to_doc ?loc ?(name = "") m =
  let r = m start in
  let s = solve_state r in
  Doc.bind (Doc.sketch ?loc ~name (drawn_with r s)) (fun () -> match s with Ok s -> Doc.return s.profile | Error e -> Doc.fail ?loc e)

let points m = match solve m with Ok s -> s.points | Error e -> invalid_arg ("Sketch.points : " ^ e)
