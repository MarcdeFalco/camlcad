module Support = Support
module Engrenage = Engrenage
module Charniere = Charniere
module Patte = Patte
module Bielle = Bielle
module Engrenages = Engrenages
module Cremaillere = Cremaillere
module Reducteur = Reducteur
module Planetaire = Planetaire
module Vis_sans_fin = Vis_sans_fin
module Quatre_barres = Quatre_barres
module Cardan = Cardan
module Coffret = Coffret

let all = [ ("support", Support.model); ("engrenage", Engrenage.model); ("charniere", Charniere.model);
    ("patte", Patte.model) ]

let mechanisms = [ ("bielle", Bielle.model); ("engrenages", Engrenages.model);
    ("cremaillere", Cremaillere.model); ("reducteur", Reducteur.model); ("planetaire", Planetaire.model); ("vis_sans_fin", Vis_sans_fin.model); ("quatre_barres", Quatre_barres.model); ("cardan", Cardan.model); ("coffret", Coffret.model) ]
