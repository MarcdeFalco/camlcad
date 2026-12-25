(** Réécritures élémentaires pour [Sketch_patch] et [Sketch_region] : retouches de texte, liaisons
    et éléments de liste, contours, messages. *)

exception Refused of string
(** Retouche qui ne peut pas s'écrire ; le message dit ce qui bloque. Rattrapée par
    [Sketch_patch.apply]. *)

val refuse : ('a, unit, string, 'b) format4 -> 'a

(** {1 Texte} *)

type edit = { from : int; upto : int; put : string }

val splice : string -> edit list -> string
(** Applique les retouches ; deux effacements qui se recouvrent n'en font qu'un.
    @raise Refused si deux retouches se chevauchent autrement. *)

val back : string -> int -> int
(** Recule sur les blancs. *)

val ahead : string -> int -> int
(** Avance sur les blancs. *)

val column : string -> int -> int

val drop_bindings : Sketch_source.t -> Sketch_source.group -> int list -> edit list
(** Ôte des liaisons (leurs rangs) d'un groupe [let* … and* …]. *)

val change_items : Sketch_source.t -> Sketch_source.items -> int list -> string list -> edit list
(** Ôte des éléments d'une liste de contraintes et en ajoute à la fin, commentaires gardés. *)

(** {1 Contours} *)

val canonical : (int * int * int * int option) array -> Cad.Drawn.item list -> Cad.Drawn.item list
(** Forme d'un contour sans égard au départ, au sens, ni aux points répétés au bout d'un arc. *)

val leaves : Sketch_source.region -> Sketch_source.leaf list
val simple : Cad.Drawn.region -> Cad.Drawn.region list
val node_at : Sketch_source.region -> Sketch_source.range

val prune : Sketch_source.leaf list -> Sketch_source.region -> edit list option
(** Ôte des contours : [None] si tout part.
    @raise Exit si la base d'une différence part seule. *)

(** {1 Messages} *)

val snippet : Sketch_source.t -> Sketch_source.range -> string
(** Extrait d'une ligne au plus. *)

val qualifier : string -> string
(** « Sketch. » dans « Sketch.loop [ … ] », vide si rien ne précède la fonction. *)

val what : Sketch_source.sort -> string
(** « ce point », « cette ligne »… *)

val letter : Sketch_source.sort -> string

val source : Sketch_source.t -> Sketch_source.entity -> string
(** D'où vient une entité sans nom : « de « … » (ligne 12) ». *)
