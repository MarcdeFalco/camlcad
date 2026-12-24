(** Noms des sommets d'un profil, tirés des noms de ses côtés ; pour {!Face}. *)

val contours : Profile.t -> (string * Geom.V2.t) list list
(** Un contour par polygone, dans l'ordre de [Profile.view]. Un sommet porte le point commun à ses
    deux côtés (["p3"] entre ["p1-p3"] et ["p3-p7"]) ; à défaut (facette d'arc, polygone sans esquisse)
    son numéro, compté à la suite sur tous les contours. *)

val rounded : Profile.t -> (string * Geom.V2.t) list list
(** Les contours convexes arrondis par [Profile.offset], absents de {!contours} : tous les points du
    premier s'appellent ["r0"], ceux du deuxième ["r1"]… Les autres contours décalés sont omis. *)
