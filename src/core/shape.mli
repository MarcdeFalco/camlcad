(** Solides symboliques et purs.

    Un [Shape.t] est un terme d'un DAG hash-consé : construire deux fois la même
    expression rend le même nœud, ce qui permet à [Eval] de mémoïser par [id].
    Aucune géométrie n'est calculée ici. *)

type t

val empty : t
val cube : ?center:bool -> Geom.V3.t -> t
(** Boîte [V3.v longueur largeur hauteur], un coin à l'origine ; [~center:true] la centre. *)

val cylinder : ?center:bool -> r:float -> h:float -> unit -> t
(** Cylindre d'axe z, de z = 0 à [h] ; le [()] final est obligatoire. *)

val sphere : r:float -> t
(** Sphère centrée à l'origine. *)

val extrude : ?twist:float -> ?scale_top:float -> ?taper:float -> h:float -> Profile.t -> t
(** Extrusion le long du z local du plan [Geom.Plane.xy]. [taper] (degrés, Black Book ch. 3,
    « Taper angle ») : dépouille des flancs, positive vers l'intérieur ; le contour du haut
    est le contour du bas décalé de [-h tan taper] en onglet (voir {!Loft.offset_outline}).
    Avec une dépouille, seuls les profils simples (polygone, cercle) sont extrudés, sans
    [twist] ni [scale_top] ; sinon le solide est vide, comme pour une dépouille si forte
    qu'un côté du contour du haut disparaît. *)

val revolve : ?deg:float -> Profile.t -> t
(** Défaut : 360. Un angle négatif tourne dans l'autre sens ; au-delà d'un tour, un tour. *)

val union : t list -> t
(** Réunion ; pour deux solides : [a + b], différence [a - b], intersection [a * b]. *)

val ( + ) : t -> t -> t
val ( - ) : t -> t -> t
val ( * ) : t -> t -> t
val place : Geom.Frame.t -> t -> t
(** Amène l'origine et les axes du solide sur le repère donné. *)

val on : Geom.Plane.t -> t -> t
(** Synonyme de [place], lisible pour les extrusions d'esquisse. *)

val translate : Geom.V3.t -> t -> t
(** Déplacement, en mm : [s |> translate (V3.v x y z)]. *)

val rotate : axis:Geom.V3.t -> deg:float -> t -> t
(** Rotation, en degrés, autour d'un axe passant par l'origine. *)

val mirror : normal:Geom.V3.t -> t -> t
(** Symétrie par rapport au plan de normale [normal] passant par l'origine. *)

val scale : ?about:Geom.V3.t -> Geom.V3.t -> t -> t
(** [scale ~about f s] : affinité de centre [about] (l'origine par défaut), de facteurs
    [f.x], [f.y], [f.z] ; [V3.v k k k] est l'homothétie de rapport [k]. Un facteur
    négatif retourne aussi la pièce ; un facteur nul donne un solide vide. *)

type takeoff = Loft_smooth.takeoff = { weight : float; angle : float }

val takeoff : ?weight:float -> ?angle:float -> unit -> takeoff
(** Raccord d'un bout de lissage ([weight] 1, [angle] 0 par défaut), voir {!Loft_smooth.takeoff}. *)

val loft : ?smooth:bool -> ?start:takeoff -> ?finish:takeoff -> (Geom.Plane.t * Profile.t) list -> t
(** Lissage (Black Book ch. 3, Loft) : solide réglé passant par les profils, chacun dans
    son plan, dans l'ordre (voir {!Loft.mesh}). [~smooth:true] (Black Book ch. 9) : flancs
    lisses d'un bout à l'autre, sans arête aux profils intermédiaires (voir {!Loft_smooth}).
    [~start:(takeoff ())] : flancs perpendiculaires au premier profil, tangents à l'extrusion
    qu'il termine ; [~finish] : de même au dernier (flancs lisses alors, même entre deux
    profils). Profils simples seulement (polygone, cercle, rectangle arrondi par [Profile.offset] : voir {!Loft.outline}) ; un profil booléen, ou moins de deux profils, donne un solide vide. *)

val sweep : Profile.t -> Geom.V3.t list -> t
(** Balayage (Black Book ch. 3, Sweep) d'un profil simple le long d'une ligne brisée : le
    profil, centré sur le départ du chemin dans son plan normal, suit le chemin, coudes en onglet (voir
    {!Loft.sweep_sections}). Solide vide pour un profil booléen ou un chemin de moins de deux
    points. *)

val cavity : t:float -> openings:Geom.Plane.t list -> t -> t
(** Le vide d'une coque d'épaisseur [t] : le solide rentré de [t], débouchant par les faces
    planes [openings] (chacune donnée par un plan qui la porte, z sortant :
    [Face.on corps "haut"]). Voir {!Hollow.cavity} pour le domaine de validité. *)

val shell : t:float -> openings:Geom.Plane.t list -> t -> t
(** Coque (Black Book ch. 6, Shell) : [shell ~t ~openings s = s - cavity ~t ~openings s].
    Pour qu'un ajout reste plein (l'anse d'une cruche) tout en étant coupé à la paroi :
    [corps + anse - cavity ~t ~openings corps]. *)

val rib : ?extend:bool -> t:float -> on:Geom.Plane.t -> from:Geom.V2.t -> upto:Geom.V2.t -> t -> t
(** Nervure jusqu'à la pièce (Black Book ch. 4, Rib) : [rib ~t ~on ~from ~upto corps] est la
    région du plan [on] entre la ligne [from]-[upto] (coordonnées du plan) et [corps], du côté
    {e gauche} de la ligne quand on va de [from] à [upto], épaissie de [t] / 2 de part et d'autre
    du plan. Elle est recalculée sur [corps] : elle suit ses parois quand un paramètre les
    déplace. À réunir : [corps + rib … corps]. [~extend:true] prolonge d'abord la ligne jusqu'à la
    pièce si un bout ne la touche pas (voir {!Rib.region}). Solide vide si le plan ne traverse pas
    [corps], ou si la ligne et [corps] ne ferment pas de région de ce côté. *)

val of_mesh : Mesh.t -> t
(** Solide d'un maillage fermé et orienté, par exemple un STL importé
    ([Cad_export.Stl.of_file]) ; solide vide si ce n'est pas une variété close. *)

val suppressed : t -> t
(** Ce que rend une étape désactivée ([[@@suppress]]) : le solide vide, qui garde la trace de
    [s] pour que ce qui était posé sur ses faces reste en place ({!Face.on}). [view] rend
    [Empty] ; [equal (suppressed s) empty] est faux. *)

val original : t -> t option
(** [original (suppressed s) = Some s] ; [None] pour tout autre solide. *)

val id : t -> int
val equal : t -> t -> bool

val subterms : t -> int list
(** Identifiants de tous les sous-termes (lui compris), sans doublon.
    Utilisé par [Doc] pour calculer les dépendances entre features. *)

type view =
  | Empty
  | Cube of { size : Geom.V3.t; center : bool }
  | Cylinder of { r : float; h : float; center : bool }
  | Sphere of float
  | Extrude of { profile : Profile.t; h : float; twist : float; scale_top : float; taper : float }
  | Revolve of { profile : Profile.t; deg : float }
  | Union of t * t
  | Difference of t * t
  | Intersection of t * t
  | Place of Geom.Frame.t * t
  | Mirror of Geom.V3.t * t
  | Scale of Geom.V3.t * t
  | Loft of { sections : (Geom.Frame.t * Profile.t) list; smooth : bool; start : takeoff option; finish : takeoff option }
  | Cavity of { t : float; openings : Geom.Frame.t list; body : t }
  | Rib of { t : float; on : Geom.Frame.t; from : Geom.V2.t; upto : Geom.V2.t; extend : bool; body : t }
  | Sweep of Profile.t * Geom.V3.t list
  | Mesh of Mesh.t

val view : t -> view
