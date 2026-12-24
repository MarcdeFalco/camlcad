(* Générateurs, formules exactes et lanceur des propriétés du noyau. *)
module G = QCheck2.Gen
module K = Kernel_manifold_native
module E = Cad.Eval.Make (K)
open Cad
open Geom

(* Graine fixe : une exécution qui échoue se rejoue à l'identique (pour une même version d'OCaml).
   PROPS_SEED et PROPS_FACTOR (multiplie le nombre de cas) servent à chercher plus loin à la main. *)
let env name default = match Sys.getenv_opt name with Some s -> int_of_string s | None -> default
let seed = env "PROPS_SEED" 20261224
let factor = env "PROPS_FACTOR" 1

let passed = ref 0 and failures = ref 0

let prop ?(count = 60) name ~print gen f =
  let t = QCheck2.Test.make ~count:(count * factor) ~name ~print gen (fun x -> f x; true) in
  let bad fmt = incr failures; Printf.printf ("ÉCHEC, %s : " ^^ fmt ^^ "\n%!") name in
  match QCheck2.Test.check_exn ~rand:(Random.State.make [| seed |]) t with
  | () -> incr passed
  | exception QCheck2.Test.Test_fail (_, l) -> bad "%s" (String.concat "\n" l)
  | exception QCheck2.Test.Test_error (_, x, e, _) -> bad "exception %s\n%s" (Printexc.to_string e) x

(* À appeler en dernier : le code de sortie dit à dune si tout a tenu. *)
let finish () = if !failures > 0 then (Printf.printf "%d propriétés tenues, %d en échec\n" !passed !failures; exit 1)

let fail fmt = Printf.ksprintf (fun s -> QCheck2.Test.fail_report s) fmt
let near ?(rel = 1e-6) ?(abs = 1e-6) what got want =
  if not (Float.abs (got -. want) <= abs +. (rel *. Float.abs want)) then fail "%s : %.9g au lieu de %.9g" what got want
let between what lo x hi = if not (lo <= x && x <= hi) then fail "%s : %.9g hors de [%.9g ; %.9g]" what x lo hi
let holds what b = if not b then fail "%s" what

let solid s = E.solid (E.create ()) s
let vol s = K.volume (solid s)

(* Aire du maillage : compte aussi une feuille sans épaisseur, que le volume ignore. *)
let surface s =
  let m = K.to_mesh (solid s) in
  let tri i = let a, b, c = Mesh.triangle m i in
    let a = Mesh.vertex m a in V3.norm (V3.cross (V3.sub (Mesh.vertex m b) a) (V3.sub (Mesh.vertex m c) a)) /. 2. in
  List.fold_left ( +. ) 0. (List.init (Mesh.n_triangles m) tri)

(* Solide sain : maillage fermé, orienté, de même volume que le noyau, non vide. Rend le volume. *)
let sound ?(rel = 1e-5) ?(abs = 1e-3) what s =
  let k = solid s in
  let m = K.to_mesh k in
  if K.is_empty k then fail "%s : solide vide" what;
  if not (Mesh.is_closed m) then fail "%s : maillage ouvert" what;
  let v = K.volume k in
  if v <= 0. then fail "%s : volume %g" what v;
  near ~rel ~abs (what ^ ", volume du maillage") (Mesh.volume m) v;
  v

let bbox_near ?(eps = 1e-5) what (b : Bbox.t) (w : Bbox.t) =
  if not (Bbox.equal ~eps b w) then
    fail "%s : boîte %s au lieu de %s" what (Format.asprintf "%a" Bbox.pp b) (Format.asprintf "%a" Bbox.pp w)

(* ---------- Générateurs ---------- *)

