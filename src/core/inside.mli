(** Un point est-il dans la matière ? Calculé sur l'arbre ([Shape.view]), sans noyau, pour les
    outils qui doivent savoir où une face est visible ({!Round}). *)

val point : Shape.t -> Geom.V3.t -> bool
(** [point s] prépare le solide une fois ; à appliquer partiellement pour plusieurs points. Exact
    pour les formes simples et les booléens ; à la tolérance du maillage près pour un lissage, un
    balayage ou une dépouille ; à 1 % de l'épaisseur près pour le vide d'une coque hors de ses
    faces planes et cylindriques, et de même pour [Profile.offset]. Un point exactement sur la
    surface peut être rangé d'un côté ou de l'autre. *)
