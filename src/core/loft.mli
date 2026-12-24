(** Lissage (loft, Black Book ch. 3) : solide réglé entre des contours plans successifs.
    Géométrie pure, sans noyau : le maillage produit passe au noyau par [Kernel.S.of_mesh]. *)

val outline : segments:int -> Profile.t -> Geom.V2.t list option
(** Contour d'un profil simple (polygone ou cercle à [segments] côtés, éventuellement
    déplacé ou tourné), dans le sens direct. Un contour convexe élargi par [Profile.offset]
    (rectangle à coins arrondis), et ce qu'on lui retire ensuite sans dépasser cet arrondi, est
    simple aussi. [None] pour un profil booléen (union, trou) ou un autre décalage : le lissage
    ne porte que sur des contours simples. *)

val offset_outline : float -> Geom.V2.t list -> Geom.V2.t list
(** [offset_outline d c] : contour [c] (sens direct) décalé de [d] vers l'extérieur ([d < 0] :
    vers l'intérieur), coins en onglet (sommets sur les bissectrices). Valable tant que le
    décalage ne fait pas disparaître de côté. *)

val offset_valid : Geom.V2.t list -> Geom.V2.t list -> bool
(** [offset_valid c (offset_outline d c)] : le décalage n'a fait disparaître ni retourné aucun
    côté, et le contour décalé ne se recoupe pas. *)

val area : Geom.V2.t array -> float
(** Aire signée d'un contour, positive dans le sens direct. *)

val crosses : Geom.V2.t list -> bool
(** Deux côtés du contour fermé se coupent ailleurs qu'à un sommet. *)

val triangulate : Geom.V2.t array -> (int * int * int) list
(** Triangulation par oreilles d'un contour simple donné dans le sens direct : triangles
    directs, indices dans le tableau. *)

val mesh : ?matched:bool -> (Geom.Frame.t * Geom.V2.t list) list -> Mesh.t
(** Maillage fermé, orienté (normales sortantes) du solide réglé passant par les contours,
    chacun dans le plan xy de son repère, dans l'ordre de la liste. Contours de même nombre de
    sommets : ils se correspondent sommet à sommet, à partir du plus proche de l'axe x local vu
    de leur centre. Sinon : par abscisse curviligne à partir de cet axe, tous les sommets de
    chacun étant gardés. Les côtés qui se correspondent sans être coplanaires sont redécoupés
    (surface réglée gauche, à 0,02 mm près, 48 morceaux au plus). Les deux extrémités sont fermées par
    triangulation (oreilles). [Mesh.empty] s'il y a moins de deux contours ou un contour de
    moins de trois sommets. [~matched:true] (défaut [false]) : les contours ont déjà le même
    nombre de sommets et se correspondent un à un (balayage, dépouille) ; ni rééchantillonnés
    ni alignés. *)

val sweep_sections : Geom.V2.t list -> Geom.V3.t list -> (Geom.Frame.t * Geom.V2.t list) list
(** Balayage (Black Book ch. 3, Sweep) d'un contour le long d'une ligne brisée, le centre de
    sa boîte englobante posé sur le chemin (où qu'il ait été dessiné) : un repère
    par sommet du chemin, d'axe z la tangente (bissectrice aux coudes), d'axe x transporté
    parallèlement depuis le départ (x initial horizontal : [z × ez], ou [ex] si le chemin part
    à la verticale). Aux coudes, le contour est étiré dans le plan du coude de [1 / cos(φ/2)]
    (coupe d'onglet) : le volume vaut l'aire du contour fois la longueur du chemin. Liste vide
    si le chemin a moins de deux points distincts ou revient sur ses pas (coude à 180°). À passer à {!mesh} avec [~matched:true]. *)
