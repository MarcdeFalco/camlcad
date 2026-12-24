(** Faces planes d'un solide, calculées sur son arbre ([Shape.view]), sans noyau.

    Une esquisse posée sur une face de la pièce s'écrit [Face.frame extrusion1 2] au lieu
    d'un repère en coordonnées fixes : quand un paramètre change (la hauteur de
    l'extrusion), la face bouge et l'esquisse la suit.

    Faces reconnues, dans cet ordre pour chaque nœud (numéros stables tant que la
    structure de l'arbre ne change pas ; pour une référence qui y résiste, voir {!on}) :
    - [Cube] : −z, +z, −y, +y, −x, +x ;
    - [Cylinder] : bas, haut ;
    - [Extrude] : bas, haut ; puis, sans torsion, ni dépouille, ni échelle du haut, un flanc
      par côté des polygones du profil (dans l'ordre de [Profile.view], unions et
      différences parcourues) ; ceux d'un profil décalé ([Profile.offset]) viennent après
      toutes les autres faces du solide, déplacés du décalage, et sans sommet connu ;
    - [Revolve] : un disque ou une couronne par côté du profil perpendiculaire à l'axe (dans
      l'ordre de [Profile.view]) ; puis, si l'angle est inférieur à 360°, les deux bouts ;
    - [Loft] : le premier profil (vers l'arrière), le dernier (vers l'avant) ;
    - [Cavity] : celles du corps, rentrées de l'épaisseur (ouvertures : juste au-dehors) ;
    - [Rib] : les deux joues (contre la normale du plan, puis selon elle), puis le bord porté par
      la ligne ;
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
    [Shape.empty] : repère du monde. Étape supprimée temporairement ({!Shape.suppressed}) : la
    face qu'elle avait, pour que ce qui est posé dessus reste en place. *)

val distance : Geom.Frame.t -> Shape.t -> int -> float
(** [distance f s k] : distance signée, le long de l'axe z de [f], de l'origine de [f] au
    plan de la face [k] de [s]. Sert à l'extrusion « jusqu'à une face » (Black Book ch. 3,
    Extent « To ») : la hauteur suit la face quand un paramètre la déplace. Lève
    [Invalid_argument] comme {!frame} ; [0.] pour le solide vide. *)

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

(** {2 Par nom}

    Un numéro change dès qu'une face s'ajoute avant lui : une encoche dans le profil, un arc
    découpé plus finement. Un nom, non. Si la face n'existe plus, c'est une erreur qui la
    nomme, jamais une autre face.

    - [Cube] : ["bas"], ["haut"], ["avant"] (−y), ["arriere"] (+y), ["gauche"] (−x), ["droite"] (+x) ;
    - [Cylinder], [Extrude] : ["bas"], ["haut"] ; flanc : le nom du côté du profil, ["p3-p7"]
      entre les points 3 et 7 d'une esquisse (numéros de création, le plus petit d'abord),
      ["c0"], ["c1"]… pour un [Profile.polygon] ; une facette d'arc n'a pas de nom ; côté d'un
      profil décalé ([Profile.offset]) : ["decale:p3-p7"] ;
    - [Revolve] : le nom du côté du profil ; ["debut"] et ["fin"] si l'angle est partiel ;
    - [Loft] : ["debut"], ["fin"] ; [Rib] : ["bas"], ["haut"] (les joues), ["ligne"] ;
    - [Union], [Intersection], [Difference] : ["g/"] ou ["d/"] (opérande gauche ou droite) devant
      le nom ; le chemin peut s'omettre s'il ne reste qu'un plan de ce nom ;
    - [Place], [Mirror], [Scale], [Cavity] : les noms de l'enfant.

    Un côté coupé en deux par une encoche (["p3-p7"] devenu ["p3-p9"] … ["p7-p10"]) est
    retrouvé : les deux morceaux portent le même plan.

    Une étape supprimée temporairement garde ses noms, seule ou dans une combinaison : ce qui est
    posé sur ses faces ne bouge pas. {!planes} et {!names} ne listent pas ses faces.

    Orientation. Le repère d'une face que l'on incline par un paramètre tourne de 90° sur
    lui-même quand elle passe de debout à couchée (voir {!frame_of_plane}). Pour l'éviter, le nom
    est suivi de celui d'une autre face, vers laquelle pointe l'axe y : [Face.on toit "p1-p2^haut"] ;
    ["p1-p2^-haut"] : à l'opposé. L'origine ne change pas. Accepté par {!on}, {!at}, {!outline}, {!point_x} et
    {!point_y} (et par {!upto}, sans effet). Lève [Invalid_argument] si les deux faces sont
    parallèles. *)

val on : Shape.t -> string -> Geom.Frame.t
(** [on s nom] : repère d'esquisse ({!frame_of_plane}) de la face nommée. [Frame.world] pour
    [Shape.empty]. Lève [Invalid_argument] si aucune face ne porte ce nom, si
    plusieurs plans différents le portent, ou, pour un flanc d'extrusion, si le contour du profil
    se croise (cotes incompatibles avec le dessin : ses côtés n'ont plus de dehors). *)

val at : Shape.t -> string -> Geom.V3.t -> Geom.Frame.t
(** [at s nom p] : le repère {!on}[ s nom], mêmes axes, dont l'origine est le point [p] du monde
    projeté sur la face. Pour centrer un dessin sur une face, inclinée ou non, en donnant un point
    connu de la pièce. Repère du monde déplacé en [p] pour le solide vide. Lève
    [Invalid_argument] comme {!on}. *)

val upto : Geom.Frame.t -> Shape.t -> string -> float
(** [upto f s nom] : distance signée, le long de l'axe z de [f], de l'origine de [f] à la face
    nommée de [s]. 0 pour le solide vide. Lève [Invalid_argument] comme {!on}. *)

val meet : Geom.Frame.t -> Shape.t -> string -> string -> Geom.V2.t
(** [meet f s a b] : le point du plan xy de [f] où se croisent les faces [a] et [b] de [s], en
    coordonnées de [f]. C'est un coin de la coupe de la pièce par ce plan : une ligne tracée dans
    un plan milieu y accroche ses bouts, et les suit. Rien n'est découpé : les deux plans sont
    prolongés. [V2.zero] pour le solide vide. Lève [Invalid_argument] comme {!on}, ou si les deux
    faces et le plan n'ont pas un point commun unique. *)

val names : Shape.t -> string option list
(** Nom complet de chaque face de {!planes}, dans le même ordre : [Some ""] pour une facette
    sans nom, [None] si le nom désigne plusieurs plans. *)

val point_x : Shape.t -> string -> string -> float
val point_y : Shape.t -> string -> string -> float
(** [point_x s "haut" "p3"], [point_y s "haut" "p3"] : {!corner_x} et {!corner_y} par nom, dans le
    repère {!on}[ s "haut"]. Sommet du bas, du haut d'une extrusion ou d'un bout de lissage : le
    point de l'esquisse, ["p3"] ; d'un flanc : ["p3/bas"], ["p3/haut"]. Sans esquisse (cube,
    [Profile.polygon], point au milieu d'un arc) : le numéro du sommet dans la face, ["2"]. 0 pour le
    solide vide. Lèvent [Invalid_argument], en nommant les sommets connus, si la face ou le
    sommet n'existe pas ou n'est pas unique. *)

val outline : Shape.t -> string -> string -> Geom.V2.t list
(** [outline s "haut" "p3"] : le contour de la face qui passe par ce sommet (nommé comme pour
    {!point_x} ; le premier, si plusieurs contours y passent), dans le repère {!on}[ s "haut"], arcs en
    facettes. Il suit les paramètres : c'est le tour que [Cad_parts.Edges] arrondit. Comme pour
    {!corners}, rien n'est découpé. [[]] pour le solide vide. Lève [Invalid_argument] comme {!on}, ou en
    nommant les sommets connus si celui-ci n'existe pas (un cercle n'a pas de sommet : voir {!Rim}).
    Un contour arrondi par [Profile.offset] n'a pas de sommet non plus : ["r0"] désigne le premier de la
    face, ["r1"] le deuxième (contours convexes seulement). *)

val named_corners : Shape.t -> (string * Geom.V3.t) list list
(** Sommets de toutes les faces de {!planes}, dans l'ordre de {!corners}, avec leur nom. Calculés
    en une fois : pour un parcours complet, à préférer à {!corners} face par face. *)

val sides : Profile.t -> (string * Geom.V2.t * Geom.V2.t * Geom.V2.t) list
(** Côtés des polygones d'un profil : nom (vide pour une facette), normale sortante (non
    unitaire), départ, arrivée ; sans ceux d'un contour décalé ([Profile.offset]). Pour les faces qu'un côté engendre ({!Barrel}). *)
