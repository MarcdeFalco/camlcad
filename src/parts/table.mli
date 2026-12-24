(** Tables de cotes normalisées, lues aussi entre deux valeurs : un diamètre de vis réglé au
    curseur passe par 3,2 ou 3,7, et le modèle doit rester calculable. *)

val at : (float * float) list -> float -> float option
(** [at table x] : valeur de la table (rangée par abscisse croissante), interpolée
    linéairement entre deux entrées ; [None] hors de l'intervalle couvert. *)
