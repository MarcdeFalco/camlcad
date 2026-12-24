(** Solides obtenus en faisant courir un contour (Black Book ch. 3) : balayage vrillé, réduit ou
    partiel, ressort, pointe d'un lissage. Maillages fermés passés au noyau par
    [Cad.Shape.of_mesh] ; géométrie pure, mm et degrés. *)

val sweep : ?twist:float -> ?scale_end:float -> ?length:float -> Cad.Profile.t -> Geom.V3.t list -> Cad.Shape.t
(** Comme [Cad.Shape.sweep] (profil simple, recentré, perpendiculaire au départ du chemin, coudes en
    onglet), avec en plus : [twist], rotation totale du profil d'un bout à l'autre, dans le sens
    direct vu du bout d'arrivée ; [scale_end] (défaut 1), échelle du profil à l'arrivée,
    atteinte linéairement ; [length], longueur balayée depuis le départ (défaut, et au-delà : tout
    le chemin). Le chemin est redécoupé pour que le profil ne tourne pas de plus de 5° d'une
    section à l'autre. Le profil ne doit pas être plus large que les virages : sinon les flancs
    se croisent. Solide vide pour un chemin de moins de deux points. Lève [Invalid_argument] pour
    un profil composé, [scale_end <= 0] ou [length <= 0]. *)

type wire = Round | Square

val spring : ?wire:wire -> ?left:bool -> ?r_end:float -> r:float -> d:float -> pitch:float -> h:float -> unit -> Cad.Shape.t
(** Ressort d'axe Z : fil de section ronde ou carrée ([Square] : côté [d], une face vers l'axe),
    perpendiculaire à l'hélice, de diamètre [d], dont le centre monte de z = 0 à z = [h] en
    [h / pitch] tours, depuis l'axe x > 0. [r] : rayon du centre du fil en bas, [r_end] en haut
    (défaut [r] ; conique sinon). [left] : hélice à gauche (défaut, à droite : elle monte en
    tournant dans le sens direct vu de dessus). Lève [Invalid_argument] si une cote est négative ou
    nulle, si [pitch <= d] (spires confondues) ou si un rayon est inférieur ou égal à [d / 2]. *)

val point : h:float -> Geom.Plane.t -> Cad.Profile.t -> Cad.Shape.t
(** Pointe : solide réglé d'un profil simple jusqu'au point situé à [h] au-dessus de son centre de
    gravité le long de z du plan ([h < 0] : en dessous). À réunir à un lissage qui finit par ce
    profil. Lève [Invalid_argument] pour un profil composé ou [h = 0]. *)

val skin : first:Geom.V2.t array -> last:Geom.V2.t array -> Geom.V3.t array list -> Cad.Shape.t
(** Peau tendue sur des anneaux successifs, tous du même nombre de sommets et joints sommet à
    sommet, fermée aux deux bouts. [first] et [last] : le premier et le dernier anneau à plat,
    dans le sens direct, qui servent à trianguler les fonds. Solide vide si la surface obtenue
    n'est pas close. *)
