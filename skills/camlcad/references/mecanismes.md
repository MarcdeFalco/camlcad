# Mécanismes

Un fichier de mécanisme définit `let model : Assembly.t Doc.t`. L'éditeur affiche une couleur par
pièce, un curseur par liaison, l'animation, les interférences sur la course, et exporte un 3MF
(pièces en place, ou à plat pour l'impression).

## Liaisons et assemblage

```ocaml
(* Une pièce : un solide dans SON repère, et des ports, repères nommés où se branchent les liaisons. *)
module Part : sig
  type t
  val make : ?color:int * int * int -> ?at:Frame.t -> ?bed:Frame.t -> ?ports:(string * Frame.t) list -> string -> Shape.t -> t
  val copy : ?color:int * int * int -> ?at:Frame.t -> ?bed:Frame.t -> string -> t -> t   (* autre exemplaire, mêmes ports *)
  val down : t -> V3.t option                                            (* normale de ~bed *)
  val port : t -> string -> Frame.t
  val ( @: ) : t -> string -> t * string                                 (* Part.(piece @: "axe") *)
  val in_place : t -> t * string -> t * string                           (* saisie là où elle est dessinée, voir plus bas *)
end
(* Une liaison, de la pièce qui porte vers celle qui bouge. L'axe est le z du port. *)
module Joint : sig
  type t
  val fixed : ?name:string -> Part.t * string -> Part.t * string -> t
  val revolute : ?name:string -> ?limits:float * float -> ?init:float -> Part.t * string -> Part.t * string -> t    (* degrés autour de z *)
  val prismatic : ?name:string -> ?limits:float * float -> ?init:float -> Part.t * string -> Part.t * string -> t   (* mm le long de z *)
  val screw : ?name:string -> ?limits:float * float -> ?init:float -> pitch:float -> Part.t * string -> Part.t * string -> t
    (* degrés ; avance de pitch mm par tour vers +z ; pitch négatif : filet à gauche *)
  (* Plusieurs coordonnées : « nom » (degrés autour de z, borné par limits), puis « nom.x », « nom.y » ou « nom.z ». *)
  val cylindrical : ?name:string -> ?limits:float * float -> ?travel:float * float -> ?init:float -> Part.t * string -> Part.t * string -> t
    (* nom.z : mm le long de z, borné par travel *)
  val pin_slot : ?name:string -> ?limits:float * float -> ?travel:float * float -> ?init:float -> Part.t * string -> Part.t * string -> t
    (* nom.x : mm le long du x du port qui porte *)
  val planar : ?name:string -> ?limits:float * float -> ?travel:float * float -> ?init:float -> Part.t * string -> Part.t * string -> t
    (* nom.x, nom.y : mm dans le plan des ports *)
  val ball : ?name:string -> ?limits:float * float -> ?tilt:float -> ?init:float -> Part.t * string -> Part.t * string -> t
    (* nom.x, nom.y : inclinaisons ; tilt borne l'angle entre les deux z, en degrés *)
end
module Stages : sig type t = (string * float) list list end   (* une liste par étape : liaison, valeur atteinte *)
module Assembly : sig
  type t
  type coupling = { driver : string; driven : string; ratio : float }        (* q driven = ratio × q driver *)
  type law = { input : string; output : string; f : float -> float }         (* q output = f (q input) *)
  val assemble : ?couplings:coupling list -> ?laws:law list -> ?stages:Stages.t -> ?ground:Part.t -> Part.t list -> Joint.t list -> t
    (* pièce fixe : ground, sinon la première de la liste ; stages : étapes d'un pliage *)
  val make : ?loops:Joint.t list -> ?couplings:coupling list -> ?laws:law list -> ?stages:Stages.t -> ground:Part.t -> Joint.t list -> t
    (* forme plus stricte, celle de plusieurs exemples : liaisons en arbre depuis ground, boucles à part *)
end
```

- **Placement** : la pièce qui bouge est posée pour que son port coïncide avec celui de la pièce qui
  la porte, puis tournée (sens direct autour de z) ou avancée de `q`. À `q = 0` les deux ports sont confondus, axes compris.
  Pour qu'une pièce dessinée ouverte à plat soit fermée à `q = 0`, tourner l'un des ports (`Frame.shift ~deg`).
- **Repères** : chaque pièce se dessine dans SON repère, dans sa position d'impression ; « à plat », l'export
  la repose sur le plateau sans la tourner, quel que soit son z minimal (un socle peut occuper z < 0).
  `Part.make ~bed:(Face.on corps "haut")` la pose sur une autre face (couvercle sur le dos) sans rien changer
  à l'assemblage ; dans l'éditeur, *Impression 3D*, « à plat » : un clic sur la face, ou « Proposer les faces ».
  Une pièce dessinée dans l'autre sens se remet en place par son port (`Frame.flip`). `~at` ne sert qu'à
  poser la pièce fixe ou une pièce sans liaison. Toutes les pièces de l'assemblage sont exportées.
- Le **z du port** est l'axe de la liaison. Axe vertical en (x, y, z) : `Frame.at x y z`. Axe X :
  `Frame.make ~origin ~x:V3.ey ~z:V3.ex`. Axe Y : `Frame.make ~origin ~x:V3.ez ~z:V3.ey`. Les deux
  ports d'une liaison ont la même orientation dans la pose assemblée.
- **Imprimé en place, à replier** (patron de boîte, charnières en place) : dessiner toutes les pièces dans le
  repère commun, là où elles s'impriment, et articuler sans les déplacer avec `Part.in_place` :
  `Joint.revolute ~name:"pli" ~limits:(0., 90.) Part.(fond @: "axe") (Part.in_place mur Part.(fond @: "axe"))`.
  Un seul port, sur l'une des deux pièces ; 0° est la position dessinée. `~stages:[ [ ("pli", 90.); ("pli_2", 90.) ];
  [ ("couvercle", 90.) ] ]` donne les étapes : l'éditeur (« Replier ») les rejoue et contrôle collisions, serrages et jeux.
  Axe à mi-épaisseur r : nœuds de rayon r, plaques arrêtées à r + jeu de l'axe pour un pli de 90°, à
  `r *. tan (pli / 2) +. jeu /. (2. *. cos (pli / 2))` au-delà (2 r environ à 120°), sinon elles se heurtent ;
  même retrait pour deux bords libres qui se rejoignent. Prévoir ce qui tient la boîte fermée : taquet, fil, cale.
  Pliée vers le haut, la boîte montre au dehors la face posée sur le plateau : un motif s'y met **retourné**.
  Toutes les pièces, motifs compris, commencent au même z : une plaque taillée dans un bloc qui déborde doit être
  recoupée à son épaisseur. Voir l'exemple `boite_a_plat`.
- Une pièce sans liaison (cale, bouchon) se met dans la liste d'`assemble` : elle reste où elle est dessinée et
  s'exporte avec les autres ; l'écarter de ce qui bouge.
- `Assembly.assemble [ pieces ] [ liaisons ]` accepte les liaisons dans n'importe quel ordre et ferme
  seule les boucles (bielle-manivelle, quatre barres). Une liaison qui ferme une boucle
  n'est ni une glissière ni une vis ; donner alors aux autres un `~init` proche de la vraie pose de départ. Les angles non pilotés suivent
  au plus près la pose précédente ; s'il reste deux degrés de liberté, en lier un par une loi.
- **Rotule imprimée en place** : boule R, logement R + 0,3, centre du logement sous le bord (sinon la boule
  sort), `~tilt` tel que le bras ne touche pas ce bord. Avec b la hauteur du bord au-dessus du centre et o le
  rayon de l'ouverture (o < R), le col a au plus pour rayon `o cos tilt - b sin tilt - jeu`. La boule se pose
  sur un méplat à 0,7 R sous son centre, à travers un socle ouvert dessous ; inclinée, elle descend de
  0,3 R de plus : prévoir des pieds collés ou une base qui déborde. Port : `Frame.at` au centre, ou
  `Rim.ball s k`, k-ième sphère dans l'ordre d'écriture, outils retranchés compris.
- `Joint.ball` : `limits` et `init` portent sur la rotation sur soi, `tilt` seul sur l'inclinaison ; au repos,
  inclinaison nulle. Une bielle entre deux rotules marche dans l'espace.
- La pièce `~ground` figure aussi dans la liste. Des pièces qui se touchent par une face, encastrées ou en
  butée, ne comptent pas comme interférence.
- Course sans `~limits` : ±180° (pivot), ±3 tours (vis), `init` ± 50 mm (glissière) ; `~limits:(0., 720.)`
  anime deux tours. Chaque liaison a son curseur, même entraînée ; l'animation pilote la première
  (rotule : la rotation sur soi ; l'inclinaison se voit aux curseurs `nom.x` et `nom.y`).
- **Toujours nommer les liaisons** : `~name` est le nom du curseur, et celui qu'emploient les
  couplages. Donner `~limits` à toute liaison qui a des butées ; la course d'un pignon s'arrête
  d'elle-même quand la crémaillère qu'il entraîne est au bout de la sienne.
- **Couplages** (z des deux ports dans le même sens) : deux roues extérieures `ratio = -. float z1 /. float z2` ; roue dans une couronne :
  positif ; pignon et crémaillère : `Gearing.rack_travel` ; vis sans fin : `Worm.ports` et
  `Worm.ratio` ; coniques : `Gear.bevel_ports`, `-. float teeth /. float mate`. Vis qui pousse un coulisseau : une
  liaison `screw` pour la vis, une `prismatic` pour le coulisseau, `ratio = pas /. 360.` (mm par degré).
- **Lois** : pour un rapport variable (came, croix de Malte). La même fonction sert à tracer la pièce
  et à `~laws`.
- **Phase des dentures** : ne pas la calculer. `Gearing.phase ~dir z1 z2` est l'angle à donner à la
  roue 2, placée dans la direction `dir` de la roue 1 : le mettre dans le port de la pièce qui porte.
- Pièces mobiles : un jeu de 0,2 à 0,3 mm partout, y compris **en hauteur** entre deux pièces
  superposées (décaler le port de `jeu` en z).

## Plusieurs couleurs

Une pièce en deux couleurs est un `Assembly.t` dont les pièces sont encastrées : un `Part.make ~color` par
matière, exporté en 3MF avec un filament par couleur. Le motif est **incrusté à fleur** : le même solide est
retranché du corps et devient la deuxième pièce, sans jeu ni chevauchement.

```ocaml
(* [corps] et [motif] dans le même repère ; le motif peut déborder du corps, il est recoupé. Les liaisons du mécanisme se
   branchent sur la pièce rendue ; le motif la suit. Assemblage : [ …; porteur; encre ] et [ …; collage ]. *)
