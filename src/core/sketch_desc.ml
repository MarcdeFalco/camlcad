type constr = { kind : string; refs : int list; value : float option; expr : string option }
type item = Drawn.item = P of int | A of int | Rev of int | S of int list

type t = {
  points : (float * float * bool) array;
  lines : (int * int) array;
  circles : (int * float) array;
  arcs : (int * int * int * int option) array;
  ellipses : (int * int * float) array;
  constraints : constr list;
  loops : item list list;
}

(* Signature d'une contrainte : sortes des références et présence d'une valeur. *)
type sort = Sp | Sl | Sc | Sa | Se

let reserved =
  [ "return"; "bind"; "map"; "point"; "line"; "circle"; "start_"; "end_"; "center"; "arc"; "arc_center"; "arc_start"; "arc_end"; "constrain"; "fix";
    "coincident"; "horizontal"; "vertical"; "distance"; "length"; "equal_length"; "parallel"; "perpendicular"; "angle"; "on_line";
    "point_line_distance"; "midpoint"; "radius"; "equal_radius"; "on_circle"; "tangent"; "concentric"; "arc_radius"; "tangent_arc";
    "tangent_circle_arc"; "tangent_arcs"; "tangent_circles"; "symmetric"; "hdistance"; "vdistance"; "loop"; "disk"; "ellipse"; "oval"; "oval_arc";
    "on_ellipse"; "tangent_ellipse"; "pt"; "along"; "back"; "spline"; "path"; "solve"; "pos"; "points"; "to_doc"; "drawn"; "traced" ]

let signature = function
  | "horizontal" | "vertical" -> Some ([ Sl ], false)
  | "length" -> Some ([ Sl ], true)
  | "parallel" | "perpendicular" | "equal_length" -> Some ([ Sl; Sl ], false)
  | "angle" -> Some ([ Sl; Sl ], true)
  | "coincident" -> Some ([ Sp; Sp ], false)
  | "distance" | "hdistance" | "vdistance" -> Some ([ Sp; Sp ], true)
  | "radius" -> Some ([ Sc ], true)
  | "equal_radius" | "concentric" -> Some ([ Sc; Sc ], false)
  | "tangent" -> Some ([ Sl; Sc ], false)
  | "on_line" | "midpoint" -> Some ([ Sp; Sl ], false)
  | "on_circle" -> Some ([ Sp; Sc ], false)
  | "arc_radius" -> Some ([ Sa ], true)
  | "symmetric" -> Some ([ Sp; Sp; Sl ], false)
  | "point_line_distance" -> Some ([ Sp; Sl ], true)
  | "tangent_arc" -> Some ([ Sl; Sa ], false)
  | "tangent_circle_arc" -> Some ([ Sc; Sa ], false)
  | "tangent_arcs" -> Some ([ Sa; Sa ], false)
  | "tangent_circles" -> Some ([ Sc; Sc ], false)
  | "on_ellipse" -> Some ([ Sp; Se ], false)
  | "tangent_ellipse" -> Some ([ Sl; Se; Sp ], false)
  | _ -> None

let check d =
  let n = function
    | Sp -> Array.length d.points | Sl -> Array.length d.lines | Sc -> Array.length d.circles | Sa -> Array.length d.arcs
    | Se -> Array.length d.ellipses
  in
  let ok s i = i >= 0 && i < n s in
  let err = ref None in
  let fail m = if !err = None then err := Some m in
  Array.iter (fun (a, b) -> if not (ok Sp a && ok Sp b) then fail "ligne : point inconnu") d.lines;
  Array.iter (fun (c, _) -> if not (ok Sp c) then fail "cercle : centre inconnu") d.circles;
  Array.iter (fun (c, a, b, e) -> if not (ok Sp c && ok Sp a && ok Sp b && Option.fold ~none:true ~some:(ok Se) e) then fail "arc : point inconnu") d.arcs;
  Array.iter (fun (c, a, ry) -> if not (ok Sp c && ok Sp a) || ry <= 0. then fail "ellipse invalide") d.ellipses;
  let item = function P i -> ok Sp i | A k | Rev k -> ok Sa k | S l -> List.length l >= 2 && List.for_all (ok Sp) l in
  let size l = List.fold_left (fun n i -> n + match i with P _ -> 1 | S l -> List.length l | _ -> 2) 0 l in
  List.iter (fun l -> if size l < 3 || not (List.for_all item l) then fail "boucle invalide") d.loops;
  List.iter
    (fun c ->
      match signature c.kind with
      | None -> fail ("contrainte inconnue : " ^ c.kind)
      | Some (sorts, v) ->
          if List.length sorts <> List.length c.refs || not (List.for_all2 ok sorts c.refs) then
            fail ("contrainte " ^ c.kind ^ " : références invalides")
          else if v && c.value = None then fail ("contrainte " ^ c.kind ^ " : valeur manquante"))
    d.constraints;
  match !err with Some m -> Error m | None -> Ok ()

