open Geom

(* Noms des sommets d'un polygone, d'après ceux de ses côtés : entre « p1-p3 » et « p3-p7 »,
   « p3 » ; à défaut (facettes d'arc, polygone sans esquisse) son numéro dans la face. *)
let vertex_names first (sides : string list) =
  let a = Array.of_list (List.map (fun n -> match String.split_on_char '-' n with [ x; y ] -> [ x; y ] | _ -> []) sides) in
  let n = Array.length a in
  let common x y = match List.filter (fun e -> List.mem e y) x with [ e ] -> Some e | _ -> None in
  let other x y = Option.bind (common x y) (fun e -> List.find_opt (( <> ) e) x) in
  List.init n (fun i ->
      let at k = a.((i + k + n + n) mod n) in
      let ( ||| ) o f = match o with None -> f () | some -> some in
      common (at (-1)) (at 0) ||| (fun () -> other (at 0) (at 1)) ||| (fun () -> other (at (-1)) (at (-2)))
      |> Option.value ~default:(string_of_int (first + i)))

(* Sommets nommés des polygones d'un profil, un contour par polygone ; numéros à la suite. *)
let contours p =
  let rec go first (p : Profile.t) =
    match Profile.view p with
    | Polygon ps when List.length ps >= 3 ->
        let sides = match Profile.sides p with [] -> List.map (fun _ -> "") ps | l -> l in
        [ List.combine (vertex_names first sides) ps ]
    | Polygon _ | Circle _ | Offset _ -> []
    | Union (a, b) | Intersection (a, b) | Difference (a, b) ->
        let l = go first a in
        l @ go (first + List.length (List.concat l)) b
    | Translate (d, q) -> List.map (List.map (fun (n, v) -> (n, V2.add d v))) (go first q)
    | Rotate (deg, q) -> List.map (List.map (fun (n, v) -> (n, V2.rotate ~deg v))) (go first q)
  in
  go 0 p

(* Contours arrondis par [Profile.offset] : pas de sommet à nommer, un nom par contour. *)
let rounded p =
  let rec go (p : Profile.t) =
    match Profile.view p with
    | Polygon _ | Circle _ -> []
    | Offset _ -> Option.to_list (Loft.outline ~segments:72 p)
    | Union (a, b) | Intersection (a, b) | Difference (a, b) -> go a @ go b
    | Translate (d, q) -> List.map (List.map (V2.add d)) (go q)
    | Rotate (deg, q) -> List.map (List.map (V2.rotate ~deg)) (go q)
  in
  List.mapi (fun i -> List.map (fun v -> (Printf.sprintf "r%d" i, v))) (go p)
