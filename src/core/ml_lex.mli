(** Jetons d'un texte OCaml, pour {!Source_edit} : lexical, commentaires sautés, jamais d'erreur. *)

type kind = Ident  (** mots-clés compris ; [let%feat] est un seul jeton *) | Num of bool  (** flottant ? *) | Sym | Lit  (** chaîne, caractère *)
type tok = { k : kind; s : int; e : int; txt : string }
(** [txt] occupe [[s, e)] dans le texte, en octets. *)

val tokens : string -> tok array

val is_alpha : char -> bool
val is_ident : char -> bool
(** Début, puis suite d'un identificateur. *)
