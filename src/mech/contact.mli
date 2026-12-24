(** Contacts entre pièces placées : ce que {!Assembly.Check} calcule, sur une liste de pièces. *)

val groups : Part.t list -> Joint.t list -> Part.t list list
(** Pièces que des encastrements tiennent ensemble ; groupes et pièces dans l'ordre donné. *)

module Make (K : Cad.Kernel.S) : sig
  type placed = Part.t * Geom.Frame.t

  val interferences : solid:(Cad.Shape.t -> K.solid) -> tol:float -> Part.t list list -> placed list -> (string * string * float) list
  (** Paires qui se recouvrent de plus de [tol] mm³, dans l'ordre de la seconde liste. La première
      donne les groupes de pièces solidaires : deux pièces d'un même groupe sont comparées dans le
      repère de l'une d'elles, et non dans le monde. Une incrustation à fleur garde ainsi des
      faces exactement confondues quand le mécanisme tourne ; ailleurs, l'arrondi des
      coordonnées tournées lui inventait un recouvrement. *)

  val gaps : solid:(Cad.Shape.t -> K.solid) -> search:float -> placed list -> (string * string * float) list
  (** Paires à moins de [search] mm. *)
end
