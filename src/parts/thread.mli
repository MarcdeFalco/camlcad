(** Filetages métriques ISO (profil à 60°), pour visser des pièces imprimées.

    Le filet est une surface hélicoïdale maillée directement : le profil ISO de base (crête de
    p/8, fond de p/4, profondeur 0.5413 p) avance d'un pas par tour (filet à droite, un seul
    filet), puis il est coupé net à z = 0 et z = [h]. Axe : z. Unités : mm. *)

val pitch : float -> float
(** Pas gros ISO pour un diamètre nominal (M2 … M24), par exemple [pitch 6. = 1.] ;
    lève [Invalid_argument] pour un diamètre hors de la table. *)

val depth : float -> float
(** Profondeur du filet pour un pas : 0.5413 [pitch]. Un trou lisse à tarauder au diamètre [d]
    fait donc [d - 2 depth pitch]. *)

val surface : ?segments:int -> d:float -> pitch:float -> h:float -> unit -> Cad.Mesh.t
(** Maillage fermé du filet, qui dépasse [0, h] des deux côtés (à couper aux bouts) ; le fond du
    filet passe à z = 0 du côté des x positifs. [segments] : côtés par tour (défaut 48, soit
    environ 400 triangles par tour). Mêmes exceptions que {!rod}. *)

val rod : ?segments:int -> d:float -> pitch:float -> h:float -> unit -> Cad.Shape.t
(** Tige filetée (vis) de hauteur [h]. Lève [Invalid_argument] si [d], [pitch] ou [h] <= 0, ou
    si le filet atteint l'axe ([depth pitch >= d / 2]). *)

val tap : ?clearance:float -> ?segments:int -> d:float -> pitch:float -> h:float -> unit -> Cad.Shape.t
(** Outil de taraudage à retirer d'une pièce (filetage intérieur) : la tige agrandie de
    [clearance] au rayon (défaut 0.15, jeu d'impression), un peu plus haute ([h] + 0.02,
    décalée de 0.01 vers le bas) pour ne pas laisser de peau aux faces d'entrée et de sortie. *)
