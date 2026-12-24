(* Aperçu d'un texte dans une police de fichier (Cad_parts.Font), centré à l'origine, épais de 1.
     demande : {kind:"text", id, font, text, size, align:"left"|"center"|"right", line}
     réponse : {kind:"text", id, vertices, triangles, width, height} ou {kind:"text", id, error} *)
open Js_of_ocaml
open Js_msg
module F = Cad_parts.Font

let send ~mesh id (d : Js.Unsafe.any) =
  let text k = Js.to_string (Js.Unsafe.get d k) and number k = Js.float_of_number (Js.Unsafe.get d k) in
  match
    let font = F.of_file (text "font") and s = text "text" and size = number "size" and line = number "line" in
    let align = match text "align" with "center" -> F.Center | "right" -> F.Right | _ -> F.Left in
    let m : Cad.Mesh.t = mesh (Cad.Shape.extrude ~h:1. (F.profile ~center:true ~align ~line ~size font s)) in
    (m, F.width ~size font s, F.height ~line ~size font s)
  with
  | m, w, h ->
      let o, transfer = mesh_msg m [ ("kind", str "text"); ("id", id); ("width", num w); ("height", num h) ] in
      post o transfer
  | exception ((Invalid_argument _ | Sys_error _ | Stack_overflow) as x) ->
      let e = match x with Invalid_argument e | Sys_error e -> e | _ -> "contours démesurés" in
      post (obj [ ("kind", str "text"); ("id", id); ("error", str e) ]) (jsarr [])
