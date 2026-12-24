(** Booléens entre solides posés sur un même plan incliné.

    [Place (f, a) - Place (g, b)], où [f] et [g] ont les mêmes axes, vaut
    [Place (f, a - Place (d, b))], où [d] est une simple translation. La seconde forme est plus
    sûre : tournées séparément, deux parois confondues s'arrondissent chacune de son côté et le
    noyau peut laisser entre elles une feuille sans épaisseur ; calculées dans leur repère
    commun, elles restent exactement confondues.

    Réécriture de termes, sans calcul géométrique ; [Eval] l'applique avant chaque booléen. *)

type t
(** Mémoire des termes déjà examinés. *)

val create : unit -> t

val rewrite : t -> Shape.t -> Shape.t
(** [rewrite c s] : pour un booléen dont les deux opérandes (eux-mêmes des booléens, au besoin)
    ont les mêmes axes, la forme factorisée ; sinon [s] lui-même (égalité physique). Les
    repères aux axes du monde ou tournés de quarts de tour, déjà exacts, sont laissés tels
    quels. Les décalages de moins de 1e-9 mm entre les deux repères sont tenus pour nuls. *)

val clear : t -> unit