let incruste nom ~color ~encre ?(ports = []) corps motif =
  let porteur = Part.make nom ~color ~ports:(("dessin", Frame.world) :: ports) Shape.(corps - motif) in
  let nom_encre = nom ^ "_encre" in
  let motif = Part.make nom_encre ~color:encre ~ports:[ ("dessin", Frame.world) ] Shape.(motif * corps) in
  (porteur, motif, Joint.fixed ~name:nom_encre Part.(porteur @: "dessin") Part.(motif @: "dessin"))

(* Motif dans le dessus d'une plaque d'épaisseur e, sur [prof] mm ; dans le dessous, retourné pour se lire de dessous. *)
let motif_dessus ~e ~prof dessin = Shape.(extrude ~h:(prof +. 1.) dessin |> translate (V3.v 0. 0. (e -. prof)))
let motif_dessous ~prof dessin = Shape.(extrude ~h:(prof +. 1.) dessin |> translate (V3.v 0. 0. (-1.)) |> mirror ~normal:V3.ex)
```

- Profondeur : 0,4 à 1 mm, multiple de la couche ; trait du motif ≥ 0,8 mm. Mettre les couleurs dans les mêmes
  couches (une seule face, horizontale à l'impression) : quelques changements de filament au lieu de centaines.
- Motif dans la face posée sur le plateau : le plus net, retourné par `Shape.mirror ~normal:V3.ex` autour de l'axe x = 0 de la pièce
  (centrer le dessin en x = 0, retourner, puis tourner et translater). Sur un volet qui se relève, le haut du motif
  regarde à plat vers le bord libre, à l'opposé de sa charnière.
- Texte : `Font.profile` d'une vraie police (`examples/porte_nom.ml`), ou `Text.profile` en capitales à traits.
- Un motif en plusieurs morceaux (lettres) reste une seule pièce ; il tient par ses voisins.
- Deux couleurs seulement, dans tout l'objet : donner exactement le même `~color` aux pièces d'un même filament.
- Dans un mécanisme, encastrer l'encre sur la pièce qu'elle marque, dans le repère de cette pièce.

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

Cotes à connaître, pour fixer les bornes des paramètres (c : jeu) :

| Élément | Cote |
|---|---|
| `Pivot`, épaisseur `e` | ≥ 1,3 + 2,4 c (2 mm) ; pour que l'axe plie sans casser, ≥ 4,5 mm, quel que soit `r` |
| `Pivot`, chambrage | rayon r + 0,25 + 2 c (r + 0,85) ; l'axe ne dépasse pas de B : une pièce peut passer au-dessus |
| `Pivot` empilés | l'axe du bras suivant se dresse sur le dessus de B : `translate (V3.v l 0. e)`, port à `e +. c` |
| `Pivot.cone` | haute de r − 0,4, bout de rayon 0,4 ; l'empreinte est plus profonde de 1,4 c |
| `Pivot`, chambrage | profond de 0,5 + 2,4 c depuis le dessus de B : n'y rien graver |
| `Slide.rail l` | x de 0 à l ; pied w, tête w + 4 h / 3, haut de h |
| `Slide.groove l` | x de 0 à l ; profonde de h, déborde sous z = 0 ; laisser 1,5 mm au-dessus |
| `Gearing.rack` | dents de y = −1,25 m à m, talon de `base` en dessous ; x de −p/2 à (n − 1/2) p, avec p = π m |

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
  val rack_phase : int -> float                                        (* angle du pignon placé au-dessus de la dent x = 0 *)
  val rack_travel : module_:float -> teeth:int -> float                (* mm vers +x par degré, crémaillère sous le pignon ; au-dessus, l'opposé *)
  val chevron : helix:float -> module_:float -> teeth:int -> h:float -> Profile.t -> Shape.t
end
(* Vis d'axe Z de 0 à h, filet à droite, d : diamètre primitif (dehors d + 2 m, noyau d - 2,5 m) ; roue d'axe Z de
   -h/2 à h/2. *)
module Worm : sig
  val shape : ?pressure_angle:float -> ?backlash:float -> module_:float -> starts:int -> d:float -> h:float -> unit -> Shape.t
  val wheel : ?pressure_angle:float -> ?backlash:float -> module_:float -> starts:int -> d:float -> teeth:int -> h:float -> unit -> Shape.t
  val center_distance : module_:float -> d:float -> teeth:int -> float
  val wheel_phase : teeth:int -> dir:float -> float
  val ratio : starts:int -> teeth:int -> float                         (* -. filets / dents, avec les ports ci-dessous *)
  val ports : module_:float -> d:float -> teeth:int -> dir:float -> h:float -> unit -> Frame.t * Frame.t
    (* où poser (vis, roue) : roue à l'origine, vis de longueur h du côté dir, passant à mi-hauteur de la roue, son z à 90° dans le
       sens direct de dir (+x pour dir = -90) ; le port de la roue porte la phase ; voir [vis_et_roue] *)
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
  (* hook : ajouté à la pièce A, debout sur sa face z = 0. socket : à RETIRER de B, dans un repère où B est SOUS sa face
     z = 0. Pose assemblée, face contre face : demi-tour autour de y (voir [clip_monte]). Repère commun : lame centrée
     en x (w) et en y (t), dent de t/2 à t/2 + d ; le logement laisse d de libre derrière la lame. *)
  val hook : ?catch:float -> w:float -> l:float -> t:float -> d:float -> unit -> Shape.t
    (* w largeur (x), l hauteur, t épaisseur (y), d saillie ; catch 45 (défaut) : démontable, 90 : définitif.
       Pour d = 0,6 et t = 1,6 : l >= 11 *)
  val socket : ?catch:float -> ?clearance:float -> w:float -> l:float -> t:float -> d:float -> unit -> Shape.t
    (* mêmes cotes que le crochet ; clearance 0.2 par défaut ; occupe y de -t/2 - d - 0,2 à t + 0,2 *)
  val hook_strain : ?catch:float -> l:float -> t:float -> d:float -> unit -> float   (* 1.5 t d / lame², lame = l - d - 0.5 - 1.7 d à catch 45 ; < 0.02 : imprimée debout *)
  val arm : ?lead:float -> ?release:float -> l:float -> t:float -> w:float -> hook:float -> unit -> Shape.t
    (* imprimée à plat : le long de x (l), épaisseur t en y (de -t à 0), largeur w en z ; crochet de 0 à hook vers +y,
       retenue à x = l ; lead et release : pentes d'entrée (30) et de retenue (90 : définitif, 45 : démontable) *)
  val reach : ?lead:float -> ?release:float -> l:float -> hook:float -> unit -> float
  val strain : l:float -> t:float -> hook:float -> float                             (* < 0.04 en PLA *)
end
```

