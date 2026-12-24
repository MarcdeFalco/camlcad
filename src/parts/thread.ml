open Cad

let table =
  [ (2., 0.4); (2.5, 0.45); (3., 0.5); (4., 0.7); (5., 0.8); (6., 1.); (8., 1.25); (10., 1.5);
    (12., 1.75); (14., 2.); (16., 2.); (20., 2.5); (24., 3.) ]

let pitch d =
  match Table.at table d with
  | Some p -> p
  | None -> invalid_arg (Printf.sprintf "Thread.pitch : pas de pas ISO pour M%g (de M2 à M24)" d)

let section ?(segments = 36) ~d ~pitch () =
  let r_out = d /. 2. and depth = 0.6134 *. pitch in
  let r_in = r_out -. depth in
  (* Rayon triangulaire en fonction de l'angle : un sommet (r_out) et un creux (r_in) par tour. *)
  Profile.polygon
    (List.init segments (fun k ->
         let u = float_of_int k /. float_of_int segments in
         let tri = 1. -. Float.abs ((2. *. u) -. 1.) in
         let r = r_in +. ((r_out -. r_in) *. tri) and t = 2. *. Float.pi *. u in
         Geom.V2.v (r *. cos t) (r *. sin t)))

let check ~d ~pitch ~h =
  if d <= 0. || pitch <= 0. || h <= 0. then invalid_arg "Thread : dimension négative ou nulle";
  if 0.6134 *. pitch >= d /. 2. then invalid_arg "Thread : pas trop grand pour ce diamètre (filet plus profond que le rayon)"

(* Barre filetée en hélices : crête et fond du filet, [n] points par tour ; une bande de facettes
   entre chaque hélice et la suivante. Dépasse de [0, h] des deux côtés, puis est coupée d'équerre.
   Même phase que l'extrusion de [section] tournée d'un tour par pas : crête à 180° en z = 0. *)
let helix ~segments:n ~d ~pitch ~h =
  let r_out = d /. 2. in
  let r_in = r_out -. (0.6134 *. pitch) in
  let turns = int_of_float (Float.ceil (h /. pitch)) + 4 in
  let last = n * turns in
  (* Points 0..last sur la crête, puis autant au fond, un demi-pas plus haut. *)
  let vertices = Array.make (3 * ((2 * (last + 1)) + 2)) 0. in
  let set k x y z = vertices.(3 * k) <- x; vertices.((3 * k) + 1) <- y; vertices.((3 * k) + 2) <- z in
  let height i = pitch *. ((float i /. float n) -. 2.5) in
  for i = 0 to last do
    let t = 2. *. Float.pi *. float (i mod n) /. float n in
    set i (r_out *. cos t) (r_out *. sin t) (height i);
    set (last + 1 + i) (r_in *. cos t) (r_in *. sin t) (height i +. (pitch /. 2.))
  done;
  let crest i = i and root i = last + 1 + i and low = 2 * (last + 1) in
  let high = low + 1 in
  set low 0. 0. (height 0);
  set high 0. 0. (height last +. (pitch /. 2.));
  let tris = ref [] in
  let tri a b c = tris := c :: b :: a :: !tris in
  let band a b = (* a en dessous, b au-dessus, de i à i + 1 *)
    let a0, a1 = a and b0, b1 = b in
    tri a0 a1 b1; tri a0 b1 b0
  in
  for i = 0 to last - 1 do
    band (crest i, crest (i + 1)) (root i, root (i + 1));
    if i + n < last then band (root i, root (i + 1)) (crest (i + n), crest (i + n + 1))
  done;
  (* Bouts : éventails depuis l'axe, sur le premier et le dernier tour. *)
  for i = 0 to n - 1 do
    tri low (crest (i + 1)) (crest i);
    tri high (root (last - n + i)) (root (last - n + i + 1))
  done;
  tri low (root 0) (crest n); tri low (crest 0) (root 0);
  tri high (crest last) (root (last - n)); tri high (root last) (crest last);
  let bar = Shape.of_mesh { Mesh.vertices; triangles = Array.of_list (List.rev !tris) } in
  Shape.(bar * cylinder ~r:d ~h ())

let rod ?(segments = 36) ~d ~pitch ~h () =
  check ~d ~pitch ~h;
  if segments < 3 then invalid_arg "Thread : au moins 3 segments";
  helix ~segments ~d ~pitch ~h

let tap ?(clearance = 0.15) ?(segments = 36) ~d ~pitch ~h () =
  check ~d ~pitch ~h;
  if segments < 3 then invalid_arg "Thread : au moins 3 segments";
  (* Dépasse de 0,01 mm à chaque bout ; le filet descend d'autant, bien moins que le jeu. *)
  Shape.(helix ~segments ~d:(d +. (2. *. clearance)) ~pitch ~h:(h +. 0.02) |> translate (Geom.V3.v 0. 0. (-0.01)))

let large = [ (30., 3.5); (36., 4.); (42., 4.5); (48., 5.); (56., 5.5); (64., 6.) ]

(* Taille dont [size d p] (diamètre nominal, ou avant-trou) est la plus proche de [x], et son pas. *)
let nearest size x =
  let far (d, p) = Float.abs (size d p -. x) in
  List.fold_left (fun b c -> if far c < far b then c else b) (List.hd table) (table @ large)

let nominal d _ = d
let coarse d = snd (nearest nominal d)
let bore = 1.0825 (* diamètre nominal - avant-trou, en pas : 2 × 0,54127 *)

(* Outil construit sur la face ronde nommée : [tool face ~d ~h], posé au début ou à la fin de la face. *)
let on_face fn ?span ?pitch ?h ~far s name tool =
  let c = Round.on ?span s name in
  let positive = function
    | Some x when not (x > 0.) -> invalid_arg (Printf.sprintf "Thread.%s : pas ou longueur négatif ou nul" fn)
    | _ -> ()
  in
  positive pitch; positive h;
  if c.r <= 0. || c.h <= 1e-6 then Shape.empty
  else
    let h = match h with Some h -> Float.min h c.h | None -> c.h in
    Shape.(translate (Geom.V3.v 0. 0. (if far then c.h -. h else 0.)) (tool c ~d:(2. *. c.r) ~h) |> place c.frame)

let cut ?span ?clearance ?pitch ?h ?(far = false) s name =
  on_face "cut" ?span ?pitch ?h ~far s name (fun c ~d ~h ->
      let pitch =
        match pitch with Some p -> p | None -> if c.outer then coarse d else snd (nearest (fun d p -> d -. (bore *. p)) d)
      in
      if c.outer then
        (* À peine plus large que la face : ce qui l'entoure (une paroi voisine) n'est pas entamé. *)
        Shape.(cylinder ~r:(c.r +. 0.05) ~h () - (rod ~d ~pitch ~h:(h +. 0.02) () |> translate (Geom.V3.v 0. 0. (-0.01))))
      else tap ?clearance ~d:(d +. (bore *. pitch)) ~pitch ~h ())

let sleeve ?span ?clearance ?pitch ?h ?(far = false) s name =
  on_face "sleeve" ?span ?pitch ?h ~far s name (fun c ~d ~h ->
      if c.outer then invalid_arg (Printf.sprintf "Thread.sleeve : la face « %s » est celle d'un arbre, pas d'un trou" name);
      let pitch =
        match pitch, nearest nominal d with
        | Some p, _ -> p
        | None, (m, p) when Float.abs (m -. d) <= 0.25 -> p
        | None, (m, _) ->
            invalid_arg
              (Printf.sprintf "Thread.sleeve : aucun filetage normalisé pour un trou Ø%g (le plus proche : M%g) ; changer le diamètre ou donner le pas (~pitch)" d m)
      in
      (* À peine plus large que le trou : soudé à sa paroi. *)
      Shape.(cylinder ~r:(c.r +. 0.01) ~h () - tap ?clearance ~d ~pitch ~h ()))
