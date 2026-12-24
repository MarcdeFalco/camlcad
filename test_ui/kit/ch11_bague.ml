(* Black Book, ch. 11, Practical 1 : bague à ergot (fichier du kit refait d'après la
   fig. 153 ; la saillie de l'ergot, 4 mm, est inventée : le livre ne la cote pas). *)
open Cad

let model : Shape.t Doc.t =
  let%param diametre = 64. [@range 40., 120.] [@unit "mm"] in
  let%param epaisseur = 10. [@range 4., 30.] [@unit "mm"] in
  let%param entraxe = 35. [@range 20., 60.] [@unit "mm"] in
  let%feat disque = Shape.cylinder ~r:(diametre /. 2.) ~h:epaisseur () in
  let%feat ergot = Shape.(cube (Geom.V3.v 14. 6. epaisseur) |> translate (Geom.V3.v (-7.) ((diametre /. 2.) -. 2.) 0.)) in
  let trou d x y = Shape.(cylinder ~r:(d /. 2.) ~h:(epaisseur +. 2.) () |> translate (Geom.V3.v x y (-1.))) in
  let r = entraxe /. 2. in
  let%feat bague = Shape.(disque + ergot - trou 10. r 0. - trou 10. (-.r) 0. - trou 6. 0. r - trou 6. 0. (-.r)) in
  Doc.return bague
