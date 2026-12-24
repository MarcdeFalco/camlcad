(** Région d'une esquisse retouchée : contours ajoutés, ôtés ou remaniés, reportés dans
    l'expression que la personne a écrite. Partie de [Sketch_patch]. *)

type result = {
  added : (bool * Cad.Drawn.region) list;  (** contours nouveaux ; faux : ôté de la région *)
  base : unit -> string;  (** nom libre pour une région calculée *)
  suffix : q:string -> string;  (** [" + … - …"], à écrire après la région ; [q] : préfixe *)
}

val edit :
  Sketch_source.t ->
  Cad.Sketch_desc.t ->
  guides:int list ->
  origin:(Sketch_source.sort -> int -> int option) ->
  name:(Sketch_source.sort -> int -> string) ->
  taken:(string, unit) Hashtbl.t ->
  fresh:(string -> int -> string) ->
  edits:Sketch_edit.edit list ref ->
  result
(** Ajoute à [edits] les retouches d'une région écrite en clair ; dans une région monadique,
    [added] reste à écrire par l'appelant.
    @raise Sketch_edit.Refused si un contour effacé est calculé par le code. *)
