(** Reporter dans le code une esquisse modifiée à la souris, sans toucher au reste.

    Seul ce qui a changé est écrit : une cote, une position de départ, une ligne en plus ou en
    moins. Les noms, les commentaires, la mise en forme, les expressions et les liaisons ordinaires
    restent tels que la personne les a écrits. Ce qui ne peut pas s'écrire sûrement (effacer un
    point fabriqué par une boucle, une ligne dont le nom sert ailleurs…) est refusé, avec ce qui
    bloque et sa ligne ; le reste de l'esquisse se modifie quand même. *)

type change = {
  desc : Cad.Sketch_desc.t;  (** l'esquisse voulue, résolue *)
  origin : Sketch_source.sort -> int option array;
  (** pour chaque entité de [desc], son rang dans l'esquisse d'origine ; [None] : nouvelle *)
  kept : int option array;  (** de même pour les contraintes *)
  ghosts : int list;
  (** lignes de [desc] que le code ne nomme pas (côtés d'un [loop] de points) : écrites seulement
      si une contrainte s'en sert *)
  guides : int list;  (** cercles tracés hors de la région *)
}

type written = {
  code : string;
  points : Geom.V2.t array;
  radii : float array;  (** ce que dessinera [code], positions de départ comprises *)
}

val apply : Sketch_source.t -> change -> (written, string) result
