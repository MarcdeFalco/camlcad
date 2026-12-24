(* Messages du worker : construction d'objets JS et envoi. *)
open Js_of_ocaml

let num f = Js.Unsafe.inject (Js.number_of_float f)
let str s = Js.Unsafe.inject (Js.string s)
let bool b = Js.Unsafe.inject (Js.bool b)
let null = Js.Unsafe.inject Js.null
let post (o : < > Js.t) transfer = Js.Unsafe.meth_call Js.Unsafe.global "postMessage" [| Js.Unsafe.inject o; transfer |]
let obj kvs = Js.Unsafe.obj (Array.of_list kvs)
let jsobj kvs = Js.Unsafe.inject (obj kvs)
let jsarr l = Js.Unsafe.inject (Js.array (Array.of_list l))
let vec (v : Geom.V3.t) = jsarr [ num v.x; num v.y; num v.z ]
let now () = Js.float_of_number (Js.Unsafe.meth_call (Js.Unsafe.get Js.Unsafe.global "performance") "now" [||])

(* Lecture d'un point [x, y, z]. *)
let to_vec (a : Js.Unsafe.any) =
  let c i = Js.float_of_number (Js.Unsafe.get a i) in
  Geom.V3.v (c 0) (c 1) (c 2)

let mesh_msg (m : Cad.Mesh.t) kvs =
  let typed name n = Js.Unsafe.new_obj (Js.Unsafe.get Js.Unsafe.global name) [| num (float n) |] in
  let v = typed "Float32Array" (Array.length m.vertices) in
  Array.iteri (fun i x -> Js.Unsafe.set v i (Js.number_of_float x)) m.vertices;
  let t = typed "Uint32Array" (Array.length m.triangles) in
  Array.iteri (fun i x -> Js.Unsafe.set t i (Js.number_of_float (float x))) m.triangles;
  let transfer = Js.Unsafe.inject (Js.array [| Js.Unsafe.get v "buffer"; Js.Unsafe.get t "buffer" |]) in
  (obj (("vertices", Js.Unsafe.inject v) :: ("triangles", Js.Unsafe.inject t) :: kvs), transfer)
