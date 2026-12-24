open Geom

type plane = { normal : V3.t; point : V3.t }

let flip p = { p with normal = V3.neg p.normal }
let pl n p = { normal = V3.normalize n; point = p }

(* Côtés des polygones d'un profil : nom, normale sortante dans le plan du profil, départ, arrivée.
   [exact] : [u] et [w] sont les bouts du côté ; faux pour un contour décalé ([Offset]), où ils
   donnent la droite qui porte le côté mais pas ses bouts (coins arrondis ou recoupés). *)
type side = { name : string; m : V2.t; u : V2.t; w : V2.t; exact : bool; crossed : bool Lazy.t (* le contour se croise *) }

let rec sides sign (p : Profile.t) =
  match Profile.view p with
  | Polygon ps ->
      let a = Array.of_list ps and n = List.length ps in
      if n < 3 then []
      else
        let area = ref 0. in
        Array.iteri (fun i u -> area := !area +. V2.cross u a.((i + 1) mod n)) a;
        let s = if !area >= 0. then sign else -.sign in
        let crossed = lazy (Loft.crosses ps) in
        let names = match Profile.sides p with [] -> Array.init n (Printf.sprintf "c%d") | l -> Array.of_list l in
        List.init n (fun i ->
            let u = a.(i) and w = a.((i + 1) mod n) in
            let d = V2.sub w u in
            { name = names.(i); m = V2.v (s *. d.y) (-.s *. d.x); u; w; exact = true; crossed })
        |> List.filter (fun e -> V2.norm e.m > 1e-12)
  | Union (a, b) | Intersection (a, b) -> sides sign a @ sides sign b
  | Difference (a, b) -> sides sign a @ sides (-.sign) b
  | Translate (d, q) -> List.map (fun e -> { e with u = V2.add e.u d; w = V2.add e.w d }) (sides sign q)
  | Rotate (deg, q) ->
      let t = V2.rotate ~deg in
      List.map (fun e -> { e with m = t e.m; u = t e.u; w = t e.w }) (sides sign q)
  | Offset (k, q) ->
      (* Matière élargie de k : chaque côté avance de k le long de sa normale sortante. *)
      List.map (fun e ->
          let d = V2.scale (sign *. k /. V2.norm e.m) e.m in
          { e with name = (if e.name = "" then "" else "decale:" ^ e.name); u = V2.add e.u d; w = V2.add e.w d; exact = false })
        (sides sign q)
  | Circle _ -> []

let transform f p = { normal = V3.normalize (Frame.apply_dir f p.normal); point = Frame.apply f p.point }

