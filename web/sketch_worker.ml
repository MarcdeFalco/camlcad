(* Esquisse du code modifiée à la souris : messages du worker vers [Sketch_source] (où elle est
   écrite) et [Sketch_patch] (ce qui change dans le texte). Protocole : toplevel.ml. *)

open Js_of_ocaml
open Js_msg
module S = Sketch_source

let sorts = [ ("p", S.Point); ("l", S.Line); ("c", S.Circle); ("a", S.Arc); ("e", S.Ellipse) ]

let read journal o =
  let name = Js.to_string (Js.Unsafe.get o "name") and code = Js.to_string (Js.Unsafe.get o "code") in
  match journal with
  | None -> Error "réévaluez le code"
  | Some (j : Cad.Doc.journal) -> (
      match List.find_opt (fun (s : Cad.Doc.sketch_info) -> s.s_name = name) j.sketches with
      | None -> Error (Printf.sprintf "« %s » n'a pas été évaluée : corrigez d'abord le code" name)
      | Some s -> Result.map (fun t -> (t, j, s)) (S.read code s))

let ints o k : int list =
  Array.to_list (Js.to_array (Js.Unsafe.get o k)) |> List.map (fun (x : Js.number Js.t) -> int_of_float (Js.float_of_number x))

let write journal desc o =
  match read journal o with
  | Error e -> Error e
  | Ok (t, _, _) ->
      let ranks k = Array.of_list (List.map (fun i -> if i < 0 then None else Some i) (ints o k)) in
      let all = List.map (fun (k, s) -> (s, ranks k)) sorts in
      Sketch_patch.apply t
        { desc; origin = (fun s -> List.assoc s all); kept = ranks "k"; ghosts = ints o "ghosts"; guides = ints o "guides" }

let locate id journal o =
  let opt = function Some s -> str s | None -> Js.Unsafe.inject Js.null in
  let kvs =
    match read journal o with
    | Error e -> [ ("ok", Js.Unsafe.inject Js._false); ("error", str e) ]
    | Ok (t, j, s) ->
        let names (k, sort) = (k, jsarr (List.map (fun (e : S.entity) -> opt e.name) (Array.to_list (t.entities sort)))) in
        (* Autres esquisses qui passent par les mêmes lignes de code : elles changeront aussi. *)
        let shared =
          List.filter_map
            (fun (x : Cad.Doc.sketch_info) ->
              let at (d : Cad.Drawn.t) = List.map (fun (m : Cad.Drawn.mark) -> m.loc) d.marks in
              if x != s && List.exists (fun l -> List.mem l (at s.s_drawn)) (at x.s_drawn) then Some (str x.s_name) else None)
            j.sketches
        in
        [ ("ok", Js.Unsafe.inject Js._true); ("names", Js.Unsafe.inject (obj (List.map names sorts)));
          ("args", jsarr (List.init (Array.length s.s_drawn.constraints) (fun k -> opt (Option.map (S.text t) (S.argument t k)))));
          ("owner", opt t.owner); ("shared", jsarr shared) ]
  in
  post (obj (("kind", str "sketch_source") :: ("id", id) :: kvs)) (jsarr [])
