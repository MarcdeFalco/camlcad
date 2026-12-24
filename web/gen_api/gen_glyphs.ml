(* Police à traits de [Cad_parts.Text] pour l'aperçu de l'éditeur : web/site/glyphs.js, un module
   { caractère : traits }, chaque trait à plat [x0, y0, x1, y1, …] sur la grille 4 × 6. Les
   minuscules et les caractères absents (« ? ») sont ramenés par web/site/text_strokes.js. *)

let utf8 code =
  let b = Buffer.create 4 in
  Buffer.add_utf_8_uchar b (Uchar.of_int code);
  Buffer.contents b

let quoted s = if s = "\"" || s = "\\" then "\"\\" ^ s ^ "\"" else "\"" ^ s ^ "\""

let numbers trait = String.concat "," (List.concat_map (fun (q : Geom.V2.t) -> [ Printf.sprintf "%g" q.x; Printf.sprintf "%g" q.y ]) trait)

let () =
  let range a b = List.init (b - a + 1) (fun i -> a + i) in
  let missing = Cad_parts.Text.strokes "?" in
  let line code =
    let s = utf8 code in
    let strokes = Cad_parts.Text.strokes s in
    if s <> "?" && strokes = missing then None
    else Some (Printf.sprintf "  %s: [%s]," (quoted s) (String.concat ", " (List.map (fun t -> "[" ^ numbers t ^ "]") strokes)))
  in
  print_endline "// Engendré par web/gen_api/gen_glyphs.ml depuis Cad_parts.Text : ne pas modifier (dune promote).";
  Printf.printf "export const ADVANCE = %g; // unités d'une lettre à la suivante, une lettre en occupe 4\n"
    Cad_parts.Text.(width ~size:6. "II" -. width ~size:6. "I");
  print_endline "export const GLYPHS = {";
  List.iter (fun code -> Option.iter print_endline (line code)) (range 32 96 @ range 0xC0 0xDE @ [ 0x2019 ]);
  print_endline "};"
