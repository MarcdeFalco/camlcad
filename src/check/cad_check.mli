(** Contrôle d'un modèle camlcad tel qu'un utilisateur le recevrait : valeurs par défaut,
    puis chaque paramètre à ses deux bornes. Sert à [scripts/verifier-modele.sh] et aux
    essais de la skill ; utilise le noyau natif. *)

type model =
  | Piece of Cad.Shape.t Cad.Doc.t
  | Mecanisme of Cad_mech.Assembly.t Cad.Doc.t

val report : string -> model -> bool
(** [report nom modèle] imprime un compte rendu et rend [true] si rien n'est à corriger.

    Aux valeurs par défaut, est un défaut : une erreur, un solide vide ou ouvert, un corps
    qui ne touche pas le plateau (pièce), une pièce en plusieurs morceaux (sauf une
    incrustation, dont chaque morceau est pris dans la pièce qui la porte), une interférence
    ou une pose impossible sur la course de la première coordonnée, puis de chacune de celles
    qu'elle n'entraîne pas (mécanisme) ; un recouvrement de plus de 0,2 mm d'épaisseur pendant
    un pliage par étapes (aux bornes, il est seulement signalé),
    ou des pièces à plier qui ne partent pas toutes du même z. Aux bornes (essayées si les valeurs par défaut sont bonnes), un
    [Doc.fail] est une réponse correcte ; une exception, un solide vide ou ouvert, un corps
    de plus ou de moins, une interférence n'en sont pas. *)
