(** Assemblages : un arbre de liaisons enraciné sur une pièce fixe, plus
    d'éventuelles liaisons de fermeture de boucle et des couplages.

    Coordonnées : une par liaison non encastrée de l'arbre. Une pose impose
    certaines coordonnées (les « pilotes ») ; les autres sont résolues par
    [Cad.Nlsolve] pour satisfaire les boucles et les couplages, en partant de
    la pose précédente (continuité du mouvement). Sans boucle ni couplage, les
    coordonnées libres restent à leur valeur [init]. *)

type t

type coupling = { driver : string; driven : string; ratio : float }
(** [q driven = ratio × q driver] (engrenages : [ratio = - z1 / z2]). *)

type law = { input : string; output : string; f : float -> float }
(** Transmission quelconque : [q output = f (q input)]. Came et suiveur, croix de Malte,
    cliquet : ce qu'un rapport constant ne dit pas. [f] doit être définie partout ; elle peut
    avoir des paliers et des sauts. Piloter [output] ne marche que là où [f] s'inverse. *)

val make : ?loops:Joint.t list -> ?couplings:coupling list -> ?laws:law list -> ground:Part.t -> Joint.t list -> t
(** [joints] doit former un arbre couvrant enraciné en [ground] (chaque autre
    pièce est l'enfant d'exactement une liaison, sans cycle). Les [loops] ne
    peuvent être que [Revolute] ou [Fixed]. Lève [Invalid_argument] sinon. *)

val assemble : ?couplings:coupling list -> ?laws:law list -> ?ground:Part.t -> Part.t list -> Joint.t list -> t
(** [assemble pièces liaisons] : comme on assemble dans un modeleur, sans penser à l'arbre.
    Les liaisons viennent dans n'importe quel ordre et dans n'importe quel sens (la valeur
    d'une coordonnée garde le sens parent → enfant de la liaison) ; [assemble] en tire
    un arbre depuis la pièce fixe [ground] (la première par défaut) et fait des autres des
    fermetures de boucle. Entrent d'abord dans l'arbre les encastrements, les vis, les liaisons
    d'un couplage ou d'une loi, puis les glissières, les pivots sur la pièce fixe ou sur une pièce qui y est
    encastrée (la manivelle qu'on veut piloter, dans son palier), ceux qui ont des butées, et enfin les autres.

    Les pièces que rien ne relie à [ground] restent où elles sont : la première de chaque
    groupe relié (dans l'ordre des pièces) est posée à son [Part.at] et mène les autres, sans
    coordonnée. [ground] est lui aussi posé à son [at].

    Lève [Invalid_argument] si deux pièces ou deux liaisons ont le même nom, si une liaison
    relie une pièce à elle-même ou une pièce absente de la liste, si une vis fermerait une
    boucle, ou si un couplage ou une loi désigne une liaison qui n'est pas une coordonnée. *)

val parts : t -> Part.t list
(** [make] : [ground] d'abord, puis dans l'ordre de l'arbre ; [assemble] : l'ordre donné. *)

val loops : t -> Joint.t list
(** Liaisons qui ferment une boucle. *)

val roots : t -> string list
(** La pièce fixe, puis la pièce menante de chaque groupe que rien ne relie à elle. *)

val driver_of : t -> string -> string option
(** [driver_of a pièce] : la coordonnée la plus proche en remontant l'arbre depuis la pièce ;
    [None] si elle ne bouge pas. *)

val joints : t -> Joint.t list
(** Liaisons de l'arbre, dans l'ordre de parcours depuis la pièce fixe. *)

val coordinates : t -> string list
(** Noms des liaisons non encastrées de l'arbre. *)

type pose = (string * float) list
(** Valeur de chaque coordonnée. *)

val solve : ?from:pose -> t -> (string * float) list -> (pose, string) result
(** [solve asm pilotes] : complète les pilotes en une pose qui ferme les
    boucles et respecte les couplages. [Error] si le solveur ne converge pas
    (position inaccessible) ; les butées ([limits]) ne sont pas imposées par le
    solveur mais une pose hors butée est une erreur. *)

val clamp : t -> pose -> pose
(** Chaque coordonnée ramenée dans ses butées. *)

val travel : t -> string -> float * float
(** Course à proposer pour une coordonnée : ses butées, ou à défaut [±180°] (pivot), [±3] tours
    (vis), [init ± 50 mm] (glissière), réduites à ce que permettent les butées des coordonnées
    qu'elle entraîne par couplages et lois (un pignon s'arrête quand sa crémaillère est au
    bout). Les boucles ne sont pas examinées. Lève [Invalid_argument] si la coordonnée est
    inconnue. *)

val pull : ?from:pose -> t -> part:string -> point:Geom.V3.t -> ray:Geom.V3.t * Geom.V3.t -> pose
(** Tirer une pièce à la souris : la pose la plus proche de [from] qui amène le point [point]
    (repère de la pièce) au plus près de la droite [ray] (origine, direction, repère du monde),
    boucles et couplages fermés, butées respectées. Si le mécanisme ne peut pas suivre,
    [from] complétée par les valeurs initiales. *)

val placements : t -> pose -> (Part.t * Geom.Frame.t) list
(** Repère monde de chaque pièce pour une pose (coordonnées absentes : [init]). *)

val shapes : t -> pose -> (Part.t * Cad.Shape.t) list
(** Solides placés. *)

val sweep :
  ?steps:int -> t -> driver:string -> float * float -> ((float * pose), string) result list
(** Parcours de la course d'un pilote ([steps] intervalles, défaut 36),
    chaque pose partant de la précédente. *)

val interferences :
  volume:(Cad.Shape.t -> float) -> ?tol:float -> t -> pose -> (string * string * float) list
(** Paires de pièces dont l'intersection a un volume > [tol] mm³ (défaut 1e-3),
    pour une pose. [volume] vient d'un noyau ([K.volume ∘ E.solid]). *)

(** Contrôles directement sur les solides d'un noyau : les paires dont les boîtes ne se
    touchent pas sont écartées sans calcul, et rien n'est gardé d'une pose à l'autre. *)
module Check (K : Cad.Kernel.S) : sig
  val interferences : solid:(Cad.Shape.t -> K.solid) -> ?tol:float -> t -> pose -> (string * string * float) list
  (** Même résultat que {!val:interferences}. *)

  val gaps : solid:(Cad.Shape.t -> K.solid) -> search:float -> t -> pose -> (string * string * float) list
  (** Paires à moins de [search] mm l'une de l'autre, avec leur distance (0 : contact ou
      recouvrement). Une pièce imprimée mobile demande de l'ordre de 0,2 à 0,4 mm. *)
end
