(** Emplacements d'un modèle où s'écrit une cote : composante d'un vecteur
    ([V3.v a b c]), argument étiqueté ([~h:e]), valeur nommée ([let r = e in]).

    Une cote peut y être un nombre ou un calcul ([3. *. 2.], [largeur /. 2.]) :
    l'emplacement dit ce qu'elle mesure et délimite l'expression entière, là où
    le littéral n'en est qu'un morceau. Analyse lexicale, sans exception. *)

type place =
  | Component of { owner : string; index : int; size : int; vector : int }
      (** composante [index] (depuis 0) sur [size] ; [owner] : ce qui reçoit le
          vecteur (["cube"], ["translate"], ["~origin"]), [""] sinon ;
          [vector] : offset du vecteur, commun à ses composantes *)
  | Labelled of string  (** ["~h"] *)
  | Named of string  (** [let rayon = … in] : ["rayon"] *)

type t = { rank : int;  (** place dans la liste : la même après une réécriture de la cote *)
           place : place; start : int; stop : int  (** [[start, stop)], parenthèses comprises *) }

val scan : Ml_lex.tok array -> first:int -> last:int -> t list
(** Emplacements entre deux jetons (indices compris), dans l'ordre du texte. *)

val innermost : t list -> int -> t option
(** Le plus petit emplacement qui contient l'offset. *)

val expression : place -> string -> (string, string) result
(** [expression place code] : [code] prêt à être écrit à cet emplacement,
    parenthésé s'il le faut. Refusé si [code] n'est pas un calcul (nombres,
    noms, opérateurs, parenthèses équilibrées). *)
