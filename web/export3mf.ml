(* Demande « export3mf » : le dernier résultat (corps séparés d'un solide, ou pièces d'un
   mécanisme dans sa pose courante) en paquet 3MF.
     layout : "place" (un seul objet, défaut), "groups" (un objet par groupe de pièces encastrées),
              "flat" (un objet par corps ou par pièce) ; ces deux-là posés côte à côte,
              chaque pièce sur sa face [Part.bed]
     slicer : "prusa" (défaut) ou "orca" (OrcaSlicer, Bambu Studio)
     down   : [x, y, z], direction du monde à tourner vers le plateau (« place », ou solide seul)
     width  : largeur des rangées en mm (défaut 200)
     copies, gap : exemplaires en grille et leur écart en mm (« place » seulement)
     mono   : vrai, tout dans le premier filament ; sinon un filament par couleur
   Réponse : {kind:"export3mf", id, data} (Uint8Array). *)
open Js_of_ocaml
open Js_msg
module T = Cad_export.Threemf

let send ~mesh shape id (d : Js.Unsafe.any) =
  let field k = Js.Optdef.case (Js.Unsafe.get d k) (fun () -> "") Js.to_string in
  let mono = Js.Optdef.case (Js.Unsafe.get d "mono") (fun () -> false) Js.to_bool in
  let opt k f = Js.Optdef.case (Js.Unsafe.get d k) (fun () -> None) (fun v -> Some (f v)) in
  let down = opt "down" to_vec and width = opt "width" Js.float_of_number and gap = opt "gap" Js.float_of_number in
  let copies = opt "copies" (fun v -> int_of_float (Js.float_of_number v)) in
  let title, groups =
    match (shape, !Mech_worker.last_asm) with
    | Some s, _ -> ("piece", List.map (fun o -> [ { o with T.down } ]) (T.bodies ~color:(79, 134, 198) "piece" (mesh s)))
    | None, Some a ->
        let obj ((p : Cad_mech.Part.t), f) = T.obj ?color:p.color ~transform:f ?down:(Cad_mech.Part.down p) p.name (mesh p.shape) in
        ("mecanisme", List.map (List.map obj) (Cad_mech.Rigid.placed a !Mech_worker.last_pose))
    | None, None -> ("piece", [])
  in
  let groups = if mono then List.map (List.map (fun (o : T.obj) -> { o with color = None })) groups else groups in
  let layout = match field "layout" with "groups" -> T.Groups | "flat" -> T.Flat | _ -> T.In_place in
  let slicer = match field "slicer" with "orca" -> T.Orca | _ -> T.Prusa in
  let bytes = T.items_to_string ~slicer (T.arrange ?gap ?width ?down ?copies layout ~title groups) in
  let u = Js.Unsafe.new_obj (Js.Unsafe.get Js.Unsafe.global "Uint8Array") [| num (float (String.length bytes)) |] in
  String.iteri (fun i c -> Js.Unsafe.set u i (Char.code c)) bytes;
  post (obj [ ("kind", str "export3mf"); ("id", id); ("data", Js.Unsafe.inject u) ]) (jsarr [ Js.Unsafe.get u "buffer" ])
