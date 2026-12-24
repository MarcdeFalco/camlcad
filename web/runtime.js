// Primitives que js_of_ocaml efface à la compilation sans les définir : le toplevel exige
// pourtant leur nom dès qu'une fonction du modèle a plus d'une trentaine de variables
// (« The external function caml_ensure_stack_capacity is not available »).

//Provides: caml_ensure_stack_capacity const
function caml_ensure_stack_capacity(_n) {
  return 0;
}
