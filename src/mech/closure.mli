(** Fermeture d'une liaison entre deux pièces placées. *)

val residual : (string -> Geom.Frame.t) -> Joint.t -> float list
(** Écarts (mm, et sinus d'angles) à annuler pour que la liaison soit satisfaite, les pièces étant
    là où le dit la fonction donnée. La liaison ne peut pas être une vis. *)
