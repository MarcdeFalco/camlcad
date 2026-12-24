(** Lissage lisse (Black Book ch. 9, Loft d'une surface par six profils) : solide dont les
    flancs passent par tous les contours, sans arête entre deux tronçons. Géométrie pure,
    comme {!Loft} (qui, lui, relie les contours par des surfaces réglées).

    Les contours sont mis en correspondance par abscisse curviligne, à partir du point de
    chaque contour vu de son centre dans la même direction (l'axe x du premier plan,
    transporté) ; leurs angles vifs (plus de 35°) sont tous gardés. Chaque ligne de
    correspondance est une spline cubique naturelle (courbure nulle aux deux bouts), au
    paramètre « longueur de corde » : entre deux profils elle peut dépasser leur gabarit, ce
    qui donne le ventre d'une cruche. *)

type takeoff = {
  weight : float;  (** étendue du raccord : 1 suit la corde, moins : virage plus serré près du profil, plus : raccord plus long *)
  angle : float;   (** degrés entre le flanc et la normale du profil ; > 0 : le flanc s'évase en quittant le profil *)
}
(** Raccord d'un bout (Takeoff du livre) : direction des flancs quand ils quittent le premier ou
    le dernier profil vers l'autre. [{ weight = 1.; angle = 0. }] : perpendiculaires au plan du
    profil, donc tangents à une extrusion de ce profil. *)

val mesh : ?tol:float -> ?start:takeoff -> ?finish:takeoff -> (Geom.Frame.t * Geom.V2.t list) list -> Mesh.t
(** Maillage fermé, orienté (normales sortantes) passant par les contours dans l'ordre de la
    liste. [tol] (défaut 0,02 mm) : flèche maximale entre la spline et ses cordes. Le sens des
    contours et des normales de leurs plans est indifférent. [start], [finish] : raccord au premier, au
    dernier contour (sinon courbure nulle). Deux contours sans raccord donnent le solide réglé. [Mesh.empty] dans les mêmes cas que {!Loft.mesh}. *)

val spline : ?d0:Geom.V3.t -> ?d1:Geom.V3.t -> float array -> Geom.V3.t array -> Geom.V3.t array
(** [spline u p] : dérivées secondes de la spline cubique naturelle de nœuds [u]
    (strictement croissants) passant par [p] ; [d0], [d1] : dérivée première imposée au
    premier, au dernier nœud. Exposée pour les tests et les rails. *)
