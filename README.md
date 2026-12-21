# Cars vs Bricks — stats en direct

Tableau de bord du jeu Roblox **Cars vs Bricks** (univers `10788357580`).

Site : https://haanyaj.github.io/cars-vs-bricks-stats/

## Comment ça marche

- **La page** (`index.html`, GitHub Pages) lit les joueurs, les visites et les favoris en direct toutes les 30 s.
- **L'Action** `Relevé des stats` tourne toutes les 10 min. Elle relève tout (votes et serveurs compris) et l'écrit sur la branche `data` (`latest.json`, `history.json`, 30 jours gardés). C'est l'historique des courbes, même quand personne n'a la page ouverte.

## Stats envoyées par le jeu

Le jeu écrit ses compteurs chaque minute dans le DataStore `LiveStats` (clés `<jour UTC>_<1-10>`). L'Action les additionne dans `livestats.json` : joueurs, temps par activité, fenêtres, bugs, courses, Wins, achats…
La clé a besoin en plus du droit `universe-datastores.objects:read` sur le DataStore `LiveStats`.

« En ce moment » : chaque serveur écrit toutes les 30 s une photo (joueurs, activité, fenêtres) dans la MemoryStore `LiveNow`. Droit en plus : `memory-store.sorted-map:read`. Le relevé tourne toutes les 5 min (GitHub peut le retarder).

## Clé (stats des joueurs et des pubs)

Joueurs, nouveaux, parties, temps de jeu, rétention, plateformes, pays, funnels, Robux et pubs sponsorisées viennent de l'API Analytics de Roblox (relevé une fois par heure).
Il faut une clé Open Cloud avec **uniquement** le droit `universe.analytics:read` sur ce jeu, rangée dans un secret chiffré du dépôt :
Settings > Secrets and variables > Actions > `ROBLOX_API_KEY`.
Elle n'est jamais écrite dans la page ni dans un fichier.
Prendre une clé en **lecture seule**, jamais la clé de publication du jeu.
