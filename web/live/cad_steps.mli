(** Découper un modèle en étapes compilables une à une.

    Presque tout le temps de compilation d'un gros modèle vient de la traduction en JavaScript,
    proportionnelle au code. Or [let model = let%feat a = … in let%feat b = … in … ] est une suite
    d'étapes dont une modification n'en touche qu'une ou deux. Chaque étape devient ici une phrase
    du toplevel : ses résultats vont dans une cellule, où les étapes suivantes les lisent. Seules
    les étapes nouvelles ou modifiées sont compilées.

    Le découpage rend [None] dès que le code n'a pas cette forme ; l'appelant compile alors tout. *)

type kind =
  | Bind  (** [let x = e] : la cellule reçoit les variables liées *)
  | Shape  (** [let%feat] : idem, la variable est toujours une [Shape.t] *)
  | Number  (** [let%param] : idem, par défaut un littéral flottant : toujours un [float] *)
  | Final of string option  (** le résultat du modèle, et son type s'il est écrit *)

type t = {
  start : int;  (** premier octet dans le code *)
  text : string;  (** [let%feat x = e], sans le [in] ; ou l'expression finale *)
  kind : kind;
  binds : string list;  (** variables liées, dans l'ordre du texte *)
  uses : string list;  (** identificateurs simples lus : contient les variables libres *)
}

val split : string -> (string * t list) option
(** Ouvertures de modules du début, puis étapes (définitions qui précèdent [model] comprises) ; la dernière est la seule [Final]. [None] si le
    code ne se lit pas, contient autre chose (type, module, [and]…), ou n'a pas au moins une étape liée. *)

val deps : (t * 'c) list -> t -> (string list * 'c) list
(** Variables et cellule des étapes que lit une étape. [before] : les précédentes, {e la plus
    récente d'abord}. Un nom lié plusieurs fois désigne sa dernière définition. Résultat dans
    l'ordre du modèle : relues dans cet ordre, les définitions se masquent comme dans le code. *)

val phrase : id:int -> cell:string option -> deps:(string list * string) list -> t -> string * string
(** Ce qui entoure [text] pour définir la phrase : préfixe et suffixe. [deps] : variables et
    cellule de chaque étape lue, dans l'ordre du modèle. [cell] : cellule existante, de même type,
    à remplir au lieu d'en créer une. Les positions du texte sont celles du fichier ["@id"]. *)

val name : int -> string
(** Nom de la cellule (ou de l'expression finale) définie par la phrase [id]. *)

val place : code:string -> start:int -> Cad.Loc.t -> Cad.Loc.t
(** Position dans le texte d'une étape → position dans le code, où elle commence en [start]. *)
