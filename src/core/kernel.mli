(** Signature d'un noyau géométrique.

    Implémentations prévues : [Kernel_manifold_native] (OManifold, phase 1),
    [Kernel_manifold_js] (manifold-3d via js_of_ocaml, phase 3), plus tard
    [Kernel_occt]. Le reste de la bibliothèque ne connaît que cette signature.

    Toutes les longueurs sont en mm, les angles en degrés. Un noyau ne lève
    pas d'exception pour une géométrie dégénérée : il rend un solide vide. *)

module type S = sig
  type solid
  type section
  (** Région plane (plan xy local), éventuellement multiplement connexe. *)

  val name : string

  (** {2 Sections 2D} *)

  val section_of_contours : Geom.V2.t list list -> section
  (** Contours fermés ; règle de remplissage « positive » : un contour direct
      ajoute de la matière, un contour indirect en retire. *)

  val section_union : section -> section -> section
  val section_difference : section -> section -> section
  val section_intersection : section -> section -> section

  val section_offset : delta:float -> section -> section
  (** Décalage (Minkowski avec un disque), coins arrondis. *)

  val section_area : section -> float

  (** {2 Solides} *)

  val empty : solid
  val cube : size:Geom.V3.t -> solid
  (** Coin en l'origine, dans l'octant positif. *)

  val cylinder : r:float -> h:float -> segments:int -> solid
  (** Axe z, base dans le plan z = 0. *)

  val sphere : r:float -> segments:int -> solid

  val extrude : section -> h:float -> twist:float -> scale_top:float -> solid
  (** Le long de z local, de 0 à [h]. *)

  val revolve : section -> deg:float -> segments:int -> solid
  (** Révolution autour de l'axe y local de la section, ramené sur z. *)

  val union : solid -> solid -> solid
  val difference : solid -> solid -> solid
  val intersection : solid -> solid -> solid
  val transform : Geom.Frame.t -> solid -> solid
  val mirror : normal:Geom.V3.t -> solid -> solid

  val scale : Geom.V3.t -> solid -> solid
  (** Homothétie (ou affinité) de centre l'origine, facteurs selon x, y, z. *)

  val of_mesh : Mesh.t -> solid
  (** Solide d'un maillage fermé et orienté (normales sortantes) ; vide si le maillage n'est
      pas une variété close. *)

  (** {2 Requêtes} *)

  val is_empty : solid -> bool
  val volume : solid -> float
  val bbox : solid -> Geom.Bbox.t
  val min_gap : search:float -> solid -> solid -> float
  (** Plus petite distance entre deux solides, plafonnée à [search] ; 0 s'ils se touchent
      ou se recouvrent, [search] si l'un est vide. Sert au contrôle des jeux d'impression. *)

  val genus : solid -> int
  val to_mesh : solid -> Mesh.t

  (** {2 Mémoire} *)

  val free : solid -> unit
  (** Rend tout de suite la mémoire du solide, qui ne doit plus servir (ceux qu'on en a tirés
      restent valables). Indispensable au noyau WASM, dont le ramasse-miettes de JavaScript
      ne voit pas les solides ; sans effet pour un noyau qui les libère seul. *)

  val free_section : section -> unit
end
