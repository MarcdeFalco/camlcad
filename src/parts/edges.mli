(** Congé et chanfrein de tout le tour d'une face plane bordée de parois droites : le dessus arrondi
    d'une boîte, d'un couvercle, le bord d'une poche. Un congé d'arête par arête laisse les coins
    arrondis d'une boîte sans raccord ; ici, l'outil suit le contour entier, arcs compris.

    Les deux fonctions rendent la matière à retirer, à couper de la pièce :
    [Shape.(boite - Cad_parts.Edges.fillet ~r:3. (Face.on boite "haut") (Face.outline boite "haut" "0"))].
    Le contour est donné dans le plan xy du repère, z sortant de la matière, dans un sens ou dans
    l'autre. À un coin vif du contour, les deux arrondis se rejoignent en onglet.

    [~hole:true] : la face est autour du contour (bord d'une poche ou d'une ouverture) et non dedans.

    Solide vide pour un contour vide. Lèvent [Invalid_argument] si la cote est négative ou nulle, ou
    trop grande : supérieure au rayon d'un coin arrondi (vers l'intérieur) ou à la demi-largeur de la
    face, si bien que le contour rentré perdrait un côté ou se recouperait. *)

val fillet : ?hole:bool -> r:float -> Geom.Frame.t -> Geom.V2.t list -> Cad.Shape.t
(** Congé de rayon [r], en facettes d'au plus 5°. *)

val chamfer : ?hole:bool -> d:float -> Geom.Frame.t -> Geom.V2.t list -> Cad.Shape.t
(** Chanfrein à 45° de côté [d]. *)
