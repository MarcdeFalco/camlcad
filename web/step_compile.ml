(* Compilation du modèle étape par étape : seules les étapes ajoutées ou modifiées sont compilées
   (voir [Cad_steps]). Une étape déjà compilée est reprise si son texte est le même aux nombres
   près et si les étapes qu'elle lit sont les mêmes. *)

module S = Cad_steps

type entry = {
  id : int;
  cell : string;  (* nom de la cellule remplie ; deux versions d'une étape peuvent la partager *)
  deps : (string list * string) list;
  kind : S.kind;
  binds : string list;
  live : Cad_live.t;
  first : int;  (* rang de ses nombres dans la table *)
}

let pool : entry list ref = ref [] (* la plus récente d'abord *)
let current : (S.t * entry) list ref = ref [] (* modèle affiché *)
let prelude = ref None
let ids = ref 0
let numbers = ref 0

(* Étapes que cette méthode n'a pas su compiler alors que le code est bon (fonction polymorphe
   utilisée avec deux types) : inutile de réessayer tant que la plupart sont encore là. *)
let refused : string list ref = ref []

let failed : string list ref = ref []
let refuse () = refused := !failed

(* Le toplevel d'ici ne connaît que les ouvertures et les étapes : les autres façons de compiler
   ont le leur, et une faute de frappe ne fait rien perdre. *)
let env = ref None

let compiled = ref 0
let timing () = ("steps", float !compiled)

let reset () =
  pool := []; current := []; prelude := None; numbers := 0;
  Cad_web_hook.forget ();
  Js_of_ocaml_toplevel.Direct.reset_toplevel_env ();
  env := Some !Toploop.toplevel_env

(* Étapes lues : la dernière qui lie chaque nom utilisé, dans l'ordre du modèle. *)
let deps_of before (s : S.t) =
  let before = List.rev before in
  let definer x = List.find_opt (fun (t : S.t) -> List.mem x t.binds) (List.map fst before) in
  let read = List.filter_map definer s.uses in
  List.filter (fun (t, _) -> List.memq t read) before |> List.rev_map (fun ((t : S.t), cell) -> (t.binds, cell))

type plan = Reuse of entry | Compile of int * string * (string list * string) list

(* Choisit, pour chaque étape, une version compilée ou une nouvelle. *)
let plan steps =
  let taken = Hashtbl.create 64 in
  let once binds l = List.length (List.filter (fun b -> b = binds) l) = 1 in
  let now = List.map (fun (s : S.t) -> s.binds) steps and old = List.map (fun ((s : S.t), _) -> s.binds) !current in
  let step (before, acc) (s : S.t) =
    let deps = deps_of before s in
    let same e =
      if Hashtbl.mem taken e.cell || e.kind <> s.kind || e.binds <> s.binds || e.deps <> deps then None
      else Option.map (fun live -> { e with live }) (Cad_live.patch e.live s.text)
    in
    let p =
      match List.find_map same !pool with
      | Some e -> Reuse e
      | None ->
          incr ids;
          (* Même nom et même type que dans le modèle affiché : on garde sa cellule, et les étapes
             qui la lisent restent valables. *)
          let cell =
            match s.kind with
            | (Shape | Number) when once s.binds now && once s.binds old ->
                List.find_map (fun ((t : S.t), e) -> if t.binds = s.binds && t.kind = s.kind then Some e.cell else None) !current
            | _ -> None
          in
          let cell = match cell with Some c when not (Hashtbl.mem taken c) -> c | _ -> S.name !ids in
          Compile (!ids, cell, deps)
    in
    let cell = match p with Reuse e -> e.cell | Compile (_, c, _) -> c in
    Hashtbl.replace taken cell ();
    ((s, cell) :: before, (s, p) :: acc)
  in
  List.rev (snd (List.fold_left step ([], []) steps))

(* Compile ensemble les étapes nouvelles : une seule phrase, [include struct … end]. *)
let compile_new todo =
  let b = Buffer.create 4096 in
  Buffer.add_string b "include struct\n";
  let parts =
    List.map
      (fun ((s : S.t), id, cell, deps) ->
        let prefix, suffix = S.phrase ~id ~cell:(if cell = S.name id then None else Some cell) ~deps s in
        Buffer.add_string b prefix;
        let at = Buffer.length b in
        Buffer.add_string b s.text;
        Buffer.add_string b suffix;
        (at, String.length s.text))
      todo
  in
  Buffer.add_string b "end\n";
  incr Live_compile.count;
  compiled := !compiled + List.length todo;
  let text = Buffer.contents b and first = !numbers in
  match Live_compile.use ~job:{ text; parts; grouped = true; first } ~filename:"(camlcad)" text with
  | Some slots when List.length slots = List.length todo ->
      let entry ((s : S.t), id, cell, deps) slots =
        let first = !numbers in
        numbers := first + Array.length slots;
        Option.map (fun live -> { id; cell; deps; kind = s.kind; binds = s.binds; live; first }) (Cad_live.make s.text slots)
      in
      let l = List.map2 entry todo slots in
      if List.mem None l then None else Some (List.filter_map Fun.id l)
  | _ -> None

let hook_final id =
  let use = Live_compile.use ~filename:"(camlcad)" in
  let mech = Printf.sprintf "let () = Cad_web_hook.mech %d %s" id (S.name id) in
  match Live_compile.Top.Wrapped.check () mech with
  | Live_compile.Top.Wrapped.Success _ -> use mech <> None
  | Live_compile.Top.Wrapped.Error _ -> use (Printf.sprintf "let () = Cad_web_hook.solid %d %s" id (S.name id)) <> None

(* Table des nombres et positions du modèle [current]. *)
let install code =
  let table = Array.make (max 1 !numbers) 0. in
  List.iter (fun (_, e) -> let v = Cad_live.values e.live in Array.blit v 0 table e.first (Array.length v)) !current;
  Cad_web_hook.table := table;
  let where = Hashtbl.create 64 in
  List.iter (fun ((s : S.t), e) -> Hashtbl.replace where (Printf.sprintf "@%d" e.id) (s.start, e.live)) !current;
  Live_compile.relocate :=
    fun l ->
      match Hashtbl.find_opt where l.file with
      | Some (start, live) -> { (S.place ~code ~start (Cad_live.relocate live l)) with file = "model.ml" }
      | None -> l

let run_chain code =
  match List.rev !current with
  | [] -> false
  | (_, last) :: before -> (
      install code;
      Cad_web_hook.chain (List.rev_map (fun (_, e) -> e.id) before) last.id;
      match Cad_web_hook.rebuild () with () -> true | exception _ -> false)

type answer =
  | Ready  (* le modèle de [code] est prêt *)
  | Failed  (* code faux, ou hors de portée : la compilation ordinaire tranche ([refuse]) *)
  | Unfit  (* pas une suite d'étapes *)

let update code (opens, steps) =
  if !prelude <> Some opens || List.length !pool > 600 then begin
    reset ();
    if opens = "" || Live_compile.use ~filename:"model.ml" opens <> None then prelude := Some opens
  end;
  !prelude <> None
  &&
  let l = plan steps in
  let todo = List.filter_map (function s, Compile (id, cell, deps) -> Some (s, id, cell, deps) | _ -> None) l in
  failed := List.map (fun ((s : S.t), _, _, _) -> s.text) todo;
  match if todo = [] then Some [] else compile_new todo with
  | None -> false
  | Some fresh ->
      let find id = List.find (fun e -> e.id = id) fresh in
      List.for_all (fun e -> match e.kind with S.Final _ -> hook_final e.id | _ -> true) fresh
      && begin
           pool := List.rev_append fresh !pool;
           current := List.map (function s, Reuse e -> (s, e) | s, Compile (id, _, _) -> (s, find id)) l;
           run_chain code
         end

let compile code =
  match S.split code with
  | None -> Unfit
  | Some (opens, steps) ->
      let texts = List.map (fun (s : S.t) -> s.text) steps in
      let still = List.length (List.filter (fun t -> List.mem t texts) !refused) in
      if !refused <> [] && 2 * still >= List.length !refused then Unfit
      else begin
        refused := [];
        failed := [];
        Option.iter (fun e -> Toploop.toplevel_env := e) !env;
        let ok = update code (opens, steps) in
        env := Some !Toploop.toplevel_env;
        if ok then Ready else Failed
      end
