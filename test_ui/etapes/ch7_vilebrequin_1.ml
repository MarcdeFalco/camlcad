open Cad
open Cad_mech

let model : Cad_mech.Assembly.t Doc.t =
  let%feat boite1 = Shape.(cube (Geom.V3.v 136. 34. 33.) |> translate (Geom.V3.v (-4.) (-17.) 30.)) in
  let%feat cylindre2 = Shape.(cylinder ~r:13.3 ~h:37. () |> translate (Geom.V3.v 16. 0. 28.)) in
  let%feat resultat2 = Shape.(boite1 - cylindre2) in
  let%feat reseau3 =
    Shape.(union (List.concat (List.init 4 (fun i -> List.init 1 (fun j ->
      cylindre2 |> translate (Geom.V3.v (float i *. 32.) (float j *. 10.) (0.)))))))
  in
  let%feat resultat3 = Shape.(resultat2 - reseau3) in
  let%feat boite4 = Shape.(cube (Geom.V3.v 8. 34. 31.) |> translate (Geom.V3.v (-4.) (-17.) 0.)) in
  let%feat resultat4 = Shape.(resultat3 + boite4) in
  let%feat reseau5 =
    Shape.(union (List.concat (List.init 5 (fun i -> List.init 1 (fun j ->
      boite4 |> translate (Geom.V3.v (float i *. 32.) (float j *. 10.) (0.)))))))
  in
  let%feat resultat5 = Shape.(resultat4 + reseau5) in
  let%feat cylindre6 = Shape.(cylinder ~r:9.5 ~h:150. () |> rotate ~axis:Geom.V3.ey ~deg:90. |> translate (Geom.V3.v (-11.) 0. 0.)) in
  let%feat resultat6 = Shape.(resultat5 - cylindre6) in
  let bati = Part.make ~color:(140, 154, 168) "bâti" resultat6 in
  let%feat boite7 = Shape.(cube (Geom.V3.v 136. 34. 6.) |> translate (Geom.V3.v (-4.) (-17.) (-33.))) in
  let%feat boite8 = Shape.(cube (Geom.V3.v 8. 34. 28.) |> translate (Geom.V3.v (-4.) (-17.) (-28.))) in
  let%feat resultat8 = Shape.(boite7 + boite8) in
  let%feat reseau9 =
    Shape.(union (List.concat (List.init 5 (fun i -> List.init 1 (fun j ->
      boite8 |> translate (Geom.V3.v (float i *. 32.) (float j *. 10.) (0.)))))))
  in
  let%feat resultat9 = Shape.(resultat8 + reseau9) in
  let%feat cylindre10 = Shape.(cylinder ~r:9.5 ~h:150. () |> rotate ~axis:Geom.V3.ey ~deg:90. |> translate (Geom.V3.v (-11.) 0. 0.)) in
  let%feat resultat10 = Shape.(resultat9 - cylindre10) in
  let semelle = Part.make ~color:(220, 120, 40) "semelle" resultat10 in
  Doc.return
    (Assembly.assemble
       [ bati; semelle ]
       [])