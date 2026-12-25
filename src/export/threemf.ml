type obj = {
  name : string;
  mesh : Cad.Mesh.t;
  color : (int * int * int) option;
  transform : Geom.Frame.t;
  down : Geom.V3.t option;
}

let obj ?color ?(transform = Geom.Frame.world) ?down name mesh = { name; mesh; color; transform; down }

let bodies ?color name mesh =
  match Cad.Mesh.split mesh with
  | [] | [ _ ] -> [ obj ?color name mesh ]
  | ms -> List.mapi (fun i m -> obj ?color (Printf.sprintf "%s-%d" name (i + 1)) m) ms

(* CRC-32 (polynôme 0xEDB88320), table calculée à la demande. *)
let crc_table =
  lazy
    (Array.init 256 (fun n ->
         let c = ref (Int32.of_int n) in
         for _ = 0 to 7 do
           if Int32.logand !c 1l <> 0l then c := Int32.logxor 0xEDB88320l (Int32.shift_right_logical !c 1)
           else c := Int32.shift_right_logical !c 1
         done;
         !c))

let crc32 s =
  let t = Lazy.force crc_table in
  let c = ref 0xFFFFFFFFl in
  String.iter
    (fun ch ->
      let i = Int32.to_int (Int32.logand (Int32.logxor !c (Int32.of_int (Char.code ch))) 0xFFl) in
      c := Int32.logxor t.(i) (Int32.shift_right_logical !c 8))
    s;
  Int32.logxor !c 0xFFFFFFFFl

let escape s =
  let b = Buffer.create (String.length s) in
  String.iter
    (function
      | '&' -> Buffer.add_string b "&amp;"
      | '<' -> Buffer.add_string b "&lt;"
      | '>' -> Buffer.add_string b "&gt;"
      | '"' -> Buffer.add_string b "&quot;"
      | c -> Buffer.add_char b c)
    s;
  Buffer.contents b

