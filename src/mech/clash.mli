(** Rencontres entre solides placés : recouvrements, avec leur épaisseur, et jeux. *)

val thickness : Cad.Mesh.t -> float
(** Épaisseur d'un maillage fermé, là où il est le plus épais : le diamètre d'une boule qui y
    tient, cherchée depuis ses faces (exacte pour une plaque ou un anneau, par défaut jusqu'aux
    deux tiers pour un bloc trapu). Un taquet serré de 0,1 mm sur 8 mm de long recouvre plus
    de volume qu'un coin qui bute, mais son recouvrement n'a que 0,1 mm d'épaisseur. *)

(** Une paire de pièces suivie pendant un mouvement. *)
type pass = {
  pair : string * string;
  gap : float;  (** plus petit jeu rencontré ; 0 si les pièces se touchent ou se recouvrent *)
  volume : float;  (** plus grand recouvrement, en mm³ *)
  thickness : float;  (** et sa plus grande épaisseur, en mm *)
  first : float;
  last : float;  (** avancements extrêmes où les pièces se recouvrent, ou à défaut sont le plus près *)
  worst : float;  (** avancement du recouvrement le plus épais, ou à défaut du jeu le plus petit *)
}

type item = { a : string; b : string; g : float; v : float; t : float }
(** Une paire à un instant : jeu, volume et épaisseur du recouvrement. *)

val follow : float -> item list -> pass list -> pass list
(** [follow u items passes] ajoute ce qu'on voit à l'avancement [u]. *)

val around : step:float -> pass list -> float list
(** Avancements à regarder encore après un contrôle de pas [step] : autour du début, de la fin et
    du pire de chaque rencontre, cinq fois plus serrés. Un taquet qui n'entre que dans les
    derniers degrés est ainsi vu à son vrai angle. *)

module Make (K : Cad.Kernel.S) : sig
  type placed = string * Geom.Frame.t * K.solid
  (** Nom, position, solide dans son repère. Les solides placés pour un contrôle sont rendus au
      noyau aussitôt ; les paires dont les boîtes ne se touchent pas sont écartées sans calcul. *)

  (** [welded a b] : deux pièces solidaires (encastrées de proche en proche) sont comparées dans le
      repère de l'une d'elles, et non dans le monde. Une lettre incrustée à fleur garde ainsi des
      faces exactement confondues avec sa plaque quand le mécanisme tourne ; ailleurs, l'arrondi
      des coordonnées tournées lui inventait un recouvrement. Par défaut, aucune ne l'est. *)

  val interferences : ?welded:(string -> string -> bool) -> tol:float -> placed list -> (string * string * float) list
  val gaps : search:float -> placed list -> (string * string * float) list

  val items : ?welded:(string -> string -> bool) -> ?skip:(string -> string -> bool) -> tol:float -> search:float -> placed list -> item list
  (** Paires qui se recouvrent de plus de [tol] mm³ ou sont à moins de [search] mm, sauf [skip]. *)
end
