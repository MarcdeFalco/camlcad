(** Suite de {!Gear} : couronne intérieure, crémaillère, chevrons et mise en phase. Mêmes
    notations (module, angle de pression, jeu retiré à l'épaisseur des dents). *)

val cavity :
  ?pressure_angle:float -> ?backlash:float -> ?flank_points:int -> module_:float -> teeth:int -> unit ->
  Cad.Profile.t
(** Vide d'une couronne à denture intérieure, à retirer d'un disque : même tracé que {!Gear.spur},
    mais creusé de [1.25 m] et saillant de [m] vers l'axe. [backlash] élargit le vide.
    Un creux est centré sur l'axe x. *)

val rack : ?pressure_angle:float -> ?backlash:float -> module_:float -> teeth:int -> base:float -> unit -> Cad.Profile.t
(** Crémaillère le long de x, dents vers +y, ligne primitive y = 0 ; la première dent est
    centrée sur x = 0, les autres tous les [pi m]. [base] : épaisseur du talon sous les creux.
    Lève [Invalid_argument] si [teeth < 1], [module_ <= 0] ou [base <= 0]. *)

val twist : helix:float -> module_:float -> teeth:int -> float -> float
(** [twist ~helix ~module_ ~teeth h] : torsion à donner à [Shape.extrude] sur une hauteur [h]
    pour un angle d'hélice [helix] (degrés, positif : à droite). Deux roues extérieures qui
    engrènent ont des hélices opposées, une roue et sa couronne la même. *)

val chevron : helix:float -> module_:float -> teeth:int -> h:float -> Cad.Profile.t -> Cad.Shape.t
(** Extrusion en chevrons (deux demi-hélices opposées) du profil d'une roue ou d'une {!cavity} :
    les roues se tiennent elles-mêmes dans l'axe. *)

(** {2 Mise en phase}

    Angle à donner à une roue pour que ses dents tombent dans les creux de sa voisine. *)

val phase : ?from:float -> dir:float -> int -> int -> float
(** [phase ~from ~dir z1 z2] : angle de la roue [z2] placée dans la direction [dir] (degrés)
    par rapport à la roue [z1], elle-même tournée de [from] (défaut 0). *)

val cavity_phase : ?from:float -> dir:float -> int -> int -> float
(** [cavity_phase ~from ~dir z1 z2] : angle d'une {!cavity} de [z2] dents, la roue [z1],
    tournée de [from], la touchant dans la direction [dir]. *)

val rack_phase : int -> float
(** Angle d'un pignon placé au-dessus (côté +y) d'une {!rack} dont une dent est face à lui. *)

val rack_travel : module_:float -> teeth:int -> float
(** Avance de la crémaillère (mm, vers +x) par degré d'un pignon placé au-dessus d'elle. *)
