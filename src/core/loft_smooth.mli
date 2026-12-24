(** Lissage lisse (Black Book ch. 9, Loft d'une surface par six profils) : solide dont les
    flancs passent par tous les contours, sans arête entre deux tronçons. Géométrie pure,
    comme {!Loft} (qui, lui, relie les contours par des surfaces réglées).

    Les contours sont mis en correspondance par abscisse curviligne, à partir du point de
    chaque contour vu de son centre dans la même direction (l'axe x du premier plan,
    transporté) ; leurs angles vifs (plus de 35°) sont tous gardés. Chaque ligne de
    correspondance est une spline cubique naturelle (courbure nulle aux deux bouts), au
    paramètre « longueur de corde » : entre deux profils elle peut dépasser leur gabarit, ce
    qui donne le ventre d'une cruche. *)

val mesh : ?tol:float -> (Geom.Frame.t * Geom.V2.t list) list -> Mesh.t
(** Maillage fermé, orienté (normales sortantes) passant par les contours dans l'ordre de la
    liste. [tol] (défaut 0,02 mm) : flèche maximale entre la spline et ses cordes. Le sens des
    contours et des normales de leurs plans est indifférent. Deux contours donnent le solide
    réglé. [Mesh.empty] dans les mêmes cas que {!Loft.mesh}. *)

val spline : float array -> Geom.V3.t array -> Geom.V3.t array
(** [spline u p] : dérivées secondes de la spline cubique naturelle de nœuds [u]
    (strictement croissants) passant par [p]. Exposée pour les tests et les rails. *)
