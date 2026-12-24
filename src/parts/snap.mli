(** Clips élastiques : une languette encastrée qui plie, un crochet au bout. Unités : mm. *)

val arm : ?lead:float -> ?release:float -> l:float -> t:float -> w:float -> hook:float -> unit -> Cad.Shape.t
(** Languette le long de x, encastrée en x = 0, épaisseur [t] (de y = 0 vers -t), largeur [w]
    (z de 0 à [w]), crochet saillant de [hook] vers +y dont la face de retenue est à x = [l].
    [lead] (défaut 30°) : pente d'entrée, comptée depuis x ; [release] (défaut 90°) : pente de
    retenue, 90° pour un clip qui ne se rouvre pas seul, 45° pour un clip qu'on retire.
    S'imprime à plat, les couches dans le sens de la flexion. *)

val reach : ?lead:float -> ?release:float -> l:float -> hook:float -> unit -> float
(** Longueur totale, crochet compris. *)

val strain : l:float -> t:float -> hook:float -> float
(** Allongement à l'encastrement quand le bout s'efface de [hook] : [1.5 t hook / l²]. À garder
    sous 0.04 en PLA, 0.06 en PETG. *)
