let escape s =
  let b = Buffer.create (String.length s + 2) in
  Buffer.add_char b '"';
  String.iter
    (function
      | '"' -> Buffer.add_string b "\\\""
      | '\\' -> Buffer.add_string b "\\\\"
      | '\n' -> Buffer.add_string b "\\n"
      | '\r' -> Buffer.add_string b "\\r"
      | '\t' -> Buffer.add_string b "\\t"
      | c when Char.code c < 0x20 -> Buffer.add_string b (Printf.sprintf "\\u%04x" (Char.code c))
      | c -> Buffer.add_char b c)
    s;
  Buffer.add_char b '"';
  Buffer.contents b

let num f =
  match classify_float f with
  | FP_nan | FP_infinite -> "null"
  | _ ->
      let s = Printf.sprintf "%.15g" f in
      if float_of_string s = f then s else Printf.sprintf "%.17g" f

let obj kvs = "{" ^ String.concat "," (List.map (fun (k, v) -> escape k ^ ":" ^ v) kvs) ^ "}"
let arr l = "[" ^ String.concat "," l ^ "]"
let opt f = function None -> "null" | Some x -> f x

let loc (l : Loc.t) =
  if Loc.equal l Loc.none then "null"
  else
    obj
      [ ("file", escape l.file); ("line", string_of_int l.line);
        ("start_col", string_of_int l.start_col); ("end_col", string_of_int l.end_col) ]

let param (p : Doc.param_info) =
  obj
    ((if p.p_integer then fun l -> l @ [ ("integer", "true") ] else Fun.id)
    [ ("name", escape p.p_name); ("default", num p.p_default); ("value", num p.p_value);
      ("range", opt (fun (a, b) -> arr [ num a; num b ]) p.p_range);
      ("unit", opt escape p.p_unit); ("loc", loc p.p_loc) ])

let rec op s =
  match Shape.view s with
  | Empty -> "empty"
  | Cube _ -> "cube"
  | Cylinder _ -> "cylinder"
  | Sphere _ -> "sphere"
  | Extrude _ -> "extrude"
  | Revolve _ -> "revolve"
  | Union _ -> "union"
  | Difference _ -> "difference"
  | Intersection _ -> "intersection"
  | Mirror _ -> "mirror"
  | Scale (_, s) -> op s
  | Loft _ -> "loft"
  | Cavity _ -> "cavity"
  | Rib _ -> "rib"
  | Sweep _ -> "sweep"
  | Mesh _ -> "mesh"
  | Place (_, s) -> op s

(* Une face : normale, point, puis ses sommets. Les sommets se calculent une fois pour toutes les
   faces : un contour d'arcs en a des centaines. *)
let faces shape corners =
  let rec go ps cs =
    match (ps, cs) with
    | [], _ -> []
    | (p : Face.plane) :: ps, cs ->
        let c, cs = match cs with c :: r -> (c, r) | [] -> ([], []) in
        arr (List.map num (Geom.V3.[ p.normal.x; p.normal.y; p.normal.z; p.point.x; p.point.y; p.point.z ]
                           @ List.concat_map (fun (_, (v : Geom.V3.t)) -> [ v.x; v.y; v.z ]) c))
        :: go ps cs
  in
  go (Face.planes shape) corners

(* Une face ronde : nom, début de l'axe, direction, rayon, longueur, arbre ou trou. *)
let round (n, (c : Round.t)) =
  let o = Geom.Frame.origin c.frame and d = Geom.Frame.z_axis c.frame in
  arr (escape n :: List.map num Geom.V3.[ o.x; o.y; o.z; d.x; d.y; d.z; c.r; c.h ] @ [ string_of_bool c.outer ])

let feature (f : Doc.feature_info) =
  let corners = Face.named_corners f.f_shape in
  obj
    [ ("id", string_of_int f.f_id); ("name", escape f.f_name); ("loc", loc f.f_loc);
      ("deps", arr (List.map string_of_int f.f_deps)); ("shape", string_of_int (Shape.id f.f_shape));
      ("op", escape (op f.f_shape)); ("suppressed", string_of_bool f.f_suppressed);
      ("faces", arr (faces f.f_shape corners));
      ("rounds", arr (List.map round (Round.all f.f_shape)));
      ("face_names", arr (List.map (opt escape) (Face.names f.f_shape)));
      ("corner_names", arr (List.map (fun l -> arr (List.map (fun (n, _) -> escape n) l)) corners)) ]

let sketch (s : Doc.sketch_info) =
  let d = s.s_drawn in
  let int = string_of_int in
  let all f a = arr (Array.to_list (Array.map f a)) in
  let item = function
    | Drawn.P i -> int i
    | A i -> obj [ ("a", int i) ]
    | Rev i -> obj [ ("r", int i) ]
    | S l -> obj [ ("s", arr (List.map int l)) ]
  in
  let rec shapes = function Drawn.Union (a, b) | Diff (a, b) -> shapes a @ shapes b | s -> [ s ] in
  let region = shapes d.region in
  let pick f = arr (List.filter_map f region) in
  let points = match d.solved with Some (p, _) -> Array.map (fun (p : Geom.V2.t) -> (p.x, p.y)) p | None -> Array.map (fun (x, y, _) -> (x, y)) d.points in
  let radius i r = match d.solved with Some (_, rs) -> rs.(i) | None -> r in
  obj
    [ ("name", escape s.s_name); ("loc", loc s.s_loc); ("solved", string_of_bool (d.solved <> None));
      ("points", arr (List.mapi (fun i (x, y) -> let _, _, f = d.points.(i) in arr [ num x; num y; string_of_bool f ]) (Array.to_list points)));
      ("lines", all (fun (a, b) -> arr [ int a; int b ]) d.lines);
      ("circles", arr (List.mapi (fun i (c, r) -> arr [ int c; num (radius i r) ]) (Array.to_list d.circles)));
      ("arcs", all (fun (c, a, b, e) -> arr ([ int c; int a; int b ] @ Option.to_list (Option.map int e))) d.arcs);
      ("ellipses", all (fun (c, a, r) -> arr [ int c; int a; num r ]) d.ellipses);
      ("constraints", all (fun (c : Drawn.constr) -> arr [ escape c.kind; arr (List.map int c.refs); opt num c.value ]) d.constraints);
      ("loops", pick (function Drawn.Path (_ :: _ as l) -> Some (arr (List.map item l)) | _ -> None));
      ("disks", pick (function Drawn.Disk i -> Some (int i) | _ -> None)) ]

let body (j : Doc.journal) =
  [ ("params", arr (List.map param j.params)); ("features", arr (List.map feature j.features)) ]
  @ if j.sketches = [] then [] else [ ("sketches", arr (List.map sketch j.sketches)) ]

let of_journal j = obj (("ok", "true") :: body j)

let of_result = function
  | Ok (_, j) -> of_journal j
  | Error (e : Doc.error) ->
      obj
        (("ok", "false")
        :: ("error", obj [ ("message", escape e.message); ("loc", loc e.loc) ])
        :: body e.journal)
