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

val order : ?budget:int -> clear:(done_:(string * float) list -> (string * float) list -> bool) -> (string * float) list -> t option
(** [order ~clear buts] : des étapes qui mènent chaque coordonnée à son but sans rencontre.
    [clear ~done_ ensemble] dit si le mouvement simultané de [ensemble] est libre quand celles
    de [done_] sont déjà à leur but et les autres au départ. L'ordre donné est préféré ; les
    mouvements qui peuvent se faire ensemble sont réunis. [None] si aucun ordre, une coordonnée
    après l'autre, ne convient, ou après [budget] questions (300 par défaut). *)
