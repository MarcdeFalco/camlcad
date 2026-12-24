(** Pièce d'un mécanisme : un solide (dans son repère propre) et des ports,
    repères nommés où se branchent les liaisons. L'axe z d'un port est l'axe
    de la liaison (rotation ou translation). *)

type t = private {
  name : string;
  shape : Cad.Shape.t;
  ports : (string * Geom.Frame.t) list;
  color : (int * int * int) option;
  at : Geom.Frame.t;
      (** où la poser tant qu'aucune liaison ne la place ({!Assembly.assemble}) *)
}

val make :
  ?color:int * int * int -> ?at:Geom.Frame.t -> ?ports:(string * Geom.Frame.t) list -> string -> Cad.Shape.t -> t
(** [at] : le repère du monde par défaut. Lève [Invalid_argument] si deux ports ont le même nom. *)

val copy : ?color:int * int * int -> ?at:Geom.Frame.t -> string -> t -> t
(** [copy nom p] : un autre exemplaire de [p], mêmes solide et ports ; [color] et [at] : ceux
    de [p] par défaut. *)

val port : t -> string -> Geom.Frame.t
(** Lève [Invalid_argument] si le port n'existe pas. *)

val ( @: ) : t -> string -> t * string
(** [piece @: "pivot"] : désigne un port, pour les liaisons. *)

val in_place : t -> t * string -> t * string
(** [in_place b (a @: "axe")] : [b], saisie là où passe le port "axe" de [a] quand les deux
    pièces sont à leur place dessinée ([at]). [Joint.revolute (a @: "axe") (Part.in_place b
    (a @: "axe"))] articule ainsi deux pièces dessinées assemblées, ou imprimées en place, sans
    les déplacer (« As-built Joint ») : un seul port à définir, qui suit les paramètres. *)
