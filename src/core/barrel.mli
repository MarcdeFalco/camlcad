(** Cylindres d'un arbre de solide, nommés, sans découpe : la matière première de {!Round} et de
    {!Inside}. Usage interne ; les noms sont décrits dans {!Round}. *)

type t = { a : Geom.V3.t; b : Geom.V3.t;  (** bouts de l'axe *) r : float; outer : bool }

val named : Shape.t -> (string * t) list
