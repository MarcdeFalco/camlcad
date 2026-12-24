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
  bed : Geom.Frame.t option;
      (** face posée sur le plateau de l'imprimante, dans le repère de la pièce : z sort de la
          matière. [None] : la pièce s'imprime comme elle est dessinée. *)
}

val make :
  ?color:int * int * int -> ?at:Geom.Frame.t -> ?bed:Geom.Frame.t -> ?ports:(string * Geom.Frame.t) list -> string -> Cad.Shape.t -> t
(** [at] : le repère du monde par défaut. [bed] : une face, [Face.on corps "haut"] pour
    imprimer un couvercle sur le dos ; il ne change que l'export à plat, pas l'assemblage. Lève [Invalid_argument] si deux ports ont le même nom. *)

val copy : ?color:int * int * int -> ?at:Geom.Frame.t -> ?bed:Geom.Frame.t -> string -> t -> t
(** [copy nom p] : un autre exemplaire de [p], mêmes solide et ports ; [color], [at] et
    [bed] : ceux de [p] par défaut. *)

val down : t -> Geom.V3.t option
(** Direction de la pièce tournée vers le plateau : la normale de [bed]. *)

val port : t -> string -> Geom.Frame.t
(** Lève [Invalid_argument] si le port n'existe pas. *)

val ( @: ) : t -> string -> t * string
(** [piece @: "pivot"] : désigne un port, pour les liaisons. *)
