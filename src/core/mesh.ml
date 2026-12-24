type t = { vertices : float array; triangles : int array }

let empty = { vertices = [||]; triangles = [||] }
let n_vertices m = Array.length m.vertices / 3
let n_triangles m = Array.length m.triangles / 3
let vertex m i = Geom.V3.v m.vertices.(3 * i) m.vertices.((3 * i) + 1) m.vertices.((3 * i) + 2)
let triangle m t = (m.triangles.(3 * t), m.triangles.((3 * t) + 1), m.triangles.((3 * t) + 2))

let volume m =
  let acc = ref 0. in
  for t = 0 to n_triangles m - 1 do
    let i, j, k = triangle m t in
    acc := !acc +. Geom.V3.(dot (vertex m i) (cross (vertex m j) (vertex m k)))
  done;
  !acc /. 6.

let bbox m = Geom.Bbox.of_points (List.init (n_vertices m) (vertex m))

let directed_edges m =
  let h = Hashtbl.create (3 * n_triangles m) in
  for t = 0 to n_triangles m - 1 do
    let i, j, k = triangle m t in
    List.iter
      (fun e -> Hashtbl.replace h e (1 + Option.value ~default:0 (Hashtbl.find_opt h e)))
      [ (i, j); (j, k); (k, i) ]
  done;
  h

let is_closed m =
  let h = directed_edges m in
  Hashtbl.fold (fun (i, j) n ok -> ok && n = 1 && Hashtbl.find_opt h (j, i) = Some 1) h true

let euler_characteristic m =
  let h = directed_edges m in
  let undirected = Hashtbl.create (Hashtbl.length h) in
  Hashtbl.iter (fun (i, j) _ -> Hashtbl.replace undirected (min i j, max i j) ()) h;
  n_vertices m - Hashtbl.length undirected + n_triangles m

(* Point le plus proche sur un triangle (Ericson, Real-Time Collision Detection 5.1.5). *)
let closest_on_triangle p a b c =
  let open Geom.V3 in
  let ab = sub b a and ac = sub c a and ap = sub p a in
  let d1 = dot ab ap and d2 = dot ac ap in
  if d1 <= 0. && d2 <= 0. then a
  else
    let bp = sub p b in
    let d3 = dot ab bp and d4 = dot ac bp in
    if d3 >= 0. && d4 <= d3 then b
    else
      let vc = (d1 *. d4) -. (d3 *. d2) in
      if vc <= 0. && d1 >= 0. && d3 <= 0. then add a (scale (d1 /. (d1 -. d3)) ab)
      else
        let cp = sub p c in
        let d5 = dot ab cp and d6 = dot ac cp in
        if d6 >= 0. && d5 <= d6 then c
        else
          let vb = (d5 *. d2) -. (d1 *. d6) in
          if vb <= 0. && d2 >= 0. && d6 <= 0. then add a (scale (d2 /. (d2 -. d6)) ac)
          else
            let va = (d3 *. d6) -. (d5 *. d4) in
            if va <= 0. && d4 -. d3 >= 0. && d5 -. d6 >= 0. then
              add b (scale ((d4 -. d3) /. (d4 -. d3 +. (d5 -. d6))) (sub c b))
            else
              let denom = 1. /. (va +. vb +. vc) in
              add a (add (scale (vb *. denom) ab) (scale (vc *. denom) ac))

let distance m p =
  let best = ref infinity in
  for t = 0 to n_triangles m - 1 do
    let i, j, k = triangle m t in
    let q = closest_on_triangle p (vertex m i) (vertex m j) (vertex m k) in
    let d = Geom.V3.dist p q in
    (* Triangle dégénéré (union de faces presque confondues) : [nan], ses voisins ont ses bords. *)
    if d < !best then best := d
  done;
  !best

(* Sous-maillage des triangles [ts], sommets renumérotés dans l'ordre d'origine. *)
let sub m ts =
  let fresh = Array.make (n_vertices m) (-1) in
  List.iter (fun t -> for c = 0 to 2 do fresh.(m.triangles.((3 * t) + c)) <- 0 done) ts;
  let n = ref 0 in
  Array.iteri (fun v k -> if k = 0 then (fresh.(v) <- !n; incr n)) fresh;
  let vertices = Array.make (3 * !n) 0. in
  Array.iteri (fun v k -> if k >= 0 then Array.blit m.vertices (3 * v) vertices (3 * k) 3) fresh;
  (* Pas de List.map : sur des milliers de triangles, elle déborde de la pile (js_of_ocaml, 4.14). *)
  let triangles = Array.make (3 * List.length ts) 0 in
  List.iteri (fun i t -> for c = 0 to 2 do triangles.((3 * i) + c) <- fresh.(m.triangles.((3 * t) + c)) done) ts;
  { vertices; triangles }

(* Le point est-il dans le maillage fermé ? Angle solide total (Van Oosterom et Strackee). *)
let inside m p =
  let open Geom.V3 in
  let w = ref 0. in
  for t = 0 to n_triangles m - 1 do
    let i, j, k = triangle m t in
    let a = sub (vertex m i) p and b = sub (vertex m j) p and c = sub (vertex m k) p in
    let la = sqrt (dot a a) and lb = sqrt (dot b b) and lc = sqrt (dot c c) in
    w := !w +. atan2 (dot a (cross b c)) ((la *. lb *. lc) +. (dot a b *. lc) +. (dot b c *. la) +. (dot c a *. lb))
  done;
  !w > Float.pi (* 2π dedans, 0 dehors *)

let split m =
  (* Composantes connexes par les sommets (union-find), triangles dans l'ordre. *)
  let parent = Array.init (n_vertices m) Fun.id in
  let rec find i =
    if parent.(i) = i then i
    else begin
      parent.(i) <- parent.(parent.(i));
      find parent.(i)
    end
  in
  let join a b =
    let a = find a and b = find b in
    if a <> b then parent.(max a b) <- min a b
  in
  for t = 0 to n_triangles m - 1 do
    let i, j, k = triangle m t in
    join i j; join j k
  done;
  let groups = Hashtbl.create 8 in
  for t = n_triangles m - 1 downto 0 do
    let r = find m.triangles.(3 * t) in
    Hashtbl.replace groups r (t :: Option.value ~default:[] (Hashtbl.find_opt groups r))
  done;
  let parts =
    Hashtbl.fold (fun r ts l -> (r, ts) :: l) groups []
    |> List.sort (fun (a, _) (b, _) -> compare a b)
    |> List.map (fun (_, ts) -> let s = sub m ts in (ts, s, volume s))
    |> List.stable_sort (fun (_, _, a) (_, _, b) -> compare b a)
  in
  match List.partition (fun (_, _, v) -> v > 0.) parts with
  | [], [] -> []
  | [], _ -> [ m ] (* tout est retourné : rien à séparer sûrement *)
  | solids, [] -> List.map (fun (_, s, _) -> s) solids
  | solids, holes ->
      (* Chaque cavité va au plus petit corps qui l'entoure. *)
      let hosts = Array.of_list (List.map (fun (ts, s, _) -> (s, ref ts)) solids) in
      List.iter
        (fun (ts, s, _) ->
          let host = ref 0 in
          Array.iteri (fun i (h, _) -> if inside h (vertex s 0) then host := i) hosts;
          let own = snd hosts.(!host) in
          own := !own @ ts)
        holes;
      Array.to_list (Array.map (fun (_, ts) -> sub m !ts) hosts)
