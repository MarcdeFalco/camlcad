(** Pliage d'un assemblage par étapes ({!Assembly.stages}) : contrôle de tout le trajet, et
    recherche d'un ordre sans collision. *)

module Make (K : Cad.Kernel.S) : sig
  val along : solid:(Cad.Shape.t -> K.solid) -> ?tol:float -> ?steps:int -> search:float -> Assembly.t -> (Clash.pass list, string) result
  (** Paires de pièces à moins de [search] mm en route : [steps] points par étape (18 par défaut,
      5° pour un pli de 90°), puis cinq fois plus serrés autour de chaque rencontre
      ({!Clash.around}). [Error] si une pose est hors d'atteinte. *)

  val order : solid:(Cad.Shape.t -> K.solid) -> ?steps:int -> grip:float -> Assembly.t -> (string * float) list -> Stages.t option
  (** Un ordre de pliage ({!Stages.order}) qui mène chaque coordonnée à la valeur donnée sans
      recouvrement plus épais que [grip] mm, contrôlé aux mêmes points. Les pièces reliées
      directement l'une à l'autre ne comptent pas : l'ordre n'y change rien. *)
end
