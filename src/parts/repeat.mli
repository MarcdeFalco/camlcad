(** Répétitions d'une forme (Black Book ch. 4, Circular Pattern, Pattern on Path et Mirror) : autour
    d'un axe quelconque, le long d'une ligne, en miroir. Géométrie pure, mm et degrés. Les copies sont numérotées
    à partir de 0, qui est l'original ; [skip] : numéros des copies à omettre. *)

val around : ?deg:float -> ?center:bool -> ?skip:int list -> at:Geom.V3.t -> axis:Geom.V3.t -> n:int -> Cad.Shape.t -> Cad.Shape.t
(** Réunion de [n] copies autour de l'axe passant par [at], de direction [axis]. Sur un tour
    ([deg] >= 360, défaut), pas de [deg / n] ; sur un secteur, de la première à la dernière copie
    ([deg / (n - 1)]). [center] (défaut [false], sans effet sur un tour) : copies réparties de part
    et d'autre de l'original. Lève [Invalid_argument] si [n < 1] ou si [axis] est nul. *)

val mirror : Geom.Plane.t -> Cad.Shape.t -> Cad.Shape.t
(** Image de la forme par la symétrie par rapport à un plan quelconque, original non compris
    ([Shape.mirror] : plans passant par l'origine). Le sens de la normale est indifférent. *)

val outline : Cad.Profile.t -> Geom.V2.t list
(** Contour d'un profil simple (polygone, cercle à 360 côtés, contour convexe arrondi, déplacé ou tourné), chemin fermé de
    {!along}. Lève [Invalid_argument] pour un profil composé (plusieurs contours). *)

val along :
  ?align:bool -> ?closed:bool -> ?step:float -> ?skip:int list -> from:Geom.V2.t -> n:int -> Geom.Frame.t -> Geom.V2.t list -> Cad.Shape.t -> Cad.Shape.t
(** [along ~from ~n repere chemin s] : [n] copies de [s] le long de la ligne brisée [chemin], tracée
    dans le plan xy de [repere]. Le point du chemin le plus proche de [from] (centre de [s], dans ce
    plan) suit le chemin, et [s] avec lui : elle garde son écart au chemin. [step] : distance
    entre copies mesurée sur le chemin ; à défaut, copies réparties sur tout le contour ([closed],
    défaut [false]) ou jusqu'au bout le plus éloigné de [from]. Un chemin ouvert se parcourt vers
    ce bout ; les copies qui le dépasseraient sont omises, comme celles qui feraient plus d'un
    tour. [align] (défaut [false]) : les copies tournent avec le chemin, dont la direction est
    lissée aux coudes de moins de 30° (arcs échantillonnés). Lève [Invalid_argument] si [n < 1],
    si [step <= 0] ou si le chemin a moins de deux points distincts. *)
