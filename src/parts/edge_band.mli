(** Congé et chanfrein de tout le bord d'une face plane (Hubs, « CAD modeling #1 ») : le contour
    entier, lignes et arcs mis bout à bout, comme la chaîne d'arêtes tangentes qu'un modeleur
    prend d'un clic. Les flancs sont supposés perpendiculaires à la face au voisinage du bord.
    Outils à retirer de la pièce, dans le repère de la face (z sortant, la face en z = 0) ;
    maillages fermés passés au noyau par [Cad.Shape.of_mesh] ; géométrie pure, mm. *)

val chamfer : d:float -> Geom.V2.t list -> Cad.Shape.t
(** [chamfer ~d c] : matière retirée par un chanfrein à 45° de [d] sur le bord du contour [c]
    (sens direct ou non), entre z = -d et z = 0. [Shape.empty] si le contour décalé de [d] vers
    l'intérieur perd un côté ou se recoupe (chanfrein trop grand). Lève [Invalid_argument] si
    [d <= 0] ou si [c] a moins de trois sommets. *)

val fillet : r:float -> Geom.V2.t list -> Cad.Shape.t
(** [fillet ~r c] : comme [chamfer], pour un congé de rayon [r] (quart de cercle en 12 tranches
    réglées, sommets sur l'arc). *)
