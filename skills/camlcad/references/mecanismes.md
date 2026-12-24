# Mécanismes

Un fichier de mécanisme définit `let model : Assembly.t Doc.t`. L'éditeur affiche une couleur par
pièce, un curseur par liaison, l'animation, les interférences sur la course, et exporte un 3MF
(pièces en place, ou à plat pour l'impression).

## Liaisons et assemblage

```ocaml
(* Une pièce : un solide dans SON repère, et des ports, repères nommés où se branchent les liaisons. *)
module Part : sig
  type t
  val make : ?color:int * int * int -> ?at:Frame.t -> ?ports:(string * Frame.t) list -> string -> Shape.t -> t
  val copy : ?color:int * int * int -> ?at:Frame.t -> string -> t -> t   (* autre exemplaire, mêmes ports *)
  val port : t -> string -> Frame.t
  val ( @: ) : t -> string -> t * string                                 (* Part.(piece @: "axe") *)
end
(* Une liaison, de la pièce qui porte vers celle qui bouge. L'axe est le z du port. *)
module Joint : sig
  type t
  val fixed : ?name:string -> Part.t * string -> Part.t * string -> t
  val revolute : ?name:string -> ?limits:float * float -> ?init:float -> Part.t * string -> Part.t * string -> t    (* degrés autour de z *)
  val prismatic : ?name:string -> ?limits:float * float -> ?init:float -> Part.t * string -> Part.t * string -> t   (* mm le long de z *)
  val screw : ?name:string -> ?limits:float * float -> ?init:float -> pitch:float -> Part.t * string -> Part.t * string -> t
    (* degrés ; avance de pitch mm par tour vers +z ; pitch négatif : filet à gauche *)
end
module Assembly : sig
  type t
  type coupling = { driver : string; driven : string; ratio : float }        (* q driven = ratio × q driver *)
  type law = { input : string; output : string; f : float -> float }         (* q output = f (q input) *)
  val assemble : ?couplings:coupling list -> ?laws:law list -> ?ground:Part.t -> Part.t list -> Joint.t list -> t
    (* pièce fixe : ground, sinon la première de la liste *)
  val make : ?loops:Joint.t list -> ?couplings:coupling list -> ?laws:law list -> ground:Part.t -> Joint.t list -> t
    (* forme plus stricte, celle de plusieurs exemples : liaisons en arbre depuis ground, boucles à part *)
end
```

- **Placement** : la pièce qui bouge est posée pour que son port coïncide avec celui de la pièce qui
  la porte, puis tournée ou avancée de `q`. Le plus simple : dessiner chaque pièce dans sa position
  d'impression, et placer les ports aux points qui se touchent.
- Le **z du port** est l'axe de la liaison. Axe vertical en (x, y, z) : `Frame.at x y z`. Axe X :
  `Frame.make ~origin ~x:V3.ey ~z:V3.ex`. Axe Y : `Frame.make ~origin ~x:V3.ez ~z:V3.ey`. Les deux
  ports d'une liaison ont la même orientation dans la pose assemblée.
- `Assembly.assemble [ pieces ] [ liaisons ]` accepte les liaisons dans n'importe quel ordre et ferme
  seule les boucles (bielle-manivelle, quatre barres). Une liaison qui ferme une boucle est un
  pivot ; donner alors aux autres un `~init` proche de la vraie pose de départ.
- **Toujours nommer les liaisons** : `~name` est le nom du curseur, et celui qu'emploient les
  couplages. Donner `~limits` à toute liaison qui a des butées ; la course d'un pignon s'arrête
  d'elle-même quand la crémaillère qu'il entraîne est au bout de la sienne.
- **Couplages** : deux roues extérieures `ratio = -. float z1 /. float z2` ; roue dans une couronne :
  positif ; pignon et crémaillère : `Gearing.rack_travel` ; vis sans fin : `Worm.ratio`.
- **Lois** : pour un rapport variable (came, croix de Malte). La même fonction sert à tracer la pièce
  et à `~laws`.
- **Phase des dentures** : ne pas la calculer. `Gearing.phase ~dir z1 z2` est l'angle à donner à la
  roue 2, placée dans la direction `dir` de la roue 1 : le mettre dans le port de la pièce qui porte.
- Pièces mobiles : un jeu de 0,2 à 0,3 mm partout, y compris **en hauteur** entre deux pièces
  superposées (décaler le port de `jeu` en z).

## Exemple minimal

```ocaml
open Cad
open Geom
open Cad_mech
open Cad_parts

(* Bras clipsé sur un socle : un axe fendu, rien à visser. *)
let model : Assembly.t Doc.t =
  let%param longueur = 50. [@range 30., 120.] [@unit "mm"] in
  let%param epaisseur = 5. [@range 4., 10.] [@unit "mm"] in
  let%param rayon_axe = 3. [@range 2., 5.] [@unit "mm"] in
  let%param jeu = 0.3 [@range 0.2, 0.5] [@unit "mm"] in
  let e = epaisseur and r = rayon_axe in
  let largeur = 2. *. (Pivot.head_radius ~clearance:jeu r +. 2.) in
  let%feat socle =
    Shape.((cube ~center:true (V3.v 40. 40. 4.) |> translate (V3.v 0. 0. (-2.))) + Pivot.axle ~clearance:jeu ~r ~e ())
  in
  let%feat bras = Shape.(Pivot.link ~l:longueur ~w:largeur ~h:e - Pivot.bore ~clearance:jeu ~r ~e ()) in
  let s = Part.make "socle" ~color:(90, 90, 90) socle ~ports:[ ("axe", Frame.at 0. 0. jeu) ] in
  let b = Part.make "bras" ~color:(220, 120, 40) bras ~ports:[ ("axe", Frame.world) ] in
  Doc.return (Assembly.assemble [ s; b ] [ Joint.revolute ~name:"bras" ~limits:(-90., 90.) Part.(s @: "axe") Part.(b @: "axe") ])
```

## Articulations et transmissions imprimables

`clearance` est le jeu, 0.3 par défaut ; le relier au `let%param jeu`.

```ocaml
(* Axe vertical. A porte l'axe, dressé sur sa face z = 0 ; B, d'épaisseur e, se pose à z = clearance. *)
module Pivot : sig
  val axle : ?clearance:float -> ?grip:float -> r:float -> e:float -> unit -> Shape.t   (* à AJOUTER à A ; r >= 1.5 *)
  val bore : ?clearance:float -> ?grip:float -> r:float -> e:float -> unit -> Shape.t   (* à RETIRER de B, posée en 0 <= z <= e *)
  val head_radius : ?clearance:float -> ?grip:float -> float -> float                   (* rayon du chambrage : garder 1.5 mm autour *)
  val min_thickness : ?clearance:float -> ?grip:float -> unit -> float                  (* plus petit e *)
  val strain : ?clearance:float -> ?grip:float -> r:float -> e:float -> unit -> float   (* < 0.04 en PLA *)
  (* Pointe conique captive (charnière imprimée en place) : base de rayon r à z = 0, vers +z. *)
  val cone : r:float -> Shape.t
  val socket : ?clearance:float -> r:float -> unit -> Shape.t   (* à RETIRER, même repère que la pointe ; la face creusée est à z = clearance *)
  val link : l:float -> w:float -> h:float -> Shape.t           (* barre à bouts ronds, axes en (0, 0) et (l, 0) *)
end
module Gearing : sig
  val phase : ?from:float -> dir:float -> int -> int -> float          (* from : angle de la roue 1 *)
  val cavity : ?pressure_angle:float -> ?backlash:float -> ?flank_points:int -> module_:float -> teeth:int -> unit -> Profile.t
    (* vide d'une couronne intérieure, à retirer d'un disque *)
  val cavity_phase : ?from:float -> dir:float -> int -> int -> float
  val rack : ?pressure_angle:float -> ?backlash:float -> module_:float -> teeth:int -> base:float -> unit -> Profile.t
    (* le long de x, dents vers +y, ligne primitive y = 0, première dent en x = 0 *)
  val rack_phase : int -> float                                        (* angle du pignon, au-dessus, face à une dent *)
  val rack_travel : module_:float -> teeth:int -> float                (* mm par degré *)
  val chevron : helix:float -> module_:float -> teeth:int -> h:float -> Profile.t -> Shape.t
end
(* Vis d'axe Z de 0 à h ; roue d'axe Z de -h/2 à h/2. *)
module Worm : sig
  val shape : ?pressure_angle:float -> ?backlash:float -> module_:float -> starts:int -> d:float -> h:float -> unit -> Shape.t
  val wheel : ?pressure_angle:float -> ?backlash:float -> module_:float -> starts:int -> d:float -> teeth:int -> h:float -> unit -> Shape.t
  val center_distance : module_:float -> d:float -> teeth:int -> float
  val wheel_phase : teeth:int -> dir:float -> float
  val ratio : starts:int -> teeth:int -> float
end
(* Came : la loi donne la levée (mm) selon l'angle (degrés) ; le suiveur est du côté +y. *)
module Cam : sig
  val rest_to_rest : lift:float -> rise:float -> high:float -> fall:float -> float -> float
  val profile : ?steps:int -> base:float -> offset:float -> (float -> float) -> Profile.t
    (* offset = -. rayon du galet : la came ; positif : bord extérieur d'une rainure *)
  val min_curvature : ?steps:int -> base:float -> (float -> float) -> float        (* > rayon du galet *)
  val max_pressure_angle : ?steps:int -> base:float -> (float -> float) -> float   (* < 30° *)
end
(* Queue d'aronde le long de x, centrée en y = 0. *)
module Slide : sig
  val rail : ?w:float -> ?h:float -> float -> Shape.t                          (* longueur ; w = 4 au pied, h = 3 *)
  val groove : ?clearance:float -> ?w:float -> ?h:float -> float -> Shape.t    (* à RETIRER de la pièce posée à z = clearance *)
  val width : ?clearance:float -> ?w:float -> ?h:float -> unit -> float        (* au plus large *)
end
(* Clips. hook et socket : lame dressée selon z, dent vers +y, et son logement. arm : languette à plat. *)
module Snap : sig
  val hook : ?catch:float -> w:float -> l:float -> t:float -> d:float -> unit -> Shape.t
    (* w largeur (x), l hauteur, t épaisseur (y), d saillie ; catch 45 : démontable, 90 : définitif *)
  val socket : ?catch:float -> ?clearance:float -> w:float -> l:float -> t:float -> d:float -> unit -> Shape.t
    (* à RETIRER de l'autre pièce, vers z < 0, mêmes cotes *)
  val hook_strain : ?catch:float -> l:float -> t:float -> d:float -> unit -> float   (* < 0.02 : la lame est imprimée debout *)
  val arm : ?lead:float -> ?release:float -> l:float -> t:float -> w:float -> hook:float -> unit -> Shape.t
    (* le long de x, encastrée en x = 0, crochet vers +y ; x de 0 à reach *)
  val reach : ?lead:float -> ?release:float -> l:float -> hook:float -> unit -> float
  val strain : l:float -> t:float -> hook:float -> float                             (* < 0.04 en PLA *)
end
```

Deux solides qui ne se touchent que par une face oblique peuvent rester en deux morceaux : les faire se
pénétrer de 0,1 mm.
