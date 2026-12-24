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
end
