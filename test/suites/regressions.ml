(* Défauts trouvés par les propriétés aléatoires de test_native/props, réduits à leur plus
   simple expression et gardés pour les deux noyaux. *)
module Make (K : Cad.Kernel.S) = struct
  module E = Cad.Eval.Make (K)
  open Cad
  open Geom

  let solid s = E.solid (E.create ()) s
  let vol s = K.volume (solid s)
  let check name ok = Printf.printf "%s : %s\n" name (if ok then "ok" else "ÉCHEC")
  let near rel a b = Float.abs (a -. b) <= rel *. Float.max 1. (Float.abs b)
  let v = V3.v

  let () =
    (* Une feature vide ou dégénérée (cote à 0) emportait toute la pièce au premier booléen. *)
    let base = Shape.cube (v 10. 10. 10.) and sq = Profile.rect ~w:5. ~h:5. () in
    List.iter
      (fun (name, d) ->
        check ("pièce + ou - " ^ name)
          (K.is_empty (solid d) && near 1e-6 (vol Shape.(base + d)) 1000. && near 1e-6 (vol Shape.(base - d)) 1000.))
      Shape.[ ("cube plat", cube (v 0. 5. 5.)); ("cylindre de rayon 0", cylinder ~r:0. ~h:5. ()); ("cylindre de hauteur 0", cylinder ~r:5. ~h:0. ());
              ("sphère de rayon 0", sphere ~r:0.); ("extrusion de hauteur 0", extrude ~h:0. sq); ("disque de rayon 0", extrude ~h:2. (Profile.circle ~r:0.));
              ("disque de rayon négatif", extrude ~h:2. (Profile.circle ~r:(-3.))); ("polygone sans point", extrude ~h:2. (Profile.polygon [])); ("profil vide", extrude ~h:2. (Profile.difference sq sq));
              ("révolution de 0°", revolve ~deg:0. sq); ("révolution d'un profil vide", revolve (Profile.difference sq sq)); ("échelle 0", scale (v 1. 0. 1.) base);
              ("dépouille d'un profil plat", extrude ~taper:5. ~h:3. (Profile.rect ~w:0. ~h:5. ())); ("décalage qui vide le profil", extrude ~h:3. (Profile.offset (-10.) sq)) ];
    (* Contour indirect : la règle de remplissage positive le jetait. *)
    let tri = [ V2.v 0. 0.; V2.v 10. 0.; V2.v 0. 10. ] in
    check "polygone donné dans le sens horaire" (near 1e-6 (vol (Shape.extrude ~h:2. (Profile.polygon (List.rev tri)))) 100.);
    (* Balayage : coude hors des axes du profil (section écrasée), puis chemin gauche. *)
    let rect = Profile.rect ~w:4. ~h:2. () in
    check "balayage : coude en biais du profil" (near 1e-4 (vol (Shape.sweep rect [ v 0. 0. 0.; v 0. 0. 30.; v 20. 20. 30. ])) (8. *. (30. +. (20. *. sqrt 2.))));
    check "balayage : chemin gauche" (near 1e-4 (vol (Shape.sweep rect [ v 0. 0. 0.; v 0. 0. 30.; v 20. 20. 30.; v 20. 50. 50. ])) (8. *. (30. +. (20. *. sqrt 2.) +. sqrt 1300.)));
    (* Lissage d'un losange vers un triangle de même aire : taille de guêpe au milieu (176 mm²). *)
    let waist =
      Shape.loft [ (Plane.xy, Profile.polygon [ V2.v 20. 0.; V2.v 0. 13.6; V2.v (-20.) 0.; V2.v 0. (-13.6) ]);
                   (Plane.offset 20. Plane.xy, Profile.polygon [ V2.v 9.858 25.01; V2.v (-10.47) 24.32; V2.v (-4.162) (-28.99) ]) ]
    in
    let slab = Shape.translate (v (-50.) (-50.) 9.95) (Shape.cube (v 100. 100. 0.1)) in
    check "lissage losange vers triangle : pas d'étranglement" (vol Shape.(waist * slab) /. 0.1 > 544.);
    (* Longs côtés vrillés : 3 % de volume en plus ou en moins selon le sens. *)
    let twisted t = vol (Shape.extrude ~twist:t ~h:50. (Profile.rect ~center:true ~w:40. ~h:40. ())) in
    check "carré vrillé d'un tour, dans les deux sens" (near 7e-3 (twisted 360.) 80000. && near 7e-3 (twisted (-360.)) 80000.);
    let ring = Profile.translate (V2.v 5. 0.) (Profile.rect ~w:4. ~h:3. ()) in
    check "révolution de -90° : du côté y < 0"
      (let b = K.bbox (solid (Shape.revolve ~deg:(-90.) ring)) in near 1e-6 b.max.y 0. && near 1e-6 b.min.y (-9.));
    check "révolution de 10° : autant de facettes que demandé" (Mesh.n_triangles (K.to_mesh (solid (Shape.revolve ~deg:10. ring))) < 60);
    let box = Shape.cube (v 20. 20. 40.) in
    check "coque plus épaisse que la pièce : pleine"
      (List.for_all (fun t -> near 1e-6 (vol (Shape.shell ~t ~openings:[] box)) 16000. && K.genus (solid (Shape.shell ~t ~openings:[] box)) = 0) [ 10.; 11.; 21.; 50. ]);
    check "balayage qui revient sur ses pas : vide" (K.is_empty (solid (Shape.sweep rect [ v 0. 0. 0.; v 0. 0. 10.; v 0. 0. 0. ])));
    check "dépouille plus forte que la pièce : vide" (K.is_empty (solid (Shape.extrude ~taper:45. ~h:30. (Profile.rect ~w:20. ~h:20. ()))))
end
