(* Solveur d'esquisse sur valeurs aléatoires (graine fixe de QCheck) : cotes qui varient,
   contraintes redondantes ou contradictoires, figures quelconques, déplacements. *)
open Cad
open Geom
open Sketch.Syntax
module G = QCheck2.Gen

let fail fmt = Printf.ksprintf QCheck2.Test.fail_report fmt
let near ?(eps = 1e-5) what got want = if not (Float.abs (got -. want) <= eps) then fail "%s : %.9g au lieu de %.9g" what got want
let solved what m = match Sketch.solve m with Ok s -> s | Error e -> fail "%s : %s" what e

let prop ?count name ~print gen f =
  let t = QCheck2.Test.make ?count ~name ~print gen (fun x -> f x; true) in
  match QCheck2.Test.check_exn ~rand:(Random.State.make [| 20261224 |]) t with
  | () -> ()
  | exception QCheck2.Test.Test_fail (_, l) -> Printf.printf "ÉCHEC %s\n%s\n" name (String.concat "\n" l)
  | exception QCheck2.Test.Test_error (_, x, e, _) -> Printf.printf "ÉCHEC %s : %s\n%s\n" name (Printexc.to_string e) x

let mm lo hi = G.float_range lo hi
let log_mm = G.map (fun x -> 10. ** x) (mm (-1.) 3.) (* de 0,1 mm à 1 m *)
let fl l = String.concat " " (List.map (Printf.sprintf "%h") l)

(* Rectangle tracé de [w0] sur [h0], coté [w] sur [h]. *)
let rect ?(extra = fun _ -> []) (w0, h0) (w, h) =
  let* a = Sketch.point ~fixed:true 0. 0. in
  let* b = Sketch.point w0 0. and* c = Sketch.point w0 h0 and* d = Sketch.point 0. h0 in
  let* ab = Sketch.line a b and* bc = Sketch.line b c and* cd = Sketch.line c d and* da = Sketch.line d a in
  let+ () = Sketch.constrain (Sketch.[ horizontal ab; vertical bc; horizontal cd; vertical da; length ab w; length bc h ] @ extra (ab, bc, cd, da)) in
  Sketch.loop [ a; b; c; d ]

let%expect_test "une cote qui change garde le rectangle du même côté" =
  prop "rectangle" ~print:(fun ((a, b), (c, d)) -> fl [ a; b; c; d ]) G.(pair (pair log_mm log_mm) (pair log_mm log_mm)) (fun (i, (w, h)) ->
      let s = solved "rectangle" (rect i (w, h)) in
      near "x" s.points.(2).x w; near "y" s.points.(2).y h;
      near "x de d" s.points.(3).x 0.;
      if s.dof <> 0 || s.redundant <> 0 then fail "dof %d, redondantes %d" s.dof s.redundant);
  [%expect {| |}]

let%expect_test "contraintes redondantes : comptées ; contradictoires : refusées" =
  let gen = G.(pair (pair (mm 1. 200.) (mm 1. 200.)) (pair (int_range 0 63) (mm 0.01 50.))) in
  prop "redondantes" ~print:(fun ((w, h), (k, e)) -> Printf.sprintf "%h %h masque=%d écart=%h" w h k e) gen (fun ((w, h), (mask, e)) ->
      let all (ab, bc, cd, da) =
        Sketch.[ length cd w; length da h; equal_length ab cd; perpendicular ab bc; parallel ab cd; vdistance (start_ bc) (end_ bc) h ] in
      let some l = List.filteri (fun i _ -> mask land (1 lsl i) <> 0) (all l) in
      let n = List.length (List.filter (fun i -> mask land (1 lsl i) <> 0) [ 0; 1; 2; 3; 4; 5 ]) in
      let s = solved "redondantes" (rect ~extra:some (w *. 1.1, h *. 0.9) (w, h)) in
      near "x" s.points.(2).x w; near "y" s.points.(2).y h;
      if s.dof <> 0 || s.redundant <> n then fail "dof %d, redondantes %d au lieu de %d" s.dof s.redundant n;
      match Sketch.solve (rect ~extra:(fun ((_, _, cd, _) as l) -> Sketch.length cd (w +. e) :: some l) (w, h) (w, h)) with
      | Error _ -> ()
      | Ok _ -> fail "contradiction de %g mm acceptée" e);
  [%expect {| |}]

(* Figure quelconque : contraintes mesurées sur la figure exacte, points de départ dérangés. *)
type c = Dist of int * int | Hd of int * int | Vd of int * int | Ang of int * int * int | On of int * int * int | Sym of int * int

let figure = G.(let* n = int_range 3 8 in
  let i = int_range 0 (n - 1) in
  let c = oneof [ map2 (fun a b -> Dist (a, b)) i i; map2 (fun a b -> Hd (a, b)) i i; map2 (fun a b -> Vd (a, b)) i i;
                  map3 (fun a b c -> Ang (a, b, c)) i i i; map3 (fun a b c -> On (a, b, c)) i i i; map2 (fun a b -> Sym (a, b)) i i ] in
  triple (list_size (return n) (pair (mm (-100.) 100.) (mm (-100.) 100.))) (list_size (return n) (pair (mm (-2.) 2.) (mm (-2.) 2.))) (list_size (int_range 1 (2 * n)) c))

