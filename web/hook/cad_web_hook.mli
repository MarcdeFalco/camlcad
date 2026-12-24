(** Point de rendez-vous entre le code utilisateur (évalué par le toplevel)
    et le worker : le worker ajoute [let () = Cad_web_hook.set model] après
    le source de l'utilisateur (ou [set_mech model] si le premier ne type
    pas), ce qui vérifie aussi le type de [model]. *)

type model = Solid of Cad.Shape.t Cad.Doc.t | Mech of Cad_mech.Assembly.t Cad.Doc.t

val set : Cad.Shape.t Cad.Doc.t -> unit
val set_mech : Cad_mech.Assembly.t Cad.Doc.t -> unit
val get : unit -> model option
val clear : unit -> unit

(** {2 Modèle réévaluable sans recompilation}

    Le code est compilé dans une fonction, ses nombres lus dans une table (voir [Cad_live]) : la
    rappeler après avoir changé la table donne le modèle du nouveau code. *)

val set_fn : (unit -> Cad.Shape.t Cad.Doc.t) -> unit
val set_mech_fn : (unit -> Cad_mech.Assembly.t Cad.Doc.t) -> unit

val rebuild : unit -> unit
(** Rappelle la fonction donnée à [set_fn] ou [set_mech_fn], dont le résultat devient celui de
    {!get}. Laisse passer les exceptions du code. Sans effet après [set] ou [set_mech]. *)

val table : float array ref
val float : int -> float
val int : int -> int
(** Nombre de rang [i] dans [table]. *)
