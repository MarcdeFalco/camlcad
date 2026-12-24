(* Une esquisse ouverte dans l'éditeur, et les gestes de la souris : mêmes données que
   web/site/sketch.js, avec pour chaque élément son rang d'origine. *)
module D = Cad.Drawn
module Desc = Cad.Sketch_desc
module S = Sketch_source

type t = {
  d : Desc.t;
  p : int option list; l : int option list; c : int option list; a : int option list; e : int option list; k : int option list;
  ghosts : int list;
  guides : int list;
}

let ranks a = List.init (Array.length a) Option.some
let add a x = Array.append a [| x |]

let rec shapes = function
  | D.Union (a, b) | Diff (a, b) -> shapes a @ shapes b
  | s -> [ s ]

(* Côtés d'un contour de points que rien ne trace : lignes sans nom dans le code. *)
let sides loops lines =
  let has (a, b) = Array.exists (fun (x, y) -> (x, y) = (a, b) || (x, y) = (b, a)) lines in
  List.concat_map
    (fun l ->
      let a = Array.of_list l in
      let n = Array.length a in
      List.init n (fun i -> match (a.(i), a.((i + 1) mod n)) with D.P x, D.P y when not (has (x, y)) -> [ (x, y) ] | _ -> []) |> List.concat)
    loops

let opened (src : S.t) : t =
  let w = src.drawn in
  let loops = List.filter_map (function D.Path l when l <> [] -> Some l | _ -> None) (shapes w.region) in
  let disks = List.filter_map (function D.Disk i -> Some i | _ -> None) (shapes w.region) in
  let ghosts = sides loops w.lines in
  let at i = match w.solved with Some (p, _) -> (p.(i).Geom.V2.x, p.(i).Geom.V2.y) | None -> let x, y, _ = w.points.(i) in (x, y) in
  let nl = Array.length w.lines in
  let shown = List.filter (fun (_, (c : D.constr)) -> c.kind <> "fix") (Array.to_list (Array.mapi (fun i c -> (i, c)) w.constraints)) in
  { d =
      { points = Array.mapi (fun i (_, _, f) -> let x, y = at i in (x, y, f)) w.points;
        lines = Array.append w.lines (Array.of_list ghosts);
        circles = Array.mapi (fun i (c, r) -> (c, match w.solved with Some (_, rs) -> rs.(i) | None -> r)) w.circles;
        arcs = w.arcs; ellipses = w.ellipses;
        constraints =
          List.map
            (fun (k, (c : D.constr)) ->
              let expr =
                match S.argument src k with
                | Some r when float_of_string_opt (S.text src r) = None -> Some (S.text src r)
                | _ -> None
              in
              { Desc.kind = c.kind; refs = c.refs; value = c.value; expr })
            shown;
        loops };
    p = ranks w.points; l = ranks w.lines @ List.map (fun _ -> None) ghosts; c = ranks w.circles; a = ranks w.arcs; e = ranks w.ellipses;
    k = List.map (fun (k, _) -> Some k) shown;
    ghosts = List.mapi (fun i _ -> nl + i) ghosts;
    guides = List.filter (fun i -> not (List.mem i disks)) (List.init (Array.length w.circles) Fun.id) }

let change t : Sketch_patch.change =
  let a = Array.of_list in
  { desc = t.d; kept = a t.k; ghosts = t.ghosts; guides = t.guides;
    origin = (function S.Point -> a t.p | Line -> a t.l | Circle -> a t.c | Arc -> a t.a | Ellipse -> a t.e) }

(* ---------- Gestes ---------- *)
let point ?(fixed = false) x y t = { t with d = { t.d with points = add t.d.points (x, y, fixed) }; p = t.p @ [ None ] }
let line a b t = { t with d = { t.d with lines = add t.d.lines (a, b) }; l = t.l @ [ None ] }
let hold ?value ?expr kind refs t =
  { t with d = { t.d with constraints = t.d.constraints @ [ { Desc.kind; refs; value; expr } ] }; k = t.k @ [ None ] }
let loop l t = { t with d = { t.d with loops = t.d.loops @ [ l ] } }

let disk x y r t =
  let n = Array.length t.d.points and c = Array.length t.d.circles in
  let t = point x y t in
  hold ~value:r "radius" [ c ] { t with d = { t.d with circles = add t.d.circles (n, r) }; c = t.c @ [ None ] }

let rectangle (x0, y0) (x1, y1) t =
  let n = Array.length t.d.points and l = Array.length t.d.lines in
  t |> point x0 y0 |> point x1 y0 |> point x1 y1 |> point x0 y1 |> line n (n + 1) |> line (n + 1) (n + 2) |> line (n + 2) (n + 3)
  |> line (n + 3) n |> hold "horizontal" [ l ] |> hold "vertical" [ l + 1 ] |> hold "horizontal" [ l + 2 ] |> hold "vertical" [ l + 3 ]
  |> loop [ P n; P (n + 1); P (n + 2); P (n + 3) ]

(* Rang d'une contrainte : la [n]-ième de cette sorte. *)
let nth kind n t =
  let l = List.filter (fun (_, (c : Desc.constr)) -> c.kind = kind) (List.mapi (fun i c -> (i, c)) t.d.constraints) in
  fst (List.nth l n)

let on_constr i f t = { t with d = { t.d with constraints = List.mapi (fun j c -> if j = i then f c else c) t.d.constraints } }
let cote ?expr kind n v t = on_constr (nth kind n t) (fun c -> { c with value = Some v; expr }) t
let without i l = List.filteri (fun j _ -> j <> i) l
let release kind n t = let i = nth kind n t in { t with d = { t.d with constraints = without i t.d.constraints }; k = without i t.k }

(* Efface des points, lignes et cercles, et ce qui s'appuie dessus ; renumérote. *)
let erase ?(points = []) ?(lines = []) ?(circles = []) t =
  let d = t.d in
  let gone_l i = List.mem i lines || (let a, b = d.lines.(i) in List.mem a points || List.mem b points) in
  let gone_c i = List.mem i circles || List.mem (fst d.circles.(i)) points in
  let side a b = Array.exists Fun.id (Array.mapi (fun i (x, y) -> gone_l i && ((x, y) = (a, b) || (x, y) = (b, a))) d.lines) in
  let keep_loop l =
    let a = Array.of_list l in
    let n = Array.length a in
    not (List.exists (fun i -> match (a.(i), a.((i + 1) mod n)) with D.P x, D.P y -> List.mem x points || side x y | _ -> false) (List.init n Fun.id))
  in
  let used i =
    Array.exists Fun.id (Array.mapi (fun k (a, b) -> (not (gone_l k)) && (a = i || b = i)) d.lines)
    || Array.exists Fun.id (Array.mapi (fun k (c, _) -> (not (gone_c k)) && c = i) d.circles)
    || Array.exists (fun (c, a, b, _) -> List.mem i [ c; a; b ]) d.arcs
  in
  let touched = List.concat_map (fun i -> let a, b = d.lines.(i) in [ a; b ]) lines @ List.map (fun i -> fst d.circles.(i)) circles in
  let gone_p i = List.mem i points || (List.mem i touched && not (used i)) in
  let remap gone n = let k = ref (-1) in Array.init n (fun i -> if gone i then None else (incr k; Some !k)) in
  let mp = remap gone_p (Array.length d.points) and ml = remap gone_l (Array.length d.lines) and mc = remap gone_c (Array.length d.circles) in
  let pick m l = List.filteri (fun i _ -> m.(i) <> None) l in
  let picka m a = Array.of_list (pick m (Array.to_list a)) in
  let g m i = Option.get m.(i) in
  let ok = function Desc.Sp -> fun i -> mp.(i) <> None | Sl -> fun i -> ml.(i) <> None | Sc -> fun i -> mc.(i) <> None | _ -> fun _ -> true in
  let ren = function Desc.Sp -> g mp | Sl -> g ml | Sc -> g mc | _ -> Fun.id in
  let sorts (c : Desc.constr) = fst (Option.get (Desc.signature c.kind)) in
  let live = List.map (fun (c : Desc.constr) -> List.for_all2 ok (sorts c) c.refs) d.constraints in
  let filt l = List.filteri (fun i _ -> List.nth live i) l in
  let item = function D.P i -> D.P (g mp i) | S l -> S (List.map (g mp) l) | x -> x in
  { d =
      { points = picka mp d.points; lines = Array.map (fun (a, b) -> (g mp a, g mp b)) (picka ml d.lines);
        circles = Array.map (fun (c, r) -> (g mp c, r)) (picka mc d.circles);
        arcs = Array.map (fun (c, a, b, e) -> (g mp c, g mp a, g mp b, e)) d.arcs; ellipses = Array.map (fun (c, a, r) -> (g mp c, g mp a, r)) d.ellipses;
        constraints = List.map (fun (c : Desc.constr) -> { c with refs = List.map2 ren (sorts c) c.refs }) (filt d.constraints);
        loops = List.map (List.map item) (List.filter keep_loop d.loops) };
    p = pick mp t.p; l = pick ml t.l; c = pick mc t.c; a = t.a; e = t.e; k = filt t.k;
    ghosts = List.filter_map (fun i -> ml.(i)) t.ghosts; guides = List.filter_map (fun i -> mc.(i)) t.guides }

(* Coin [p] coupé entre les lignes [i] (avant) et [j] (après), comme l'outil Chanfrein. *)
let cut p i j (x1, y1) (x2, y2) t =
  let n = Array.length t.d.points in
  let t = t |> point x1 y1 |> point x2 y2 |> line n (n + 1) in
  let move k q t =
    { t with d = { t.d with lines = Array.mapi (fun m (a, b) -> if m = k then ((if a = p then q else a), if b = p then q else b) else (a, b)) t.d.lines } }
  in
  let t = t |> move i n |> move j (n + 1) in
  let t = { t with d = { t.d with loops = List.map (List.concat_map (function D.P q when q = p -> [ D.P n; P (n + 1) ] | x -> [ x ])) t.d.loops } } in
  erase ~points:[ p ] t
