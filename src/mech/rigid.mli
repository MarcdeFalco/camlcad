(** Pièces solidaires d'un mécanisme : celles que des encastrements ([Joint.fixed]) tiennent
    ensemble, comme une plaque et ses lettres d'une autre couleur. Elles s'impriment d'un bloc. *)

val groups : Assembly.t -> Part.t list list
(** Chaque pièce dans un seul groupe ; groupes et pièces dans l'ordre de {!Assembly.parts}. *)

val placed : Assembly.t -> Assembly.pose -> (Part.t * Geom.Frame.t) list list
(** Les mêmes, à leur place dans le monde pour une pose. *)
