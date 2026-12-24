type obj = {
  name : string;
  mesh : Cad.Mesh.t;
  color : (int * int * int) option;
  transform : Geom.Frame.t;
}

let obj ?color ?(transform = Geom.Frame.world) name mesh = { name; mesh; color; transform }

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

(* Indice du matériau de chaque objet coloré, dans l'ordre. *)
let materials objs =
  List.rev
    (snd
       (List.fold_left
          (fun (n, l) o -> if o.color = None then (n, None :: l) else (n + 1, Some n :: l))
          (0, []) objs))

(* Un objet par pièce, placé par sa matrice. *)
let separate b objs =
  let p fmt = Printf.bprintf b fmt in
  List.iteri
    (fun i (o, mat) ->
      let mat = match mat with Some c -> Printf.sprintf " pid=\"1\" pindex=\"%d\"" c | None -> "" in
      p "  <object id=\"%d\" name=\"%s\" type=\"model\"%s>\n   <mesh>\n    <vertices>\n" (i + 2) (escape o.name) mat;
      vertices b o.mesh;
      p "    </vertices>\n    <triangles>\n";
      triangles b o.mesh;
      p "    </triangles>\n   </mesh>\n  </object>\n")
    (List.combine objs (materials objs));
  p " </resources>\n <build>\n";
  List.iteri
    (fun i o ->
      let f = o.transform in
      let x = Geom.Frame.x_axis f and y = Geom.Frame.y_axis f and z = Geom.Frame.z_axis f
      and t = Geom.Frame.origin f in
      p "  <item objectid=\"%d\" transform=\"%.9g %.9g %.9g %.9g %.9g %.9g %.9g %.9g %.9g %.9g %.9g %.9g\"/>\n" (i + 2) x.x x.y x.z
        y.x y.y y.z z.x z.y z.z t.x t.y t.z)
    objs

(* Un seul objet : les maillages placés, à la suite ; la couleur est portée par les triangles. *)
let assembled b name objs =
  let p fmt = Printf.bprintf b fmt in
  p "  <object id=\"2\" name=\"%s\" type=\"model\">\n   <mesh>\n    <vertices>\n" (escape name);
  List.iter (fun o -> vertices b ~place:(Geom.Frame.apply o.transform) o.mesh) objs;
  p "    </vertices>\n    <triangles>\n";
  ignore
    (List.fold_left2
       (fun from o mat ->
         let mat = match mat with Some c -> Printf.sprintf " pid=\"1\" p1=\"%d\"" c | None -> "" in
         triangles b ~from ~mat o.mesh;
         from + Cad.Mesh.n_vertices o.mesh)
       0 objs (materials objs));
  p "    </triangles>\n   </mesh>\n  </object>\n </resources>\n <build>\n  <item objectid=\"2\"/>\n"

let model_xml ?assembly objs =
  let b = Buffer.create 4096 in
  let p fmt = Printf.bprintf b fmt in
  p "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n";
  p "<model unit=\"millimeter\" xml:lang=\"fr-FR\" xmlns=\"http://schemas.microsoft.com/3dmanufacturing/core/2015/02\">\n";
  p " <resources>\n";
  let colored = List.filter_map (fun o -> o.color) objs in
  if colored <> [] then begin
    p "  <basematerials id=\"1\">\n";
    List.iteri (fun i (r, g, bl) -> p "   <base name=\"c%d\" displaycolor=\"#%02X%02X%02X\"/>\n" i r g bl) colored;
    p "  </basematerials>\n"
  end;
  (match assembly with None -> separate b objs | Some name -> assembled b name objs);
  p " </build>\n</model>\n";
  Buffer.contents b

(* Découpe de l'objet assemblé en volumes nommés, au format de PrusaSlicer. *)
let volumes_xml name objs =
  let b = Buffer.create 512 in
  let p fmt = Printf.bprintf b fmt in
  p "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<config>\n <object id=\"2\" instances_count=\"1\">\n";
  p "  <metadata type=\"object\" key=\"name\" value=\"%s\"/>\n" (escape name);
  ignore
    (List.fold_left
       (fun first o ->
         let next = first + Cad.Mesh.n_triangles o.mesh in
         if next > first then begin
           p "  <volume firstid=\"%d\" lastid=\"%d\">\n" first (next - 1);
           p "   <metadata type=\"volume\" key=\"name\" value=\"%s\"/>\n" (escape o.name);
           p "   <metadata type=\"volume\" key=\"volume_type\" value=\"ModelPart\"/>\n  </volume>\n"
         end;
         next)
       0 objs);
  p " </object>\n</config>\n";
  Buffer.contents b

let flat ?(gap = 5.) ?(width = 200.) objs =
  let place (x, y, depth, out) o =
    let b = Cad.Mesh.bbox o.mesh in
    let w = b.max.x -. b.min.x and d = b.max.y -. b.min.y in
    let x, y, depth = if x > 0. && x +. w > width then (0., y +. depth +. gap, 0.) else (x, y, depth) in
    let transform = Geom.Frame.at (x -. b.min.x) (y -. b.min.y) (0. -. b.min.z) in
    (x +. w +. gap, y, Float.max depth d, { o with transform } :: out)
  in
  let solid o = Cad.Mesh.n_triangles o.mesh > 0 in
  let _, _, _, out = List.fold_left place (0., 0., 0., []) (List.filter solid objs) in
  List.rev out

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

let to_string ?assembly objs =
  zip
    ([ ("[Content_Types].xml", content_types); ("_rels/.rels", rels); ("3D/3dmodel.model", model_xml ?assembly objs) ]
    @ match assembly with
      | None -> []
      | Some name -> [ ("Metadata/Slic3r_PE_model.config", volumes_xml name objs) ])

let to_file ?assembly path objs =
  let oc = open_out_bin path in
  Fun.protect ~finally:(fun () -> close_out oc) (fun () -> output_string oc (to_string ?assembly objs))
