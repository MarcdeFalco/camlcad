(* Exports : relecture du STL, du 3MF, et réimport comme pièce. *)
open Gen
open Cad

let find s sub from =
  let n = String.length sub in
  let rec go i = if i + n > String.length s then None else if String.sub s i n = sub then Some (i + n) else match String.index_from_opt s (i + 1) sub.[0] with Some j -> go j | None -> None in
  go from

(* Relecture minimale des sommets et triangles du 3MF (archive non compressée). *)
let read_3mf s =
  let rec all sub f from acc = match find s sub from with None -> List.rev acc | Some i -> all sub f i (f (String.sub s i (min 160 (String.length s - i))) :: acc) in
  let vs = all "<vertex " (fun l -> Scanf.sscanf l "x=%S y=%S z=%S" (fun a b c -> [ float_of_string a; float_of_string b; float_of_string c ])) 0 [] in
  let ts = all "<triangle " (fun l -> Scanf.sscanf l "v1=%S v2=%S v3=%S" (fun a b c -> [ int_of_string a; int_of_string b; int_of_string c ])) 0 [] in
  { Mesh.vertices = Array.of_list (List.concat vs); triangles = Array.of_list (List.concat ts) }

let run () =
  prop "STL : fermé, même volume, réimportable" ~print:(fun (s, p) -> Booleans.show s ^ p3 p) (G.pair Booleans.tree (v3 300.))
    (fun (s, p) ->
      let s = Shape.translate p s in
      if vol s > 1e-1 then begin
        let m = K.to_mesh (solid s) in
        let back = Cad_export.Stl.(of_string (to_string m)) in
        near ~rel:1e-4 ~abs:1e-1 "volume" (Mesh.volume back) (Mesh.volume m);
        near ~rel:1e-4 ~abs:1e-1 "réimport" (vol (Shape.of_mesh back)) (Mesh.volume m)
      end);
  prop "3MF : mêmes sommets au dix-millième, mêmes triangles" ~print:(fun (s, p) -> Booleans.show s ^ p3 p) (G.pair Booleans.block (v3 2000.))
    (fun (s, p) ->
      let m = K.to_mesh (solid (Shape.translate p s)) in
      let back = read_3mf (Cad_export.Threemf.(to_string [ obj "p" m ])) in
      holds "triangles" (back.triangles = m.triangles);
      Array.iteri (fun i x -> near ~rel:0. ~abs:1e-4 "coordonnée" back.vertices.(i) x) m.vertices)
