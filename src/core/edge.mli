(** Arête droite commune à deux faces planes d'un solide, désignées par leur nom ({!Face.on}) et
    calculée sur l'arbre, sans noyau. Un congé posé dessus suit la pièce : quand un paramètre
    déplace ou allonge l'arête, l'outil la suit au lieu de rester à des coordonnées fixes.

    Rien n'est découpé, comme dans {!Face} : l'arête va d'un bout à l'autre des deux faces, même si
    une encoche la coupe en deux. *)

val between : ?concave:bool -> Shape.t -> string -> string -> Geom.Frame.t
(** [between s a b] : repère de l'arête entre les faces [a] et [b] de [s]. Origine à un bout, z le long
    de l'arête, vers l'autre bout ; x dans la face [a], y du côté de la face [b], tous deux vers la
    matière. [concave] (défaut [false]) : arête rentrante, x et y s'éloignent alors de l'arête en
    restant sur les faces. [Frame.world] pour [Shape.empty] ; une
    étape supprimée temporairement garde ses arêtes. Lève
    [Invalid_argument] si une face manque, si elles sont parallèles, ou si leurs sommets connus
    ({!Face.corners}) ne donnent pas les deux bouts de l'arête. *)

val length : Shape.t -> string -> string -> float
(** Longueur de cette arête (mm) ; 1 pour le solide vide. Lève [Invalid_argument] comme {!between}. *)
