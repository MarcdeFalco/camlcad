(* Lecture des polices TrueType, contre les valeurs de fontTools (Python) sur les mêmes fichiers. *)
module F = Cad_parts.Font
module P = Cad.Profile

let read name = F.of_file ("../web/site/fonts/FiraCode-" ^ name ^ ".ttf")

(* Aire d'un profil dont les contours ne se croisent pas, et sa boîte. *)
let polygon_area l =
  let a = Array.of_list l in
  let n = Array.length a in
  Float.abs (Array.fold_left ( +. ) 0. (Array.mapi (fun i p -> Geom.V2.cross p a.((i + 1) mod n)) a)) /. 2.

let rec area p =
  match P.view p with
  | P.Polygon l -> if l = [] then 0. else polygon_area l
  | Union (a, b) -> area a +. area b
  | Difference (a, b) -> area a -. area b
  | Translate (_, a) -> area a
  | _ -> nan

let rec points p =
  match P.view p with
  | P.Polygon l -> l
  | Union (a, b) | Difference (a, b) -> points a @ points b
  | Translate (v, a) -> List.map (Geom.V2.add v) (points a)
  | _ -> []

let box ?(below = infinity) p =
  let l = List.filter (fun (q : Geom.V2.t) -> q.y <= below) (points p) in
  let f pick op = List.fold_left (fun m q -> op m (pick q)) (pick (List.hd l)) l in
  let x (q : Geom.V2.t) = q.x and y (q : Geom.V2.t) = q.y in
  Printf.sprintf "x %.2f à %.2f, y %.2f à %.2f" (f x Float.min) (f x Float.max) (f y Float.min) (f y Float.max)

let%expect_test "aires et chasses, comme fontTools" =
  List.iter
    (fun name ->
      let f = read name in
      List.iter (fun c -> Printf.printf "%s %s %.3f %.3f\n" name c (area (F.profile ~size:10. f c)) (F.width ~size:10. f c)) [ "H"; "B"; "8"; "o"; "@"; "é"; "œ"; "€" ])
    [ "Regular"; "Bold" ];
  [%expect {|
    Regular H 29.021 8.715
    Regular B 33.598 8.715
    Regular 8 31.069 8.715
    Regular o 23.049 8.715
    Regular @ 38.875 8.715
    Regular é 26.758 8.715
    Regular œ 35.400 8.715
    Regular € 26.897 8.715
    Bold H 52.053 8.658
    Bold B 55.318 8.658
    Bold 8 49.901 8.658
    Bold o 38.392 8.658
    Bold @ 56.340 8.658
    Bold é 43.750 8.658
    Bold œ 47.873 8.658
    Bold € 40.981 8.658 |}]

let%expect_test "hauteur des capitales, lignes, alignement, centrage" =
  let f = read "Bold" in
  let show s = Printf.printf "%s\n" s in
  show (box (F.profile ~size:15. f "H"));
  show (box (F.profile ~center:true ~size:15. f "H"));
  List.iter (fun align -> show (box ~below:15.01 (F.profile ~align ~size:15. f "HHH\nH"))) [ F.Left; F.Center; F.Right ];
  Printf.printf "%.2f %.2f %.2f\n" (F.height ~size:15. f "H") (F.height ~size:15. f "H\nH") (F.height ~line:2. ~size:15. f "H\r\nH");
  (* Le bas de la première ligne : l'interligne au-dessus de la seconde. *)
  show (box (F.profile ~size:15. f "H\n "));
  Printf.printf "vide : %d, blanc : %d\n" (List.length (points (F.profile ~size:5. f ""))) (List.length (points (F.profile ~size:5. f " \n ")));
  Printf.printf "absent = signe de remplacement : %b\n" (P.equal (F.profile ~size:5. f "\xe4\xb8\xad") (F.profile ~size:5. f "\xe4\xba\xba"));
  [%expect {|
    x 1.13 à 11.86, y 0.00 à 15.00
    x -5.37 à 5.37, y -7.50 à 7.50
    x 1.13 à 11.86, y 0.00 à 15.00
    x 14.11 à 24.85, y 0.00 à 15.00
    x 27.10 à 37.84, y 0.00 à 15.00
    15.00 40.97 66.95
    x 1.13 à 11.86, y 25.97 à 40.97
    vide : 0, blanc : 0
    absent = signe de remplacement : true |}]

let%expect_test "fichiers refusés, avec la raison" =
  let ic = open_in_bin "../web/site/fonts/FiraCode-Bold.ttf" in
  let all = really_input_string ic (in_channel_length ic) in
  close_in ic;
  let attempt s = match F.of_string s with
    | f -> (match F.profile ~size:5. f "Aé" with _ -> print_endline "lue" | exception Invalid_argument m -> print_endline m)
    | exception Invalid_argument m -> print_endline m
  in
  List.iter attempt [ ""; "bonjour, monde"; "OTTO" ^ all; "ttcf" ^ all; "wOF2" ^ all; String.sub all 0 200; String.sub all 0 100000 ];
  (match F.profile ~size:0. (F.of_string all) "A" with _ -> () | exception Invalid_argument m -> print_endline m);
  [%expect {|
    Font : fichier abîmé ou tronqué
    Font : ce n'est pas un fichier .ttf
    Font : police à contours PostScript (.otf) ; il faut une police TrueType (.ttf)
    Font : collection de polices (.ttc) ; il faut un fichier .ttf
    Font : police compressée pour le web ; il faut un fichier .ttf
    Font : fichier abîmé ou tronqué
    Font : fichier abîmé ou tronqué
    Font : hauteur nulle ou négative |}]
