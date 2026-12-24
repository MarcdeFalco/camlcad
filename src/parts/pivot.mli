(** Articulations imprimables, sans vis ni collage : un axe fendu qui se clipse, ou deux
    pointes coniques captives. Formes pures, axe z, unités mm. [clearance] (défaut 0.3) est
    le jeu d'impression, mesuré perpendiculairement aux surfaces en regard. *)

(** {2 Axe clipsé}

    L'axe tient à une pièce A et se dresse sur sa face z = 0. La pièce B, d'épaisseur [e],
    se pose dessus à z = [clearance] ; les deux moitiés de l'axe plient au passage, puis leur
    lèvre conique se loge dans le chambrage de B. Rien ne dépasse de B : une autre pièce peut
    passer au-dessus. L'axe s'imprime debout, sans support. *)

val axle : ?clearance:float -> ?grip:float -> r:float -> e:float -> unit -> Cad.Shape.t
(** L'axe, à ajouter à A : de z = 0 à z <= [clearance + e]. [r] : rayon ; [grip] (défaut
    0.25) : ce que chaque moitié doit plier pour passer. Lève [Invalid_argument] si [r < 1.5]
    ou si [e] est trop mince pour la lèvre ([e < min_thickness]). *)

val bore : ?clearance:float -> ?grip:float -> r:float -> e:float -> unit -> Cad.Shape.t
(** L'outil à retirer de B, B occupant 0 <= z <= [e] dans son repère : alésage et chambrage
    vers le haut. Mêmes arguments, mêmes erreurs que {!axle}. *)

val head_radius : ?clearance:float -> ?grip:float -> float -> float
(** Rayon du chambrage pour un axe de rayon [r] : B doit garder de la matière autour. *)

val min_thickness : ?clearance:float -> ?grip:float -> unit -> float
(** Plus petite épaisseur [e] admise. *)

val strain : ?clearance:float -> ?grip:float -> r:float -> e:float -> unit -> float
(** Allongement maximal à la racine d'une moitié pendant le clipsage (poutre encastrée,
    [3 t grip / 2 L²]) : à garder sous 0.04 environ en PLA, 0.06 en PETG. *)

(** {2 Pointes captives}

    Une pointe conique à 45° dans une empreinte assortie : deux pointes opposées tiennent une
    pièce sans axe traversant. S'imprime en place, axe horizontal, ou se clipse si les bras
    qui portent les empreintes plient. *)

val cone : r:float -> Cad.Shape.t
(** La pointe : base de rayon [r] à z = 0, bout plat de rayon 0.4 à z = [r - 0.4].
    Lève [Invalid_argument] si [r < 1]. *)

val socket : ?clearance:float -> r:float -> unit -> Cad.Shape.t
(** L'empreinte à retirer, dans le même repère que la {!cone} qu'elle reçoit. La face de la
    pièce creusée est attendue à z = [clearance] ; l'outil déborde d'un peu dessous. *)

(** {2 Barre} *)

val link : l:float -> w:float -> h:float -> Cad.Shape.t
(** Barre à bouts ronds de largeur [w] et d'épaisseur [h] : axes en (0, 0) et (l, 0), base à
    z = 0. *)
