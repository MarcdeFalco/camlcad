(** Liaisons entre deux ports. La position relative est
    [repère(port enfant) = repère(port parent) ∘ mouvement(q)], où [mouvement] est :
    - l'identité (encastrement) ;
    - une rotation autour de z (pivot), une translation le long de z (glissière), une rotation
      qui avance de [pas] mm par tour (vis) ;
    - une rotation autour de z et une translation, libres l'une de l'autre, le long de z
      (cylindrique) ou de l'axe x du port parent (rainure) ;
    - une translation dans le plan xy du port parent et une rotation autour de z (plane) ;
    - trois rotations autour de l'origine commune : inclinaison autour de x puis de y, puis
      rotation sur soi autour de z (rotule). *)

type kind =
  | Fixed
  | Revolute
  | Prismatic
  | Screw of float  (** pas, en mm par tour ; négatif : à gauche *)
  | Cylindrical
  | Pin_slot
  | Planar
  | Ball

type coord = {
  coord : string;  (** nom de la coordonnée : celui de la liaison, suivi de [".x"], [".y"] ou [".z"] après la première *)
  linear : bool;  (** en mm ; sinon en degrés *)
  limits : (float * float) option;
  init : float;  (** valeur initiale (et de repos) *)
}

type t = private {
  name : string;
  kind : kind;
  parent : Part.t * string;
  child : Part.t * string;
  coords : coord list;
      (** Dans l'ordre attendu par {!motion}. La première a le nom de la liaison. Pivot, vis :
          l'angle ; glissière : l'avance ; cylindrique : l'angle, [".z"] ; rainure : l'angle, [".x"] ;
          plane : l'angle, [".x"], [".y"] ; rotule : la rotation sur soi, inclinaisons [".x"] et [".y"]. *)
}

val fixed : ?name:string -> Part.t * string -> Part.t * string -> t
val revolute : ?name:string -> ?limits:float * float -> ?init:float -> Part.t * string -> Part.t * string -> t
val prismatic : ?name:string -> ?limits:float * float -> ?init:float -> Part.t * string -> Part.t * string -> t

val screw : ?name:string -> ?limits:float * float -> ?init:float -> pitch:float -> Part.t * string -> Part.t * string -> t
(** Liaison hélicoïdale : une seule coordonnée, l'angle en degrés. Lève [Invalid_argument] si
    [pitch = 0.]. *)

(** Pour les liaisons à plusieurs coordonnées, [limits] et [init] portent sur l'angle autour de z ;
    [travel] borne la ou les translations, qui partent de la valeur permise la plus proche de 0. *)

val cylindrical :
  ?name:string -> ?limits:float * float -> ?travel:float * float -> ?init:float -> Part.t * string -> Part.t * string -> t

val pin_slot :
  ?name:string -> ?limits:float * float -> ?travel:float * float -> ?init:float -> Part.t * string -> Part.t * string -> t
(** Un axe dans une rainure dirigée selon l'axe x du port parent. *)

val planar :
  ?name:string -> ?limits:float * float -> ?travel:float * float -> ?init:float -> Part.t * string -> Part.t * string -> t
(** [travel] borne chacune des deux translations. *)

val ball : ?name:string -> ?limits:float * float -> ?tilt:float -> ?init:float -> Part.t * string -> Part.t * string -> t
(** [tilt] borne l'angle entre les axes z des deux ports, donc un cône de demi-angle [tilt] degrés. Lève [Invalid_argument] si
    [tilt <= 0.]. *)

(** Nom par défaut : ["parent.port-enfant.port"]. *)

val motion : kind -> float list -> Geom.Frame.t
(** Position relative pour les valeurs des coordonnées, dans l'ordre de [coords]. Lève
    [Invalid_argument] si leur nombre ne convient pas. *)

val span : kind -> coord -> float * float
(** Course à proposer : les butées, ou à défaut [±180°] pour un angle, [±3] tours pour une vis,
    [init ± 50 mm] pour une translation. *)
