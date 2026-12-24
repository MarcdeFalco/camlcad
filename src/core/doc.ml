type param_info = {
  p_name : string;
  p_default : float;
  p_value : float;
  p_range : (float * float) option;
  p_unit : string option;
  p_integer : bool;
  p_loc : Loc.t;
}

type feature_info = {
  f_id : int;
  f_name : string;
  f_loc : Loc.t;
  f_deps : int list;
  f_shape : Shape.t;
  f_suppressed : bool;
}

type sketch_info = { s_name : string; s_loc : Loc.t; s_drawn : Drawn.t }
type journal = { params : param_info list; features : feature_info list; sketches : sketch_info list }
type error = { message : string; loc : Loc.t; journal : journal }

(* État interne : listes à l'envers pour l'ajout en O(1). *)
type state = { params_rev : param_info list; features_rev : feature_info list; sketches_rev : sketch_info list }
type env = (string * float) list
type 'a t = env -> state -> ('a * state, string * Loc.t * state) result

let journal_of st = { params = List.rev st.params_rev; features = List.rev st.features_rev; sketches = List.rev st.sketches_rev }
let return x _ st = Ok (x, st)

(* Une exception du code du modèle entre deux liaisons (Face.frame d'une face absente…) devient
   une erreur avec le journal construit jusque-là : l'éditeur l'affiche au lieu de s'arrêter. *)
let bind m f env st =
  match m env st with
  | Ok (x, st) -> (
      try f x env st with
      | (Stack_overflow | Out_of_memory) as e -> raise e
      | Invalid_argument m -> Error (m, Loc.none, st) (* message déjà lisible : « pas de face … » *)
      | e -> Error ("exception : " ^ Printexc.to_string e, Loc.none, st))
  | Error _ as e -> e

let map f m = bind m (fun x -> return (f x))
let both a b = bind a (fun x -> bind b (fun y -> return (x, y)))

module Syntax = struct
  let ( let* ) = bind
  let ( let+ ) m f = map f m
  let ( and+ ) = both
  let ( and* ) = both
end

let fail ?(loc = Loc.none) msg _ st = Error (msg, loc, st)

let declare ~integer ~loc ~range ~unit_ name default env st =
  if List.exists (fun p -> p.p_name = name) st.params_rev then
    Error ("paramètre en double : " ^ name, loc, st)
  else
    let value = Option.value ~default (List.assoc_opt name env) in
    let value = if integer then Float.round value else value in
    match range with
    | Some (lo, hi) when value < lo || value > hi ->
        Error (Printf.sprintf "%s : %g hors de [%g, %g]" name value lo hi, loc, st)
    | _ ->
        let p =
          { p_name = name; p_default = default; p_value = value; p_range = range; p_unit = unit_; p_integer = integer; p_loc = loc }
        in
        Ok (value, { st with params_rev = p :: st.params_rev })

let param ?(loc = Loc.none) ?range ?unit_ name default = declare ~integer:false ~loc ~range ~unit_ name default

let param_int ?(loc = Loc.none) ?range ?unit_ name default =
  let range = Option.map (fun (lo, hi) -> (float_of_int lo, float_of_int hi)) range in
  map int_of_float (declare ~integer:true ~loc ~range ~unit_ name (float_of_int default))

let feature ?(loc = Loc.none) ?(suppressed = false) ~name shape _ st =
  if List.exists (fun f -> f.f_name = name) st.features_rev then
    Error ("feature en double : " ^ name, loc, st)
  else
    let subs = Shape.subterms shape in
    let deps =
      List.filter_map
        (fun f -> if List.mem (Shape.id f.f_shape) subs then Some f.f_id else None)
        st.features_rev
      |> List.sort compare
    in
    let f =
      { f_id = List.length st.features_rev; f_name = name; f_loc = loc; f_deps = deps; f_shape = shape;
        f_suppressed = suppressed }
    in
    Ok ((if suppressed then Shape.suppressed shape else shape), { st with features_rev = f :: st.features_rev })

let sketch ?(loc = Loc.none) ~name d _ st = Ok ((), { st with sketches_rev = { s_name = name; s_loc = loc; s_drawn = d } :: st.sketches_rev })

let run ?(overrides = []) m =
  match m overrides { params_rev = []; features_rev = []; sketches_rev = [] } with
  | Error (message, loc, st) -> Error { message; loc; journal = journal_of st }
  | Ok (x, st) -> (
      match
        List.find_opt (fun (n, _) -> not (List.exists (fun p -> p.p_name = n) st.params_rev)) overrides
      with
      | Some (n, _) -> Error { message = "paramètre inconnu : " ^ n; loc = Loc.none; journal = journal_of st }
      | None -> Ok (x, journal_of st))
