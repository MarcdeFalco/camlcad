(** Contours plans fermés vus comme des courbes paramétrées par leur abscisse curviligne : de
    quoi mettre en correspondance deux sections d'un lissage ({!Loft}, {!Loft_smooth}) qui
    n'ont pas le même nombre de sommets. Géométrie pure. *)

val centroid : Geom.V2.t array -> Geom.V2.t
(** Centre de gravité de l'aire ; le premier point si l'aire est nulle. *)

val start_at : Geom.V2.t -> Geom.V2.t array -> Geom.V2.t array
(** [start_at dir c] : le même contour, commençant au point où la demi-droite issue de son
    centre de gravité dans la direction [dir] (unitaire) le coupe, le plus loin. Ce point est
    ajouté s'il n'est pas un sommet. *)

val params : Geom.V2.t array -> float array
(** Abscisses curvilignes des sommets divisées par le périmètre : [n + 1] valeurs, de 0 à 1. *)

val sample : Geom.V2.t array -> float array -> float array -> Geom.V2.t array
(** [sample c (params c) ts] : points de [c] aux abscisses [ts], croissantes, dans [0, 1[. *)

val thin : float -> float list -> float list
(** Trie et retire les valeurs à moins de [eps] de la précédente gardée. *)
