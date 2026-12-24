(** Mouvement en plusieurs étapes (le pliage d'une boîte imprimée à plat) : à chaque étape,
    une ou plusieurs coordonnées vont ensemble à une valeur, les autres gardent la leur. *)

type t = (string * float) list list
(** Une liste par étape : [ [ "gauche", 90.; "droite", 90. ]; [ "couvercle", 90. ] ]. *)

val names : t -> string list
(** Coordonnées citées, sans doublon, dans l'ordre. *)

val at : init:(string -> float) -> t -> float -> (string * float) list
(** [at ~init étapes u] : valeur de chaque coordonnée citée à l'avancement [u] : 0 au départ
    (valeurs [init]), 1 à la fin de la première étape, 1.5 au milieu de la deuxième. [u] est
    ramené entre 0 et le nombre d'étapes. *)
