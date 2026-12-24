(** Cames planes : loi de levée et profil. Angles en degrés, longueurs en mm. *)

val rest_to_rest : lift:float -> rise:float -> high:float -> fall:float -> float -> float
(** [rest_to_rest ~lift ~rise ~high ~fall t] : levée à l'angle [t] (modulo 360). Montée de 0 à
    [lift] sur [rise] degrés, palier haut sur [high], descente sur [fall], palier bas jusqu'à la
    fin du tour. Loi cycloïdale : ni vitesse ni accélération brusques aux raccords. Lève
    [Invalid_argument] si [rise] ou [fall] est nul, ou si le total dépasse 360. *)

val point : base:float -> (float -> float) -> float -> Geom.V2.t
(** [point ~base law t] : centre du galet, dans le repère de la came, quand celle-ci a tourné de
    [t] : le suiveur est du côté +y, à [base + law t] de l'axe. *)

val profile : ?steps:int -> base:float -> offset:float -> (float -> float) -> Cad.Profile.t
(** Courbe parallèle à la trajectoire du centre du galet, à la distance [offset] : négatif,
    la came que suit un galet de rayon [-offset] ; positif, le bord extérieur d'une rainure.
    [steps] : points sur le tour (défaut 180). *)

val min_curvature : ?steps:int -> base:float -> (float -> float) -> float
(** Plus petit rayon de courbure de la trajectoire, creux ou bosse : le galet doit être plus
    petit, sinon la came est rognée. *)

val max_pressure_angle : ?steps:int -> base:float -> (float -> float) -> float
(** Plus grand angle entre la poussée du galet et le guidage du suiveur : au-delà de 30°
    environ, un suiveur imprimé coince. *)
