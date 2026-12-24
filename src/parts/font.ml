open Geom

type align = Left | Center | Right

type t = {
  data : string;
  glyf : int;  (* début de la table des contours *)
  loca : int -> int;  (* décalage d'un glyphe dans [glyf] *)
  glyphs : int;
  index : int -> int;  (* point de code -> glyphe ; 0 : absent *)
  advance : int -> int;
  cap : float;  (* hauteur des capitales, en unités de la police, comme les suivantes *)
  spacing : float;  (* interligne *)
}

let fail m = invalid_arg ("Font : " ^ m)

(* ---------- Lecture ---------- *)

let u8 s i = Char.code s.[i]
let u16 s i = String.get_uint16_be s i
let i16 s i = String.get_int16_be s i
let u32 s i = (u16 s i lsl 16) lor u16 s (i + 2)

let tables s =
  let tag = String.sub s 0 4 in
  if tag = "OTTO" then fail "police à contours PostScript (.otf) ; il faut une police TrueType (.ttf)";
  if tag = "ttcf" then fail "collection de polices (.ttc) ; il faut un fichier .ttf";
  if tag = "wOFF" || tag = "wOF2" then fail "police compressée pour le web ; il faut un fichier .ttf";
  if tag <> "\000\001\000\000" && tag <> "true" then fail "ce n'est pas un fichier .ttf";
  let l = List.init (u16 s 4) (fun i -> let e = 12 + (16 * i) in (String.sub s e 4, u32 s (e + 8))) in
  fun name -> match List.assoc_opt name l with Some o -> o | None -> fail (Printf.sprintf "table « %s » absente" name)

(* Table Unicode : format 12 (tous les plans) si la police l'a, sinon 4. *)
let cmap s o =
  let subs = List.init (u16 s (o + 2)) (fun i -> let e = o + 4 + (8 * i) in ((u16 s e, u16 s (e + 2)), o + u32 s (e + 4))) in
  let unicode = List.filter (fun ((p, e), _) -> p = 0 || (p = 3 && (e = 1 || e = 10))) subs in
  let find f = List.find_opt (fun (_, o) -> u16 s o = f) unicode in
  match (find 12, find 4) with
  | Some (_, o), _ ->
      let n = u32 s (o + 12) in
      let rec go lo hi c =
        if lo >= hi then 0
        else
          let mid = (lo + hi) / 2 in
          let e = o + 16 + (12 * mid) in
          if c < u32 s e then go lo mid c else if c > u32 s (e + 4) then go (mid + 1) hi c else u32 s (e + 8) + c - u32 s e
      in
      go 0 n
  | None, Some (_, o) ->
      let n = u16 s (o + 6) / 2 in
      let ends = o + 14 in
      let starts = ends + (2 * n) + 2 in
      let deltas = starts + (2 * n) in
      let ranges = deltas + (2 * n) in
      fun c ->
        let rec go i =
          if i >= n || c > 0xFFFF then 0
          else if c > u16 s (ends + (2 * i)) then go (i + 1)
          else
            let start = u16 s (starts + (2 * i)) and range = u16 s (ranges + (2 * i)) in
            if c < start then 0
            else
              let g = if range = 0 then c else u16 s (ranges + (2 * i) + range + (2 * (c - start))) in
              if g = 0 then 0 else (g + u16 s (deltas + (2 * i))) land 0xFFFF
        in
        go 0
  | None, None -> fail "pas de table de caractères Unicode"

(* ---------- Contours, en unités de la police ---------- *)

type point = { on : bool; p : V2.t }

let simple s o n =
  let ends = Array.init n (fun i -> u16 s (o + 10 + (2 * i))) in
  let count = ends.(n - 1) + 1 in
  let pos = ref (o + 12 + (2 * n) + u16 s (o + 10 + (2 * n))) in
  let byte () = let b = u8 s !pos in incr pos; b in
  let flags = Array.make count 0 in
  let i = ref 0 in
  while !i < count do
    let f = byte () in
    let times = if f land 8 <> 0 then byte () else 0 in
    for k = !i to min (count - 1) (!i + times) do flags.(k) <- f done;
    i := !i + times + 1
  done;
  (* Écarts successifs : un octet et un bit de signe, ou deux octets, ou rien (inchangé). *)
  let axis short same =
    let v = ref 0 in
    Array.map
      (fun f ->
        if f land short <> 0 then (let d = byte () in v := if f land same <> 0 then !v + d else !v - d)
        else if f land same = 0 then (v := !v + i16 s !pos; pos := !pos + 2);
        float !v)
      flags
  in
  let xs = axis 2 16 in
  let ys = axis 4 32 in
  List.init n (fun k ->
      let first = if k = 0 then 0 else ends.(k - 1) + 1 in
      List.init (ends.(k) - first + 1) (fun j -> let q = first + j in { on = flags.(q) land 1 <> 0; p = V2.v xs.(q) ys.(q) }))

(* [parts] : morceaux encore permis. Des glyphes composés les uns des autres, à quelques étages,
   en demanderaient des milliards ; un vrai glyphe en a moins de dix. *)
let rec contours ?(depth = 0) ?(parts = ref 1000) f g =
  let s = f.data in
  if g < 0 || g >= f.glyphs || f.loca g = f.loca (g + 1) then []
  else
    let o = f.glyf + f.loca g in
    let n = i16 s o in
    if n > 0 then simple s o n else if n = 0 then [] else if depth > 8 then fail "glyphe composé de lui-même" else composite f depth parts (o + 10)

(* Une lettre et son accent : d'autres glyphes, déplacés et mis à l'échelle. *)
and composite f depth parts o =
  decr parts;
  if !parts < 0 then fail "glyphe composé de trop de morceaux";
  let s = f.data in
  let flags = u16 s o and g = u16 s (o + 2) in
  let has b = flags land b <> 0 in
  let i8 i = String.get_int8 s i in
  let dx, dy, o = if has 1 then (i16 s (o + 4), i16 s (o + 6), o + 8) else (i8 (o + 4), i8 (o + 5), o + 6) in
  let dx, dy = if has 2 then (float dx, float dy) else (0., 0.) in
  let r i = float (i16 s i) /. 16384. in
  let (a, b, c, d), o =
    if has 8 then ((r o, 0., 0., r o), o + 2)
    else if has 0x40 then ((r o, 0., 0., r (o + 2)), o + 4)
    else if has 0x80 then ((r o, r (o + 2), r (o + 4), r (o + 6)), o + 8)
    else ((1., 0., 0., 1.), o)
  in
  let move q = { q with p = V2.v ((a *. q.p.V2.x) +. (c *. q.p.V2.y) +. dx) ((b *. q.p.V2.x) +. (d *. q.p.V2.y) +. dy) } in
  let part = List.map (List.map move) (contours ~depth:(depth + 1) ~parts f g) in
  if has 0x20 then part @ composite f depth parts o else part

let top f g = List.fold_left (List.fold_left (fun m q -> Float.max m q.p.V2.y)) 0. (contours f g)

let of_string s =
  try
    let table = tables s in
    let head = table "head" and hhea = table "hhea" and hmtx = table "hmtx" and loca = table "loca" in
    let glyphs = u16 s (table "maxp" + 4) and metrics = u16 s (hhea + 34) in
    let f =
      { data = s; glyf = table "glyf"; glyphs;
        loca = (if i16 s (head + 50) = 0 then fun g -> 2 * u16 s (loca + (2 * g)) else fun g -> u32 s (loca + (4 * g)));
        index = cmap s (table "cmap"); advance = (fun g -> u16 s (hmtx + (4 * min g (metrics - 1)))); cap = 0.;
        spacing = float (i16 s (hhea + 4) - i16 s (hhea + 6) + i16 s (hhea + 8)) }
    in
    let em = float (u16 s (head + 18)) in
    let h = top f (f.index (Char.code 'H')) in
    { f with cap = (if h > 0. then h else 0.7 *. em); spacing = (if f.spacing > 0. then f.spacing else 1.2 *. em) }
  with Invalid_argument m when not (String.length m > 4 && String.sub m 0 4 = "Font") -> fail "fichier abîmé ou tronqué"

let of_file path =
  let ic = open_in_bin path in
  Fun.protect ~finally:(fun () -> close_in ic) (fun () -> of_string (really_input_string ic (in_channel_length ic)))

(* ---------- Mise en page ---------- *)

let codes s =
  let rec go i = if i >= String.length s then [] else let d = String.get_utf_8_uchar s i in Uchar.to_int (Uchar.utf_decode_uchar d) :: go (i + Uchar.utf_decode_length d) in
  List.filter (fun c -> c <> 13) (go 0)

let lines s = List.map codes (String.split_on_char '\n' s)
let scale f size = size /. f.cap
let line_width k f l = List.fold_left (fun w c -> w +. (k *. float (f.advance (f.index c)))) 0. l

let check ?(line = 1.) size = if not (size > 0.) then fail "hauteur nulle ou négative" else if not (line > 0.) then fail "interligne nul ou négatif"

let width ~size f s =
  check size;
  List.fold_left (fun w l -> Float.max w (line_width (scale f size) f l)) 0. (lines s)

let height ?(line = 1.) ~size f s =
  check ~line size;
  size +. (float (List.length (lines s) - 1) *. line *. scale f size *. f.spacing)

(* Contour en mm : entre deux points hors courbe, le milieu est sur la courbe ; chaque arc de
   parabole est coupé en cordes à [tol] près. *)
let tol = 0.01

let flatten k pts =
  let pts = List.map (fun q -> { q with p = V2.scale k q.p }) pts in
  let mid a b = V2.scale 0.5 (V2.add a b) in
  let rec full = function
    | a :: (b :: _ as r) when (not a.on) && not b.on -> a :: { on = true; p = mid a.p b.p } :: full r
    | a :: r -> a :: full r
    | [] -> []
  in
  let arc a c b =
    let sag = V2.norm (V2.add (V2.sub a (V2.scale 2. c)) b) /. 4. in
    let n = max 1 (int_of_float (Float.ceil (sqrt (sag /. tol)))) in
    List.init n (fun i ->
        let t = float (i + 1) /. float n in
        let u = 1. -. t in
        V2.add (V2.add (V2.scale (u *. u) a) (V2.scale (2. *. u *. t) c)) (V2.scale (t *. t) b))
  in
  let rec go a = function
    | c :: b :: r when not c.on -> arc a c.p b.p @ go b.p r
    | b :: r -> b.p :: go b.p r
    | [] -> []
  in
  (* Boucle fermée sur son premier point, puis tournée pour partir d'un point de la courbe. *)
  let rec from_on seen = function a :: r when not a.on -> from_on (a :: seen) r | l -> l @ List.rev seen in
  match pts with
  | [] | [ _ ] -> []
  | first :: _ -> (
      let loop = List.tl (List.rev (full (pts @ [ first ]))) in
      match from_on [] (List.rev loop) with start :: rest -> go start.p (rest @ [ start ]) | [] -> [])

let area = function
  | [] -> 0.
  | first :: _ as l ->
      let rec go = function a :: (b :: _ as r) -> V2.cross a b +. go r | [ a ] -> V2.cross a first | [] -> 0. in
      go l /. 2.

(* Un glyphe : du plus grand contour au plus petit, plein s'il tourne comme le premier, trou sinon. *)
let glyph k f g =
  let l = List.map (fun c -> let c = flatten k c in (area c, c)) (contours f g) in
  let l = List.filter (fun (a, _) -> Float.abs a > 1e-6) l in
  match List.stable_sort (fun (a, _) (b, _) -> compare (Float.abs b) (Float.abs a)) l with
  | [] -> None
  | (a0, first) :: rest ->
      let add p (a, c) = (if a *. a0 > 0. then Cad.Profile.union else Cad.Profile.difference) p (Cad.Profile.polygon c) in
      Some (List.fold_left add (Cad.Profile.polygon first) rest)

let profile ?(center = false) ?(align = Left) ?(line = 1.) ~size f s =
  check ~line size;
  let k = scale f size and ls = lines s in
  let w = width ~size f s and last = List.length ls - 1 in
  let x0, y0 = if center then (-.w /. 2., -.height ~line ~size f s /. 2.) else (0., 0.) in
  let seen = Hashtbl.create 16 in
  let shape g = match Hashtbl.find_opt seen g with Some p -> p | None -> let p = glyph k f g in Hashtbl.add seen g p; p in
  let row i l =
    let slack = w -. line_width k f l in
    let x = x0 +. (match align with Left -> 0. | Center -> slack /. 2. | Right -> slack) in
    let y = y0 +. (float (last - i) *. line *. k *. f.spacing) in
    let place (x, out) c =
      let g = f.index c in
      let out = match shape g with None -> out | Some p -> Cad.Profile.translate (V2.v x y) p :: out in
      (x +. (k *. float (f.advance g)), out)
    in
    List.rev (snd (List.fold_left place (x, []) l))
  in
  match List.concat (List.mapi row ls) with [] -> Cad.Profile.polygon [] | p :: r -> List.fold_left Cad.Profile.union p r