(* Étape désactivée : son solide d'origine, pour que ce qui est posé dessus reste en place. *)
let source s = Option.value ~default:s (Shape.original s)
let is_empty s = match Shape.view s with Empty -> true | _ -> false

(* Face de l'arbre ; [live] : pas dans une étape désactivée. Les noms comptent les deux, pour ne pas
   changer de face quand on désactive une étape ; les numéros, seulement les vivantes. *)
type face = { n : string; p : plane; live : bool; crossed : bool Lazy.t }

let face (n, p) = { n; p; live = true; crossed = lazy false }
let under tag l = List.map (fun x -> if x.n = "" then x else { x with n = tag ^ "/" ^ x.n }) l
let on_planes f l = List.map (fun x -> { x with p = f x.p }) l

(* Faces nommées. [offset] : seulement les flancs d'un profil décalé, listés après toutes les autres
   (voir [named]) pour ne pas déplacer leurs numéros. *)
let rec faces offset (s : Shape.t) =
  match Shape.original s with
  | Some o -> List.map (fun x -> { x with live = false }) (faces offset o)
  | None -> node offset s

and node offset s =
  let own l = if offset then [] else List.map face l in
  match Shape.view s with
  | Cube { size; center } ->
      let o = if center then V3.scale (-0.5) size else V3.zero in
      let hi = V3.add o size in
      own [ ("bas", pl (V3.neg V3.ez) o); ("haut", pl V3.ez hi); ("avant", pl (V3.neg V3.ey) o);
          ("arriere", pl V3.ey hi); ("gauche", pl (V3.neg V3.ex) o); ("droite", pl V3.ex hi) ]
  | Cylinder { h; center; _ } ->
      let z0 = if center then -.h /. 2. else 0. in
      own [ ("bas", pl (V3.neg V3.ez) (V3.v 0. 0. z0)); ("haut", pl V3.ez (V3.v 0. 0. (z0 +. h))) ]
  | Extrude { profile; h; twist; scale_top; taper } ->
      let ends = own [ ("bas", pl (V3.neg V3.ez) V3.zero); ("haut", pl V3.ez (V3.v 0. 0. h)) ] in
      if twist <> 0. || scale_top <> 1. || taper <> 0. then ends
      else ends @ List.map (fun { name; m; u; crossed; _ } -> { (face (name, pl (V3.v m.x m.y 0.) (V3.v u.x u.y 0.))) with crossed }) (List.filter (fun e -> e.exact <> offset) (sides 1. profile))
  | Revolve { profile; deg } ->
      (* Le profil (x, y) tourne autour de z : un côté parallèle à x balaie un plan z = y. *)
      let flat { name; m; u; _ } =
        if Float.abs m.x < 1e-9 *. Float.abs m.y then Some (name, pl (V3.v 0. 0. m.y) (V3.v 0. 0. u.y)) else None
      in
      let a = deg *. Float.pi /. 180. in
      List.map face @@ List.filter_map flat (List.filter (fun e -> e.exact <> offset) (sides 1. profile))
      @ (if offset || Float.abs deg >= 360. then []
         else
           (* Angle négatif : la matière est de l'autre côté des deux plans de bout. *)
           let out v = if deg < 0. then V3.neg v else v in
           [ ("debut", pl (out (V3.neg V3.ey)) V3.zero); ("fin", pl (out (V3.v (-.sin a) (cos a) 0.)) V3.zero) ])
  | Loft { sections = (f0, _) :: _ as l; _ } ->
      let n = List.length l in
      let org i = Frame.origin (fst (List.nth l i)) in
      (* Sens de parcours : les plans peuvent être empilés contre leur normale. *)
      let out f d = let z = Frame.z_axis f in if V3.dot z d < 0. then V3.neg z else z in
      let f1, _ = List.nth l (n - 1) in
      if offset || n < 2 then []
      else
        List.map face [ ("debut", pl (V3.neg (out f0 (V3.sub (org 1) (org 0)))) (Frame.origin f0));
          ("fin", pl (out f1 (V3.sub (org (n - 1)) (org (n - 2)))) (Frame.origin f1)) ]
  | Cavity { t; openings; body } ->
      let is_open p =
        List.exists (fun f -> let z = V3.normalize (Frame.z_axis f) in
          V3.dot z p.normal > 0.99999 && Float.abs (V3.dot z (V3.sub p.point (Frame.origin f))) < 1e-3) openings
      in
      on_planes (fun p -> { p with point = V3.add p.point (V3.scale (if is_open p then Hollow.overshoot else -.t) p.normal) }) (faces offset body)
  | Rib { t; on; from; upto; _ } ->
      let d = V2.sub upto from in
      own @@ List.map (fun (n, p) -> (n, transform on p))
        [ ("bas", pl (V3.neg V3.ez) (V3.v 0. 0. (-.t /. 2.))); ("haut", pl V3.ez (V3.v 0. 0. (t /. 2.)));
          ("ligne", pl (V3.v d.y (-.d.x) 0.) (V3.v from.x from.y 0.)) ]
  | Union (a, b) | Intersection (a, b) -> under "g" (faces offset a) @ under "d" (faces offset b)
  | Difference (a, b) -> under "g" (faces offset a) @ under "d" (on_planes flip (faces offset b))
  | Place (f, c) -> on_planes (transform f) (faces offset c)
  | Mirror (m, c) ->
      let m = V3.normalize m in
      let refl v = V3.sub v (V3.scale (2. *. V3.dot v m) m) in
      on_planes (fun p -> { normal = refl p.normal; point = refl p.point }) (faces offset c)
  | Scale (k, c) ->
      if k.x = 0. || k.y = 0. || k.z = 0. then []
      else
        let mul (v : V3.t) = V3.v (k.x *. v.x) (k.y *. v.y) (k.z *. v.z) in
        let div (v : V3.t) = V3.v (v.x /. k.x) (v.y /. k.y) (v.z /. k.z) in
        (* normale : par la transposée inverse ; elle reste sortante, même retournée *)
        on_planes (fun p -> { normal = V3.normalize (div p.normal); point = mul p.point }) (faces offset c)
  | Empty | Sphere _ | Loft { sections = []; _ } | Sweep _ | Mesh _ -> []

let named s = faces false s @ faces true s
let planes s = List.filter_map (fun x -> if x.live then Some x.p else None) (named s)
let same ?(eps = 1e-4) p q = V3.dist p.normal q.normal < eps && Float.abs (V3.dot q.normal (V3.sub q.point p.point)) < eps

let frame_of_plane p =
  let n = V3.normalize p.normal in
  let origin = V3.scale (V3.dot n p.point) n in
  let x =
    if Float.abs n.z < 0.9 then
      let up = V3.normalize (V3.sub V3.ez (V3.scale n.z n)) in
      V3.cross up n
    else V3.sub V3.ex (V3.scale n.x n)
  in
  Frame.make ~origin ~x ~z:n

let frame s k =
  let s = source s in
  if is_empty s then Frame.world
  else
  match List.nth_opt (planes s) k with
  | Some p when k >= 0 -> frame_of_plane p
  | _ -> invalid_arg (Printf.sprintf "Face.frame : pas de face %d" k)

let distance f s k =
  let s = source s in
  if is_empty s then 0.
  else
  match List.nth_opt (planes s) k with
  | Some p when k >= 0 -> V3.dot (V3.sub p.point (Frame.origin f)) (Frame.z_axis f)
  | _ -> invalid_arg (Printf.sprintf "Face.distance : pas de face %d" k)

let find ?(eps = 1e-4) s q =
  let n = V3.normalize q.normal in
  let rec go i = function
    | [] -> None
    | p :: r ->
        if same ~eps p { q with normal = n } then Some i else go (i + 1) r
  in
  go 0 (planes s)

(* ---------- Sommets ---------- *)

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

let numbered l = [ List.mapi (fun i v -> (string_of_int i, v)) l ]

(* Contours des faces, sommets nommés, dans l'ordre de [named]. *)
let rec own_outlines (s : Shape.t) : (string * V3.t) list list list =
  match Shape.original s with Some o -> own_outlines o | None ->
  let map f = List.map (List.map (List.map (fun (n, v) -> (n, f v)))) in
  match Shape.view s with
  | Cube { size; center } ->
      let o = if center then V3.scale (-0.5) size else V3.zero in
      let c i j k = V3.add o (V3.v (if i then size.x else 0.) (if j then size.y else 0.) (if k then size.z else 0.)) in
      let f = false and t = true in
      List.map numbered
        [ [ c f f f; c t f f; c t t f; c f t f ]; [ c f f t; c t f t; c t t t; c f t t ];
          [ c f f f; c t f f; c t f t; c f f t ]; [ c f t f; c t t f; c t t t; c f t t ];
          [ c f f f; c f t f; c f t t; c f f t ]; [ c t f f; c t t f; c t t t; c t f t ] ]
  | Cylinder _ -> [ []; [] ]
  | Extrude { profile; h; twist; scale_top; taper } ->
      let cs = contours profile in
      let vs = List.concat cs in
      let at z (u : V2.t) = V3.v u.x u.y z in
      let ends = List.map (fun z -> List.map (List.map (fun (n, u) -> (n, at z u))) cs) [ 0.; h ] in
      if twist <> 0. || scale_top <> 1. || taper <> 0. then ends
      else
        (* Mêmes calculs que [sides] : points égaux au bit près. Le premier nom l'emporte. *)
        let tbl = Hashtbl.create 64 in
        List.iter (fun (n, (v : V2.t)) -> if not (Hashtbl.mem tbl (v.x, v.y)) then Hashtbl.add tbl (v.x, v.y) n) vs;
        let name (u : V2.t) = Hashtbl.find tbl (u.x, u.y) in
        let flank { u; w; _ } =
          let u' = name u and w' = name w in
          [ [ (u' ^ "/bas", at 0. u); (w' ^ "/bas", at 0. w); (w' ^ "/haut", at h w); (u' ^ "/haut", at h u) ] ]
        in
        ends @ List.map flank (List.filter (fun e -> e.exact) (sides 1. profile))
  | Loft { sections = (f0, p0) :: _ as l; _ } ->
      let f1, p1 = List.nth l (List.length l - 1) in
      let pts f p = List.map (List.map (fun (n, (u : V2.t)) -> (n, Frame.apply f (V3.v u.x u.y 0.)))) (contours p) in
      if List.length l < 2 then [] else [ pts f0 p0; pts f1 p1 ]
  | Union (a, b) | Intersection (a, b) | Difference (a, b) -> own_outlines a @ own_outlines b
  | Place (f, c) -> map (Frame.apply f) (own_outlines c)
  | Mirror (m, c) ->
      let m = V3.normalize m in
      map (fun v -> V3.sub v (V3.scale (2. *. V3.dot v m) m)) (own_outlines c)
  | Scale (k, c) ->
      if k.x = 0. || k.y = 0. || k.z = 0. then []
      else map (fun (v : V3.t) -> V3.v (k.x *. v.x) (k.y *. v.y) (k.z *. v.z)) (own_outlines c)
  | Revolve _ | Cavity _ | Rib _ -> List.map (fun _ -> []) (faces false s) (* alignés sur [named] ; sommets non calculés *)
  | Empty | Sphere _ | Loft { sections = []; _ } | Sweep _ | Mesh _ -> []

let all_outlines s = own_outlines s @ List.map (fun _ -> []) (faces true s)
let all_corners s = List.map List.concat (all_outlines s)
let named_corners s = List.concat (List.map2 (fun x c -> if x.live then [ c ] else []) (named s) (all_corners s))

let corners s k =
  let s = source s in
  match List.nth_opt (named_corners s) k with
  | Some c when k >= 0 -> List.map snd c
  | _ -> invalid_arg (Printf.sprintf "Face.corners : pas de face %d" k)

let corner s k i =
  let f = frame s k in
  match List.nth_opt (corners s k) i with
  | Some v when i >= 0 -> Frame.apply (Frame.inverse f) v
  | _ -> invalid_arg (Printf.sprintf "Face.corner : pas de sommet %d sur la face %d" i k)

let corner_x s k i = (corner s k i).x
let corner_y s k i = (corner s k i).y

(* ---------- Par nom ---------- *)

let names s =
  let l = List.map (fun x -> (x.n, x.p)) (named s) and seen = Hashtbl.create 64 in
  List.iter
    (fun (n, p) ->
      match Hashtbl.find_opt seen n with
      | None -> Hashtbl.add seen n (Some p)
      | Some (Some q) when not (same q p) -> Hashtbl.replace seen n None
      | Some _ -> ())
    l;
  List.filter_map
    (fun { n; live; _ } ->
      if not live then None else Some (if n = "" then Some "" else Option.map (fun _ -> n) (Hashtbl.find seen n)))
    (named s)

let ends_with ~suffix n =
  let a = String.length n and b = String.length suffix in
  a >= b && String.sub n (a - b) b = suffix

(* « p3-p7 » coupé en deux par une encoche : un côté qui part de p3 et un côté qui arrive à p7
   dans le même plan. Ce plan passe par les deux points : c'est bien celui du côté d'origine. *)
let split_side l name =
  let path, last = match String.rindex_opt name '/' with
    | Some i -> (String.sub name 0 (i + 1), String.sub name (i + 1) (String.length name - i - 1))
    | None -> ("", name)
  in
  match String.split_on_char '-' last with
  | [ a; b ] when a <> b ->
      let touching p =
        List.filter (fun (n, _) -> List.exists (fun e -> e = n || ends_with ~suffix:("/" ^ e) n)
          (List.filter_map (fun (m, _) ->
               let base = match String.rindex_opt m '/' with Some i -> String.sub m (i + 1) (String.length m - i - 1) | None -> m in
               if List.mem p (String.split_on_char '-' base) then Some (path ^ base) else None) l)) l
      in
      let tb = touching b in
      List.filter (fun (_, p) -> List.exists (fun (_, q) -> same p q) tb) (touching a)
  | _ -> []

let locate fn s name =
  let faces = named s in
  let l = List.map (fun x -> (x.n, x.p)) faces in
  let fail why =
    let known = List.sort_uniq compare (List.filter (( <> ) "") (List.map fst l)) in
    let shown = List.filteri (fun i _ -> i < 12) known in
    invalid_arg
      (Printf.sprintf "Face.%s : %s « %s » (faces : %s%s)" fn why name (String.concat ", " shown)
         (if List.length known > 12 then ", …" else ""))
  in
  let pick = function
    | [] -> None
    | (_, p) :: r when List.for_all (fun (_, q) -> same p q) r -> Some p
    | _ -> fail "plusieurs faces"
  in
  let first = [ (fun () -> List.filter (fun (n, _) -> n = name) l);
                (fun () -> List.filter (fun (n, _) -> ends_with ~suffix:("/" ^ name) n) l);
                (fun () -> split_side l name) ] in
  if name = "" then fail "pas de face"
  else match List.find_map (fun f -> pick (f ())) first with
    | None -> fail "pas de face"
    | Some p ->
        (* Contour croisé (cotes incompatibles avec le dessin) : ses côtés n'ont plus de dehors. *)
        if List.exists (fun x -> x.p == p && Lazy.force x.crossed) faces then
          invalid_arg (Printf.sprintf "Face.%s : le contour de la face « %s » se croise avec ces cotes" fn name);
        p

let gone s = is_empty (source s)
let on s name = if gone s then Frame.world else frame_of_plane (locate "on" s name)

let at s name v =
  if gone s then Frame.translate v Frame.world
  else
    let f = frame_of_plane (locate "at" s name) in
    let l = Frame.apply (Frame.inverse f) v in
    Frame.compose f (Frame.at l.x l.y 0.)

let upto f s name =
  if gone s then 0. else V3.dot (V3.sub (locate "upto" s name).point (Frame.origin f)) (Frame.z_axis f)

let meet f s a b =
  if is_empty s then V2.zero
  else
    let inv = Frame.inverse f in
    let line name =
      let p = transform inv (locate "meet" s name) in
      (p.normal.x, p.normal.y, V3.dot p.normal p.point)
    in
    let ax, ay, ad = line a and bx, by, bd = line b in
    let det = (ax *. by) -. (ay *. bx) in
    if Float.abs det < 1e-9 then invalid_arg (Printf.sprintf "Face.meet : les faces « %s » et « %s » ne se croisent pas dans ce plan" a b)
    else V2.v (((ad *. by) -. (ay *. bd)) /. det) (((ax *. bd) -. (ad *. bx)) /. det)

let point fn s face corner =
  let p = locate fn s face in
  let l = List.combine (List.map (fun x -> (x.n, x.p)) (named s)) (all_corners s) in
  let is_named (n, _) = n = face || ends_with ~suffix:("/" ^ face) n in
  let on_plane = List.filter (fun ((_, q), _) -> same p q) l in
  let find l = List.concat_map (fun (_, cs) -> List.filter (fun (n, _) -> n = corner) cs) l in
  let own = List.filter (fun (f, _) -> is_named f) on_plane in
  let fail why =
    invalid_arg
      (Printf.sprintf "Face.%s : %s « %s » sur la face « %s » (sommets : %s)" fn why corner face
         (String.concat ", " (List.sort_uniq compare (List.concat_map (fun (_, cs) -> List.map fst cs) on_plane))))
  in
  match (match find own with [] -> find on_plane | l -> l) with
  | [] -> fail "pas de sommet"
  | (_, v) :: r ->
      if List.for_all (fun (_, w) -> V3.dist v w < 1e-6) r then Frame.apply (Frame.inverse (frame_of_plane p)) v
      else fail "plusieurs sommets"

let point_x s face corner = if gone s then 0. else (point "point_x" s face corner).x
let point_y s face corner = if gone s then 0. else (point "point_y" s face corner).y

let outline s face corner =
  if gone s then []
  else
    let p = locate "outline" s face in
    let here = List.filter (fun (x, _) -> (x.n = face || ends_with ~suffix:("/" ^ face) x.n) && same p x.p) (List.combine (named s) (all_outlines s)) in
    let all = List.concat_map snd here in
    match List.find_opt (List.exists (fun (n, _) -> n = corner)) all with
    | Some c ->
        let f = Frame.inverse (frame_of_plane p) in
        List.map (fun (_, v) -> let q : V3.t = Frame.apply f v in V2.v q.x q.y) c
    | None ->
        invalid_arg
          (Printf.sprintf "Face.outline : pas de sommet « %s » sur la face « %s » (sommets : %s)" corner face
             (String.concat ", " (List.sort_uniq compare (List.map fst (List.concat all)))))

let sides p = List.filter_map (fun { name; m; u; w; exact; _ } -> if exact then Some (name, m, u, w) else None) (sides 1. p)