(* Régions (boucles et cercles) ordonnées par profondeur d'imbrication, avec leur signe
   (true : ajoutée). Arcs échantillonnés pour les tests d'appartenance. *)
let is_support d i = Array.exists (fun (_, _, _, e) -> e = Some i) d.arcs

type region = Loop of item list | Disk of int

let nested ?(guides = []) d =
  let pt i = let x, y, _ = d.points.(i) in (x, y) in
  let arc k rev =
    let c, a, b, on = d.arcs.(k) in
    let (cx, cy), (ax, ay), (bx, by) = (pt c, pt a, pt b) in
    (* Demi-axes et direction du premier : un cercle est l'ellipse de deux demi-axes égaux. *)
    let (ux, uy), rx, ry =
      match on with
      | None -> let r = hypot (ax -. cx) (ay -. cy) in ((1., 0.), r, r)
      | Some e ->
          let _, m, ry = d.ellipses.(e) in
          let mx, my = pt m in
          let rx = Float.max 1e-12 (hypot (mx -. cx) (my -. cy)) in
          (((mx -. cx) /. rx, (my -. cy) /. rx), rx, ry)
    in
    let angle x y = atan2 (((y *. ux) -. (x *. uy)) /. ry) (((x *. ux) +. (y *. uy)) /. rx) in
    let t0 = angle (ax -. cx) (ay -. cy) in
    let sw = let s = angle (bx -. cx) (by -. cy) -. t0 in if s <= 1e-9 then s +. (2. *. Float.pi) else s in
    let ps =
      List.init 17 (fun i ->
          let t = t0 +. (sw *. float i /. 16.) in
          let x = rx *. cos t and y = ry *. sin t in
          (cx +. (x *. ux) -. (y *. uy), cy +. (x *. uy) +. (y *. ux)))
    in
    if rev then List.rev ps else ps
  in
  let corners l = List.concat_map (function P i -> [ pt i ] | S l -> List.map pt l | A k -> arc k false | Rev k -> arc k true) l in
  let in_poly (x, y) poly =
    let n = List.length poly and a = Array.of_list poly in
    let c = ref false in
    for i = 0 to n - 1 do
      let xi, yi = a.(i) and xj, yj = a.((i + n - 1) mod n) in
      if yi > y <> (yj > y) && x < ((xj -. xi) *. (y -. yi) /. (yj -. yi)) +. xi then c := not !c
    done;
    !c
  in
  let regs = List.map (fun l -> Loop l) d.loops @ (List.init (Array.length d.circles) Fun.id |> List.filter (fun i -> not (List.mem i guides)) |> List.map (fun i -> Disk i)) in
  (* Point témoin d'un contour : juste à l'intérieur, au milieu de son premier côté (deux
     faces voisines partagent des sommets). *)
  let inner = function
    | [] -> None
    | ((ax, ay) as a) :: rest as ps ->
        let bx, by = match List.find_opt (fun (x, y) -> Float.hypot (x -. ax) (y -. ay) > 1e-6) rest with Some b -> b | None -> a in
        let arr = Array.of_list ps and area = ref 0. in
        let n = Array.length arr in
        Array.iteri (fun i (x, y) -> let x', y' = arr.((i + 1) mod n) in area := !area +. (x *. y') -. (x' *. y)) arr;
        let d = Float.max 1e-12 (Float.hypot (bx -. ax) (by -. ay)) in
        let e = Float.min 1e-3 (d *. 1e-3) *. (if !area < 0. then -1. else 1.) in
        Some (((ax +. bx) /. 2.) -. ((by -. ay) /. d *. e), ((ay +. by) /. 2.) +. ((bx -. ax) /. d *. e))
  in
  let probe = function
    | Loop l -> inner (corners l)
    | Disk i -> let c, r = d.circles.(i) in let x, y = pt c in Some (x +. r, y)
  in
  let contains reg p =
    match reg with
    | Loop l -> in_poly p (corners l)
    | Disk i -> let c, r = d.circles.(i) in let cx, cy = pt c in hypot (fst p -. cx) (snd p -. cy) < r -. 1e-6
  in
  let depth g = match probe g with None -> 0 | Some p -> List.length (List.filter (fun m -> m != g && contains m p) regs) in
  List.map (fun g -> (depth g, g)) regs |> List.stable_sort (fun (a, _) (b, _) -> compare a b) |> List.map (fun (k, g) -> (k mod 2 = 0, g))

let rec mapm f = function
  | [] -> Sketch.return []
  | x :: r -> Sketch.bind (f x) (fun y -> Sketch.map (fun ys -> y :: ys) (mapm f r))

let build d =
  match check d with
  | Error e -> Error e
  | Ok () ->
      let open Sketch.Syntax in
      Ok
        (let* ps = mapm (fun (x, y, fixed) -> Sketch.point ~fixed x y) (Array.to_list d.points) in
         let ps = Array.of_list ps in
         let* ls = mapm (fun (a, b) -> Sketch.line ps.(a) ps.(b)) (Array.to_list d.lines) in
         let ls = Array.of_list ls in
         let* cs = mapm (fun (c, r) -> Sketch.circle ps.(c) r) (Array.to_list d.circles) in
         let cs = Array.of_list cs in
         let* ovals = mapm (fun (c, a, ry) -> Sketch.ellipse ps.(c) ps.(a) ry) (Array.to_list d.ellipses) in
         let ovals = Array.of_list ovals in
         let* arcs =
           mapm
             (function c, a, b, None -> Sketch.arc ps.(c) ps.(a) ps.(b) | _, a, b, Some e -> Sketch.oval_arc ovals.(e) ps.(a) ps.(b))
             (Array.to_list d.arcs)
         in
         let arcs = Array.of_list arcs in
         let v c = Option.get c.value in
         let one c =
           match (c.kind, c.refs) with
           | "horizontal", [ a ] -> Sketch.horizontal ls.(a)
           | "vertical", [ a ] -> Sketch.vertical ls.(a)
           | "length", [ a ] -> Sketch.length ls.(a) (v c)
           | "parallel", [ a; b ] -> Sketch.parallel ls.(a) ls.(b)
           | "perpendicular", [ a; b ] -> Sketch.perpendicular ls.(a) ls.(b)
           | "equal_length", [ a; b ] -> Sketch.equal_length ls.(a) ls.(b)
           | "angle", [ a; b ] -> Sketch.angle ls.(a) ls.(b) (v c)
           | "coincident", [ a; b ] -> Sketch.coincident ps.(a) ps.(b)
           | "distance", [ a; b ] -> Sketch.distance ps.(a) ps.(b) (v c)
           | "hdistance", [ a; b ] -> Sketch.hdistance ps.(a) ps.(b) (v c)
           | "vdistance", [ a; b ] -> Sketch.vdistance ps.(a) ps.(b) (v c)
           | "radius", [ a ] -> Sketch.radius cs.(a) (v c)
           | "equal_radius", [ a; b ] -> Sketch.equal_radius cs.(a) cs.(b)
           | "concentric", [ a; b ] -> Sketch.concentric cs.(a) cs.(b)
           | "tangent", [ a; b ] -> Sketch.tangent ls.(a) cs.(b)
           | "on_line", [ a; b ] -> Sketch.on_line ps.(a) ls.(b)
           | "midpoint", [ a; b ] -> Sketch.midpoint ps.(a) ls.(b)
           | "on_circle", [ a; b ] -> Sketch.on_circle ps.(a) cs.(b)
           | "point_line_distance", [ a; l ] -> Sketch.point_line_distance ps.(a) ls.(l) (v c)
           | "symmetric", [ a; b; l ] -> Sketch.symmetric ps.(a) ps.(b) ls.(l)
           | "arc_radius", [ a ] -> Sketch.arc_radius arcs.(a) (v c)
           | "tangent_arc", [ a; b ] -> Sketch.tangent_arc ls.(a) arcs.(b)
           | "tangent_circle_arc", [ a; b ] -> Sketch.tangent_circle_arc cs.(a) arcs.(b)
           | "tangent_arcs", [ a; b ] -> Sketch.tangent_arcs arcs.(a) arcs.(b)
           | "tangent_circles", [ a; b ] -> Sketch.tangent_circles cs.(a) cs.(b)
           | "on_ellipse", [ a; e ] -> Sketch.on_ellipse ps.(a) ovals.(e)
           | "tangent_ellipse", [ l; e; p ] -> Sketch.tangent_ellipse ls.(l) ovals.(e) ps.(p)
           | _ -> assert false (* exclu par [check] *)
         in
         let+ () = Sketch.constrain (List.map one d.constraints) in
         let edge = function
           | P i -> Sketch.pt ps.(i) | A k -> Sketch.along arcs.(k) | Rev k -> Sketch.back arcs.(k)
           | S l -> Sketch.spline (List.map (fun i -> ps.(i)) l)
         in
         let reg = function Loop l -> Sketch.path (List.map edge l) | Disk i -> Sketch.disk cs.(i) in
         let regs = List.map (fun (plus, g) -> (plus, reg g)) (nested d)
         and ovals = List.filter (fun i -> not (is_support d i)) (List.init (Array.length ovals) Fun.id) |> List.map (fun i -> Sketch.oval ovals.(i)) in
         match (regs, ovals) with
         | (_, r0) :: rest, _ ->
             let r = List.fold_left (fun r (plus, x) -> if plus then Sketch.( + ) r x else Sketch.( - ) r x) r0 rest in
             List.fold_left Sketch.( - ) r ovals
         | [], o :: rest -> List.fold_left Sketch.( + ) o rest
         | [], [] -> Sketch.loop [])

let solve d = match build d with Error e -> Error e | Ok m -> Sketch.solve m

(* ---- Code ---- *)

let literal k x =
  let x = Float.round (x *. k) /. k +. 0. in
  let s = Printf.sprintf "%.10g" x in
  let s = if String.contains s '.' || String.contains s 'e' then s else s ^ "." in
  if x < 0. then "(" ^ s ^ ")" else s

(* Valeur initiale : le solveur la reprend, le centième suffit. *)
let num = literal 1e2

(* Cote : c'est elle qui fait la pièce. Un Ø3.25 est un rayon de 1.625, pas de 1.62. *)
let dim = literal 1e4

let chunk = 30

let to_code ?(indent = 4) d =
  (match check d with Ok () -> () | Error e -> invalid_arg ("Sketch_desc.to_code : " ^ e));
  let pad = String.make indent ' ' in
  let b = Buffer.create 512 in
  let line fmt = Printf.ksprintf (fun s -> Buffer.add_string b (pad ^ s ^ "\n")) fmt in
  (* Une cote peut citer un paramètre nommé comme un élément (« p1 ») ou comme une fonction de
     [Sketch] (« angle ») : ni l'un ni l'autre ne doit le masquer. *)
  let used = List.concat_map (fun k -> match k.expr with Some e -> Array.to_list (Array.map (fun (t : Ml_lex.tok) -> t.txt) (Ml_lex.tokens e)) | None -> []) d.constraints in
  let masked = List.exists (fun n -> List.mem n used) reserved in
  let name k i = let n = Printf.sprintf "%s%d" k i in if List.mem n used then n ^ "_" else n in
  let p = name "p" and l = name "l" and c = name "c" and a = name "a" in
  line "let open Sketch.Syntax in";
  (* Listes longues découpées par paquets : le compilateur OCaml du navigateur (js_of_ocaml)
     déborde de sa pile sur une liste littérale ou une chaîne de and* d'une centaine d'éléments. *)
  let rec chunks n = function
    | [] -> []
    | l ->
        let rec take k acc = function x :: r when k > 0 -> take (k - 1) (x :: acc) r | r -> (List.rev acc, r) in
        let c, r = take n [] l in
        c :: chunks n r
  in
  let group items =
    List.iter
      (function
        | [] -> ()
        | first :: rest ->
            line "let* %s" first;
            List.iter (fun s -> line "and* %s" s) rest;
            line "in")
      (chunks chunk items)
  in
  group
    (Array.to_list
       (Array.mapi
          (fun i (x, y, fixed) -> Printf.sprintf "%s = Sketch.point%s %s %s" (p i) (if fixed then " ~fixed:true" else "") (num x) (num y))
          d.points));
  group (Array.to_list (Array.mapi (fun i (a, b') -> Printf.sprintf "%s = Sketch.line %s %s" (l i) (p a) (p b')) d.lines));
  group (Array.to_list (Array.mapi (fun i (k, r) -> Printf.sprintf "%s = Sketch.circle %s %s" (c i) (p k) (num r)) d.circles));
  let arcs f = List.filter_map Fun.id (Array.to_list (Array.mapi f d.arcs)) in
  group (arcs (fun i (k, s, e, on) -> if on = None then Some (Printf.sprintf "%s = Sketch.arc %s %s %s" (a i) (p k) (p s) (p e)) else None));
  let e = name "e" in
  group (Array.to_list (Array.mapi (fun i (k, s, ry) -> Printf.sprintf "%s = Sketch.ellipse %s %s %s" (e i) (p k) (p s) (num ry)) d.ellipses));
  group (arcs (fun i (_, s, f, on) -> Option.map (fun o -> Printf.sprintf "%s = Sketch.oval_arc %s %s %s" (a i) (e o) (p s) (p f)) on));
  let ref_name kind i r =
    match signature kind with
    | Some (sorts, _) -> ( match List.nth sorts i with Sp -> p r | Sl -> l r | Sc -> c r | Sa -> a r | Se -> e r)
    | None -> assert false
  in
  let constr k =
    String.concat " "
      ((k.kind :: List.mapi (ref_name k.kind) k.refs)
      @ match (k.expr, k.value) with Some e, _ -> [ "(" ^ e ^ ")" ] | None, Some v -> [ dim v ] | None, None -> [])
  in
  (match chunks chunk d.constraints with
  | [] -> line "let+ () = Sketch.constrain [] in"
  | parts ->
      let n = List.length parts in
      List.iteri
        (fun i cs ->
          line "let%s () =" (if i = n - 1 then "+" else "*");
          line "  Sketch.constrain";
          line (if masked then "    [ Sketch.%s ]" else "    Sketch.[ %s ]") (String.concat (";\n" ^ pad ^ if masked then "      Sketch." else "             ") (List.map constr cs));
          line "in")
        parts);
  let loop ls =
    let pts = List.filter_map (function P i -> Some i | _ -> None) ls in
    if List.length pts = List.length ls then Printf.sprintf "loop [ %s ]" (String.concat "; " (List.map p pts))
    else
      Printf.sprintf "path [ %s ]"
        (String.concat "; "
           (List.map
              (function
                | P i -> "pt " ^ p i | A k -> "along " ^ a k | Rev k -> "back " ^ a k
                | S l -> "spline [ " ^ String.concat "; " (List.map p l) ^ " ]")
              ls))
  in
  let ovals = List.init (Array.length d.ellipses) Fun.id |> List.filter (fun i -> not (is_support d i)) |> List.map (fun i -> "oval " ^ e i) in
  let reg = function Loop l -> loop l | Disk i -> "disk " ^ c i in
  let region =
    match (nested d, ovals) with
    | (_, g) :: rest, os ->
        String.concat "" (reg g :: List.map (fun (plus, x) -> (if plus then " + " else " - ") ^ reg x) rest)
        ^ String.concat "" (List.map (fun x -> " - " ^ x) os)
    | [], os when os <> [] -> String.concat " + " os
    | _ -> "loop []"
  in
  line "Sketch.(%s)" region;
  Buffer.contents b
