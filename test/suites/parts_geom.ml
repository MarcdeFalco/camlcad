(* Géométrie des pièces de Cad_parts, exécutée contre un noyau. *)
module Make (K : Cad.Kernel.S) = struct
  module E = Cad.Eval.Make (K)

  let c = E.create ()
  let solid s = E.solid c s
  let vol s = K.volume (solid s)
  let near eps a b = Float.abs (a -. b) <= eps
  let check name ok = Printf.printf "%-60s %s\n" name (if ok then "ok" else "ÉCHEC")
  let bbox s = K.bbox (solid s)
  let disc d h = Float.pi *. d *. d /. 4. *. h

  (* Bossage de vissage. *)
  let () =
    let open Cad_parts in
    let simple = Boss.post ~d:3. ~h:10. () in
    check "bossage M3 : percé de part en part (genre 1)" (K.genus (solid simple) = 1);
    check "bossage M3 : volume (8,5² − 2,5²) à 1 %" (near 5. (vol simple) (disc 8.5 10. -. disc 2.5 10.));
    let borgne = Boss.post ~fit:Insert ~depth:6. ~d:3. ~h:10. () in
    check "bossage à insert : borgne (genre 0)" (K.genus (solid borgne) = 0);
    check "bossage à insert : volume" (near 8. (vol borgne) (disc 10. 10. -. disc 4. 6.));
    let nerv = Boss.post ~ribs:4 ~d:3. ~h:10. () in
    let bb = bbox nerv in
    check "bossage nervuré : une seule pièce, posée sur z = 0"
      (K.genus (solid nerv) = 1 && near 1e-6 bb.min.z 0. && near 1e-6 bb.max.z 10.);
    check "bossage nervuré : nervures de 4,25 de débord"
      (near 0.01 bb.max.x 8.5 && near 0.01 bb.min.y (-8.5) && vol nerv > vol simple +. 50.)

  (* Clip : crochet et logement dans leur position d'assemblage (faces en contact en z = 0). *)
  let () =
    let open Cad_parts in
    let open Cad in
    let v = Geom.V3.v in
    List.iter
      (fun catch ->
        let name s = Printf.sprintf "clip à %g° : %s" catch s in
        let w = 6. and l = 15. and t = 1.5 and d = 1. in
        let crochet = Snap.hook ~catch ~w ~l ~t ~d () in
        let bloc = Shape.translate (v (-10.) (-10.) (-20.)) (Shape.cube (v 20. 20. 20.)) in
        let femelle = Shape.(rotate ~axis:Geom.V3.ey ~deg:180. (bloc - Snap.socket ~catch ~w ~l ~t ~d ())) in
        let choc dy dz = vol Shape.(translate (v 0. dy dz) crochet * femelle) in
        let bb = bbox crochet in
        check (name "crochet d'un seul tenant, haut de 15, dent de 1")
          (K.genus (solid crochet) = 0 && near 1e-6 bb.max.z 15. && near 1e-6 bb.min.z 0. && near 1e-6 bb.max.y 1.75);
        check (name "logement borgne") (K.genus (solid femelle) = 0);
        check (name "en place, sans toucher") (near 1e-6 (choc 0. 0.) 0.);
        check (name "retenu si on tire de 0,5") (choc 0. (-0.5) > 0.1);
        check (name "passe quand la lame s'efface de 1")
          (List.for_all (fun k -> near 1e-6 (choc (-1.) (-.float_of_int k)) 0.) [ 1; 2; 4; 8; 12 ]))
      [ 45.; 90. ]

  (* Motif : la plaque allégée a autant de trous que de centres. *)
  let () =
    let open Cad_parts in
    let open Cad in
    let region = Profile.(difference (rect ~w:60. ~h:40. ()) (translate (Geom.V2.v 30. 20.) (circle ~r:6.))) in
    List.iter
      (fun (nom, shape, aire) ->
        let n = List.length (Grid.centres ~shape ~size:5. ~wall:1.5 region) in
        let s = Shape.extrude ~h:2. (Profile.difference region (Grid.holes ~shape ~size:5. ~wall:1.5 region)) in
        check (Printf.sprintf "motif %s : %d ouvertures, genre et volume" nom n)
          (n > 20 && K.genus (solid s) = n + 1
          && near (0.01 *. aire *. 2. *. float_of_int n) (vol (Shape.extrude ~h:2. region) -. vol s) (aire *. 2. *. float_of_int n)))
      [ ("hexagones", Grid.Hex, 25. *. sqrt 3. /. 2.); ("ronds", Round, Float.pi *. 6.25); ("carrés", Square, 25.) ]
end
