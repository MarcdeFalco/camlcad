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
