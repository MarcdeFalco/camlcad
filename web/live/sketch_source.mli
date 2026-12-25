(** Lire dans le code l'esquisse qu'une évaluation a dessinée.

    L'évaluation ({!Cad.Drawn}) dit ce que l'esquisse contient et quelle liaison [let*] a créé
    quoi ; l'arbre de syntaxe dit où c'est écrit. Ensemble, ils situent chaque point, ligne ou
    contrainte dans le texte, quelle que soit la forme du code : noms, commentaires, expressions,
    [let] ordinaires, boucles. Ce qui vient d'une fonction ou d'une boucle est dessiné, mais n'a pas
    de place à soi dans le texte.

    Positions : octets dans le code. *)

type range = { s : int; e : int }  (** [[s, e)] *)

type sort = Point | Line | Circle | Arc | Ellipse

type binding = {
  keyword : range;  (** [let*], [and*], [let+]… *)
  pattern : range;
  exp : range;
  made : Cad.Drawn.mark option;  (** [None] : liaison évaluée plusieurs fois, ou pas du tout *)
}

type group = { bindings : binding list; stop : int  (** après le [in] *) }

type entity = {
  name : string option;  (** nom par lequel le reste du code peut la désigner *)
  group : int;  (** rang du [let* … in] qui la crée ; -1 si ce n'est pas ce code-ci *)
  binding : int;  (** rang dans le groupe *)
  call : (range * range list) option;
  (** [Sketch.point ~fixed:true x y] : du nom de la fonction au dernier argument, puis chaque
      argument sans étiquette ; [None] si l'entité vient d'un autre appel *)
  number : bool list;  (** chaque argument est un nombre écrit tel quel *)
}

type items = {
  elements : range list;
  opened : bool;  (** [Sketch.\[ … \]] : les noms y sont courts *)
  left : int;  (** après le crochet ouvrant *)
  right : int;  (** le crochet fermant *)
  first : int;  (** rang, parmi les contraintes de l'esquisse, du premier élément *)
  from : int;  (** groupe *)
}
(** Liste littérale de contraintes. *)

type leaf = { shape : Cad.Drawn.region; at : range; readable : bool  (** écrit [loop [ a; b ]], [disk c]… *) }

type region =
  | Leaf of leaf
  | Sum of { plus : bool; l : region; r : region; at : range }

type tail =
  | Pure of { expr : range; region : region; inner : range option  (** [Sketch.( … )] : l'intérieur *) }
  | Monadic of range  (** une esquisse faite ailleurs : appel de fonction *)

type t = {
  code : string;
  tokens : Cad.Ml_lex.tok array;
  start : int;  (** début du premier [let*], ou de [tail] *)
  stop : int;
  indent : string;
  groups : group array;
  plus : bool;  (** le dernier groupe est un [let+] *)
  returned : bool;  (** [tail] est l'argument d'un [Sketch.return] *)
  opened_syntax : bool;  (** [let open Sketch.Syntax in] déjà là *)
  opened_sketch : bool;  (** [let open Sketch in] autour de l'esquisse *)
  bound : string list;  (** variables liées par l'esquisse elle-même *)
  tail : tail;
  entities : sort -> entity array;
  lists : items list;
  constrain : (int * range) option;  (** dernier [Sketch.constrain e] : son groupe et [e] *)
  scope : string list;  (** variables liées avant l'esquisse *)
  owner : string option;  (** fonction du code qui contient l'esquisse, si ce n'est pas elle-même *)
  drawn : Cad.Drawn.t;
}

val read : string -> Cad.Doc.sketch_info -> (t, string) result
(** [read code sketch] : [sketch] vient de l'évaluation de [code], positions comprises. [Error] si
    le code ne se lit pas ou si l'esquisse n'y est pas. *)

val argument : t -> int -> range option
(** Valeur écrite de la contrainte de rang donné ([None] : elle n'est pas écrite dans une liste,
    ou n'a pas de valeur). *)

val text : t -> range -> string
val parse : string -> Ppxlib.structure option
val line_of : string -> int -> int
(** Ligne (à partir de 1) d'une position. *)
