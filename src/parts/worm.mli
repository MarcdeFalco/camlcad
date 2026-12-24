(** Vis sans fin (filet trapézoïdal, à droite) et sa roue. Notations de {!Gear} : [module_]
    est le module axial de la vis, égal au module apparent de la roue. Unités : mm, degrés. *)

val lead : module_:float -> starts:int -> float
(** Avance par tour : [pi × module × filets]. *)

val lead_angle : module_:float -> starts:int -> d:float -> float
(** Inclinaison du filet au diamètre primitif [d], qui est aussi l'angle d'hélice de la roue. *)

val shape :
  ?pressure_angle:float -> ?backlash:float -> module_:float -> starts:int -> d:float -> h:float -> unit -> Cad.Shape.t
(** Vis d'axe z, de z = 0 à [h], diamètre primitif [d], un filet centré sur l'axe x à z = 0
    (et tous les [pi × module]). [backlash] est retiré de l'épaisseur du filet. Lève
    [Invalid_argument] si [starts < 1], [h <= 0] ou si [d] laisse un noyau de rayon nul. *)

val wheel :
  ?pressure_angle:float -> ?backlash:float -> module_:float -> starts:int -> d:float -> teeth:int -> h:float -> unit ->
  Cad.Shape.t
(** Roue assortie, d'axe z, de z = -h/2 à h/2 ; une dent centrée sur l'axe x à z = 0. *)

val center_distance : module_:float -> d:float -> teeth:int -> float

val wheel_phase : teeth:int -> dir:float -> float
(** Angle à donner à la roue quand la vis est du côté [dir] (degrés, vu de l'axe de la roue)
    et présente un filet en face d'elle. *)

val ratio : starts:int -> teeth:int -> float
(** Degrés de roue par degré de vis, la vis étant sous la roue (dir = -90) avec son z vers
    +x : [- filets / dents]. *)

val ports : module_:float -> d:float -> teeth:int -> dir:float -> h:float -> unit -> Geom.Frame.t * Geom.Frame.t
(** [(vis, roue)] : où poser une {!shape} de longueur [h] et sa {!wheel} pour qu'elles
    engrènent, dents dans les filets. La roue est à l'origine, d'axe z ; la vis passe du côté
    [dir] (degrés autour de z), son milieu au plus près de la roue, à un demi-pas près. Le
    rapport est alors {!ratio}, quel que soit [dir]. *)
