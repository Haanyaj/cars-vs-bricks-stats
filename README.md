# Cars vs Bricks — stats en direct

Tableau de bord du jeu Roblox **Cars vs Bricks** (univers `10788357580`).

Site : https://haanyaj.github.io/cars-vs-bricks-stats/

## Comment ça marche

- **La page** (`index.html`, GitHub Pages) lit les joueurs, les visites et les favoris en direct toutes les 30 s.
- **L'Action** `Relevé des stats` fait un relevé toutes les 5 min. Le cron de GitHub a souvent des heures de retard : chaque tâche tourne donc 5 h 40 en boucle, puis lance la suivante. Pour tout arrêter : désactiver le workflow, puis annuler la tâche en cours. La page affiche l'âge du dernier relevé. L'Action relève tout (votes et serveurs compris) et l'écrit sur la branche `data` (`latest.json`, `history.json`, 30 jours gardés). C'est l'historique des courbes, même quand personne n'a la page ouverte.

## Lire les chiffres

- Les durées sont écrites en heures, minutes et secondes. Les tableaux donnent le nombre et la part en %.
- **Aujourd'hui** n'est pas fini : la comparaison avec hier s'arrête à la dernière heure complète.
- **Durée médiane** : la moitié des parties durent moins. Elle est calculée avec les parties encore en cours toutes les 30 s (Roblox Analytics).
- **Reviennent le lendemain** : moyenne pesée par le nombre de nouveaux de chaque jour. Un tiret veut dire « pas encore de recul ».
- **Coût d'un nouveau joueur** : dépense de pub divisée par tous les nouveaux du jour, venus de la pub ou non.
- **Clic / achat** : un clic est un appui sur un prix en Robux, un achat est payé.

## Stats envoyées par le jeu

Le jeu écrit ses compteurs chaque minute dans le DataStore `LiveStats` (clés `<jour UTC>_<1-10>`). L'Action les additionne dans `livestats.json` : joueurs, temps par activité, fenêtres, bugs, courses, Wins, achats…
La clé a besoin en plus du droit `universe-datastores.objects:read` sur le DataStore `LiveStats`.

« En ce moment » : chaque serveur écrit toutes les 30 s une photo (joueurs, activité, fenêtres) dans la MemoryStore `LiveNow`. Droit en plus : `memory-store.sorted-map:read`. Le relevé tourne toutes les 5 min.

« Avis des joueurs » : les messages envoyés au robot du hub, lus dans le DataStore `Feedback_v1`. Droits : `universe-datastores.objects:list` et `universe-datastores.objects:read`. Le site est public : le relevé n'écrit ni pseudo ni identifiant, et cache les liens, mails, @comptes et numéros de téléphone. Ce tri n'est pas parfait. Un avis effacé chez Roblox disparaît de la page au relevé suivant, mais reste dans l'historique Git de la branche `data`.

## Clé (stats des joueurs et des pubs)

Joueurs, nouveaux, parties, temps de jeu, rétention, plateformes, pays, funnels, Robux et pubs sponsorisées viennent de l'API Analytics de Roblox (relevé une fois par heure).
Il faut une clé Open Cloud avec **uniquement** le droit `universe.analytics:read` sur ce jeu, rangée dans un secret chiffré du dépôt :
Settings > Secrets and variables > Actions > `ROBLOX_API_KEY`.
Elle n'est jamais écrite dans la page ni dans un fichier.
Prendre une clé en **lecture seule**, jamais la clé de publication du jeu.
