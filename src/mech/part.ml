type t = {
  name : string;
  shape : Cad.Shape.t;
  ports : (string * Geom.Frame.t) list;
  color : (int * int * int) option;
  at : Geom.Frame.t;
  bed : Geom.Frame.t option;
}

let make ?color ?(at = Geom.Frame.world) ?bed ?(ports = []) name shape =
  let rec dup = function
    | [] -> ()
    | (n, _) :: rest -> if List.mem_assoc n rest then invalid_arg ("Part.make : port en double " ^ n) else dup rest
  in
  dup ports;
  { name; shape; ports; color; at; bed }

let copy ?color ?at ?bed name p =
  let or_else own = function None -> own | given -> given in
  { p with name; color = or_else p.color color; at = Option.value at ~default:p.at; bed = or_else p.bed bed }

let down p = Option.map Geom.Frame.z_axis p.bed

let port p n =
  match List.assoc_opt n p.ports with
  | Some f -> f
  | None -> invalid_arg (Printf.sprintf "Part.port : %s n'a pas de port %s" p.name n)

let ( @: ) p n = ignore (port p n); (p, n)

let in_place b (a, n) =
  let f = Geom.Frame.(compose (inverse b.at) (compose a.at (port a n))) in
  let n = a.name ^ "." ^ n in
  ({ b with ports = (n, f) :: List.remove_assoc n b.ports }, n)
