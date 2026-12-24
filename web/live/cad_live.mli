(** Changer une cote sans recompiler le modèle.

    Compiler un gros modèle prend l'essentiel du temps d'une modification (moteur de
    12 pièces : 1,9 s sur 2,4). Or la plupart des modifications ne changent qu'un nombre. Le code
    est donc compilé une fois avec ses littéraux numériques lus dans une table : si le nouveau
    code ne diffère de celui-là que par des nombres, il suffit de changer la table et de
    réévaluer.

    La comparaison est exacte : hors des littéraux repérés dans l'arbre de syntaxe, le texte doit
    être identique, à l'octet près. Au moindre doute, [patch] rend [None] et l'appelant recompile. *)

type slot = { start : int; stop : int; int : bool }
(** Littéral du code, en octets, signe non compris ; [int] : entier, sinon flottant. *)

val instrument :
  offset:int -> len:int -> first:int -> text:string -> getter:(int:bool -> string) -> Ppxlib.structure -> Ppxlib.structure * slot array
(** Remplace chaque constante [n] flottante ou entière (sans suffixe) d'une expression par
    [getter ~int (first + i)], [i] étant son rang dans le tableau rendu (ordre du texte) ; [getter] donne le chemin de la
    fonction de lecture (["Cad_web_hook.float"]). Les motifs et les chaînes ne changent pas.
    Un entier remplacé porte l'attribut [\@cad.int], pour que [let%param] en fasse un paramètre entier.
    Les emplacements de l'arbre sont conservés. [text] : le texte analysé, où le code occupe [len] octets
    depuis [offset] ; rien ne change en dehors. Un nombre qu'on ne retrouve pas dans [text] à la fin de son expression reste tel quel. *)

type t
(** Code compilé et ses littéraux. *)

val make : string -> slot array -> t option
(** [None] si un emplacement ne contient pas un nombre écrit comme attendu. *)

val values : t -> float array
(** Valeur de chaque littéral, signe non compris (le signe reste dans le code compilé). *)

val patch : t -> string -> t option
(** Même code compilé, nombres du nouveau texte ; [None] si autre chose qu'un nombre a changé, ou
    si un entier est devenu flottant. *)

val relocate : t -> Cad.Loc.t -> Cad.Loc.t
(** Position dans le code compilé → position dans le texte courant (un nombre plus long décale la
    fin de sa ligne). *)

val journal : (Cad.Loc.t -> Cad.Loc.t) -> Cad.Doc.journal -> Cad.Doc.journal
(** Applique une fonction, par exemple {!relocate}, aux positions d'un journal. *)
