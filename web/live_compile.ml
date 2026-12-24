(* Compilation du modèle avec ses nombres dans une table, pour que changer une cote ne recompile
   pas le code (voir [Cad_live]). Le préprocesseur du toplevel appelle [instrument] avant le ppx. *)

module Top = Js_of_ocaml_toplevel

(* Demandée par le code compilé d'un gros modèle. js_of_ocaml ignore cet appel, mais le toplevel
   cherche la primitive au chargement ; en compilation séparée sous OCaml 5 (profil dev), elle
   n'est pas dans la table et le modèle est refusé. On la déclare, vide. *)
let () =
  let open Js_of_ocaml.Js in
  let name = "caml_ensure_stack_capacity" in
  let runtime = Unsafe.get Unsafe.global "jsoo_runtime" in
  Optdef.iter runtime (fun r ->
      if not (Optdef.test (Unsafe.get r name)) then Unsafe.set r name (wrap_callback (fun (_ : int) -> 0)))

(* Modèle compilé avec ses nombres dans une table (Cad_live), sinon [None]. *)
let live : Cad_live.t option ref = ref None

let live_prefix = "let __cad_make () = let module M = struct\n# 1 \"model.ml\"\n"
let live_suffix = "\nend in M.model\n"

(* Compilation en cours : le texte, et la place du code de l'utilisateur dans chacun des éléments
   du seul [include struct … end] qu'il contient, ou dans le tout. *)
type job = { text : string; parts : (int * int) list; grouped : bool; first : int }

let job = ref None
let found = ref []

let instrument s =
  match !job with
  | None -> s
  | Some j ->
      job := None;
      let next = ref j.first in
      let one items (offset, len) =
        let getter ~int = if int then "Cad_web_hook.int" else "Cad_web_hook.float" in
        let items, slots = Cad_live.instrument ~offset ~len ~first:!next ~text:j.text ~getter items in
        next := !next + Array.length slots;
        found := slots :: !found;
        items
      in
      let open Ppxlib in
      found := [];
      let s =
        match (s, j.parts) with
        | [ ({ pstr_desc = Pstr_include ({ pincl_mod = { pmod_desc = Pmod_structure items; _ } as m; _ } as i); _ } as top) ], parts
          when j.grouped && List.length items = List.length parts ->
            let items = List.concat (List.map2 (fun it p -> one [ it ] p) items parts) in
            [ { top with pstr_desc = Pstr_include { i with pincl_mod = { m with pmod_desc = Pmod_structure items } } } ]
        | _, [ p ] when not j.grouped -> one s p
        | _ -> s
      in
      found := List.rev !found;
      s

(* Compile une phrase ; [job] en repère les nombres. Rend leur place, par partie, ou [None]. *)
let use ?job:j ~filename code =
  let ppf = Format.formatter_of_buffer (Buffer.create 256) in
  job := j;
  let ok =
    Fun.protect ~finally:(fun () -> job := None) (fun () ->
        match Top.Wrapped.use () ~filename ~ppf_answer:ppf code with
        | Top.Wrapped.Success (ok, _) -> ok
        | Top.Wrapped.Error _ -> false)
  in
  if ok then Some !found else None

(* Position dans le code compilé → dans le texte courant ; [Step_compile] pose la sienne. *)
let relocate : (Cad.Loc.t -> Cad.Loc.t) ref = ref Fun.id

(* [Cad.Doc.run], positions ramenées au texte courant. *)
let run ~overrides m =
  match Cad.Doc.run ~overrides m with
  | Ok (a, j) -> Ok (a, Cad_live.journal !relocate j)
  | Error e -> Error { e with loc = !relocate e.loc; journal = Cad_live.journal !relocate e.journal }

(* Change les nombres du modèle compilé si le code ne diffère que par eux. Une exception du code
   (levée hors de la monade) laisse la compilation ordinaire la signaler. *)
let patched code =
  match Option.bind !live (fun t -> Cad_live.patch t code) with
  | None -> false
  | Some t -> (
      live := Some t;
      relocate := Cad_live.relocate t;
      Cad_web_hook.table := Cad_live.values t;
      match Cad_web_hook.rebuild () with () -> true | exception _ -> false)

(* Compilations depuis le démarrage ; rendu avec les durées, il se contrôle sans chronomètre. *)
let count = ref 0
let timing () = ("compiles", float !count)

(* Compile le code dans une fonction, ses nombres lus dans une table. Faux au moindre échec : la
   compilation ordinaire, qui suit, donne alors les messages d'erreur. *)
let compile code =
  incr count;
  let mech = "let () = Cad_web_hook.set_mech_fn __cad_make" in
  let text = live_prefix ^ code ^ live_suffix in
  let parts = [ (String.length live_prefix, String.length code) ] in
  let compiled = use ~job:{ text; parts; grouped = false; first = 0 } ~filename:"model.ml" text in
  let hooked () =
    match Top.Wrapped.check () mech with
    | Top.Wrapped.Success _ -> use ~filename:"(camlcad)" mech <> None
    | Top.Wrapped.Error _ -> use ~filename:"(camlcad)" "let () = Cad_web_hook.set_fn __cad_make" <> None
  in
  live := (match compiled with Some [ slots ] -> Cad_live.make code slots | _ -> None);
  !live <> None && hooked () && patched code

(* Avant une compilation ordinaire. *)
let reset () =
  live := None;
  relocate := Fun.id
