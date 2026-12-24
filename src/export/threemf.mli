(** Export 3MF (paquet OPC = archive ZIP).

    Sans dépendance externe : ZIP en mode « stocké » (pas de compression),
    CRC-32 calculé localement. Contenu : [[Content_Types].xml],
    [_rels/.rels], [3D/3dmodel.model] (unité millimètre). Couleurs :
    matériaux de base. *)

type obj = {
  name : string;
  mesh : Cad.Mesh.t;
  color : (int * int * int) option;  (** RVB 0-255 *)
  transform : Geom.Frame.t;  (** position sur le plateau *)
}

val obj : ?color:int * int * int -> ?transform:Geom.Frame.t -> string -> Cad.Mesh.t -> obj

val bodies : ?color:int * int * int -> string -> Cad.Mesh.t -> obj list
(** Un objet par corps séparé ({!Cad.Mesh.split}), à sa place ({!flat} les pose côte à côte) : [nom] s'il n'y en a qu'un,
    sinon [nom-1], [nom-2]… du plus gros au plus petit. *)

val flat : ?gap:float -> ?width:float -> obj list -> obj list
(** Pièces à imprimer séparément : chacune dans l'orientation où elle a été dessinée, posée à
    z = 0, en rangées de [width] mm au plus (défaut 200), écartées de [gap] mm (défaut 5).
    Les maillages vides sont retirés. *)

val to_string : ?assembly:string -> obj list -> string
(** Sans [assembly] : un objet par pièce. Un trancheur traite alors chaque objet à part et le
    repose sur le plateau : la position en z ne survit pas.

    Avec [assembly] (nom de l'ensemble) : un seul objet qui contient toutes les pièces à leur
    place, pour l'impression en place ; la couleur est portée par les triangles, les noms par un
    fichier [Metadata/Slic3r_PE_model.config] que lisent PrusaSlicer et ses dérivés. *)

val to_file : ?assembly:string -> string -> obj list -> unit

val crc32 : string -> int32
(** Exposé pour les tests : [crc32 "123456789" = 0xCBF43926l]. *)
