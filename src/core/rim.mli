(** Bords circulaires d'un solide, calculés sur son arbre ([Shape.view]), sans noyau : le
    pendant de {!Face} pour ce qui tourne. Un axe, un alésage, une rotule se branchent au
    centre d'un cercle ; [Rim.frame cylindre1 1] y pose le port d'une liaison et le suit
    quand un paramètre change.

    Cercles reconnus, dans cet ordre pour chaque nœud (numéros stables tant que la structure
    de l'arbre ne change pas) :
    - [Cylinder] : bas, haut ;
    - [Extrude] sans torsion : pour chaque disque du profil, bas, haut ;
    - [Revolve] : chaque sommet anguleux (plus de 15°) d'un polygone du profil, hors de l'axe ;
    - [Union], [Intersection] : ceux de gauche puis de droite ;
    - [Difference] : ceux de gauche ; puis l'embouchure de chaque trou rond, soit un cercle par
      face plane de gauche perpendiculaire à l'axe du trou (dans le plan de la face, même si
      l'outil dépasse) ; puis ceux de l'outil, retournés (fond d'un trou borgne) ;
    - [Place], [Mirror], [Scale] (uniforme) : ceux de l'enfant, transformés.

    Viennent en dernier, après tous ceux-là, les bords nés des réunions : cylindre enfoncé dans
    une face plane de l'autre solide (maneton dans son flasque).

    Comme pour [Face], rien n'est découpé : un cercle recouvert par une union, ou l'embouchure
    d'un trou qui n'atteint pas la face, restent dans la liste. *)

type t = { center : Geom.V3.t; normal : Geom.V3.t; r : float }
(** [normal] unitaire, le long de l'axe, vers l'extérieur de la matière. *)

val all : Shape.t -> t list

val frame_of : t -> Geom.Frame.t
(** Origine au centre, z = [normal], x choisi comme {!Face.frame_of_plane}. *)

val frame : Shape.t -> int -> Geom.Frame.t
(** [frame s k] : repère du cercle [k] (à partir de 0) de [all s].
    Lève [Invalid_argument] si [s] a moins de [k + 1] cercles. *)

(** {2 Sphères} : le centre d'une boule ou de son logement, pour une rotule. *)

val balls : Shape.t -> t list
(** Chaque [Sphere] de l'arbre, dans l'ordre (gauche puis droite, outils retranchés compris) :
    son centre, son rayon, et pour [normal] l'axe z du repère où elle est dessinée. *)

val ball : Shape.t -> int -> Geom.Frame.t
(** [ball s k] : repère au centre de la sphère [k] de [balls s]. Lève [Invalid_argument] si [s]
    a moins de [k + 1] sphères. *)
