(** Texte dans une vraie police : contours pleins d'un fichier TrueType (.ttf), sur une ou
    plusieurs lignes. Pour un marquage fin sans fichier, voir {!Text} (police à traits).

    Lu : les contours (glyphes simples et composés), la table Unicode, les chasses. Pas de crénage
    ni de ligatures : chaque caractère avance de sa chasse. Refusés, avec un message : les polices
    OpenType à contours PostScript (souvent .otf), les collections .ttc et les .woff. *)

type t

type align = Left | Center | Right

val of_string : string -> t
(** Le contenu d'un fichier .ttf. Lève [Invalid_argument] si ce n'en est pas un, ou s'il est abîmé. *)

val of_file : string -> t
(** [of_string] du contenu du fichier. L'éditeur connaît "FiraCode-Regular.ttf",
    "FiraCode-Bold.ttf" et les polices qu'on y a ouvertes. Lève [Sys_error] si le fichier n'existe
    pas. *)

val width : size:float -> t -> string -> float
(** Largeur de la plus longue ligne (mm), chasses comprises. *)

val height : ?line:float -> size:float -> t -> string -> float
(** Du pied de la dernière ligne au sommet des capitales de la première (mm). *)

val profile : ?center:bool -> ?align:align -> ?line:float -> size:float -> t -> string -> Cad.Profile.t
(** Le texte ; ["\n"] passe à la ligne. [size] : hauteur des capitales (mm), et non le corps de la
    police. [line] : interligne, en multiple de celui de la police (défaut 1). [align] : place des
    lignes les unes par rapport aux autres (défaut [Left]). L'origine est au pied de la première
    lettre de la dernière ligne ([Left]) ; [center] y met le centre du rectangle [width] ×
    [height]. Un caractère absent de la police est dessiné par son signe de remplacement. Les
    courbes sont suivies à 0,01 mm près. Lève [Invalid_argument] si [size] ou [line] n'est pas
    positif. Texte vide ou sans encre : profil vide. *)
