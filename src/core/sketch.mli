(** Esquisses 2D contraintes.

    Une esquisse se construit dans une monade : créer une entité rend une
    poignée typée ([point], [line], [circle]) que l'on contraint ensuite. Les
    coordonnées données à la création sont des {e valeurs initiales} ; ce sont
    les contraintes qui fixent la forme, via [Nlsolve].

    {[
      let triangle =
        let open Sketch.Syntax in
        let* a = Sketch.point ~fixed:true 0. 0. in
        let* b = Sketch.point 40. 2. and* c = Sketch.point 5. 30. in
        let* ab = Sketch.line a b and* ac = Sketch.line a c in
        let+ () = Sketch.constrain Sketch.[ horizontal ab; perpendicular ab ac;
                                            length ab 40.; length ac 30. ] in
        Sketch.loop [ a; b; c ]
    ]}

    Unités : mm et degrés. Une contrainte est une équation scalaire ou deux ;
    les distances sont non signées. *)

type 'a t
type point
type line
type circle

val return : 'a -> 'a t
val bind : 'a t -> ('a -> 'b t) -> 'b t
val map : ('a -> 'b) -> 'a t -> 'b t

module Syntax : sig
  val ( let* ) : 'a t -> ('a -> 'b t) -> 'b t
  val ( let+ ) : 'a t -> ('a -> 'b) -> 'b t
  val ( and* ) : 'a t -> 'b t -> ('a * 'b) t
  val ( and+ ) : 'a t -> 'b t -> ('a * 'b) t
end

(** {2 Entités} *)

