# Mécanismes (`Cad_mech`)

Un fichier de mécanisme définit `let model : Cad_mech.Assembly.t Doc.t` (au lieu de
`Shape.t Doc.t`). L'éditeur affiche alors une pièce par couleur, un curseur par
coordonnée, l'animation, les interférences et exporte un 3MF des pièces en place.

## API (signatures réelles)

```ocaml
(* Part : un solide dans SON repère propre + des ports (repères nommés) *)
type Part.t = private { name : string; shape : Cad.Shape.t;
                        ports : (string * Geom.Frame.t) list; color : (int * int * int) option }
val Part.make : ?color:int * int * int -> ?ports:(string * Geom.Frame.t) list -> string -> Cad.Shape.t -> Part.t
val Part.port : Part.t -> string -> Geom.Frame.t
val Part.( @: ) : Part.t -> string -> Part.t * string        (* Part.(piece @: "axe") *)

val Part.copy : ?color:int * int * int -> ?at:Geom.Frame.t -> string -> Part.t -> Part.t   (* autre exemplaire *)
  (* Part.make accepte aussi ~at : place de la pièce tant qu'aucune liaison ne la tient *)

(* Joint : l'axe z du port est l'axe de la liaison *)
type Joint.kind = Fixed | Revolute | Prismatic | Screw of float | Cylindrical | Pin_slot | Planar | Ball
val Joint.fixed : ?name:string -> Part.t * string -> Part.t * string -> Joint.t
val Joint.revolute : ?name:string -> ?limits:float * float -> ?init:float -> Part.t * string -> Part.t * string -> Joint.t
val Joint.prismatic : ?name:string -> ?limits:float * float -> ?init:float -> Part.t * string -> Part.t * string -> Joint.t
val Joint.screw : ?name:string -> ?limits:float * float -> ?init:float -> pitch:float -> Part.t * string -> Part.t * string -> Joint.t
val Joint.cylindrical : ?name:string -> ?limits:float * float -> ?travel:float * float -> ?init:float -> Part.t * string -> Part.t * string -> Joint.t
val Joint.pin_slot : (* mêmes arguments *)   val Joint.planar : (* mêmes arguments *)
val Joint.ball : ?name:string -> ?limits:float * float -> ?tilt:float -> ?init:float -> Part.t * string -> Part.t * string -> Joint.t
  (* plusieurs coordonnées : « nom » (angle autour de z, borné par limits), puis
     cylindrique : « nom.z » (mm) ; rainure : « nom.x » (mm, le long de x du port parent) ;
     plane : « nom.x », « nom.y » (mm) ; rotule : « nom.x », « nom.y » (inclinaisons, degrés).
     travel borne les translations ; tilt borne l'angle entre les axes z des deux ports. *)
  (* pivot : q en degrés autour de z ; glissière : q en mm le long de z ; vis : q en degrés, pitch mm par tour *)

(* Assembly *)
type Assembly.coupling = { driver : string; driven : string; ratio : float }  (* q driven = ratio × q driver *)
type Assembly.law = { input : string; output : string; f : float -> float }                  (* q output = f (q input) *)
val Assembly.make : ?loops:Joint.t list -> ?couplings:Assembly.coupling list -> ?laws:Assembly.law list -> ground:Part.t -> Joint.t list -> Assembly.t
val Assembly.assemble : ?couplings:Assembly.coupling list -> ?laws:Assembly.law list -> ?ground:Part.t -> Part.t list -> Joint.t list -> Assembly.t
  (* liaisons dans n'importe quel ordre et sens : arbre et boucles trouvés tout seuls ; forme écrite par l'éditeur *)
val Assembly.solve : ?from:pose -> Assembly.t -> (string * float) list -> (pose, string) result
val Assembly.sweep : ?steps:int -> Assembly.t -> driver:string -> float * float -> (float * pose, string) result list
val Assembly.interferences : volume:(Cad.Shape.t -> float) -> ?tol:float -> Assembly.t -> pose -> (string * string * float) list

(* Repères de liaison tirés de la géométrie : ils suivent les paramètres *)
val Cad.Rim.frame : Cad.Shape.t -> int -> Geom.Frame.t      (* centre du k-ième bord rond, z sort de la matière *)
val Cad.Rim.ball : Cad.Shape.t -> int -> Geom.Frame.t       (* centre de la k-ième sphère : port d'une rotule *)
val Cad.Face.frame : Cad.Shape.t -> int -> Geom.Frame.t     (* k-ième face plane *)
val Geom.Frame.flip : Geom.Frame.t -> Geom.Frame.t          (* demi-tour : deux faces qui se touchent *)
val Geom.Frame.shift : ?x:float -> ?y:float -> ?z:float -> ?deg:float -> Geom.Frame.t -> Geom.Frame.t
val Geom.Frame.between : Geom.Frame.t -> Geom.Frame.t -> Geom.Frame.t   (* plan milieu de deux faces *)
```

