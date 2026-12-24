open Geom

let p x y = V2.v x y

(* Glyphes sur une grille 4 × 6 (y vers le haut) : listes de lignes brisées. *)
let o = [ p 1. 0.; p 0. 1.; p 0. 5.; p 1. 6.; p 3. 6.; p 4. 5.; p 4. 1.; p 3. 0.; p 1. 0. ]
let pb = [ p 0. 0.; p 0. 6.; p 3. 6.; p 4. 5.; p 4. 4.; p 3. 3.; p 0. 3. ]
let qmark = [ [ p 0. 5.; p 1. 6.; p 3. 6.; p 4. 5.; p 4. 4.; p 2. 2.5; p 2. 1.5 ]; [ p 2. 0. ] ]

let glyph = function
  | 'A' -> [ [ p 0. 0.; p 2. 6.; p 4. 0. ]; [ p (2. /. 3.) 2.; p (10. /. 3.) 2. ] ]
  | 'B' -> [ pb; [ p 3. 3.; p 4. 2.; p 4. 1.; p 3. 0.; p 0. 0. ] ]
  | 'C' -> [ [ p 4. 5.; p 3. 6.; p 1. 6.; p 0. 5.; p 0. 1.; p 1. 0.; p 3. 0.; p 4. 1. ] ]
  | 'D' -> [ [ p 0. 0.; p 0. 6.; p 2. 6.; p 4. 4.; p 4. 2.; p 2. 0.; p 0. 0. ] ]
  | 'E' -> [ [ p 4. 6.; p 0. 6.; p 0. 0.; p 4. 0. ]; [ p 0. 3.; p 3. 3. ] ]
  | 'F' -> [ [ p 4. 6.; p 0. 6.; p 0. 0. ]; [ p 0. 3.; p 3. 3. ] ]
  | 'G' -> [ [ p 4. 5.; p 3. 6.; p 1. 6.; p 0. 5.; p 0. 1.; p 1. 0.; p 3. 0.; p 4. 1.; p 4. 3.; p 2. 3. ] ]
  | 'H' -> [ [ p 0. 0.; p 0. 6. ]; [ p 4. 0.; p 4. 6. ]; [ p 0. 3.; p 4. 3. ] ]
  | 'I' -> [ [ p 1. 6.; p 3. 6. ]; [ p 2. 6.; p 2. 0. ]; [ p 1. 0.; p 3. 0. ] ]
  | 'J' -> [ [ p 4. 6.; p 4. 1.; p 3. 0.; p 1. 0.; p 0. 1. ] ]
  | 'K' -> [ [ p 0. 0.; p 0. 6. ]; [ p 4. 6.; p 0. 2. ]; [ p 1. 3.; p 4. 0. ] ]
  | 'L' -> [ [ p 0. 6.; p 0. 0.; p 4. 0. ] ]
  | 'M' -> [ [ p 0. 0.; p 0. 6.; p 2. 3.; p 4. 6.; p 4. 0. ] ]
  | 'N' -> [ [ p 0. 0.; p 0. 6.; p 4. 0.; p 4. 6. ] ]
  | 'O' -> [ o ]
  | 'P' -> [ pb ]
  | 'Q' -> [ o; [ p 2. 2.; p 4. 0. ] ]
  | 'R' -> [ pb; [ p 2. 3.; p 4. 0. ] ]
  | 'S' -> [ [ p 4. 5.; p 3. 6.; p 1. 6.; p 0. 5.; p 0. 4.; p 1. 3.; p 3. 3.; p 4. 2.; p 4. 1.; p 3. 0.; p 1. 0.; p 0. 1. ] ]
  | 'T' -> [ [ p 0. 6.; p 4. 6. ]; [ p 2. 6.; p 2. 0. ] ]
  | 'U' -> [ [ p 0. 6.; p 0. 1.; p 1. 0.; p 3. 0.; p 4. 1.; p 4. 6. ] ]
  | 'V' -> [ [ p 0. 6.; p 2. 0.; p 4. 6. ] ]
  | 'W' -> [ [ p 0. 6.; p 1. 0.; p 2. 3.; p 3. 0.; p 4. 6. ] ]
  | 'X' -> [ [ p 0. 0.; p 4. 6. ]; [ p 0. 6.; p 4. 0. ] ]
  | 'Y' -> [ [ p 0. 6.; p 2. 3.; p 4. 6. ]; [ p 2. 3.; p 2. 0. ] ]
  | 'Z' -> [ [ p 0. 6.; p 4. 6.; p 0. 0.; p 4. 0. ] ]
  | '0' -> [ o; [ p 0. 1.; p 4. 5. ] ]
  | '1' -> [ [ p 1. 5.; p 2. 6.; p 2. 0. ]; [ p 1. 0.; p 3. 0. ] ]
  | '2' -> [ [ p 0. 5.; p 1. 6.; p 3. 6.; p 4. 5.; p 4. 4.; p 0. 0.; p 4. 0. ] ]
  | '3' -> [ [ p 0. 5.; p 1. 6.; p 3. 6.; p 4. 5.; p 4. 4.; p 3. 3.; p 4. 2.; p 4. 1.; p 3. 0.; p 1. 0.; p 0. 1. ]; [ p 1. 3.; p 3. 3. ] ]
  | '4' -> [ [ p 3. 0.; p 3. 6.; p 0. 2.; p 4. 2. ] ]
  | '5' -> [ [ p 4. 6.; p 0. 6.; p 0. 3.; p 3. 3.; p 4. 2.; p 4. 1.; p 3. 0.; p 0. 0. ] ]
  | '6' -> [ [ p 3. 6.; p 1. 6.; p 0. 5.; p 0. 1.; p 1. 0.; p 3. 0.; p 4. 1.; p 4. 2.; p 3. 3.; p 0. 3. ] ]
  | '7' -> [ [ p 0. 6.; p 4. 6.; p 1. 0. ] ]
  | '8' -> [ [ p 1. 3.; p 0. 4.; p 0. 5.; p 1. 6.; p 3. 6.; p 4. 5.; p 4. 4.; p 3. 3.; p 1. 3.; p 0. 2.; p 0. 1.; p 1. 0.; p 3. 0.; p 4. 1.; p 4. 2.; p 3. 3. ] ]
  | '9' -> [ [ p 4. 3.; p 1. 3.; p 0. 4.; p 0. 5.; p 1. 6.; p 3. 6.; p 4. 5.; p 4. 1.; p 3. 0.; p 1. 0. ] ]
  | ' ' -> []
  | '-' -> [ [ p 1. 3.; p 3. 3. ] ]
  | '+' -> [ [ p 0.5 3.; p 3.5 3. ]; [ p 2. 1.5; p 2. 4.5 ] ]
  | '=' -> [ [ p 0.5 2.; p 3.5 2. ]; [ p 0.5 4.; p 3.5 4. ] ]
  | '.' -> [ [ p 2. 0. ] ]
  | ':' -> [ [ p 2. 1. ]; [ p 2. 5. ] ]
  | '/' -> [ [ p 0. 0.; p 4. 6. ] ]
  | '\'' -> [ [ p 2. 6.; p 2. 4.8 ] ]
  | '"' -> [ [ p 1.2 6.; p 1.2 4.8 ]; [ p 2.8 6.; p 2.8 4.8 ] ]
  | ',' -> [ [ p 2. 0.; p 1.4 (-1.2) ] ]
  | '!' -> [ [ p 2. 6.; p 2. 2. ]; [ p 2. 0. ] ]
  | '(' -> [ [ p 3. 6.; p 1.5 4.5; p 1.5 1.5; p 3. 0. ] ]
  | ')' -> [ [ p 1. 6.; p 2.5 4.5; p 2.5 1.5; p 1. 0. ] ]
  | '_' -> [ [ p 0. 0.; p 4. 0. ] ]
  | '&' -> [ [ p 4. 0.; p 1. 4.; p 1. 5.; p 2. 6.; p 3. 5.; p 3. 4.; p 0. 2.; p 0. 1.; p 1. 0.; p 2. 0.; p 4. 2. ] ]
  | _ -> qmark