val point : ?fixed:bool -> float -> float -> point t
(** [~fixed:true] : le point n'est pas une inconnue (ancrage). *)

val line : point -> point -> line t
val circle : ?fixed_radius:bool -> point -> float -> circle t
(** Centre et rayon initial. *)

val start_ : line -> point
val end_ : line -> point
val center : circle -> point

type arc

val arc : point -> point -> point -> arc t
(** [arc c a b] : arc de centre [c], de [a] vers [b] dans le sens trigonométrique.
    Ajoute la contrainte |ca| = |cb| (deux points sur le même cercle). *)

val arc_center : arc -> point
val arc_start : arc -> point
val arc_end : arc -> point

(** {2 Contraintes} *)

type constr

val constrain : constr list -> unit t

val fix : point -> float -> float -> constr
val coincident : point -> point -> constr
val horizontal : line -> constr
val vertical : line -> constr
val distance : point -> point -> float -> constr
val length : line -> float -> constr
val equal_length : line -> line -> constr
val parallel : line -> line -> constr
val perpendicular : line -> line -> constr

val angle : line -> line -> float -> constr
(** Angle orienté de la première vers la seconde, en degrés. *)

val on_line : point -> line -> constr
(** Sur la droite support (pas forcément sur le segment). *)

val point_line_distance : point -> line -> float -> constr
(** Distance (non signée) du point à la droite support. *)

val midpoint : point -> line -> constr
val radius : circle -> float -> constr
val equal_radius : circle -> circle -> constr
val on_circle : point -> circle -> constr
val tangent : line -> circle -> constr
(** Distance du centre à la droite support = rayon. *)

val concentric : circle -> circle -> constr
val arc_radius : arc -> float -> constr
val tangent_arc : line -> arc -> constr
(** Distance du centre de l'arc à la droite support = rayon de l'arc ; si la ligne s'arrête
    à une extrémité de l'arc, rayon perpendiculaire à la ligne en ce point. *)

val tangent_circle_arc : circle -> arc -> constr
(** Cercle et arc tangents : distance des centres = somme des rayons (tangents par l'extérieur)
    ou leur différence (l'un dans l'autre), le cas le plus proche des positions courantes. *)

val tangent_arcs : arc -> arc -> constr
(** Deux arcs tangents, comme {!tangent_circle_arc}. *)

val tangent_circles : circle -> circle -> constr
(** Deux cercles tangents, comme {!tangent_circle_arc}. *)

val symmetric : point -> point -> line -> constr
(** [symmetric p q l] : [q] est le symétrique de [p] par rapport à la droite support de [l]
    (milieu de [pq] sur la droite, [pq] perpendiculaire à la droite). *)

val hdistance : point -> point -> float -> constr
(** [x q - x p = d] (signée). *)

val vdistance : point -> point -> float -> constr
(** [y q - y p = d] (signée). *)

(** {2 Régions} : ce que l'esquisse produit, évalué après résolution. *)

type region

val loop : point list -> region
(** Polygone fermé par ses sommets (l'orientation est corrigée au besoin). *)

val disk : circle -> region

type ellipse

val ellipse : point -> point -> float -> ellipse t
(** [ellipse c a ry] : ellipse de centre [c], dont [a] est une extrémité du grand axe (qui
    donne la direction et le demi-axe [|ca|]) et de demi-petit axe [ry] (fixé, pas une
    inconnue du solveur). Lève [Invalid_argument] si [ry <= 0]. *)

val oval : ellipse -> region
(** Région intérieure à l'ellipse (polygone de 64 côtés). *)

val oval_arc : ellipse -> point -> point -> arc t
(** [oval_arc e a b] : arc de l'ellipse [e] de [a] à [b], dans le sens trigonométrique ; les
    deux points sont tenus sur l'ellipse. S'emploie comme un arc de cercle ([along], [back],
    [tangent_arc]), sauf [arc_radius] qui n'a pas de sens. L'ellipse n'est alors qu'un
    support : ne pas en prendre aussi l'[oval]. *)

val on_ellipse : point -> ellipse -> constr
val tangent_ellipse : line -> ellipse -> point -> constr
(** [tangent_ellipse l e p] : la ligne [l], qui passe par le point [p] de l'ellipse, lui est
    tangente en ce point (à combiner avec {!on_ellipse}). *)

type edge

val pt : point -> edge
val along : arc -> edge
val back : arc -> edge
(** L'arc parcouru de sa fin à son début (sens horaire). *)

val spline : point list -> edge
(** Courbe lisse passant par les points, dans l'ordre (Catmull-Rom uniforme, 8 facettes par
    intervalle) ; fermée si le premier et le dernier point sont le même. Lève
    [Invalid_argument] pour moins de deux points. *)

val path : edge list -> region
(** Contour fermé fait de sommets ([pt]) et d'arcs ([along], parcourus de leur début à
    leur fin, facettes d'au plus 5°) ; les points consécutifs confondus sont fusionnés.
    [loop ps = path (List.map pt ps)]. *)

val ( + ) : region -> region -> region
val ( - ) : region -> region -> region

(** {2 Résolution} *)

type solved = {
  profile : Profile.t;
  dof : int;  (** degrés de liberté restants : inconnues - rang de la jacobienne *)
  redundant : int;  (** équations redondantes (compatibles) : équations - rang *)
  points : Geom.V2.t array;  (** positions résolues, dans l'ordre de création *)
  radii : float array;  (** rayons résolus des cercles, dans l'ordre de création *)
}

val solve : region t -> (solved, string) result
(** [Error] si le solveur ne converge pas (contraintes incompatibles ou
    position initiale trop lointaine). Un résidu final d'au plus [1e-6] (mm ou
    radian, sous le micromètre) est accepté même si {!Nlsolve} n'a pas atteint sa
    tolérance : la convergence lente des esquisses redondantes (tangences, symétries)
    n'est pas une incompatibilité. Un échec est retenté une fois en écartant les points de
    départ de quelques centièmes (points confondus, où une distance n'a pas de gradient). *)

val pos : solved -> point -> Geom.V2.t

val points : region t -> Geom.V2.t array
(** Positions résolues des points, dans l'ordre de création, pour ce qui s'appuie sur une ligne
    ouverte ([Shape.rib]). Lève [Invalid_argument] si l'esquisse ne se résout pas. *)

val to_doc : ?loc:Loc.t -> ?name:string -> region t -> Profile.t Doc.t
(** Résout ; un échec devient [Doc.fail ~loc]. L'esquisse passe au journal ({!Doc.sketch_info})
    sous le nom [name], résolue ou non. *)

(** {2 Pour l'éditeur} *)

val drawn : region t -> Drawn.t
(** Ce que l'esquisse a construit. *)

val traced : Loc.t -> 'a t -> 'a t
(** [traced loc m] : [m], en notant les entités qu'elle crée ({!Drawn.mark}). Le ppx l'écrit autour
    de chaque liaison [let*], [and*], [let+] placée sous un [let open Sketch.Syntax in]. *)
