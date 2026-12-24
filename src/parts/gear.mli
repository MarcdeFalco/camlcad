(** Engrenages à développante de cercle : profil 2D, roues droites et roues coniques.

    Notations ISO : module [m] (mm), nombre de dents [z], angle de pression
    [alpha] (degrés, défaut 20). Rayon primitif [m z / 2], tête [+ m],
    pied [- 1.25 m]. Pas de correction de denture ni de détourage : en
    dessous d'environ 17 dents (pour 20°), le pied réel est légèrement
    creusé par la crémaillère et ce profil est un peu trop gras. *)

val pitch_radius : module_:float -> teeth:int -> float
val tip_radius : module_:float -> teeth:int -> float
val root_radius : module_:float -> teeth:int -> float

val center_distance : module_:float -> int -> int -> float
(** Entraxe de deux roues qui engrènent : [m (z1 + z2) / 2]. *)

val spur :
  ?pressure_angle:float -> ?backlash:float -> ?flank_points:int -> module_:float -> teeth:int -> unit ->
  Cad.Profile.t
(** Contour direct centré à l'origine, une dent centrée sur l'axe x.
    [backlash] (mm, défaut 0) est retiré de l'épaisseur au primitif, pour le
    jeu d'impression. [flank_points] : points par flanc (défaut 8).
    Lève [Invalid_argument] si [teeth < 4], [module_ <= 0] ou [flank_points < 1]. *)

val tooth_half_angle : ?pressure_angle:float -> ?backlash:float -> module_:float -> teeth:int -> float -> float
(** Demi-épaisseur angulaire (radians) d'une dent au rayon donné, entre le
    rayon de base et le rayon de tête. Exposé pour les tests. *)

(** {2 Roues prêtes à percer et à monter}

    Axe z, base (face arrière du moyeu) dans le plan z = 0, une dent centrée sur l'axe x.
    [bore] : diamètre de l'alésage, traversant (absent : pas d'alésage). [Invalid_argument] si
    une cote est impossible (moins de 4 dents, longueur négative, alésage plus gros que le pied). *)

val wheel :
  ?pressure_angle:float -> ?backlash:float -> ?bore:float -> ?hub:float * float -> module_:float -> teeth:int ->
  width:float -> unit -> Cad.Shape.t
(** Roue droite de largeur [width] ; [hub] : diamètre et longueur du moyeu, sous la denture. *)

val bevel :
  ?pressure_angle:float -> ?backlash:float -> ?bore:float -> ?hub:float -> ?mount:float -> module_:float ->
  teeth:int -> mate:int -> width:float -> unit -> Cad.Shape.t
(** Roue conique à denture droite, axes perpendiculaires, qui engrène avec une roue de [mate]
    dents de même module ; [module_] est pris au grand bout. Profil : développante de la roue
    droite équivalente sur le cône complémentaire (Tredgold), ramenée vers le sommet du cône.
    [width] : longueur des dents le long du cône.

    [mount] : distance de montage, de la base au sommet du cône primitif (défaut
    [bevel_mount], la plus petite). Deux roues engrènent quand leurs sommets coïncident et
    qu'une dent de l'une fait face à un creux de l'autre. Le reste de la longueur est le moyeu,
    de diamètre [hub] (défaut : celui du pied des dents). *)

val bevel_mount : module_:float -> teeth:int -> mate:int -> float
(** Distance du dessous de la denture au sommet du cône : [mount] ne peut pas être plus petit. *)

val bevel_ports :
  ?mount:float -> ?mate_mount:float -> module_:float -> teeth:int -> mate:int -> unit -> Geom.Frame.t * Geom.Frame.t
(** [(roue, conjuguée)] : où poser deux {!bevel} pour qu'elles engrènent, une dent en face d'un
    creux. Le sommet commun des cônes est à l'origine ; la roue ([teeth]) a l'axe z et se tient
    dessous, sa conjuguée ([mate]) a l'axe x et se tient du côté +x. Leurs z vont vers le
    sommet : le rapport de vitesse est [- teeth / mate]. [mount], [mate_mount] : les distances
    de montage données à {!bevel}. *)
