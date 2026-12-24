(** Filetages métriques ISO (profil triangulaire à 60°), pour visser des pièces imprimées.

    Le filet est maillé le long de ses deux hélices, crête et fond : 4 triangles par segment,
    soit 144 par tour avec les 36 segments par défaut. Filet à droite, un seul filet. Axe : z, de 0 à [h]. Unités : mm. *)

val pitch : float -> float
(** Pas gros ISO pour un diamètre nominal de M2 à M24, par exemple [pitch 6. = 1.] ; entre deux
    diamètres de la table, pas interpolé (un diamètre réglé au curseur reste valable). Lève
    [Invalid_argument] en dehors. *)

val section : ?segments:int -> d:float -> pitch:float -> unit -> Cad.Profile.t
(** Section à z = 0 : diamètre extérieur [d], profondeur du filet [0.6134 pitch]
    (filetage extérieur ISO), crête à 180°. [segments] : points sur le tour (défaut 36).
    Une torsion d'un tour par pas en refait le filet, en bien plus de triangles que [rod]. *)

val rod : ?segments:int -> d:float -> pitch:float -> h:float -> unit -> Cad.Shape.t
(** Tige filetée (vis) de hauteur [h]. Lève [Invalid_argument] si [d], [pitch] ou [h] <= 0,
    ou si le filet est plus profond que le rayon ([0.6134 pitch >= d / 2]). *)

val tap : ?clearance:float -> ?segments:int -> d:float -> pitch:float -> h:float -> unit -> Cad.Shape.t
(** Outil de taraudage à retirer d'une pièce (filetage intérieur) : la tige agrandie de
    [clearance] au rayon (défaut 0.15, jeu d'impression), un peu plus haute ([h] + 0.02,
    décalée de 0.01 vers le bas) pour ne pas laisser de peau aux faces d'entrée et de sortie. *)