let vertices b ?(place = Fun.id) (m : Cad.Mesh.t) =
  for v = 0 to Cad.Mesh.n_vertices m - 1 do
    let q : Geom.V3.t = place (Cad.Mesh.vertex m v) in
    (* 9 chiffres : un float32 relu à l'identique, quelle que soit la taille de la pièce. *)
    Printf.bprintf b "     <vertex x=\"%.9g\" y=\"%.9g\" z=\"%.9g\"/>\n" q.x q.y q.z
  done

let triangles b ?(from = 0) ?(mat = "") m =
  for t = 0 to Cad.Mesh.n_triangles m - 1 do
    let i, j, k = Cad.Mesh.triangle m t in
    Printf.bprintf b "     <triangle v1=\"%d\" v2=\"%d\" v3=\"%d\"%s/>\n" (i + from) (j + from) (k + from) mat
  done

type item = { title : string; parts : obj list; spots : Geom.V3.t list }
type slicer = Prusa | Orca

let item ?title parts =
  { title = (match (title, parts) with Some t, _ -> t | None, o :: _ -> o.name | None, [] -> "piece"); parts; spots = [ Geom.V3.zero ] }

let all items = List.concat_map (fun i -> i.parts) items

(* Un filament par couleur, dans l'ordre d'apparition ; les pièces sans couleur en ont un aussi. *)
let filaments items = List.rev (List.fold_left (fun l o -> if List.mem o.color l then l else o.color :: l) [] (all items))

let rank x l =
  let rec go k = function [] -> 0 | y :: r -> if x = y then k else go (k + 1) r in
  go 0 l

let filament items o = 1 + rank o.color (filaments items)

(* Couleurs du fichier (matériaux), et l'indice de celle d'un objet. *)
let materials items = List.filter_map Fun.id (filaments items)
let material items o = Option.map (fun c -> rank c (materials items)) o.color

let matrix f =
  let x = Geom.Frame.x_axis f and y = Geom.Frame.y_axis f and z = Geom.Frame.z_axis f and t = Geom.Frame.origin f in
  Printf.sprintf "%.9g %.9g %.9g %.9g %.9g %.9g %.9g %.9g %.9g %.9g %.9g %.9g" x.x x.y x.z y.x y.y y.z z.x z.y z.z t.x t.y t.z

(* Le maillage d'une pièce, dans son repère. *)
let simple b items id o =
  let p fmt = Printf.bprintf b fmt in
  let mat = match material items o with Some c -> Printf.sprintf " pid=\"1\" pindex=\"%d\"" c | None -> "" in
  p "  <object id=\"%d\" name=\"%s\" type=\"model\"%s>\n   <mesh>\n    <vertices>\n" id (escape o.name) mat;
  vertices b o.mesh;
  p "    </vertices>\n    <triangles>\n";
  triangles b o.mesh;
  p "    </triangles>\n   </mesh>\n  </object>\n"

(* Un seul maillage : les pièces placées, à la suite ; la couleur est portée par les triangles. *)
let merged b items id i =
  let p fmt = Printf.bprintf b fmt in
  p "  <object id=\"%d\" name=\"%s\" type=\"model\">\n   <mesh>\n    <vertices>\n" id (escape i.title);
  List.iter (fun o -> vertices b ~place:(Geom.Frame.apply o.transform) o.mesh) i.parts;
  p "    </vertices>\n    <triangles>\n";
  ignore
    (List.fold_left
       (fun from o ->
         let mat = match material items o with Some c -> Printf.sprintf " pid=\"1\" p1=\"%d\"" c | None -> "" in
         triangles b ~from ~mat o.mesh;
         from + Cad.Mesh.n_vertices o.mesh)
       0 i.parts);
  p "    </triangles>\n   </mesh>\n  </object>\n"

(* Écrit une pièce à imprimer à partir du numéro [id]. Rend l'objet posé sur le plateau, sa place,
   les numéros des maillages (un par pièce) et le numéro suivant. *)
let write b items slicer id i =
  match (i.parts, slicer) with
  | [ o ], _ -> simple b items id o; (id, o.transform, [ id ], id + 1)
  | l, Prusa -> merged b items id i; (id, Geom.Frame.world, List.map (fun _ -> id) l, id + 1)
  | l, Orca ->
      let p fmt = Printf.bprintf b fmt in
      List.iteri (fun k o -> simple b items (id + k) o) l;
      let top = id + List.length l in
      p "  <object id=\"%d\" name=\"%s\" type=\"model\">\n   <components>\n" top (escape i.title);
      List.iteri (fun k o -> p "    <component objectid=\"%d\" transform=\"%s\"/>\n" (id + k) (matrix o.transform)) l;
      p "   </components>\n  </object>\n";
      (top, Geom.Frame.world, List.mapi (fun k _ -> id + k) l, top + 1)

let model_xml slicer items =
  let b = Buffer.create 4096 in
  let p fmt = Printf.bprintf b fmt in
  p "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n";
  p "<model unit=\"millimeter\" xml:lang=\"fr-FR\" xmlns=\"http://schemas.microsoft.com/3dmanufacturing/core/2015/02\">\n";
  p " <resources>\n";
  if materials items <> [] then begin
    p "  <basematerials id=\"1\">\n";
    List.iteri (fun i (r, g, bl) -> p "   <base name=\"c%d\" displaycolor=\"#%02X%02X%02X\"/>\n" i r g bl) (materials items);
    p "  </basematerials>\n"
  end;
  let _, placed =
    List.fold_left
      (fun (id, l) i -> let top, f, ids, next = write b items slicer id i in (next, (i, top, f, ids) :: l))
      (2, []) items
  in
  let placed = List.rev placed in
  p " </resources>\n <build>\n";
  List.iter
    (fun (i, top, f, _) ->
      List.iter (fun d -> p "  <item objectid=\"%d\" transform=\"%s\"/>\n" top (matrix (Geom.Frame.translate d f))) i.spots)
    placed;
  p " </build>\n</model>\n";
  (Buffer.contents b, placed)

(* Volumes nommés et leur filament, comme les lit chaque trancheur : une plage de triangles pour
   PrusaSlicer, le numéro du maillage pour OrcaSlicer et Bambu Studio. *)
let config slicer items placed =
  let b = Buffer.create 512 in
  let p fmt = Printf.bprintf b fmt in
  let meta kind k v =
    let kind = match slicer with Prusa -> Printf.sprintf "type=\"%s\" " kind | Orca -> "" in
    p "   <metadata %skey=\"%s\" value=\"%s\"/>\n" kind k v
  in
  p "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<config>\n";
  let volume first (o, id) =
    let next = first + Cad.Mesh.n_triangles o.mesh in
    if next > first then begin
      (match slicer with
      | Prusa -> p "  <volume firstid=\"%d\" lastid=\"%d\">\n" first (next - 1)
      | Orca -> p "  <part id=\"%d\" subtype=\"normal_part\">\n" id);
      meta "volume" "name" (escape o.name);
      if slicer = Prusa then meta "volume" "volume_type" "ModelPart";
      meta "volume" "extruder" (string_of_int (filament items o));
      p "  </%s>\n" (match slicer with Prusa -> "volume" | Orca -> "part")
    end;
    next
  in
  List.iter
    (fun (i, top, _, ids) ->
      p " <object id=\"%d\"%s>\n" top
        (match slicer with Prusa -> Printf.sprintf " instances_count=\"%d\"" (List.length i.spots) | Orca -> "");
      meta "object" "name" (escape i.title);
      (match i.parts with o :: _ -> meta "object" "extruder" (string_of_int (filament items o)) | [] -> ());
      ignore (List.fold_left volume 0 (List.combine i.parts ids));
      p " </object>\n")
    placed;
  p "</config>\n";
  Buffer.contents b

(* Boîte englobante des pièces à leur place : coins bas et haut. *)
let extent parts =
  let lo = ref (Geom.V3.v infinity infinity infinity) and hi = ref (Geom.V3.v neg_infinity neg_infinity neg_infinity) in
  List.iter
    (fun o ->
      for k = 0 to Cad.Mesh.n_vertices o.mesh - 1 do
        let v = Geom.Frame.apply o.transform (Cad.Mesh.vertex o.mesh k) in
        lo := Geom.V3.v (Float.min !lo.x v.x) (Float.min !lo.y v.y) (Float.min !lo.z v.z);
        hi := Geom.V3.v (Float.max !hi.x v.x) (Float.max !hi.y v.y) (Float.max !hi.z v.z)
      done)
    parts;
  (!lo, !hi)

let pack ?(gap = 5.) ?(width = 200.) items =
  let place (x, y, depth, out) i =
    let lo, hi = extent i.parts in
    let w = hi.x -. lo.x and d = hi.y -. lo.y in
    let x, y, depth = if x > 0. && x +. w > width then (0., y +. depth +. gap, 0.) else (x, y, depth) in
    let move = Geom.V3.v (x -. lo.x) (y -. lo.y) (0. -. lo.z) in
    let parts = List.map (fun o -> { o with transform = Geom.Frame.translate move o.transform }) i.parts in
    (x +. w +. gap, y, Float.max depth d, { i with parts } :: out)
  in
  let solid o = Cad.Mesh.n_triangles o.mesh > 0 in
  let items = List.filter (fun i -> i.parts <> []) (List.map (fun i -> { i with parts = List.filter solid i.parts }) items) in
  let _, _, _, out = List.fold_left place (0., 0., 0., []) items in
  List.rev out

(* Tourne la direction [n] vers le bas, par le plus petit angle ; [n] vers le haut : demi-tour
   autour de x. web/site/print_plate.js calcule la même rotation pour l'aperçu. *)
let turn n f =
  let n = Geom.V3.normalize n in
  if Float.hypot n.x n.y < 1e-9 then if n.z > 0. then Geom.Frame.rotate ~axis:Geom.V3.ex ~deg:180. f else f
  else Geom.Frame.rotate ~axis:(Geom.V3.v (-.n.y) n.x 0.) ~deg:(Float.acos (-.n.z) *. 180. /. Float.pi) f

let turned down f = match down with None -> f | Some n -> turn n f

let flat ?gap ?width objs =
  all (pack ?gap ?width (List.map (fun o -> item [ { o with transform = turned o.down Geom.Frame.world } ]) objs))

(* Le tout posé à z = 0, le coin bas à l'origine, puis ses exemplaires en grille presque carrée.
   web/site/print.js calcule la même grille pour l'aperçu et le STL. *)
let plate ?(gap = 5.) ?(copies = 1) i =
  if copies < 1 then invalid_arg "Threemf.plate : copies < 1";
  if List.for_all (fun o -> Cad.Mesh.n_triangles o.mesh = 0) i.parts then i else
  let lo, hi = extent i.parts in
  let move = Geom.V3.v (0. -. lo.x) (0. -. lo.y) (0. -. lo.z) in
  let cols = int_of_float (Float.ceil (sqrt (float copies))) in
  let spot k = Geom.V3.v (float (k mod cols) *. (hi.x -. lo.x +. gap)) (float (k / cols) *. (hi.y -. lo.y +. gap)) 0. in
  { i with parts = List.map (fun o -> { o with transform = Geom.Frame.translate move o.transform }) i.parts; spots = List.init copies spot }

type layout = In_place | Groups | Flat

let arrange ?gap ?width ?down ?copies layout ~title groups =
  let whole = List.map (fun o -> { o with transform = turned down o.transform }) in
  match (layout, List.concat groups) with
  | In_place, [] -> []
  | In_place, l ->
      let i = match l with [ _ ] -> item (whole l) | _ -> item ~title (whole l) in
      [ (if down = None && copies = None then i else plate ?gap ?copies i) ]
  | Flat, l -> List.map (fun o -> item [ o ]) (flat ?gap ?width l)
  | Groups, _ ->
      let upright = function
        | [] -> []
        | base :: _ as l ->
            let back = Geom.Frame.inverse base.transform in
            let l = List.map (fun o -> { o with transform = Geom.Frame.compose back o.transform }) l in
            let down = List.find_map (fun o -> Option.map (Geom.Frame.apply_dir o.transform) o.down) l in
            List.map (fun o -> { o with transform = turned down o.transform }) l
      in
      pack ?gap ?width (List.map (fun l -> item (upright l)) groups)

let content_types =
  "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n\
   <Types xmlns=\"http://schemas.openxmlformats.org/package/2006/content-types\">\
   <Default Extension=\"rels\" ContentType=\"application/vnd.openxmlformats-package.relationships+xml\"/>\
   <Default Extension=\"model\" ContentType=\"application/vnd.ms-package.3dmanufacturing-3dmodel+xml\"/>\
   <Default Extension=\"config\" ContentType=\"text/xml\"/>\
   </Types>\n"

let rels =
  "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n\
   <Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\">\
   <Relationship Target=\"/3D/3dmodel.model\" Id=\"rel0\" \
   Type=\"http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel\"/>\
   </Relationships>\n"

(* Archive ZIP en mode stocké (méthode 0). *)
let zip files =
  let b = Buffer.create 4096 and central = Buffer.create 512 in
  let u16 buf n = Buffer.add_uint16_le buf n and u32 buf n = Buffer.add_int32_le buf n in
  List.iter
    (fun (name, data) ->
      let off = Int32.of_int (Buffer.length b) and crc = crc32 data in
      let size = Int32.of_int (String.length data) and nlen = String.length name in
      u32 b 0x04034b50l; u16 b 20; u16 b 0; u16 b 0; u16 b 0; u16 b 0x21;
      u32 b crc; u32 b size; u32 b size; u16 b nlen; u16 b 0;
      Buffer.add_string b name; Buffer.add_string b data;
      u32 central 0x02014b50l; u16 central 20; u16 central 20; u16 central 0; u16 central 0;
      u16 central 0; u16 central 0x21; u32 central crc; u32 central size; u32 central size;
      u16 central nlen; u16 central 0; u16 central 0; u16 central 0; u16 central 0;
      u32 central 0l; u32 central off; Buffer.add_string central name)
    files;
  let cd_off = Int32.of_int (Buffer.length b) and cd_size = Int32.of_int (Buffer.length central) in
  Buffer.add_buffer b central;
  let n = List.length files in
  u32 b 0x06054b50l; u16 b 0; u16 b 0; u16 b n; u16 b n; u32 b cd_size; u32 b cd_off; u16 b 0;
  Buffer.contents b

let items_to_string ?(slicer = Prusa) items =
  let model, placed = model_xml slicer items in
  let name = match slicer with Prusa -> "Metadata/Slic3r_PE_model.config" | Orca -> "Metadata/model_settings.config" in
  zip
    [ ("[Content_Types].xml", content_types); ("_rels/.rels", rels); ("3D/3dmodel.model", model);
      (name, config slicer items placed) ]

let to_string ?slicer ?assembly objs =
  items_to_string ?slicer (match assembly with None -> List.map (fun o -> item [ o ]) objs | Some title -> [ item ~title objs ])

let write_file path s =
  let oc = open_out_bin path in
  Fun.protect ~finally:(fun () -> close_out oc) (fun () -> output_string oc s)

let items_to_file ?slicer path items = write_file path (items_to_string ?slicer items)
let to_file ?slicer ?assembly path objs = write_file path (to_string ?slicer ?assembly objs)
