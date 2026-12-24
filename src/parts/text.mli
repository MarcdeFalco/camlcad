(** Texte (Black Book ch. 2, Text ; ch. 3, Emboss) en police à traits, pour marquer une
    pièce imprimée : chaque trait est un rectangle d'épaisseur [stroke] à bouts carrés, le
    texte est leur union. Majuscules A-Z avec leurs accents (É, À, Ç, Ñ…), chiffres, espace,
    [- . , : / + = ? ! ( ) _ &], apostrophe et guillemet droits ; minuscules prises en majuscules, autres caractères :
    [?]. Une lettre occupe 4 × 6 unités, avance de 6 ; l'unité vaut [size / 6] mm. Un accent
    monte à 8,4 unités, une cédille descend à -1,6. ["\n"] passe à la ligne, 11 unités plus bas.
    Pour une vraie police, voir {!Font}. *)

val strokes : string -> Geom.V2.t list list
(** Traits du texte en unités de la grille (ligne brisée ; un seul point : un point carré),
    lettre i décalée de [6 i] en x, ligne de base de la dernière ligne en y = 0. *)

val width : size:float -> string -> float
(** Largeur du texte (mm), hors épaisseur de trait : [(6 n - 2) × size / 6] pour n
    caractères (0 si vide) ; la plus longue ligne s'il y en a plusieurs. *)

val height : size:float -> string -> float
(** Du pied de la dernière ligne au sommet des capitales de la première (mm) : [size] pour une ligne. *)

val profile : ?center:bool -> ?stroke:float -> size:float -> string -> Cad.Profile.t
(** Profil du texte de hauteur de capitale [size] (mm), trait [stroke] (défaut [size / 7]).
    Coin bas gauche en l'origine, ou centré si [center]. Lève [Invalid_argument] si
    [size <= 0] ou [stroke <= 0]. Texte vide : profil vide. *)

val on_cylinder : ?stroke:float -> ?cut:bool -> ?turn:float -> r:float -> depth:float -> size:float -> string -> Cad.Shape.t
(** Texte enroulé sur le flanc d'un arbre de rayon [r] et d'axe Z, centré au point (r, 0, 0) : il se
    lit de l'extérieur, en tournant dans le sens direct, le haut des lettres vers +z. [turn]
    (degrés, défaut 0) tourne le texte autour de son centre, dans le sens direct vu de
    l'extérieur : 90 le couche le long de l'axe. L'épaisseur [depth] se mesure suivant le rayon,
    partout la même : vers l'extérieur, un peu enfoncée pour se joindre à l'arbre, ou vers
    l'intérieur avec [cut:true] (outil à soustraire, qui dépasse un peu). Lève [Invalid_argument]
    si une cote est négative ou nulle, si [cut] et [depth >= r], ou si le texte fait plus d'un
    tour. *)