let pfig (ps, ds, cs) =
  let l = List.map (fun (x, y) -> Printf.sprintf "(%h, %h)" x y) in
  String.concat "; " (l ps) ^ "\n" ^ String.concat "; " (l ds) ^ "\n"
  ^ String.concat " " (List.map (function
      | Dist (a, b) -> Printf.sprintf "Dist(%d,%d)" a b | Hd (a, b) -> Printf.sprintf "Hd(%d,%d)" a b | Vd (a, b) -> Printf.sprintf "Vd(%d,%d)" a b
      | Ang (a, b, c) -> Printf.sprintf "Ang(%d,%d,%d)" a b c | On (a, b, c) -> Printf.sprintf "On(%d,%d,%d)" a b c | Sym (a, b) -> Printf.sprintf "Sym(%d,%d)" a b) cs)

let far ps a b = V2.dist ps.(a) ps.(b) > 5.
let measure ps = function
  | Dist (a, b) | Sym (a, b) -> V2.dist ps.(a) ps.(b)
  | Hd (a, b) -> ps.(b).V2.x -. ps.(a).V2.x
  | Vd (a, b) -> ps.(b).V2.y -. ps.(a).V2.y
  | Ang (a, b, c) -> let u = V2.sub ps.(b) ps.(a) and w = V2.sub ps.(c) ps.(a) in Float.atan2 (V2.cross u w) (V2.dot u w) *. 180. /. Float.pi
  | On (p, a, b) -> let u = V2.normalize (V2.sub ps.(b) ps.(a)) in Float.abs (V2.cross u (V2.sub ps.(p) ps.(a)))
let useful ps = function
  | Dist (a, b) | Hd (a, b) | Vd (a, b) | Sym (a, b) -> far ps a b
  | Ang (a, b, c) -> far ps a b && far ps a c && far ps b c
  | On (p, a, b) -> far ps a b && far ps p a && far ps p b && measure ps (On (p, a, b)) > 5.

let model ?(ground = true) truth start cs =
  let* pts = List.fold_left (fun acc (p : V2.t) -> let* l = acc in let+ q = Sketch.point ~fixed:(ground && l = []) p.x p.y in q :: l) (Sketch.return []) start in
  let p = Array.of_list (List.rev pts) in
  let one c =
    let v = measure truth c in
    match c with
    | Dist (a, b) | Sym (a, b) -> Sketch.return (Sketch.distance p.(a) p.(b) v)
    | Hd (a, b) -> Sketch.return (Sketch.hdistance p.(a) p.(b) v)
    | Vd (a, b) -> Sketch.return (Sketch.vdistance p.(a) p.(b) v)
    | Ang (a, b, c) -> let+ ab = Sketch.line p.(a) p.(b) and+ ac = Sketch.line p.(a) p.(c) in Sketch.angle ab ac v
    | On (q, a, b) -> let+ l = Sketch.line p.(a) p.(b) in Sketch.point_line_distance p.(q) l v
  in
  let* l = List.fold_left (fun acc c -> let* l = acc in let+ x = one c in x :: l) (Sketch.return []) cs in
  let+ () = Sketch.constrain (List.rev l) in
  Sketch.loop (Array.to_list p)

let%expect_test "figure quelconque : cotes compatibles, solution qui les respecte" =
  prop ~count:400 "figure" ~print:pfig figure (fun (ps, ds, cs) ->
      let truth = Array.of_list (List.map (fun (x, y) -> V2.v x y) ps) in
      let start = List.mapi (fun i (d : float * float) -> if i = 0 then truth.(0) else V2.add truth.(i) (V2.v (fst d) (snd d))) ds in
      let cs = List.sort_uniq compare (List.filter (useful truth) cs) in
      let s = solved "figure" (model truth start cs) in
      List.iter (fun c ->
          let got = measure s.points c and want = measure truth c in
          let gap = match c with Ang _ -> let d = Float.rem (got -. want) 360. in Float.min (Float.abs d) (360. -. Float.abs d) | _ -> Float.abs (got -. want) in
          if gap > 1e-4 then fail "cote à %g de sa valeur" gap) cs;
      let eqs = List.length cs and unknowns = 2 * (List.length ps - 1) in
      if s.dof < 0 || s.redundant < 0 || s.dof - s.redundant <> unknowns - eqs then fail "dof %d redondantes %d" s.dof s.redundant;
      (* Déjà résolue : rien ne bouge. *)
      let again = solved "reprise" (model truth (Array.to_list s.points) cs) in
      Array.iteri (fun i p -> if V2.dist p again.points.(i) > 1e-4 then fail "le point %d bouge de %g" i (V2.dist p again.points.(i))) s.points);
  [%expect {| |}]