(* Accents, au-dessus (ou dessous) d'une capitale. *)
let grave = [ [ p 1.5 8.4; p 2.5 7.4 ] ]
let aigu = [ [ p 1.5 7.4; p 2.5 8.4 ] ]
let circonflexe = [ [ p 1. 7.4; p 2. 8.4; p 3. 7.4 ] ]
let trema = [ [ p 1. 7.6 ]; [ p 3. 7.6 ] ]
let tilde = [ [ p 0.8 7.4; p 1.6 8.; p 2.4 7.4; p 3.2 8. ] ]
let cedille = [ [ p 2. 0.; p 2. (-1.); p 1.2 (-1.6) ] ]

(* Caractère (UTF-8) vers la grille : minuscules prises en majuscules, accents gardés. *)
let glyphs u =
  let c = Uchar.to_int u in
  (* Latin-1 : les minuscules accentuées suivent leurs majuscules de 0x20. *)
  let c = if c >= 0xE0 && c <= 0xFE && c <> 0xF7 then c - 0x20 else c in
  let latin letter accents = Some (glyph letter @ accents) in
  let accented =
    match c with
    | 0xC0 -> latin 'A' grave
    | 0xC1 -> latin 'A' aigu
    | 0xC2 -> latin 'A' circonflexe
    | 0xC3 -> latin 'A' tilde
    | 0xC4 -> latin 'A' trema
    | 0xC7 -> latin 'C' cedille
    | 0xC8 -> latin 'E' grave
    | 0xC9 -> latin 'E' aigu
    | 0xCA -> latin 'E' circonflexe
    | 0xCB -> latin 'E' trema
    | 0xCC -> latin 'I' grave
    | 0xCD -> latin 'I' aigu
    | 0xCE -> latin 'I' circonflexe
    | 0xCF -> latin 'I' trema
    | 0xD1 -> latin 'N' tilde
    | 0xD2 -> latin 'O' grave
    | 0xD3 -> latin 'O' aigu
    | 0xD4 -> latin 'O' circonflexe
    | 0xD5 -> latin 'O' tilde
    | 0xD6 -> latin 'O' trema
    | 0xD9 -> latin 'U' grave
    | 0xDA -> latin 'U' aigu
    | 0xDB -> latin 'U' circonflexe
    | 0xDC -> latin 'U' trema
    | 0x2019 -> latin '\'' []
    | _ -> None
  in
  match accented with
  | Some g -> g
  | None -> glyph (if c < 128 then Char.uppercase_ascii (Char.chr c) else '?')

let chars s =
  let rec go i acc =
    if i >= String.length s then List.rev acc
    else
      let d = String.get_utf_8_uchar s i in
      go (i + Uchar.utf_decode_length d) (glyphs (Uchar.utf_decode_uchar d) :: acc)
  in
  go 0 []

(* Avance de 6 pour des lettres larges de 4 : à 5, les traits de deux voisines se touchaient presque
   (0,2 mm à 10 mm de haut) et se soudaient à l'impression. *)
let advance = 6.

(* Interligne : l'accent d'une ligne (8,4) touche presque la cédille de celle du dessus (-1,6). *)
let leading = 11.
let rows s = List.map chars (String.split_on_char '\n' s)

let strokes s =
  let rows = rows s in
  let row j r =
    let y = leading *. float (List.length rows - 1 - j) in
    List.concat (List.mapi (fun i g -> List.map (List.map (fun q -> V2.add q (V2.v (advance *. float i) y))) g) r)
  in
  List.concat (List.mapi row rows)

let width ~size s =
  let n = List.fold_left (fun n r -> max n (List.length r)) 0 (rows s) in
  if n = 0 then 0. else ((advance *. float n) -. 2.) *. size /. 6.

let height ~size s = size *. (1. +. (leading /. 6. *. float (List.length (rows s) - 1)))

(* Rectangle d'épaisseur w autour du segment [a, b], bouts carrés (sens direct). *)
let bar w a b =
  let d = V2.sub b a in
  let u = if V2.norm d < 1e-12 then V2.v 1. 0. else V2.normalize d in
  let n = V2.v (-.u.y) u.x and h = w /. 2. in
  let a' = V2.sub a (V2.scale h u) and b' = V2.add b (V2.scale h u) in
  Cad.Profile.polygon
    [ V2.sub a' (V2.scale h n); V2.sub b' (V2.scale h n); V2.add b' (V2.scale h n); V2.add a' (V2.scale h n) ]

let profile ?(center = false) ?stroke ~size s =
  if size <= 0. then invalid_arg "Text.profile : size <= 0";
  let w = match stroke with Some w -> w | None -> size /. 7. in
  if w <= 0. then invalid_arg "Text.profile : stroke <= 0";
  let k = size /. 6. in
  let shift = if center then V2.v (-.width ~size s /. 2.) (-.height ~size s /. 2.) else V2.zero in
  let pt q = V2.add (V2.scale k q) shift in
  let bars =
    List.concat_map
      (function
        | [ q ] -> [ bar w (pt q) (pt q) ]
        | l -> List.concat (List.mapi (fun i q -> match List.nth_opt l (i + 1) with Some r -> [ bar w (pt q) (pt r) ] | None -> []) l))
      (strokes s)
  in
  match bars with [] -> Cad.Profile.polygon [] | b :: rest -> List.fold_left Cad.Profile.union b rest

let on_cylinder ?stroke ?(cut = false) ?(turn = 0.) ~r ~depth ~size s =
  let fail m = invalid_arg ("Text.on_cylinder : " ^ m) in
  let w = match stroke with Some w -> w | None -> size /. 7. in
  if not (r > 0. && depth > 0. && size > 0. && w > 0.) then fail "cote négative ou nulle";
  if cut && depth >= r then fail "gravure plus profonde que le rayon";
  let k = size /. 6. in
  let shift = V2.v (-.width ~size s /. 2.) (-.height ~size s /. 2.) in
  let pt q = V2.rotate ~deg:turn (V2.add (V2.scale k q) shift) in
  (* L'arbre est à facettes : [play] couvre l'écart entre ses cordes et le cylindre. *)
  let play = 0.01 +. (0.004 *. r) in
  let r0, r1 = if cut then (r -. depth, r +. play) else (Float.max (r /. 2.) (r -. play), r +. depth) in
  let step = r *. Float.pi /. 36. in
  let wrap rad (q : V2.t) =
    let a = q.x /. r in
    if Float.abs a > Float.pi then fail "texte de plus d'un tour";
    V3.v (rad *. Float.cos a) (rad *. Float.sin a) q.y
  in
  (* Trait de a à b, bouts carrés : anneaux en travers du trait, redécoupés tous les 5°. *)
  let bar a b =
    let d = V2.sub b a in
    let u = if V2.norm d < 1e-12 then V2.v 1. 0. else V2.normalize d in
    let n = V2.v (-.u.y) u.x in
    let a = V2.sub a (V2.scale (w /. 2.) u) and len = V2.norm d +. w in
    let pieces l = max 1 (int_of_float (Float.ceil (l /. step))) in
    let along = pieces len and across = pieces w in
    let side f = List.init (across + 1) (fun j -> f ((float j /. float across) -. 0.5)) in
    let flat = Array.of_list (side (fun t -> V2.v (t *. w) r0) @ List.rev (side (fun t -> V2.v (t *. w) r1))) in
    let ring i =
      let c = V2.add a (V2.scale (len *. float i /. float along) u) in
      Array.map (fun (p : V2.t) -> wrap p.y (V2.add c (V2.scale p.x n))) flat
    in
    Swept.skin ~first:flat ~last:flat (List.init (along + 1) ring)
  in
  let rec bars = function [ q ] -> [ bar (pt q) (pt q) ] | a :: (b :: rest as l) -> bar (pt a) (pt b) :: (if rest = [] then [] else bars l) | [] -> [] in
  Cad.Shape.union (List.concat_map bars (strokes s))