## Règles

- **`Assembly.assemble`** est la forme à préférer pour un fichier destiné à l'éditeur : on y
  ajoute des composants et des liaisons à la souris. Il y faut `let model : Assembly.t Doc.t`,
  une définition `let piece = Part.make …` par pièce, dans `model`, et finir par
  `Doc.return (Assembly.assemble [ pièces ] [ liaisons ])`.

- **Placement** : `repère(port enfant) = repère(port parent) ∘ mouvement(q)`. La pièce
  enfant est déplacée pour que son port coïncide avec celui du parent (après le
  mouvement). Si les deux ports ont le même repère local et que les pièces sont dessinées
  en coordonnées monde, la pose q = 0 est la pose dessinée : c'est le plus simple.
- L'axe **z du port** est l'axe de rotation ou de translation. Pour une glissière le long
  de X : `Frame.make ~origin:V3.zero ~x:V3.ey ~z:V3.ex`. Pour un pivot d'axe Z en (x, y, z) :
  `Frame.at x y z`.
- Les `joints` forment un **arbre** enraciné en `ground` (chaque autre pièce est l'enfant
  d'exactement une liaison). Une chaîne fermée (bielle-manivelle) : la liaison qui ferme
  la boucle va dans `~loops`, et ne peut être ni `prismatic` ni `screw`.
- **Rotule imprimée en place** : boule R, logement R + 0,3, centre du logement sous le bord
  (sinon la boule sort) ; `~tilt` tel que le bras ne touche pas ce bord. Une bielle entre deux
  rotules marche dans l'espace (`assemble` trouve l'arbre et la boucle).
- Le nom d'une liaison (`~name`) est le nom de sa coordonnée (curseur de l'éditeur,
  `driver`/`driven` des couplages). Nom par défaut : `"parent.port-enfant.port"` ; toujours
  en donner un.
- **Couplages** : engrenages `ratio = -. float z1 /. float z2` ; pignon (degrés) →
  crémaillère (mm) : `ratio = rp *. Float.pi /. 180.` avec `rp` le rayon primitif.
- **Lois** (`~laws`) : quand le rapport n'est pas constant (came et suiveur, croix de Malte,
  cliquet), donner la fonction ; elle peut avoir des paliers et des sauts.
- Curseurs de l'éditeur : `~limits` s'il y en a, sinon ±180° (pivot) ou `init ± 50` mm.
- Pièces qui se touchent par une face : volume d'interférence nul, accepté. Pour une
  impression en place, laisser un **jeu** (0.3 à 0.5 mm) entre pièces qui bougent.
- Phase des engrenages : ne pas la calculer à la main. `Cad_parts.Gearing.phase ~dir z1 z2`
  donne l'angle de la roue 2 placée dans la direction `dir` de la roue 1 ; `cavity_phase` pour
  une couronne, `rack_phase z` pour un pignon au-dessus d'une crémaillère,
  `Worm.wheel_phase` pour une vis sans fin. Le rapport d'une crémaillère est `rack_travel`.
- `Assembly.make` lève `Invalid_argument` si l'arbre est invalide, `Part.make` si deux
  ports ont le même nom : l'éditeur affiche alors l'exception, sans localisation.

## Squelette

```ocaml
open Cad
open Geom
open Cad_mech

let make ?(jeu = 0.3) () =
  let bati = Part.make "bati" ~color:(90, 90, 90) (Shape.cube (V3.v 60. 20. 3.))
      ~ports:[ ("pivot", Frame.at 10. 10. 3.) ] in
  let bras = Part.make "bras" ~color:(220, 120, 40)
      Shape.(cube (V3.v 40. 8. 4.) |> translate (V3.v 0. (-4.) jeu))
      ~ports:[ ("axe", Frame.world) ] in
  Assembly.make ~ground:bati
    [ Joint.revolute ~name:"bras" ~limits:(-90., 90.) Part.(bati @: "pivot") Part.(bras @: "axe") ]

let model : Assembly.t Doc.t =
  let%param jeu = 0.3 [@range 0.1, 1.] [@unit "mm"] in
  Doc.return (make ~jeu ())
```

