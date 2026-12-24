(* Noms de faces éprouvés par l'historique : un modèle au hasard (outils posés sur des faces nommées,
   combinés par union, différence, intersection), puis une suite d'éditions au hasard (cotes, étape supprimée par
   [Source_edit], désactivée, insérée, déplacée). Après chacune, tout ce qui était posé sur une face
   doit être sur la même face du même outil, ou l'erreur doit nommer la face.

   Le texte est vraiment réécrit ; un petit évaluateur lit la forme produite ici :
     let%feat f3 = Shape.(f1 + (outil3 |> place (Face.on f1 "g/haut"))) in *)
open Cad
open Geom
module G = QCheck2.Gen

let fail fmt = Printf.ksprintf QCheck2.Test.fail_report fmt

(* ---------- Outils ---------- *)

(* L'outil i, cotes tirées de la graine [dims] ; [faces] : le plan de chaque face, sans passer par [Face.on]. *)
let tool dims i =
  let r = Random.State.make [| dims; i |] in
  let mm a b = a +. Random.State.float r (b -. a) in
  let kind = Random.State.int (Random.State.make [| i |]) 3 in
  let s =
    match kind with
    | 0 -> Shape.cube (V3.v (mm 5. 30.) (mm 5. 30.) (mm 5. 30.))
    | 1 -> Shape.extrude ~h:(mm 3. 20.) (Profile.polygon [ V2.v 0. 0.; V2.v (mm 10. 20.) 0.; V2.v (mm 11. 25.) (mm 5. 9.); V2.v 0. (mm 10. 15.) ])
    | _ -> Shape.cylinder ~r:(mm 2. 9.) ~h:(mm 3. 20.) ()
  in
  Shape.translate (V3.v (mm (-9.) 9.) (mm (-9.) 9.) (mm (-2.) 9.)) s

(* ---------- Évaluation du texte ---------- *)

type tag = { id : int; face : string; flipped : bool }

(* Étape évaluée : solide, et ce que désigne chacun de ses noms. *)
type value = { shape : Shape.t; tags : (string * tag) list }

let words line =
  let b = Buffer.create 16 and out = ref [] in
  let flush () = if Buffer.length b > 0 then (out := Buffer.contents b :: !out; Buffer.clear b) in
  let quoted = ref false in
  String.iter
    (fun c ->
      if c = '"' then (Buffer.add_char b c; quoted := not !quoted)
      else if !quoted then Buffer.add_char b c
      else match c with ' ' -> flush () | '(' | ')' -> flush (); out := String.make 1 c :: !out | c -> Buffer.add_char b c)
    line;
  flush ();
  List.rev !out

type posed = { tool : int; on : string; name : string; frame : Frame.t }

(* Rend les outils posés (repère obtenu) et les étapes, ou l'erreur. *)
let eval dims src =
  let env = Hashtbl.create 16 and posed = ref [] and placed = Hashtbl.create 16 in
  let under p t = List.map (fun (n, x) -> (p ^ n, x)) t in
  let combine op a b =
    let flip = List.map (fun (n, t) -> (n, { t with flipped = not t.flipped })) in
    let shape, tb = match op with
      | "+" -> (Shape.(a.shape + b.shape), b.tags) | "-" -> (Shape.(a.shape - b.shape), flip b.tags)
      | _ -> (Shape.(a.shape * b.shape), b.tags) in
    { shape; tags = under "g/" a.tags @ under "d/" tb }
  in
  let rec expr l =
    let a, l = atom l in
    chain a l
  and chain a = function
    | (("+" | "-" | "*") as op) :: l -> let b, l = atom l in chain (combine op a b) l
    | l -> (a, l)
  and atom = function
    | "(" :: l -> (match expr l with v, ")" :: l -> (v, l) | _ -> fail "parenthèse")
    | w :: l when String.starts_with ~prefix:"outil" w -> (
        let id = int_of_string (String.sub w 5 (String.length w - 5)) in
        let s = tool dims id in
        let s, l = match l with
          | "|>" :: "place" :: "(" :: "Face.on" :: on :: name :: ")" :: l ->
              let name = String.sub name 1 (String.length name - 2) in
              let frame = Face.on (Hashtbl.find env on).shape name in
              posed := { tool = id; on; name; frame } :: !posed;
              (Shape.place frame s, l)
          | l -> (s, l)
        in
        Hashtbl.replace placed id s;
        let tags = List.filter_map (function Some "" | None -> None | Some n -> Some (n, { id; face = n; flipped = false })) (Face.names s) in
        ({ shape = s; tags }, l))
    | w :: l -> (Hashtbl.find env w, l)
    | [] -> fail "expression vide"
  in
  try
    List.iter
      (fun line ->
        match words line with
        | "let%feat" :: f :: "=" :: "Shape." :: rest ->
            let v, rest = expr rest in
            let shape = if List.mem "[@@suppress]" rest then snd (Result.get_ok (Result.map (fun (s, _) -> ((), s)) (Doc.run (Doc.feature ~suppressed:true ~name:f v.shape)))) else v.shape in
            Hashtbl.replace env f { v with shape }
        | _ -> ())
      (String.split_on_char '\n' src);
    Ok (List.rev !posed, env, placed)
  with Invalid_argument m -> Error m

(* ---------- Éditions ---------- *)

let lines src = List.filter (( <> ) "") (String.split_on_char '\n' src)
let text l = String.concat "\n" l ^ "\n"
let feature line = List.nth (words line) 1
let loc src k =
  let l = List.nth (lines src) k in
  Loc.of_pos ("model.ml", k + 1, 0, String.length l - 3)

type state = { src : string; dims : int; wanted : (int * tag) list; next : int }

(* Une étape de plus, avant la ligne [at] : outil posé ou non sur une face nommée d'une étape qui précède,
   seul, ou combiné à une étape. *)
let insert st r =
  let l = lines st.src in
  let n = List.length l in
  let at = 1 + Random.State.int r n in
  let before = List.filteri (fun i _ -> i < at) l and after = List.filteri (fun i _ -> i >= at) l in
  match eval st.dims (text before) with
  | Error _ -> None
  | Ok (_, env, _) ->
      let pick l = List.nth l (Random.State.int r (List.length l)) in
      let fs = List.map feature before in
      let i = st.next in
      let on = pick fs in
      let v = Hashtbl.find env on in
      let names = List.filter_map (function Some n when n <> "" -> Some n | _ -> None) (Face.names v.shape) in
      let tool, wanted =
        if names = [] || Random.State.int r 5 = 0 then (Printf.sprintf "outil%d" i, st.wanted)
        else
          let name = pick names in
          (Printf.sprintf "outil%d |> place (Face.on %s \"%s\")" i on name, (i, List.assoc name v.tags) :: st.wanted)
      in
      let op () = pick [ "+"; "-"; "*"; "+"; "-" ] in
      let body = match Random.State.int r 5 with
        | 0 -> Printf.sprintf "%s" tool
        | 1 -> Printf.sprintf "%s %s (%s)" (pick fs) (op ()) tool
        | 2 -> Printf.sprintf "(%s) %s %s" tool (op ()) (pick fs)
        | 3 -> Printf.sprintf "%s %s %s %s (%s)" (pick fs) (op ()) (pick fs) (op ()) tool
        | _ -> Printf.sprintf "%s %s (%s %s (%s))" (pick fs) (op ()) (pick fs) (op ()) tool
      in
      Some { st with src = text (before @ [ Printf.sprintf "let%%feat f%d = Shape.(%s) in" i body ] @ after); wanted; next = i + 1 }

let edit st r =
  let n = List.length (lines st.src) in
  let k = Random.State.int r n in
  let ok = function Ok src -> Some { st with src } | Error _ -> None in
  match Random.State.int r 6 with
  | 0 -> Some { st with dims = Random.State.bits r }
  | 1 | 2 -> insert st r
  | 3 when n < 2 -> None
  | 3 -> ok (Source_edit.delete st.src (loc st.src k))
  | 4 -> ok (Source_edit.set_suppressed st.src (loc st.src k) (Random.State.bool r))
  | _ ->
      (* Déplacer : échange de deux lignes voisines indépendantes. *)
      if k + 1 >= n then None
      else
        let l = Array.of_list (lines st.src) in
        let a = l.(k) and b = l.(k + 1) in
        if List.mem (feature a) (words b) then None
        else (l.(k) <- b; l.(k + 1) <- a; Some { st with src = text (Array.to_list l) })

(* ---------- Vérification ---------- *)

let check why st =
  match eval st.dims st.src with
  | Error m -> fail "%s : %s\n%s" why m st.src
  | Ok (posed, _, placed) ->
      List.iter
        (fun p ->
          match List.assoc_opt p.tool st.wanted with
          | None -> ()
          | Some t -> (
              match Hashtbl.find_opt placed t.id with
              | None -> fail "%s : outil%d posé sur « %s » de %s, dont l'outil%d n'existe plus\n%s" why p.tool p.name p.on t.id st.src
              | Some s ->
                  let f = Face.on s t.face in
                  let z = if t.flipped then V3.neg (Frame.z_axis f) else Frame.z_axis f in
                  if V3.dist z (Frame.z_axis p.frame) > 1e-6 || Float.abs (V3.dot z (V3.sub (Frame.origin f) (Frame.origin p.frame))) > 1e-5 then
                    fail "%s : outil%d a quitté la face « %s » de l'outil%d\n%s" why p.tool t.face t.id st.src))
        posed

let%expect_test "éditions au hasard de l'historique : tout reste sur sa face" =
  let t =
    QCheck2.Test.make ~count:1500 ~name:"faces" ~print:string_of_int (G.int_bound 1_000_000_000) (fun seed ->
        let r = Random.State.make [| seed |] in
        let st = ref { src = "let%feat f0 = Shape.(outil0) in\n"; dims = seed; wanted = []; next = 1 } in
        for _ = 1 to 4 do match insert !st r with Some s -> st := s | None -> () done;
        check "au départ" !st;
        for _ = 1 to 12 do
          match edit !st r with
          | None -> ()
          | Some s -> check (Printf.sprintf "avant :\n%s\naprès" !st.src) s; st := s
        done;
        true)
  in
  (match QCheck2.Test.check_exn ~rand:(Random.State.make [| 20261224 |]) t with
  | () -> print_endline "tenu"
  | exception QCheck2.Test.Test_fail (_, l) -> print_endline (String.concat "\n" l)
  | exception QCheck2.Test.Test_error (_, x, e, _) -> Printf.printf "%s : %s\n" x (Printexc.to_string e));
  [%expect {| tenu |}]

let%expect_test "étape désactivée : ce qui est posé dessus ne bouge pas" =
  let bossage on =
    let open Doc.Syntax in
    let* a = Doc.feature ~name:"a" (Shape.cube (V3.v 10. 20. 30.)) in
    let* b = Doc.feature ~suppressed:on ~name:"b" Shape.(cube (V3.v 5. 5. 8.) |> translate (V3.v 2. 2. 30.)) in
    let* c = Doc.feature ~name:"c" Shape.(a + b) in
    Doc.return (Face.on b "haut", Face.on c "d/haut", Face.upto Frame.world b "haut", Face.names c, Edge.length b "haut" "avant")
  in
  List.iter
    (fun on ->
      match Doc.run (bossage on) with
      | Error e -> print_endline e.message
      | Ok ((f, g, z, names, l), _) ->
          Printf.printf "%g %g %g, %d faces listées, arête de %g\n" (Frame.origin f).z (Frame.origin g).z z (List.length names) l)
    [ false; true ];
  [%expect {|
    38 38 38, 12 faces listées, arête de 5
    38 38 38, 6 faces listées, arête de 5 |}]

let%expect_test "supprimer une étape dont une combinaison nomme ses faces par leur place" =
  let src = {|let%feat a = Shape.(u - v) in
let%feat b = Shape.cube w in
let%feat c = Shape.(a + b) in
let%feat d = Shape.(e |> place (Face.on c "d/haut")) in
|} in
  let show k = print_endline (match Source_edit.delete src (loc src k) with Ok s -> s | Error m -> m) in
  show 1;
  show 3;
  [%expect {|
    « b » fait partie de « c », dont une face est désignée par "d/haut" (ligne 4) : modifiez le code, ou supprimez-la temporairement
    let%feat a = Shape.(u - v) in
    let%feat b = Shape.cube w in
    let%feat c = Shape.(a + b) in |}]

let%expect_test "contour croisé par ses cotes : erreur claire sur un flanc" =
  let s = Shape.extrude ~h:5. (Profile.polygon [ V2.v 0. 0.; V2.v 10. 0.; V2.v 0. 10.; V2.v 10. 10. ]) in
  (match Face.on s "c0" with _ -> print_endline "?" | exception Invalid_argument m -> print_endline m);
  Printf.printf "%g\n" (Frame.origin (Face.on s "haut")).z;
  [%expect {|
    Face.on : le contour de la face « c0 » se croise avec ces cotes
    5 |}]

let%expect_test "face inclinée par un paramètre : son repère ne bascule plus" =
  (* Rampe extrudée selon y, de pente [deg] ; un point du repère, vu dans le monde. *)
  let ramp deg =
    let h = 20. *. Float.tan (deg *. Float.pi /. 180.) in
    Shape.(extrude ~h:30. (Profile.polygon [ V2.v 0. 0.; V2.v 20. 0.; V2.v 20. h ]) |> rotate ~axis:V3.ex ~deg:90.) in
  let at name deg = let s = ramp deg in
    (Frame.x_axis (Face.on s name), Face.point_x s name "2/haut")
  in
  List.iter
    (fun name ->
      let (x, a) = at name 25. and (x', a') = at name 27. in
      Printf.printf "%s : x tourne de %.0f°, le coin passe de %.2f à %.2f\n" name (Float.acos (V3.dot x x') *. 180. /. Float.pi) a a')
    [ "c2"; "c2^haut"; "c2^-c1" ];
  (match Face.on (ramp 25.) "haut^bas" with _ -> print_endline "?" | exception Invalid_argument m -> print_endline m);
  [%expect {|
    c2 : x tourne de 90°, le coin passe de 22.07 à 30.00
    c2^haut : x tourne de 2°, le coin passe de -22.07 à -22.45
    c2^-c1 : x tourne de 0°, le coin passe de -30.00 à -30.00
    Face.on : la face « bas » est parallèle à « haut », elle ne l'oriente pas
    |}]
