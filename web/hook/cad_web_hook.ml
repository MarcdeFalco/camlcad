type model = Solid of Cad.Shape.t Cad.Doc.t | Mech of Cad_mech.Assembly.t Cad.Doc.t

let model = ref None
let make : (unit -> model) option ref = ref None
let set m = make := None; model := Some (Solid m)
let set_mech m = make := None; model := Some (Mech m)
let set_fn f = make := Some (fun () -> Solid (f ()))
let set_mech_fn f = make := Some (fun () -> Mech (f ()))
let rebuild () = match !make with Some f -> model := Some (f ()) | None -> ()
let get () = !model
let clear () = make := None; model := None
let table = ref [||]
let float i = !table.(i)
let int i = int_of_float !table.(i)

type 'a cell = 'a option ref

let steps : (int, unit -> unit Cad.Doc.t) Hashtbl.t = Hashtbl.create 64
let return = Cad.Doc.return
let read c = match !c with Some x -> x | None -> invalid_arg "étape non évaluée"

let step ?(into = ref None) id f =
  Hashtbl.replace steps id (fun () -> Cad.Doc.bind (f ()) (fun x -> into := Some x; return ()));
  into

let finals : (int, [ `Solid of unit -> Cad.Shape.t Cad.Doc.t | `Mech of unit -> Cad_mech.Assembly.t Cad.Doc.t ]) Hashtbl.t =
  Hashtbl.create 16

let solid id f = Hashtbl.replace finals id (`Solid f)
let mech id f = Hashtbl.replace finals id (`Mech f)

let chain ids last =
  let before f () =
    let rec go = function [] -> f () | id :: r -> Cad.Doc.bind ((Hashtbl.find steps id) ()) (fun () -> go r) in
    go ids
  in
  make :=
    Option.map
      (function `Solid f -> (fun () -> Solid (before f ())) | `Mech f -> fun () -> Mech (before f ()))
      (Hashtbl.find_opt finals last)

let forget () = Hashtbl.reset steps; Hashtbl.reset finals
