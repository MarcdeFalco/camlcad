(* Chaque cas : un code écrit à la main, un geste, ce qui change dans le texte ; puis le code récrit
   est réévalué et comparé au dessin voulu. Un geste refusé affiche son message. *)
open Gestes

let failures = ref 0

(* Lignes changées, à la manière de diff (plus longue suite commune). *)
let diff a b =
  let a = Array.of_list (String.split_on_char '\n' a) and b = Array.of_list (String.split_on_char '\n' b) in
  let n = Array.length a and m = Array.length b in
  let t = Array.make_matrix (n + 1) (m + 1) 0 in
  for i = n - 1 downto 0 do for j = m - 1 downto 0 do t.(i).(j) <- (if a.(i) = b.(j) then 1 + t.(i + 1).(j + 1) else max t.(i + 1).(j) t.(i).(j + 1)) done done;
  let rec go i j =
    if i < n && j < m && a.(i) = b.(j) then go (i + 1) (j + 1)
    else if i < n && (j = m || t.(i + 1).(j) >= t.(i).(j + 1)) then (Printf.printf "  - %s\n" a.(i); go (i + 1) j)
    else if j < m then (Printf.printf "  + %s\n" b.(j); go i (j + 1))
  in
  go 0 0

let info name (j : Cad.Doc.journal) = List.find (fun (s : Cad.Doc.sketch_info) -> s.s_name = name) j.sketches

let settle t =
  match Desc.solve t.d with
  | Error e -> failwith ("geste impossible : " ^ e)
  | Ok s ->
      { t with d = { t.d with points = Array.mapi (fun i (_, _, f) -> (s.points.(i).x, s.points.(i).y, f)) t.d.points;
                              circles = Array.mapi (fun i (c, _) -> (c, s.radii.(i))) t.d.circles } }

(* Contours et cercles d'une région, sans ordre. *)
let regions t =
  let arcs = t.d.arcs in
  List.sort compare
    (List.map (fun l -> `Path (Sketch_edit.canonical arcs l)) t.d.loops
    @ List.filter_map (fun i -> if List.mem i t.guides then None else Some (`Disk i)) (List.init (Array.length t.d.circles) Fun.id))

(* Refus qui trahissent une retouche mal écrite, pas une limite du code de la personne. *)
let faulty m = List.exists (fun p -> String.length m >= String.length p && String.sub m 0 (String.length p) = p) [ "deux retouches"; "cette retouche ne" ]
let bad_overlap m = incr failures; Printf.printf "ÉCHEC : %s\n" m

(* Écrit le geste, réévalue, compare. Rend le nouveau code. *)
let write ?(quiet = false) ~name code (src : S.t) t =
  match Sketch_patch.apply src (change t) with
  | Error m -> if not quiet then Printf.printf "  refusé : %s\n" m else if faulty m then bad_overlap m; None
  | Ok w -> (
      if not quiet then if w.code = code then print_endline "  (inchangé)" else diff code w.code;
      let bad fmt = Printf.ksprintf (fun s -> incr failures; Printf.printf "  ÉCHEC : %s\n" s; if quiet then print_endline w.code) fmt in
      match Top.eval w.code with
      | Error e -> bad "%s" (String.trim e); None
      | Ok j -> (
          let d = (info name j).s_drawn in
          (match d.solved with
          | None -> bad "ne se résout plus"
          | Some (p, _) ->
              if Array.length p <> Array.length t.d.points then bad "%d points au lieu de %d" (Array.length p) (Array.length t.d.points)
              else Array.iteri (fun i (q : Geom.V2.t) -> if Float.hypot (q.x -. w.points.(i).x) (q.y -. w.points.(i).y) > 1e-3 then bad "p%d en (%g, %g) au lieu de (%g, %g)" i q.x q.y w.points.(i).x w.points.(i).y) p);
          match S.read w.code (info name j) with
          | Error e -> bad "relecture : %s" e; None
          | Ok src' ->
              let t' = opened src' in
              if List.length t'.d.constraints <> List.length t.d.constraints then bad "%d contraintes au lieu de %d" (List.length t'.d.constraints) (List.length t.d.constraints);
              if regions t' <> regions t then bad "région différente";
              Some (w.code, j)))

