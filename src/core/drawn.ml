type item = P of int | A of int | Rev of int | S of int list
type region = Path of item list | Disk of int | Oval of int | Union of region * region | Diff of region * region
type constr = { kind : string; refs : int list; value : float option }
type counts = { p : int; l : int; c : int; a : int; e : int; k : int }
type mark = { loc : Loc.t; first : counts; last : counts }

type t = {
  points : (float * float * bool) array;
  lines : (int * int) array;
  circles : (int * float) array;
  arcs : (int * int * int * int option) array;
  ellipses : (int * int * float) array;
  constraints : constr array;
  region : region;
  marks : mark list;
  solved : (Geom.V2.t array * float array) option;
}

let zero = { p = 0; l = 0; c = 0; a = 0; e = 0; k = 0 }
