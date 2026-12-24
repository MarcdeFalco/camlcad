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

(* Texte [live_prefix ^ code ^ live_suffix] en cours de compilation ; ses littéraux. *)
let instrumenting = ref None
let slots = ref [||]

let instrument s =
  match !instrumenting with
  | None -> s
  | Some text ->
      instrumenting := None;
      let getter ~int = if int then "Cad_web_hook.int" else "Cad_web_hook.float" in
      let s, found = Cad_live.instrument ~offset:(String.length live_prefix) ~text ~getter s in
      slots := found;
      s

(* [Cad.Doc.run], positions ramenées au texte courant. *)
let run ~overrides m =
  match (Cad.Doc.run ~overrides m, !live) with
  | r, None -> r
  | Ok (a, j), Some t -> Ok (a, Cad_live.journal t j)
  | Error e, Some t -> Error { e with loc = Cad_live.relocate t e.loc; journal = Cad_live.journal t e.journal }

(* Change les nombres du modèle compilé si le code ne diffère que par eux. Une exception du code
   (levée hors de la monade) laisse la compilation ordinaire la signaler. *)
let patched code =
  match Option.bind !live (fun t -> Cad_live.patch t code) with
  | None -> false
  | Some t -> (
      live := Some t;
      Cad_web_hook.table := Cad_live.values t;
      match Cad_web_hook.rebuild () with () -> true | exception _ -> false)

(* Compilations depuis le démarrage ; rendu avec les durées, il se contrôle sans chronomètre. *)
let count = ref 0
let timing () = ("compiles", float !count)

(* Compile le code dans une fonction, ses nombres lus dans une table. Faux au moindre échec : la
   compilation ordinaire, qui suit, donne alors les messages d'erreur. *)
let compile code =
  incr count;
  let ppf = Format.formatter_of_buffer (Buffer.create 256) in
  let use ~filename code =
    match Top.Wrapped.use () ~filename ~ppf_answer:ppf code with
    | Top.Wrapped.Success (ok, _) -> ok
    | Top.Wrapped.Error _ -> false
  in
  let mech = "let () = Cad_web_hook.set_mech_fn __cad_make" in
  let text = live_prefix ^ code ^ live_suffix in
  instrumenting := Some text;
  let compiled =
    Fun.protect ~finally:(fun () -> instrumenting := None) (fun () -> use ~filename:"model.ml" text)
  in
  let hooked () =
    match Top.Wrapped.check () mech with
    | Top.Wrapped.Success _ -> use ~filename:"(camlcad)" mech
    | Top.Wrapped.Error _ -> use ~filename:"(camlcad)" "let () = Cad_web_hook.set_fn __cad_make"
  in
  live := if compiled then Cad_live.make code !slots else None;
  !live <> None && hooked () && patched code

(* Avant une compilation ordinaire. *)
let reset () = live := None
