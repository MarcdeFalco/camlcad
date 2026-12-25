(** Description de données d'une esquisse, telle que l'éditeur graphique la
    manipule : entités indexées et contraintes nommées. Elle se résout
    directement ([solve]) et se traduit en code OCaml ([to_code]) que
    l'éditeur insère dans le source sous un [let%sketch].

    Région produite : les boucles et les cercles, dans l'ordre de leur profondeur
    d'imbrication (nombre d'autres boucles ou cercles qui contiennent un point témoin : juste
    à l'intérieur, au milieu du premier côté d'une boucle, ce qui départage deux faces voisines ;
    le point d'angle 0 d'un cercle ; d'après les positions initiales, arcs compris) ;
    profondeur paire ajoutée, impaire retirée, comme les régions d'un modeleur : un cercle
    dans un contour est un perçage, deux cercles concentriques une bague, un contour dans un
    cercle un trou. Puis les ellipses retirées s'il y a une boucle ou un cercle, sinon
    réunies. *)

type constr = {
  kind : string;
  (** ["horizontal" | "vertical" | "length" | "parallel" | "perpendicular"
      | "equal_length" | "angle"] : sur des lignes ;
      ["coincident" | "distance" | "hdistance" | "vdistance"] : sur des points ;
      ["radius" | "equal_radius" | "concentric"] : sur des cercles ;
      ["tangent"] : ligne, cercle ; ["on_line" | "midpoint"] : point, ligne ;
      ["on_circle"] : point, cercle ; ["symmetric"] : point, point, ligne ; ["point_line_distance"] : point, ligne (valeur) ; ["arc_radius"] : arc ; ["on_ellipse"] : point, ellipse ; ["tangent_ellipse"] : ligne, ellipse, point ; ["tangent_arc"] : ligne, arc ;
      ["tangent_circle_arc"] : cercle, arc ; ["tangent_arcs"] : arc, arc ; ["tangent_circles"] : cercle, cercle. *)
  refs : int list;  (** indices dans [lines], [points], [circles] ou [arcs] selon [kind] *)
  value : float option;  (** longueur, distance, angle (degrés) ou rayon *)
  expr : string option;
  (** expression OCaml de la valeur (paramètres : [largeur /. 2.]), écrite telle quelle dans le
      code par [to_code] à la place de [value] ; [value] en est la valeur, pour résoudre. *)
}

type sort = Sp | Sl | Sc | Sa | Se  (** point, ligne, cercle, arc, ellipse *)

val signature : string -> (sort list * bool) option
(** Références attendues par une sorte de contrainte, et si elle porte une valeur. *)

val reserved : string list
(** Valeurs de [Sketch] : sous [Sketch.\[ … \]], ces noms ne désignent plus un paramètre. *)

type item = Drawn.item = P of int | A of int | Rev of int | S of int list
(** Élément d'une boucle : point, arc parcouru de son début à sa fin, ou à l'envers, ou
    courbe lisse par des points ([Sketch.spline]). *)

type t = {
  points : (float * float * bool) array;  (** x, y (valeurs initiales), fixe *)
  lines : (int * int) array;  (** indices de points *)
  circles : (int * float) array;  (** centre (indice de point), rayon initial *)
  arcs : (int * int * int * int option) array;
  (** centre, début, fin (indices de points) ; sens trigonométrique du début à la fin ;
      ellipse qui porte l'arc (indice dans [ellipses]), [None] pour un arc de cercle *)
  ellipses : (int * int * float) array;
  (** centre, extrémité du grand axe (indices de points), demi-petit axe ; régions comme
      les cercles d'avant (retirées des boucles et des cercles, sinon réunies), sauf celles
      qui portent un arc : de simples supports *)
  constraints : constr list;
  loops : item list list;  (** boucles fermées, éléments dans l'ordre (voir [Sketch.path]) *)
}

type region = Loop of item list | Disk of int

val nested : ?guides:int list -> t -> (bool * region) list
(** Contours et cercles dans l'ordre où la région les combine, avec leur signe ([true] : ajouté).
    [guides] : cercles tracés qui ne sont pas de la région (esquisse écrite à la main). *)

val build : t -> (Sketch.region Sketch.t, string) result
(** [Error] si un indice ou une arité est invalide, ou un [kind] inconnu. *)

val solve : t -> (Sketch.solved, string) result

val to_code : ?indent:int -> t -> string
(** Expression OCaml de type [Sketch.region Sketch.t] (sans [let%sketch]),
    lignes indentées de [indent] espaces (défaut 4) ; valeurs initiales
    arrondies au centième, cotes au dix-millième (un Ø3.25 est un rayon de 1.625). Suppose [open Cad]. Lève [Invalid_argument] si
    [build] échoue. Au-delà de 30 points (lignes, cercles, arcs, contraintes), les
    déclarations sont écrites par paquets de 30 ([let* … in] successifs, [let* () =
    Sketch.constrain …] puis [let+] pour le dernier) : le compilateur OCaml du navigateur
    déborde de sa pile sur une liste littérale d'une centaine d'éléments. *)

val num : float -> string
(** Écriture d'une position de départ (au centième), telle que [to_code] la met. *)

val dim : float -> string
(** Écriture d'une cote (au dix-millième). *)
