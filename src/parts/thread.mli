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

val coarse : float -> float
(** Pas gros ISO du diamètre normalisé le plus proche (M2 à M64), sans erreur en dehors. *)

val cut :
  ?span:int -> ?clearance:float -> ?pitch:float -> ?h:float -> ?far:bool -> Cad.Shape.t -> string -> Cad.Shape.t
(** [cut corps "d/flanc"] : outil à retirer de [corps] pour fileter sa face cylindrique nommée
    ({!Cad.Round.on}, dont [span]) : [corps - cut corps "d/flanc"]. Diamètre, longueur et place sont
    lus sur la pièce et suivent ses paramètres. Arbre : ce qui est entre les filets de {!rod}, au
    diamètre de la face. Trou : {!tap} du filetage dont la face est l'avant-trou (diamètre nominal :
    celui du trou + 1,0825 pas), avec [clearance] au rayon.

    [pitch] : par défaut, pas gros du diamètre normalisé le plus proche (d'un trou de 5 mm : M6, pas
    de 1). [h] : longueur filetée depuis le début de la face, ou depuis sa fin avec [~far:true] ;
    toute la face par défaut ou si [h] la dépasse. Solide vide si la face est recouverte ou [corps]
    vide. Lève [Invalid_argument] comme {!Cad.Round.on}, ou si [pitch] ou [h] n'est pas positif, ou
    si le filet est plus profond que le rayon. *)

val sleeve :
  ?span:int -> ?clearance:float -> ?pitch:float -> ?h:float -> ?far:bool -> Cad.Shape.t -> string -> Cad.Shape.t
(** [sleeve corps "d/flanc"] : matière à ajouter à [corps] pour fileter un trou percé au diamètre
    nominal (Ø10 pour M10) : [corps + sleeve corps "d/flanc"]. Le trou est resserré à son diamètre
    intérieur, filets compris, ceux de {!tap} avec [clearance] au rayon ; le fond des filets s'arrête
    à la paroi. [span], [h], [far] et ce qui est lu sur la pièce : comme {!cut}.

    [pitch] : par défaut, pas gros de la taille normalisée du trou, à 0,25 mm près ; le nominal et le
    pas suivent donc un diamètre en paramètre. Lève [Invalid_argument] comme {!cut}, si la face est
    celle d'un arbre, ou si aucune taille normalisée ne convient et que [pitch] n'est pas donné. *)
