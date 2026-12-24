(** Faces planes d'un solide, calculées sur son arbre ([Shape.view]), sans noyau.

    Une esquisse posée sur une face de la pièce s'écrit [Face.frame extrusion1 2] au lieu
    d'un repère en coordonnées fixes : quand un paramètre change (la hauteur de
    l'extrusion), la face bouge et l'esquisse la suit.

    Faces reconnues, dans cet ordre pour chaque nœud (numéros stables tant que la
    structure de l'arbre ne change pas) :
    - [Cube] : −z, +z, −y, +y, −x, +x ;
    - [Cylinder] : bas, haut ;
    - [Extrude] : bas, haut ; puis, sans torsion, ni dépouille, ni échelle du haut, un flanc
      par côté des polygones du profil (dans l'ordre de [Profile.view], unions et
      différences parcourues) ;
    - [Revolve] : un disque ou une couronne par côté du profil perpendiculaire à l'axe (dans
      l'ordre de [Profile.view]) ; puis, si l'angle est inférieur à 360°, les deux bouts ;
    - [Loft] : le premier profil (vers l'arrière), le dernier (vers l'avant) ;
    - [Cavity] : celles du corps, rentrées de l'épaisseur (ouvertures : juste au-dehors) ;
    - [Union], [Intersection] : celles de gauche puis de droite ; [Difference] : de même,
      celles de droite retournées (une face de l'outil devient une paroi du trou) ;
    - [Place], [Mirror], [Scale] : celles de l'enfant, transformées.
    Les autres (sphère, balayage, maillage) n'en ont pas.

    Une face est un plan orienté : sa normale sort de la matière. Rien n'est découpé : une
    face recouverte par une union reste dans la liste. *)

type plane = { normal : Geom.V3.t; point : Geom.V3.t }
(** [normal] unitaire, sortante ; [point] : un point du plan. *)

val planes : Shape.t -> plane list

val frame_of_plane : plane -> Geom.Frame.t
(** Repère d'esquisse d'une face, comme l'éditeur le prend : z = la normale ; origine =
    projection de l'origine du monde sur le plan ; face couchée ([|normal.z| ≥ 0,9]) : x =
    projection de x du monde ; face debout : y = verticale du monde, x = y ∧ z. *)

val frame : Shape.t -> int -> Geom.Frame.t
(** [frame s k] : repère d'esquisse de la face [k] (à partir de 0) de [planes s].
    Lève [Invalid_argument] si [s] a moins de [k + 1] faces, sauf pour le solide vide
    ([Shape.empty], ce que rend une étape supprimée temporairement) : repère du monde, pour
    que ce qui était posé dessus s'évalue (à vide) au lieu de faire échouer le modèle. *)

val distance : Geom.Frame.t -> Shape.t -> int -> float
(** [distance f s k] : distance signée, le long de l'axe z de [f], de l'origine de [f] au
    plan de la face [k] de [s]. Sert à l'extrusion « jusqu'à une face » (Black Book ch. 3,
    Extent « To ») : la hauteur suit la face quand un paramètre la déplace. Lève
    [Invalid_argument] comme {!frame} ; [0.] pour le solide vide. *)

val all_corners : Shape.t -> Geom.V3.t list list
(** Sommets de toutes les faces, dans l'ordre de {!planes} : [corners s k] en est l'élément [k].
    À prendre pour parcourir toutes les faces : le calcul est fait une seule fois. *)

val corners : Shape.t -> int -> Geom.V3.t list
(** Sommets de la face [k] (dans le monde), dans l'ordre de leur contour : les quatre coins
    d'une face de cube ou d'un flanc d'extrusion, les sommets des polygones du profil pour le
    bas et le haut d'une extrusion (tous les polygones, trous compris) ou les bouts d'un
    lissage ; liste vide pour un cylindre ou une face sans sommet connu. Comme pour
    {!planes}, rien n'est découpé : un coin recouvert par une union reste. Lève
    [Invalid_argument] comme {!frame}. *)

val corner_x : Shape.t -> int -> int -> float
val corner_y : Shape.t -> int -> int -> float
(** [corner_x s k i], [corner_y s k i] : coordonnées du sommet [i] de la face [k] dans le
    repère {!frame}[ s k] (une esquisse posée sur la face y accroche ses points : ils
    suivent la face quand un paramètre l'allonge). Lèvent [Invalid_argument] si la face ou
    le sommet n'existe pas. *)

val find : ?eps:float -> Shape.t -> plane -> int option
(** Numéro de la première face de [s] qui porte ce plan (même normale, même plan, à [eps]
    près ; défaut 1e-4). *)
