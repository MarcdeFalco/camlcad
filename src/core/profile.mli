(** Profils 2D symboliques et purs. Un profil n'est pas encore évalué :
    c'est un terme, partagé (hash-consé) comme [Shape.t].

    Les esquisses contraintes (phase 5) produiront un [Profile.t]. *)

type t

val polygon : Geom.V2.t list -> t
(** Contour fermé, sans auto-intersection ; le dernier point est relié au premier. Le sens
    de parcours est indifférent. *)

val path : string -> t
(** Contours écrits comme un tracé SVG à commandes absolues, en mm, y vers le haut :
    ["M 0 0 L 10 0 10 5 0 5 Z M 2 2 L 4 2 4 4 Z"]. [M] commence un contour, [L] (facultatif) ajoute des
    points, [Z] ferme (tout contour l'est). Un contour dans un autre est un trou, un contour dans un trou
    est plein (règle pair-impair), quel que soit leur sens ; les contours ne doivent pas se croiser. Pour un dessin importé trop
    gros pour une esquisse : une chaîne se compile sans coût, même de milliers de points. Lève
    [Invalid_argument] si le tracé est mal écrit ou vide. *)

val named_polygon : sides:string list -> Geom.V2.t list -> t
(** [polygon] dont le côté [i] (du point [i] au suivant) porte un nom, que {!Face} reprend
    pour désigner le flanc d'une extrusion ; [""] : côté sans nom (facette d'arc). Les
    esquisses nomment ["p3-p7"] le côté tracé entre leurs points 3 et 7 : le nom ne dépend ni
    des cotes, ni du nombre de facettes des arcs. Deux polygones de mêmes points et de noms
    différents ne sont pas {!equal}. Lève [Invalid_argument] si les longueurs diffèrent. *)

val sides : t -> string list
(** Noms des côtés d'un polygone ; [[]] pour [polygon] et pour les autres profils. *)

val rect : ?center:bool -> w:float -> h:float -> unit -> t
(** Rectangle, un coin à l'origine ; [~center:true] le centre. Le [()] final est obligatoire. *)

val circle : r:float -> t
(** Disque centré à l'origine. *)

val union : t -> t -> t
val difference : t -> t -> t
val intersection : t -> t -> t
val offset : float -> t -> t
(** Contour décalé vers l'extérieur (positif) ou l'intérieur (négatif), en mm. *)

val translate : Geom.V2.t -> t -> t
val rotate : deg:float -> t -> t

val regions : t -> t list
(** Régions d'un profil d'esquisse, comme celles qu'on clique dans un modeleur : chaque
    contour (polygone, ou disque placé par [translate]) moins les contours qu'il contient
    directement, rangées par profondeur d'imbrication (nombre de contours qui contiennent
    un point témoin : juste à l'intérieur, au milieu du premier côté d'un polygone, ce qui
    départage deux faces voisines ; le point d'angle 0 d'un disque) puis par ordre d'apparition.
    Pour un profil de {!Sketch} (contours réunis et retranchés) : [Sketch.(a - b)], [b] dans
    [a], donne [[a - b; b]]. Contours égaux comptés une fois. Un profil qui n'est pas fait
    que de polygones et de disques réunis ou retranchés est une seule région : [[p]]. *)

val region : int -> t -> t
(** [region k p] : la [k]-ième (à partir de 0) de [regions p]. Lève [Invalid_argument]
    si [k] est hors bornes. *)

val id : t -> int
(** Identifiant unique du terme ; deux termes structurellement égaux ont
    le même [id] (hash-consing). *)

val equal : t -> t -> bool
(** Égalité structurelle en temps constant (comparaison des [id]). *)

(** {2 Observation} réservée aux interprètes ([Eval]). *)

type view =
  | Polygon of Geom.V2.t list
  | Circle of float
  | Union of t * t
  | Difference of t * t
  | Intersection of t * t
  | Offset of float * t
  | Translate of Geom.V2.t * t
  | Rotate of float * t

val view : t -> view
