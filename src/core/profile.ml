type t = { id : int; v : view; names : string list }

and view =
  | Polygon of Geom.V2.t list
  | Circle of float
  | Union of t * t
  | Difference of t * t
  | Intersection of t * t
  | Offset of float * t
  | Translate of Geom.V2.t * t
  | Rotate of float * t

(* Clé de hash-consing : les fils sont remplacés par leurs identifiants. *)
type key =
  | KPolygon of Geom.V2.t list * string list
  | KCircle of float
  | KUnion of int * int
  | KDifference of int * int
  | KIntersection of int * int
  | KOffset of float * int
  | KTranslate of Geom.V2.t * int
  | KRotate of float * int

let table : (key, t) Hashtbl.t = Hashtbl.create 256
let counter = ref 0

let key names = function
  | Polygon ps -> KPolygon (ps, names)
  | Circle r -> KCircle r
  | Union (a, b) -> KUnion (a.id, b.id)
  | Difference (a, b) -> KDifference (a.id, b.id)
  | Intersection (a, b) -> KIntersection (a.id, b.id)
  | Offset (d, a) -> KOffset (d, a.id)
  | Translate (v, a) -> KTranslate (v, a.id)
  | Rotate (d, a) -> KRotate (d, a.id)

let mk ?(names = []) v =
  let k = key names v in
  match Hashtbl.find_opt table k with
  | Some p -> p
  | None ->
      incr counter;
      let p = { id = !counter; v; names } in
      Hashtbl.add table k p;
      p

let polygon ps = mk (Polygon ps)

let named_polygon ~sides ps =
  if List.length sides <> List.length ps then invalid_arg "Profile.named_polygon : un nom par côté";
  mk ~names:sides (Polygon ps)

let sides p = p.names

let rect ?(center = false) ~w ~h () =
  let x0, y0 = if center then (-.w /. 2., -.h /. 2.) else (0., 0.) in
  Geom.V2.(polygon [ v x0 y0; v (x0 +. w) y0; v (x0 +. w) (y0 +. h); v x0 (y0 +. h) ])

let circle ~r = mk (Circle r)
let union a b = mk (Union (a, b))
let difference a b = mk (Difference (a, b))
let intersection a b = mk (Intersection (a, b))
let offset d a = mk (Offset (d, a))
let translate v a = mk (Translate (v, a))
let rotate ~deg a = mk (Rotate (deg, a))
let id p = p.id
let equal a b = a.id = b.id
let view p = p.v

(* ---------- Régions ---------- *)

exception Not_simple

