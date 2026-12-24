(* Découpage d'une esquisse en régions : contours emboîtés au hasard, aires connues. *)
open Gen
open Cad
open Geom

(* Contours disjoints ou emboîtés : un contour tient dans sa case, ses enfants dans le carré
   inscrit de demi-côté 0,3 fois celui de la case, partagé en 1 à 4. *)
type tree = { ps : V2.t list option; r : float; c : V2.t; kids : tree list }

let rec sequence = function [] -> G.return [] | g :: r -> G.map2 (fun x l -> x :: l) g (sequence r)

let rec tree depth (c : V2.t) half =
  let* disk = G.bool in
  let* ps = star ~min_n:8 (0.85 *. half) (0.95 *. half) in
  let* rev = G.bool in
  let* n = if depth = 0 then G.return 0 else G.int_range 0 4 in
  let q = 0.15 *. half in
  let+ kids = sequence (List.init n (fun i -> tree (depth - 1) V2.(v (c.x +. (if i land 1 = 0 then q else -.q)) (c.y +. (if i < 2 then q else -.q))) (0.9 *. q))) in
  { ps = (if disk then None else Some (let l = List.map (V2.add c) ps in if rev then List.rev l else l)); r = 0.9 *. half; c; kids }

let gen = G.(let* n = int_range 1 3 in sequence (List.init n (fun i -> tree 2 (V2.v (Stdlib.float i *. 200.) 7.) 95.)))
let contour t = match t.ps with Some ps -> Profile.polygon ps | None -> Profile.translate t.c (Profile.circle ~r:t.r)
let own t = match t.ps with Some ps -> Float.abs (area ps) | None -> ngon_area t.r
let rec all d t = (d, t) :: List.concat_map (all (d + 1)) t.kids
let rec show t = Printf.sprintf "{%s r=%h c=(%h %h) [%s]}" (match t.ps with Some ps -> pts ps | None -> "disque") t.r t.c.x t.c.y (String.concat "; " (List.map show t.kids))
let net t = own t -. List.fold_left (fun s k -> s +. own k) 0. t.kids
let slab p = Shape.extrude ~h:1. p

let run () =
  prop ~count:80 "régions d'un profil : aires, disjointes, réunion pleine" ~print:(fun (l, s) -> Printf.sprintf "graine %d %s" s (String.concat "\n" (List.map show l))) (G.pair gen (G.int_bound 10000))
    (fun (roots, seed) ->
      let l = List.concat_map (all 0) roots in
      (* Contours donnés dans le désordre : la profondeur ne doit dépendre que de la géométrie. *)
      let st = Random.State.make [| seed |] in
      let shuffled = List.map snd (List.sort compare (List.map (fun x -> (Random.State.bits st, x)) (List.mapi (fun i _ -> i) l))) |> List.map (List.nth l) in
      let p = List.fold_left (fun p (_, t) -> Profile.union p (contour t)) (contour (snd (List.hd shuffled))) (List.tl shuffled) in
      let rs = Profile.regions p in
      if List.length rs <> List.length l then fail "%d régions au lieu de %d" (List.length rs) (List.length l);
      let got = List.sort compare (List.map (fun r -> vol (slab r)) rs) and want = List.sort compare (List.map (fun (_, t) -> net t) l) in
      List.iter2 (near ~abs:1e-3 "aire d'une région") got want;
      near ~abs:1e-2 "réunion" (vol (Shape.union (List.map slab rs))) (List.fold_left (fun s t -> s +. own t) 0. roots));
  prop ~count:80 "esquisse décrite : profondeur paire pleine, impaire creuse" ~print:(fun l -> String.concat "\n" (List.map show l)) gen
    (fun roots ->
      let l = List.concat_map (all 0) roots in
      let points = ref [] and n = ref 0 and loops = ref [] and circles = ref [] in
      let add (p : V2.t) = points := (p.x, p.y, true) :: !points; incr n; !n - 1 in
      List.iter (fun (_, t) -> match t.ps with
          | Some ps -> loops := List.map (fun p -> Sketch_desc.P (add p)) ps :: !loops
          | None -> circles := (add t.c, t.r) :: !circles) (List.rev l);
      let d = { Sketch_desc.points = Array.of_list (List.rev !points); lines = [||]; circles = Array.of_list !circles; arcs = [||]; ellipses = [||]; constraints = []; loops = !loops } in
      match Sketch_desc.solve d with
      | Error e -> fail "%s" e
      | Ok s -> near ~abs:1e-2 "aire" (vol (slab s.profile)) (List.fold_left (fun a (d, t) -> if d mod 2 = 0 then a +. net t else a) 0. l))
