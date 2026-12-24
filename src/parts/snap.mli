(** Clip d'assemblage (Black Book ch. 4, Snap Fit) : un crochet sur une pièce, un logement dans
    l'autre, pour assembler deux pièces imprimées sans vis. Unités : mm et degrés.

    Repère commun : la lame part de z = 0 et monte selon z, large de [w] (centrée en x),
    épaisse de [t] (centrée en y) ; la dent dépasse de [d] vers +y. Assemblées, les deux faces
    se touchent en z = 0 : le logement, creusé vers z < 0 dans l'autre pièce, est l'image du
    crochet par un demi-tour autour de y. *)

val hook : ?catch:float -> w:float -> l:float -> t:float -> d:float -> unit -> Cad.Shape.t
(** Crochet de longueur totale [l], dent comprise, avec un congé au pied du côté tendu.
    [catch] : angle entre la face de retenue et l'axe, de 30 à 90 (défaut 45 : démontable, et
    imprimable debout sans support ; 90 : assemblage définitif). Entrée de la dent à 30°.
    Lève [Invalid_argument] si une dimension est <= 0, si [catch] sort de [30, 90], ou si la
    lame libre sous la dent ({!free_length}) est plus courte que [2 t]. *)

val socket : ?catch:float -> ?clearance:float -> w:float -> l:float -> t:float -> d:float -> unit -> Cad.Shape.t
(** Logement du crochet de mêmes cotes : outil à retirer de l'autre pièce, de z = 0 vers
    z < 0, agrandi de [clearance] (défaut 0,2) et ouvert de [d] derrière la lame, qui fléchit
    pour passer. Lève [Invalid_argument] comme {!hook}, ou si [clearance < 0]. *)

val free_length : ?catch:float -> l:float -> d:float -> unit -> float
(** Longueur de lame du pied à la dent. *)

val strain : ?catch:float -> l:float -> t:float -> d:float -> unit -> float
(** Allongement maximal au pied quand la dent s'efface : [1,5 t d / free_length²] (poutre
    encastrée, section constante), sans unité ; 0,02 = 2 %. À comparer à ce que le plastique
    supporte, moins encore si la flexion tire sur les couches (crochet imprimé debout). *)
