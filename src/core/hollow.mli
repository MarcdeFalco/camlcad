(** Évidement d'un solide quelconque (Black Book ch. 6, Shell ; ch. 9, Thicken) : le vide
    laissé par une coque d'épaisseur constante, calculé sur le maillage, sans noyau. *)

val cavity : t:float -> openings:Geom.Frame.t list -> Mesh.t -> Mesh.t
(** [cavity ~t ~openings m] : le maillage fermé [m] rentré de [t] (mm) le long de ses normales.
    Chaque sommet va au point qui est à [t] de tous les plans des faces voisines (au sens des
    moindres carrés) : exact aux arêtes et aux coins d'un polyèdre, normal à la surface
    ailleurs.

    [openings] : plans des faces laissées ouvertes (origine sur la face, z = normale
    sortante). Elles sont poussées de {!overshoot} vers l'extérieur au lieu de rentrer : le
    vide y débouche franchement.

    Valable tant que [t] reste sous le rayon de courbure des creux vus de l'intérieur (congé
    convexe plus petit que [t], paroi plus mince que [2 t]) ; au-delà des triangles se
    retournent : voir {!folded}. *)

val overshoot : float
(** 0,05 mm. *)

val folded : Mesh.t -> Mesh.t -> int
(** [folded m c] : nombre de triangles de la cavité [c] de [m] nettement retournés par
    rapport à [m] (0 si l'épaisseur convient partout). *)

val folded_area : Mesh.t -> Mesh.t -> float
(** Part (0 à 1) de la surface de [m] que portent ces triangles. Au-delà d'un quart, ou si la
    cavité n'a pas de volume, [Eval] tient l'épaisseur pour plus grande que la pièce : pas de
    vide, la coque reste pleine. En deçà (petits congés), le défaut est local. *)
