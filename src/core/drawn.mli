(** Ce qu'une esquisse a construit en s'évaluant : ses entités numérotées dans l'ordre de
    création, ses contraintes avec leurs valeurs, sa région, et quelle liaison du code a créé
    quoi. C'est par là que l'éditeur rouvre à la souris une esquisse écrite à la main : il lit le
    résultat de l'évaluation, sans deviner le texte. Données seules ; [Sketch] les remplit. *)

type item = P of int | A of int | Rev of int | S of int list
(** Élément d'un contour : point, arc, arc à l'envers, courbe lisse par des points. *)

type region = Path of item list | Disk of int | Oval of int | Union of region * region | Diff of region * region

type constr = { kind : string; refs : int list; value : float option }
(** Nommées comme dans {!Sketch_desc.constr}, plus ["fix"] (un point). *)

type counts = { p : int; l : int; c : int; a : int; e : int; k : int }
(** Nombre de points, lignes, cercles, arcs, ellipses et contraintes déjà créés. *)

type mark = { loc : Loc.t; first : counts; last : counts }
(** La liaison [let* x = …] placée en [loc] a créé les entités de rang [first] (compris) à
    [last] (exclu). Posée par le ppx ; une liaison évaluée pendant une autre n'est pas notée. *)

type t = {
  points : (float * float * bool) array;  (** position de départ, fixe *)
  lines : (int * int) array;
  circles : (int * float) array;
  arcs : (int * int * int * int option) array;
  ellipses : (int * int * float) array;
  constraints : constr array;  (** un rayon fixe ([~fixed_radius]) compte pour une contrainte ["radius"] *)
  region : region;
  marks : mark list;  (** dans l'ordre d'évaluation *)
  solved : (Geom.V2.t array * float array) option;  (** points et rayons ; [None] si l'esquisse ne se résout pas *)
}

val zero : counts
