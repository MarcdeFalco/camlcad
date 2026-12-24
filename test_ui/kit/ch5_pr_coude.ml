(* Black Book ch. 5, Practice (coude) : pièce telle que la construit le scénario tuto_coude.spec.js au clic. *)
open Cad

(* Commencez par « Esquisse » ou « Boîte » dans la barre d'outils. *)
let model : Shape.t Doc.t =
  let%feat tuyau1 =
    Shape.((sweep (Profile.circle ~r:20.) [ Geom.V3.v 0. 0. 0.; Geom.V3.v 0. 30. 0.; Geom.V3.v 0.08 31.74 0.; Geom.V3.v 0.3 33.47 0.; Geom.V3.v 0.68 35.18 0.; Geom.V3.v 1.21 36.84 0.; Geom.V3.v 1.87 38.45 0.; Geom.V3.v 2.68 40. 0.; Geom.V3.v 3.62 41.47 0.; Geom.V3.v 4.68 42.86 0.; Geom.V3.v 5.86 44.14 0.; Geom.V3.v 7.14 45.32 0.; Geom.V3.v 8.53 46.38 0.; Geom.V3.v 10. 47.32 0.; Geom.V3.v 11.55 48.13 0.; Geom.V3.v 13.16 48.79 0.; Geom.V3.v 14.82 49.32 0.; Geom.V3.v 16.53 49.7 0.; Geom.V3.v 18.26 49.92 0.; Geom.V3.v 20. 50. 0.; Geom.V3.v 50. 50. 0. ] - sweep (Profile.circle ~r:18.) [ Geom.V3.v 0. (-0.01) 0.; Geom.V3.v 0. 30. 0.; Geom.V3.v 0.08 31.74 0.; Geom.V3.v 0.3 33.47 0.; Geom.V3.v 0.68 35.18 0.; Geom.V3.v 1.21 36.84 0.; Geom.V3.v 1.87 38.45 0.; Geom.V3.v 2.68 40. 0.; Geom.V3.v 3.62 41.47 0.; Geom.V3.v 4.68 42.86 0.; Geom.V3.v 5.86 44.14 0.; Geom.V3.v 7.14 45.32 0.; Geom.V3.v 8.53 46.38 0.; Geom.V3.v 10. 47.32 0.; Geom.V3.v 11.55 48.13 0.; Geom.V3.v 13.16 48.79 0.; Geom.V3.v 14.82 49.32 0.; Geom.V3.v 16.53 49.7 0.; Geom.V3.v 18.26 49.92 0.; Geom.V3.v 20. 50. 0.; Geom.V3.v 50.01 50. 0. ]) |> place (Geom.Plane.xz))
  in
  Doc.return tuyau1