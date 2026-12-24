(** Motif de trous réparti sur une région (Black Book ch. 4, Geometric Pattern) : grille
    d'aération, allègement d'une plaque. Profils 2D purs, mm. *)

(** Forme des ouvertures ; [size] est le plat à plat, le diamètre ou le côté. Les hexagones ont
    une pointe en haut : percés dans une paroi verticale, ils s'impriment sans support. *)
type shape = Hex | Round | Square

val centres : ?shape:shape -> ?margin:float -> size:float -> wall:float -> Cad.Profile.t -> Geom.V2.t list
(** Centres des ouvertures entières qui tiennent dans la région, à au moins [margin] (défaut
    [wall]) de son bord et de ses trous ; aucune ouverture coupée. Réseau en quinconce ([Hex],
    défaut, et [Round]) ou carré ([Square]), de pas [size + wall], centré sur la boîte de la
    région. La distance au bord est minorée près de la jonction de deux profils réunis : une
    ouverture qui la chevauche peut être écartée à tort, jamais gardée à tort. Lève
    [Invalid_argument] si [size] ou [wall] <= 0, si [margin < 0], ou si le réseau dépasse
    5 000 emplacements. *)

val holes : ?shape:shape -> ?margin:float -> size:float -> wall:float -> Cad.Profile.t -> Cad.Profile.t
(** Réunion des ouvertures de {!centres}, à retirer de la région ou à extruder en outil de
    coupe ; profil vide (polygone sans point) si aucune ne tient. Suit la région : si elle
    dépend d'un paramètre, le motif se recalcule. *)
