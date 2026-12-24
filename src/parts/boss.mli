(** Bossage de vissage (Black Book ch. 4, Boss) : un fût percé, éventuellement nervuré, sur
    lequel on visse un couvercle ou une carte. Unités : mm. *)

(** Ce que le trou reçoit. *)
type fit =
  | Tap  (** vis métrique qui taille son filet dans le plastique, ou taraudage *)
  | Insert  (** insert laiton posé à chaud *)
  | Clearance  (** passage libre de la vis *)

val hole : fit -> float -> float
(** Diamètre du trou pour une vis M[d] :
    - [Tap] : avant-trou de taraudage [d - pas] (pas gros ISO, {!Thread.pitch}) ;
    - [Insert] : M2 3,2 ; M3 4 ; M4 5,6 ; M5 6,4 ; M6 8 (cotes courantes des fabricants
      d'inserts ; à vérifier sur la fiche de l'insert) ;
    - [Clearance] : ISO 273, série moyenne, de M2 (2,4) à M12 (13,5).
    Entre deux diamètres d'une table, valeur interpolée ; [Invalid_argument] en dehors. *)

val post : ?fit:fit -> ?wall:float -> ?depth:float -> ?ribs:int -> d:float -> h:float -> unit -> Cad.Shape.t
(** Fût d'axe z, posé sur z = 0, de hauteur [h], percé depuis le dessus sur [depth] (défaut :
    toute la hauteur). [fit] : défaut [Tap]. [wall] : matière autour du trou, défaut [d]
    (règle usuelle : une paroi égale au diamètre de la vis). [ribs] : nombre de nervures
    triangulaires réparties autour du fût (défaut 0), hautes de [3 h / 4], qui débordent du
    fût de [h / 2] au plus et d'un rayon au plus ; imprimables sans support, fût debout.
    Lève [Invalid_argument] si [wall], [depth] ou [h] <= 0, si [ribs < 0], ou comme {!hole}. *)

val outer : ?fit:fit -> ?wall:float -> d:float -> unit -> float
(** Diamètre extérieur du fût de {!post}. *)