let%expect_test "rang numérique d'un produit de matrices" =
  let gen = G.(let* m = int_range 1 9 and* n = int_range 1 9 in let* r = int_range 0 (min m n) in
    let mat a b = array_size (return a) (array_size (return b) (mm (-1.) 1.)) in
    let* e = mm (-3.) 3. in let+ a = mat m r and+ b = mat r n in (r, e, a, b)) in
  prop "rang" ~print:(fun (r, e, a, _) -> Printf.sprintf "r=%d e=%g m=%d" r e (Array.length a)) gen (fun (r, e, a, b) ->
      let n = if r = 0 then 1 else Array.length b.(0) in
      let p = Array.map (fun row -> Array.init n (fun j -> let s = ref 0. in Array.iteri (fun k x -> s := !s +. (x *. b.(k).(j))) row; (10. ** e) *. !s)) a in
      if Nlsolve.rank p > r then fail "rang %d" (Nlsolve.rank p));
  [%expect {| |}]

let%expect_test "arcs et tangences : oblong, congé, cercle tangent à deux droites" =
  prop "oblong" ~print:(fun ((l0, r0), (l, r)) -> fl [ l0; r0; l; r ]) G.(pair (pair (mm 5. 80.) (mm 1. 20.)) (pair (mm 1. 300.) (mm 0.5 60.))) (fun ((l0, r0), (l, r)) ->
      let m =
        let* c = Sketch.point ~fixed:true 0. 0. and* d = Sketch.point l0 0.5 in
        let* a = Sketch.point 0. r0 and* b = Sketch.point 0. (-.r0) and* e = Sketch.point l0 (-.r0) and* f = Sketch.point l0 r0 in
        let* k = Sketch.arc c a b and* k' = Sketch.arc d e f in
        let* be = Sketch.line b e and* fa = Sketch.line f a and* axis = Sketch.line c d in
        let+ () = Sketch.constrain Sketch.[ horizontal axis; length axis l; arc_radius k r; arc_radius k' r; tangent_arc be k; tangent_arc be k'; tangent_arc fa k; tangent_arc fa k' ] in
        Sketch.(path [ along k; along k'])
      in
      let s = solved "oblong" m in
      near "x" s.points.(1).x l; near "y haut" s.points.(5).y r; near "y bas" s.points.(4).y (-.r);
      if s.dof <> 0 then fail "dof %d" s.dof;
      match Profile.view s.profile with
      | Polygon ps -> let want = (2. *. r *. l) +. (Float.pi *. r *. r) in near ~eps:(0.002 *. want) "aire" (Loft.area (Array.of_list ps)) want
      | _ -> fail "profil");
  prop "cercle entre deux droites" ~print:(fun (a, (r0, r)) -> fl [ a; r0; r ]) G.(pair (mm 20. 160.) (pair (mm 1. 40.) (mm 0.2 60.))) (fun (deg, (r0, r)) ->
      let m =
        let* o = Sketch.point ~fixed:true 0. 0. and* x = Sketch.point ~fixed:true 100. 0. in
        let t = deg *. Float.pi /. 180. in
        let* y = Sketch.point ~fixed:true (100. *. cos t) (100. *. sin t) in
        let* ox = Sketch.line o x and* oy = Sketch.line o y in
        let* c = Sketch.point (40. *. cos (t /. 2.)) (40. *. sin (t /. 2.)) in
        let* k = Sketch.circle c r0 in
        let+ () = Sketch.constrain Sketch.[ tangent ox k; tangent oy k; radius k r ] in
        Sketch.disk k
      in
      let s = solved "cercle" m in
      near "distance au sommet" (V2.norm s.points.(3)) (r /. sin (deg *. Float.pi /. 360.));
      if s.points.(3).y < 0. then fail "le cercle est passé dans un autre secteur");
  [%expect {| |}]

let%expect_test "points de départ confondus" =
  let line_of m = match Sketch.solve m with Ok (s : Sketch.solved) -> Printf.printf "%.3f " (V2.dist s.points.(0) s.points.(1)) | Error e -> print_endline e in
  let pair ?(q = (0., 0.)) f = let* a = Sketch.point ~fixed:true 0. 0. and* b = Sketch.point (fst q) (snd q) in let* l = Sketch.line a b in let+ () = Sketch.constrain (f a b l) in Sketch.loop [ a; b ] in
  line_of (pair (fun a b _ -> [ Sketch.distance a b 10. ]));
  line_of (pair (fun _ _ l -> [ Sketch.length l 10. ]));
  line_of (pair (fun _ _ l -> [ Sketch.horizontal l; Sketch.length l 10. ]));
  line_of (pair (fun a b l -> [ Sketch.vertical l; Sketch.distance a b 10. ]));
  line_of (pair ~q:(5., 0.) (fun a b _ -> [ Sketch.distance a b 0. ]));
  line_of (pair ~q:(5., 3.) (fun a b _ -> [ Sketch.coincident a b ]));
  [%expect {| 10.000 10.000 10.000 10.000 0.000 0.000 |}]
