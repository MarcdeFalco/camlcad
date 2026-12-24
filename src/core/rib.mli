(** Nervure dans un plan, jusqu'à la pièce (Black Book ch. 4, Rib) : la région du plan comprise
    entre une ligne et la coupe de la pièce, calculée sur le maillage, sans noyau. Le pendant de
    {!Hollow} pour [Shape.rib]. *)

val section : Mesh.t -> Geom.Frame.t -> (Geom.V2.t * Geom.V2.t) list
(** Coupe du maillage fermé par le plan xy du repère : segments, en coordonnées du plan. Vide si
    la pièce est tout entière d'un côté du plan (plan posé sur une face). *)

val region : ?extend:bool -> ?bite:float -> (Geom.V2.t * Geom.V2.t) list -> Geom.V2.t -> Geom.V2.t -> Geom.V2.t list option
(** [region coupe a b] : la région balayée depuis la ligne [ab], perpendiculairement, vers la
    {e gauche} quand on va de [a] à [b], jusqu'au bord de la coupe. Contour dans le sens direct.
    Pour l'autre côté : [region coupe b a].

    Là où la ligne est dans la matière, la région commence à la ligne et finit au bout du vide
    qui suit cette matière. Un bout posé contre une paroi (à 0,05 mm près) ou dans la matière :
    la région entre dans cette paroi, même quand la perpendiculaire s'en écarte. Elle mord de
    [bite] (défaut 0,01 mm) dans la matière qu'elle rencontre, sans dépasser la mi-épaisseur : la
    réunion avec la pièce est franche. [Shape.rib] mord de la moitié de l'épaisseur de la nervure :
    contre un cylindre, ses bords latéraux touchent aussi.

    [~extend:true] (défaut [false]) : un bout qui ne touche pas la pièce est d'abord prolongé
    dans la direction de la ligne jusqu'à elle ; s'il ne la rencontre pas, il reste où il est.

    [None] si une perpendiculaire ne rencontre pas la pièce, ou si la ligne est un point. *)