let ( let* ) = G.( >>= )
let ( let+ ) x f = G.map f x
let ( and+ ) = G.pair
let mm lo hi = G.float_range lo hi
let v3 b = G.map3 V3.v (mm (-.b) b) (mm (-.b) b) (mm (-.b) b)
let dir = let+ v = v3 1. in if V3.norm v < 1e-2 then V3.ez else V3.normalize v
let frame b = let+ o = v3 b and+ axis = dir and+ deg = mm (-180.) 180. in Frame.(translate o (rotate ~axis ~deg world))

(* Polygone étoilé autour de l'origine, direct, en général non convexe ; rayons de [lo] à [hi]. *)
let star ?(min_n = 3) ?(max_n = 12) lo hi =
  let* n = G.int_range min_n max_n in
  let+ l = G.list_size (G.return n) (G.pair (mm lo hi) (mm 0. 0.8)) in
  List.mapi (fun i (r, d) -> let t = 2. *. Float.pi *. (float i +. d) /. float n in V2.v (r *. cos t) (r *. sin t)) l

(* Polygone convexe : points d'un cercle affinement déformé, écarts angulaires bornés. *)
let convex ?(max_n = 9) lo hi =
  let* n = G.int_range 3 max_n in
  let+ l = G.list_size (G.return n) (mm 0. 0.5) and+ a = mm lo hi and+ b = mm lo hi in
  List.mapi (fun i d -> let t = 2. *. Float.pi *. (float i +. d) /. float n in V2.v (a *. cos t) (b *. sin t)) l

let pts ps = "[" ^ String.concat "; " (List.map (fun (p : V2.t) -> Printf.sprintf "v %h %h (* %.4g %.4g *)" p.x p.y p.x p.y) ps) ^ "]"
let p3 (p : V3.t) = Printf.sprintf "(%h %h %h = %.4g %.4g %.4g)" p.x p.y p.z p.x p.y p.z

(* ---------- Mesures exactes ---------- *)

let area ps = Loft.area (Array.of_list ps)
let edges ps = let a = Array.of_list ps in let n = Array.length a in List.init n (fun i -> (a.(i), a.((i + 1) mod n)))
let perimeter ps = List.fold_left (fun s (a, b) -> s +. V2.dist a b) 0. (edges ps)

(* Moment ∫∫ x dA. *)
let moment_x ps = List.fold_left (fun s ((a : V2.t), (b : V2.t)) -> s +. (V2.cross a b *. (a.x +. b.x) /. 6.)) 0. (edges ps)

(* Aire du contour décalé de [d] en onglet : A + P d + K d², K = somme des tan(angle extérieur / 2). *)
let miter ps =
  let a = Array.of_list ps in
  let n = Array.length a in
  let k = ref 0. in
  Array.iteri (fun i p ->
      let u = V2.sub p a.((i + n - 1) mod n) and w = V2.sub a.((i + 1) mod n) p in
      k := !k +. Float.tan (Float.atan2 (V2.cross u w) (V2.dot u w) /. 2.)) a;
  !k
let offset_area ps d = area ps +. (perimeter ps *. d) +. (miter ps *. d *. d)

(* Plus grand retrait qui ne fait disparaître aucun côté. *)
let max_inset ps =
  let a = Array.of_list ps in
  let n = Array.length a in
  let t i = let u = V2.sub a.(i) a.((i + n - 1) mod n) and w = V2.sub a.((i + 1) mod n) a.(i) in Float.tan (Float.atan2 (V2.cross u w) (V2.dot u w) /. 2.) in
  List.fold_left Float.min infinity
    (List.init n (fun i -> let s = t i +. t ((i + 1) mod n) in if s <= 1e-9 then infinity else V2.dist a.(i) a.((i + 1) mod n) /. s))

let ngon r = float (Eval.segments Eval.default_quality ~r ~deg:360.)
let ngon_area r = let n = ngon r in n /. 2. *. r *. r *. sin (2. *. Float.pi /. n)
let box_of ps z0 z1 =
  let b = Bbox.of_points (List.map (V3.of_v2 ~z:z0) ps) in { b with max = { b.max with z = z1 } }
