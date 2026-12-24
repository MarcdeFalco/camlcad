(** Faces cylindriques d'un solide (arbres et trous), calculées sur son arbre ([Shape.view]), sans
    noyau : le pendant de {!Face.on} pour ce qui se filette. [Round.on corps "d/flanc"] donne
    l'axe, le rayon et la longueur {e visible} de la face, qui suivent les paramètres : l'arbre
    enfoncé dans une plaque commence à la plaque, le trou percé par un outil qui dépasse s'arrête
    aux parois.

    Noms :
    - [Cylinder] : ["flanc"] ;
    - [Extrude] sans torsion, dépouille ni échelle : ["cercle0"], ["cercle1"]… un par disque du
      profil, dans l'ordre de [Profile.view] ;
    - [Revolve] : le nom du côté du profil parallèle à l'axe (["p3-p7"] dans une esquisse, ["c1"]
      dans un [Profile.polygon]) ;
    - [Cavity] : ceux du corps, au rayon rentré de l'épaisseur ;
    - [Union], [Intersection], [Difference] : ["g/"] ou ["d/"] devant le nom, comme pour les faces
      planes ; le chemin peut s'omettre s'il ne reste qu'un cylindre de ce nom ;
    - [Place], [Mirror], [Scale] uniforme : ceux de l'enfant.
    Les autres n'en ont pas (un arc d'esquisse est fait de facettes, sans nom). *)

type t = {
  frame : Geom.Frame.t;  (** origine sur l'axe, au début de la face ; z le long de l'axe *)
  r : float;
  h : float;  (** longueur ; 0 si la face est tout entière recouverte *)
  outer : bool;  (** arbre (matière dedans) ou trou *)
}

val all : Shape.t -> (string * t) list
(** Tous les cylindres de l'arbre, nommés, en entier : rien n'est découpé. Calcul rapide. *)

val on : ?span:int -> Shape.t -> string -> t
(** [on s nom] : la partie visible de la face nommée, c'est-à-dire là où, d'un côté au moins de
    l'axe, la matière de [s] s'arrête sur elle. Un trou qui traverse deux parois a deux parties :
    la plus longue est rendue (la première, à longueur égale), ou celle que [~span] désigne (à
    partir de 0, dans le sens de l'axe). Rayon et longueur nuls pour
    [Shape.empty] ; une étape supprimée temporairement garde ses faces. Lève [Invalid_argument] si aucun cylindre ne porte ce nom,
    si plusieurs cylindres différents le portent, ou si la partie demandée n'existe pas. *)

val spans : Shape.t -> t -> t list
(** Parties visibles, dans [s], d'un cylindre de {!all}[ s], dans le sens de l'axe. Exactes au
    droit des faces planes perpendiculaires à l'axe ; un bout en biais ou courbe est pris à son point le plus loin, à
    un millième du rayon près ; une interruption
    plus courte qu'un centième de la distance entre deux faces planes peut être manquée. *)
