(** Export 3MF (paquet OPC = archive ZIP).

    Sans dépendance externe : ZIP en mode « stocké » (pas de compression),
    CRC-32 calculé localement. Contenu : [[Content_Types].xml],
    [_rels/.rels], [3D/3dmodel.model] (unité millimètre). Couleurs :
    matériaux de base, et numéros de filament dans le fichier de réglages du trancheur visé. *)

type obj = {
  name : string;
  mesh : Cad.Mesh.t;
  color : (int * int * int) option;  (** RVB 0-255 *)
  transform : Geom.Frame.t;  (** position sur le plateau *)
  down : Geom.V3.t option;
      (** direction de la pièce (dans son repère) à tourner vers le plateau quand {!arrange} la
          couche ; [None] : comme elle est dessinée *)
}

val obj : ?color:int * int * int -> ?transform:Geom.Frame.t -> ?down:Geom.V3.t -> string -> Cad.Mesh.t -> obj

val bodies : ?color:int * int * int -> string -> Cad.Mesh.t -> obj list
(** Un objet par corps séparé ({!Cad.Mesh.split}), à sa place ({!flat} les pose côte à côte) : [nom] s'il n'y en a qu'un,
    sinon [nom-1], [nom-2]… du plus gros au plus petit. *)

val flat : ?gap:float -> ?width:float -> obj list -> obj list
(** Pièces à imprimer séparément : chacune dans l'orientation où elle a été dessinée, ou
    tournée selon son [down], posée à z = 0, en rangées de [width] mm au plus (défaut 200), écartées de [gap] mm (défaut 5).
    Les maillages vides sont retirés. *)

(** {2 Pièces à plusieurs couleurs} *)

type item = {
  title : string;
  parts : obj list;
  spots : Geom.V3.t list;  (** déplacement de chaque exemplaire ; [[0]] : un seul, à sa place *)
}
(** Ce qui se pose d'un bloc sur le plateau : une pièce et ses incrustations d'une autre
    couleur, ou un mécanisme imprimé en place. Le trancheur y voit un objet à plusieurs volumes. *)

val item : ?title:string -> obj list -> item
(** [title] : par défaut, le nom de la première pièce. *)

val filaments : item list -> (int * int * int) option list
(** Les couleurs, une fois chacune, dans l'ordre d'apparition : la première est le filament 1.
    Deux pièces de même couleur ont le même filament ; [None] : les pièces sans couleur. *)

val pack : ?gap:float -> ?width:float -> item list -> item list
(** Comme {!flat}, mais les pièces d'un même [item] restent ensemble, à leur place relative. *)

val plate : ?gap:float -> ?copies:int -> item -> item
(** Le tout posé à z = 0, son coin bas à l'origine, en [copies] exemplaires (défaut 1) : une grille
    presque carrée, écart [gap] mm (défaut 5). Le maillage n'est écrit qu'une fois dans le fichier.
    Sans matière, rien ne change.
    @raise Invalid_argument si [copies < 1]. *)

type layout =
  | In_place  (** un seul objet, chaque pièce où elle est : mécanisme imprimé en place *)
  | Groups  (** un objet par groupe de pièces solidaires, côte à côte *)
  | Flat  (** un objet par pièce, côte à côte *)

val arrange : ?gap:float -> ?width:float -> ?down:Geom.V3.t -> ?copies:int -> layout -> title:string -> obj list list -> item list
(** Ce qui part au trancheur, d'après les groupes de pièces solidaires ([Cad_mech.Rigid.placed]
    pour un mécanisme). [title] nomme l'objet de [In_place] quand il a plusieurs pièces. Dans
    [Groups], un groupe est posé dans l'orientation où sa première pièce a été dessinée, et non
    dans celle où le mécanisme la tient ; dans [Flat], chaque pièce l'est ({!flat}).
    Le [down] d'une pièce la retourne ; dans un groupe, celui de la première pièce qui en a un
    vaut pour toutes. Dans [In_place], ces choix ne comptent pas : c'est le tout que le [down]
    de [arrange], direction du monde, tourne vers le plateau. Avec [down] ou [copies], le tout est
    posé et répété par {!plate} ; sans eux, il garde ses coordonnées. [copies] ne vaut que là. *)

type slicer =
  | Prusa  (** PrusaSlicer et SuperSlicer : un seul maillage découpé en volumes *)
  | Orca  (** OrcaSlicer et Bambu Studio : un composant par pièce *)
(** Aucune écriture ne convient aux deux familles : PrusaSlicer disperse des composants en
    objets séparés, OrcaSlicer ne voit qu'une couleur dans un maillage unique. *)

val items_to_string : ?slicer:slicer -> item list -> string
(** Paquet 3MF où chaque pièce porte son nom et le numéro de son filament ([slicer] : [Prusa]
    par défaut). *)

val items_to_file : ?slicer:slicer -> string -> item list -> unit

val to_string : ?slicer:slicer -> ?assembly:string -> obj list -> string
(** Sans [assembly] : un objet par pièce. Un trancheur traite alors chaque objet à part et le
    repose sur le plateau : la position en z ne survit pas.

    Avec [assembly] (nom de l'ensemble) : un seul {!item} qui contient toutes les pièces à leur
    place, pour l'impression en place. *)

val to_file : ?slicer:slicer -> ?assembly:string -> string -> obj list -> unit

val crc32 : string -> int32
(** Exposé pour les tests : [crc32 "123456789" = 0xCBF43926l]. *)