(* Régions et leur profondeur d'imbrication ; [None] si le profil n'est pas fait de contours simples. *)
let nested p =
  let rec leaves q =
    match q.v with
    | Union (a, b) | Difference (a, b) -> leaves a @ leaves b
    | Polygon (_ :: _) -> [ q ]
    | Circle _ -> [ q ]
    | Translate (_, { v = Circle _; _ }) -> [ q ]
    | _ -> raise Not_simple
  in
  match leaves p with
  | exception Not_simple -> None
  | ls ->
      let ls = List.fold_left (fun acc q -> if List.exists (equal q) acc then acc else acc @ [ q ]) [] ls in
      let disk q = match q.v with Circle r -> Some (0., 0., r) | Translate (c, { v = Circle r; _ }) -> Some (c.Geom.V2.x, c.Geom.V2.y, r) | _ -> None in
      (* Témoin d'un polygone : juste à l'intérieur, au milieu de son premier côté (deux faces
         voisines d'une esquisse partagent des sommets). *)
      let probe q =
        match (q.v, disk q) with
        | Polygon (a :: rest as ps), _ ->
            let b = match List.find_opt (fun (p : Geom.V2.t) -> Float.hypot (p.x -. a.x) (p.y -. a.y) > 1e-6) rest with Some b -> b | None -> a in
            let arr = Array.of_list ps and area = ref 0. in
            let n = Array.length arr in
            Array.iteri (fun i (p : Geom.V2.t) -> let p' = arr.((i + 1) mod n) in area := !area +. (p.x *. p'.Geom.V2.y) -. (p'.x *. p.y)) arr;
            let d = Float.max 1e-12 (Float.hypot (b.x -. a.x) (b.y -. a.y)) in
            let e = Float.min 1e-3 (d *. 1e-3) *. (if !area < 0. then -1. else 1.) in
            (((a.x +. b.x) /. 2.) -. ((b.y -. a.y) /. d *. e), ((a.y +. b.y) /. 2.) +. ((b.x -. a.x) /. d *. e))
        | _, Some (x, y, r) -> (x +. r, y)
        | _ -> (0., 0.)
      in
      let contains q (x, y) =
        match (q.v, disk q) with
        | Polygon ps, _ ->
            let a = Array.of_list ps and c = ref false in
            let n = Array.length a in
            for i = 0 to n - 1 do
              let pi = a.(i) and pj = a.((i + n - 1) mod n) in
              if pi.Geom.V2.y > y <> (pj.Geom.V2.y > y)
                 && x < ((pj.x -. pi.x) *. (y -. pi.y) /. (pj.y -. pi.y)) +. pi.x
              then c := not !c
            done;
            !c
        | _, Some (cx, cy, r) -> Float.hypot (x -. cx) (y -. cy) < r -. 1e-6
        | _ -> false
      in
      let depth q = List.length (List.filter (fun m -> not (equal m q) && contains m (probe q)) ls) in
      let ds = List.map (fun q -> (depth q, q)) ls |> List.stable_sort (fun (a, _) (b, _) -> compare a b) in
      Some
        (List.map
           (fun (d, q) ->
             ( d,
               List.fold_left
                 (fun acc (d', h) -> if d' = d + 1 && contains q (probe h) then difference acc h else acc)
                 q ds ))
           ds)

let regions p = match nested p with None -> [ p ] | Some l -> List.map snd l

let region k p =
  match if k < 0 then None else List.nth_opt (regions p) k with
  | Some r -> r
  | None -> invalid_arg (Printf.sprintf "Profile.region %d : le profil a %d région(s)" k (List.length (regions p)))

(* ---------- Tracé ---------- *)

let path s =
  let fail fmt = Printf.ksprintf (fun m -> invalid_arg ("Profile.path : " ^ m)) fmt in
  let spaced = Buffer.create (String.length s + 64) in
  String.iter
    (function
      | ('M' | 'L' | 'Z') as c -> Buffer.add_char spaced ' '; Buffer.add_char spaced c; Buffer.add_char spaced ' '
      | ',' | '\n' | '\t' | '\r' -> Buffer.add_char spaced ' '
      | c -> Buffer.add_char spaced c)
    s;
  let number w = match float_of_string_opt w with Some x when Float.is_finite x -> x | _ -> fail "« %s » n'est ni un nombre, ni M, L ou Z" w in
  (* contours finis, contour en cours (à l'envers), en attente d'un point après M ou L *)
  let close done_ cur =
    match cur with
    | [] -> done_
    | first :: _ :: _ :: _ ->
        (* Sens trigonométrique, quel que soit celui du tracé : un polygone horaire est vide pour le noyau. *)
        let area, _ = List.fold_left (fun (a, q) p -> (a +. Geom.V2.cross q p, p)) (0., first) (List.tl cur @ [ first ]) in
        polygon (if area > 0. then cur else List.rev cur) :: done_
    | _ -> fail "un contour a moins de trois points"
  in
  let rec go done_ cur = function
    | [] -> List.rev (close done_ cur)
    | "M" :: x :: y :: r -> go (close done_ cur) [ Geom.V2.v (number x) (number y) ] r
    | "Z" :: r -> go (close done_ cur) [] r
    | "L" :: x :: y :: r when cur <> [] -> go done_ (Geom.V2.v (number x) (number y) :: cur) r
    | ("M" | "L") :: _ -> fail "M ou L sans point, ou L avant M"
    | x :: y :: r when cur <> [] -> go done_ (Geom.V2.v (number x) (number y) :: cur) r
    | w :: _ -> fail "point incomplet, ou qui ne suit pas M : « %s »" w
  in
  match go [] [] (List.filter (( <> ) "") (String.split_on_char ' ' (Buffer.contents spaced))) with
  | [] -> fail "aucun contour"
  | c :: cs -> (
      match nested (List.fold_left union c cs) with
      | None -> assert false (* que des polygones *)
      | Some l -> (
          match List.filter_map (fun (d, r) -> if d mod 2 = 0 then Some r else None) l with
          | r :: rs -> List.fold_left union r rs
          | [] -> assert false (* un contour au moins est à la profondeur 0 *)))