let cases name sketch code gestures =
  Printf.printf "=== %s\n" name;
  match Top.eval code with
  | Error e -> incr failures; Printf.printf "ÉCHEC : %s\n" e
  | Ok j -> (
      match S.read code (info sketch j) with
      | Error e -> incr failures; Printf.printf "ÉCHEC : %s\n" e
      | Ok src ->
          List.iter
            (fun (what, g) ->
              Printf.printf "%s\n" what;
              match settle (g (opened src)) with
              | t -> ignore (write ~name:sketch code src t)
              | exception e -> incr failures; Printf.printf "  ÉCHEC : %s\n" (Printexc.to_string e))
            (("rien", Fun.id) :: gestures))

(* Allers-retours au hasard : des gestes enchaînés, chacun relu dans le code qu'il a produit. *)
let random_gesture st t =
  let r n = Random.State.int st n and pick a = Random.State.int st (max 1 (Array.length a)) in
  let x () = float (r 60) +. 1. in
  let k = Array.of_list t.d.constraints in
  match r 9 with
  | 0 -> disk (x ()) (x ()) (float (1 + r 5)) t
  | 1 -> let a = x () and b = x () in rectangle (a, b) (a +. float (3 + r 20), b +. float (3 + r 20)) t
  | 2 | 3 when k <> [||] ->
      let i = pick k in
      if k.(i).value = None then { t with d = { t.d with constraints = Gestes.without i t.d.constraints }; k = Gestes.without i t.k }
      else on_constr i (fun c -> { c with value = Some (float_of_string (String.concat "" (String.split_on_char '(' (String.concat "" (String.split_on_char ')' (Desc.dim (Option.get c.value *. (0.8 +. (0.1 *. float (r 5)))))))))); expr = None }) t
  | 4 when t.d.lines <> [||] -> erase ~lines:[ pick t.d.lines ] t
  | 5 when t.d.circles <> [||] -> erase ~circles:[ pick t.d.circles ] t
  | 6 when t.d.points <> [||] -> erase ~points:[ pick t.d.points ] t
  | 7 when t.d.lines <> [||] -> let l = pick t.d.lines in let a, b = t.d.lines.(l) in
      let p i = let x, y, _ = t.d.points.(i) in (x, y) in let (ax, ay), (bx, by) = (p a, p b) in
      hold ~value:(float_of_string (Desc.dim (Float.hypot (bx -. ax) (by -. ay)))) "length" [ l ] t
  | _ when Array.length t.d.lines > 1 -> let i = pick t.d.lines in let j = (i + 1) mod Array.length t.d.lines in
      let _, p = t.d.lines.(i) and q, _ = t.d.lines.(j) in
      if p <> q then t else
        let at i = let x, y, _ = t.d.points.(i) in (x, y) in
        let mix (ax, ay) (bx, by) = ((0.8 *. ax) +. (0.2 *. bx), (0.8 *. ay) +. (0.2 *. by)) in
        cut p i j (mix (at p) (at (fst t.d.lines.(i)))) (mix (at p) (at (snd t.d.lines.(j)))) t
  | _ -> disk (x ()) (x ()) 2. t

let random_trips ~from n =
  let done_ = ref 0 and refused = ref 0 in
  List.iter
    (fun (_, name, code, _) ->
      let start = Top.eval code in
      for seed = from + 1 to from + n do
        let st = Random.State.make [| seed |] in
        let rec go steps (code, j) =
          if steps > 0 then
                match S.read code (info name j) with
                | Error _ -> ()
                | Ok src -> (
                    match settle (random_gesture st (opened src)) with
                    | exception (Failure _ | Invalid_argument _) -> go (steps - 1) (code, j) (* geste impossible *)
                    | t -> (
                        let before = !failures in
                        match write ~quiet:true ~name code src t with
                        | Some c -> incr done_; if !failures = before then go (steps - 1) c
                        | None -> if !failures = before then (incr refused; go (steps - 1) (code, j))))
        in
        match start with Ok j -> go 6 (code, j) | Error _ -> ()
      done)
    Codes.all;
  if 2 * !refused > !done_ then (incr failures; Printf.printf "ÉCHEC : au hasard, %d refus pour %d gestes écrits\n" !refused !done_);
  Printf.eprintf "au hasard : %d gestes écrits, %d refusés\n" !done_ !refused

let () =
  Top.init ();
  List.iter (fun (n, s, c, g) -> cases n s c g) Codes.all;
  random_trips ~from:(match Sys.getenv_opt "PROPS_SEED" with Some k -> int_of_string k | None -> 0) (match Sys.getenv_opt "PROPS_FACTOR" with Some k -> 10 * int_of_string k | None -> 10);
  if !failures > 0 then Printf.printf "%d ÉCHECS\n" !failures