Écrire **une fonction par pièce** (`bati ~cote … = Part.make …`) et une fonction `make` courte
qui les assemble : une fonction `make` qui construit tout d'un bloc dépasse la pile autorisée
par le toplevel de l'éditeur (voir SKILL.md, « Fonctions courtes »).

Dans un mécanisme, `let%feat` est possible mais facultatif : la frise montre les
paramètres, la vue montre les pièces. Les dimensions vont en `let%param` dans `model`,
la construction dans une fonction `make` à arguments optionnels (testable, réutilisable).

## Briques imprimables (`Cad_parts`)

```ocaml
(* Axe fendu qui se clipse : sur la pièce A, axe ajouté à la face z = 0 ; dans la pièce B
   d'épaisseur e (posée à z = clearance au-dessus de A), alésage retiré. Rien ne dépasse. *)
val Pivot.axle : ?clearance:float -> ?grip:float -> r:float -> e:float -> unit -> Shape.t
val Pivot.bore : ?clearance:float -> ?grip:float -> r:float -> e:float -> unit -> Shape.t
val Pivot.head_radius : ?clearance:float -> ?grip:float -> float -> float   (* garder de la matière autour *)
val Pivot.strain : ?clearance:float -> ?grip:float -> r:float -> e:float -> unit -> float  (* < 0.04 en PLA *)
(* Pointe à 45° et son empreinte : charnière imprimée en place, croisillon de cardan *)
val Pivot.cone : r:float -> Shape.t
val Pivot.socket : ?clearance:float -> r:float -> unit -> Shape.t
val Pivot.link : l:float -> w:float -> h:float -> Shape.t                    (* barre à bouts ronds *)

val Gearing.cavity : ?pressure_angle:float -> ?backlash:float -> ?flank_points:int -> module_:float -> teeth:int -> unit -> Profile.t  (* à retirer d'un disque : couronne *)
val Gearing.rack : ?pressure_angle:float -> ?backlash:float -> module_:float -> teeth:int -> base:float -> unit -> Profile.t
val Gearing.chevron : helix:float -> module_:float -> teeth:int -> h:float -> Profile.t -> Shape.t
val Gearing.phase : ?from:float -> dir:float -> int -> int -> float
val Gearing.cavity_phase : ?from:float -> dir:float -> int -> int -> float
val Gearing.rack_phase : int -> float
val Gearing.rack_travel : module_:float -> teeth:int -> float                (* mm par degré *)
val Worm.shape : ?pressure_angle:float -> ?backlash:float -> module_:float -> starts:int -> d:float -> h:float -> unit -> Shape.t
val Worm.wheel : ?pressure_angle:float -> ?backlash:float -> module_:float -> starts:int -> d:float -> teeth:int -> h:float -> unit -> Shape.t
val Worm.center_distance : module_:float -> d:float -> teeth:int -> float
val Worm.wheel_phase : teeth:int -> dir:float -> float
val Worm.ratio : starts:int -> teeth:int -> float

(* Came : loi (degrés → mm) à donner aussi à ~laws ; galet du côté +y *)
val Cam.rest_to_rest : lift:float -> rise:float -> high:float -> fall:float -> float -> float
val Cam.profile : ?steps:int -> base:float -> offset:float -> (float -> float) -> Profile.t  (* offset < 0 : came ; > 0 : bord extérieur d'une rainure *)
val Cam.min_curvature : ?steps:int -> base:float -> (float -> float) -> float                (* le galet doit être plus petit *)
val Cam.max_pressure_angle : ?steps:int -> base:float -> (float -> float) -> float           (* < 30 à 35° *)
(* Queue d'aronde le long de x, centrée en y = 0 *)
val Slide.rail : ?w:float -> ?h:float -> float -> Shape.t
val Slide.groove : ?clearance:float -> ?w:float -> ?h:float -> float -> Shape.t              (* à retirer *)
val Slide.width : ?clearance:float -> ?w:float -> ?h:float -> unit -> float
(* Languette à crochet le long de x, encastrée en x = 0 *)
val Snap.arm : ?lead:float -> ?release:float -> l:float -> t:float -> w:float -> hook:float -> unit -> Shape.t
val Snap.reach : ?lead:float -> ?release:float -> l:float -> hook:float -> unit -> float
val Snap.strain : l:float -> t:float -> hook:float -> float                                  (* < 0.04 en PLA *)
```

Deux solides réunis qui ne se touchent que par une face oblique peuvent rester en deux
morceaux (arrondis) : les faire se pénétrer. Les combinaisons de paramètres impossibles
s'arrêtent sur `Doc.fail "…"` avec ce qu'il faut changer.
