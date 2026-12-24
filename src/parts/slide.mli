(** Glissière en queue d'aronde, imprimable à plat : le rail se dresse sur une face, la rainure
    s'ouvre dans la face posée sur le plateau. Le long de x, centrée en y = 0. Unités : mm. *)

val rail : ?w:float -> ?h:float -> float -> Cad.Shape.t
(** [rail l] : de x = 0 à [l], pied de largeur [w] (défaut 4) à z = 0, hauteur [h] (défaut 3),
    tête plus large de [4 h / 3]. *)

val groove : ?clearance:float -> ?w:float -> ?h:float -> float -> Cad.Shape.t
(** L'outil à retirer de la pièce mobile, dans son repère : face en regard à z = 0, posée à
    [clearance] (défaut 0.3) au-dessus du pied du rail. Déborde sous z = 0. *)

val width : ?clearance:float -> ?w:float -> ?h:float -> unit -> float
(** Largeur de la rainure au plus large : la pièce doit garder de la matière autour. *)
