(** Sérialisation JSON du journal d'un document : c'est l'arbre de features
    que l'éditeur affiche. Sans dépendance externe.

    Format (clés dans cet ordre, sortie déterministe) :
    {v
    { "ok": true,
      "params":   [ {"name","default","value","range":[lo,hi]|null,"unit":s|null,"loc"(,"integer":true)} ],
      "features": [ {"id","name","loc","deps":[ids],"shape":id,"op","suppressed":bool,
                     "faces":[[nx,ny,nz,px,py,pz,x1,y1,z1,…]],
                     "rounds":[["d/flanc", ox,oy,oz, dx,dy,dz, r, h, arbre]],
                     "face_names":["haut", "p3-p7", "" (facette), null (nom ambigu)],
                     "corner_names":[["p0", "p3", …]]} ],
      "sketches": [ {"name","loc","solved":bool,"points":[[x,y,fixe]],"lines":[[p,p]],
                     "circles":[[p,r]],"arcs":[[c,a,b(,ellipse)]],"ellipses":[[c,a,r]],
                     "constraints":[[sorte,[rangs],valeur|null]],
                     "loops":[[p | {"a":arc} | {"r":arc} | {"s":[p…]}]],"disks":[cercles]} ] }
    { "ok": false, "error": {"message","loc"}, "params": [...], "features": [...] }
    v}
    ["sketches"] manque s'il n'y a pas d'esquisse. Une esquisse y figure telle qu'elle s'est
    évaluée ({!Drawn}), positions résolues : l'éditeur la dessine et la rouvre sans relire le texte.
    ["loops"] et ["disks"] : contours et cercles de sa région, sans leur signe.
    ["loc"] vaut [{"file","line","start_col","end_col"}] ou [null] pour
    [Loc.none]. ["shape"] est l'identifiant hash-consé du terme : deux
    features de même forme ont le même. ["op"] est l'opération au sommet de la
    forme, placements ([Shape.place], [translate], [rotate]) traversés :
    ["empty"], ["cube"], ["cylinder"], ["sphere"], ["extrude"], ["revolve"],
    ["union"], ["difference"], ["intersection"] ou ["mirror"] ; l'éditeur en
    tire l'icône de la frise. ["faces"] : les faces planes de la forme ({!Face.planes}, dans
    leur ordre : normale sortante, un point du plan, puis ses sommets {!Face.corners}, trois
    nombres chacun) ; l'éditeur y retrouve la face
    cliquée pour écrire [Face.on feature "nom"] au lieu d'un repère fixe. ["rounds"] : les faces
    cylindriques ({!Round.all}, sans découpe : nom, départ de l'axe, direction, rayon, longueur,
    [true] pour un arbre), pour fileter celle qu'on clique par son nom. Les flottants s'écrivent avec [%.17g]
    (aller-retour exact), sans [nan] ni [inf] (écrits [null]). *)

val of_journal : Doc.journal -> string
(** Objet ["ok": true]. *)

val of_result : ('a * Doc.journal, Doc.error) result -> string

val escape : string -> string
(** Chaîne JSON entre guillemets, échappée (UTF-8 laissé tel quel). *)