```ocaml
(* Clip de couvercle, au milieu d'une paroi du boîtier (dessus à z = h) : le crochet à ajouter au couvercle, dessiné
   à l'envers (z vers le boîtier, sa face d'appui à z = 0), et le logement à retirer du boîtier à cet endroit. La dent est du côté +y dans les
   deux repères, le demi-tour de montage autour de y la garde du même côté. Tourner et déplacer les deux ensemble. Voir
   examples/boite_clipsee.ml. Un crochet touche en passant : l'interférence signalée à ce moment est la flexion. *)
let clip_monte ~h =
  let w = 8. and l = 12. and t = 1.6 and d = 0.6 in
  (Shape.translate (V3.v 0. 0. (-0.01)) (Snap.hook ~w ~l ~t ~d ()), Shape.translate (V3.v 0. 0. h) (Snap.socket ~w ~l ~t ~d ()))

(* Vis sans fin sous une roue d'axe Z (dir = -90), dans le repère du bâti : ports et pièces qui vont avec. *)
let vis_et_roue ~module_ ~d ~teeth ~h ~centre =
  let vis, roue = Worm.ports ~module_ ~d ~teeth ~dir:(-90.) ~h () in
  let piece nom s = Part.make nom s ~ports:[ ("axe", Frame.world) ] in
  ( [ ("vis", Frame.translate centre vis); ("roue", Frame.translate centre roue) ],
    piece "vis" (Worm.shape ~backlash:0.2 ~module_ ~starts:1 ~d ~h ()),
    piece "roue" (Worm.wheel ~backlash:0.2 ~module_ ~starts:1 ~d ~teeth ~h:8. ()) )

(* Vis d'étau : elle entre dans un taraudage tracé depuis z = 0 ; décalée de dz, elle reste en phase. *)
let port_filet ~dz ~pas = Frame.at 0. 0. dz |> Frame.shift ~deg:(360. *. dz /. pas)

(* Paroi de guidage d'une glissière à plat : pièce de largeur w entre deux joues, [jeu] de chaque côté. *)
let joues ~l ~w ~h ~jeu ~t = Shape.union (List.map (fun s -> Shape.(cube ~center:true (V3.v l t h) |> translate (V3.v (l /. 2.) (s *. ((w +. t) /. 2. +. jeu)) (h /. 2.)))) [ -1.; 1. ])
```

Transmettre un couple à une roue rapportée : carré ou méplat sur l'arbre, jeu 0,1 mm, et `Joint.fixed`.
Un arbre horizontal tourne dans un alésage agrandi de `jeu` ; `Pivot` se pose avec `place` sur n'importe
quelle face. Une charnière imprimée en place suit `examples/coffret.ml` : nœuds alternés, pointe d'un
côté, empreinte de l'autre, axe à la hauteur du rayon au moins.

Deux solides qui ne se touchent que par une face oblique peuvent rester en deux morceaux : les faire se
pénétrer de 0,1 mm.
