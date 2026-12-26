# @kingsplot/balance

Simulateurs headless d'équilibrage (ARCHITECTURE §tools/balance).

## Rapport complet

```
pnpm balance:sim                 # 2 000 runs par joueur, écrit RAPPORT.md (5 à 10 minutes)
pnpm balance:sim -- --runs 500   # plus rapide, plus de bruit
pnpm balance:sim -- --jobs 4     # moins de processus (60 % des cœurs par défaut)
pnpm balance:sim -- --check      # plante trois anomalies et vérifie qu'elles sont signalées
```

[RAPPORT.md](RAPPORT.md) signale les bâtiments trop forts, les synergies inutiles et les pics de
difficulté. À relancer après un changement du tableur (régénérer d'abord la réserve d'adversaires,
voir plus bas). Mêmes données, mêmes options : même rapport.

**Joueurs** (`src/bot.ts`, `src/runs.ts`)

- *Simple* : le joueur automatique des runs complètes ; c'est aussi lui qui a construit la réserve
  d'adversaires.
- *Achats simples, bien placés* : les mêmes achats, puis le domaine est réorganisé au mieux.
- *Attentif* : essaie chaque achat en combat contre des royaumes de la manche, sans connaître son
  vrai adversaire. C'est un plafond : un humain n'a pas ces essais.

**Mesures**

- *Gain* : points de victoire perdus quand on retire le bâtiment d'un royaume joué, contre les
  mêmes adversaires (d'autres royaumes du joueur attentif) avec les mêmes graines.
- *Écart au prix* : ce gain moins le gain habituel pour autant de Sceaux.
- *Recherché* : chaque run tire 8 bâtiments favoris, achetés dès que possible ; c'est la force
  gagnée par les runs qui ont tiré celui-ci. Un producteur indispensable a un gain élevé au
  retrait sans que le rechercher aide : il faut les deux pour être « trop fort ».
- *Synergie* : le même combat avec et sans la partie de l'effet qui dépend des voisins, de la
  position ou des tags. Mesurée dans les royaumes joués, puis dans un montage construit pour elle
  (3 partenaires, plateau entier), pour ne pas accuser une synergie que le joueur automatique
  joue mal.
- *Difficulté* : les runs vont toutes jusqu'à la manche 14, sinon les dernières manches ne
  montreraient que les survivants ; la vraie fin (5 vies, 10 victoires) est recalculée.

**Limites** : les effets hors combat non codés (Royal Market Hall, Royal Workshop) comptent pour
zéro ; dans le montage dédié, un Bosquet a la taille de sa manche (4 cases au plus) ; le montage dédié sous-estime les effets de ressource
quand le reste du royaume n'en manque pas (d'où la mesure en jeu à côté) ; les choix d'événement sont tirés
au sort ; le gain dépend des achats du joueur attentif ; avec 113 bâtiments, un signalement isolé
et tout juste au seuil peut être dû au hasard.

## Valeur marginale

```
pnpm balance                                  # manche 6, 40 royaumes, 12 combats
pnpm balance -- --boards 200 --fights 16 > out.tsv
pnpm balance -- --round 9 --only B12,B14
```

**Valeur marginale d'un bâtiment** : sur des royaumes aléatoires de la manche (générateur de
l'IA adverse), on ajoute le bâtiment au meilleur de 8 emplacements libres (choisi sur 4 combats
de sondage), puis on mesure le gain de taux de victoire contre un panel fixe d'adversaires, avec
les mêmes graines qu'avant l'ajout. Le bâtiment de faction n'est testé que dans les royaumes de
sa faction.

Colonnes de sortie (TSV) : `gain` en points de victoire, `perCell` par case occupée, `perSeal`
par Sceau dépensé. Le taux de victoire moyen des royaumes de base par faction est écrit sur
stderr.

Limites : les royaumes sont construits au hasard (pas de synergies voulues ni d'économie
équilibrée), ce qui sous-estime les auras et surestime les producteurs de ressources ; la
croissance des Bosquets et les effets hors combat ne sont pas simulés. À lire avec ±3 points de
bruit pour les bâtiments neutres et ±5 pour ceux de faction (moins de royaumes testés).

## Runs complètes

```
pnpm --filter @kingsplot/balance runs -- --exp starts --opp generated --runs 120
pnpm --filter @kingsplot/balance runs -- --exp starts --opp ghosts --runs 120
pnpm --filter @kingsplot/balance runs -- --exp opponents --runs 200
```

Un joueur automatique joue des runs entières (boutique, fusions, parcelles, relances, combats,
reliques). `--exp starts` compare des réglages de départ (6 à 12 cases, Ferme et Lumber Camp
offerts ou non) ; `--exp opponents` compare des adversaires : générateur actuel, générateur qui
paie ses parcelles (départ 3×2, extension 2×2 à 2 Sceaux), le même avec des règles d'économie,
et des royaumes « prêts » enregistrés dans des runs du joueur automatique joués avec les mêmes
règles (ghosts). Sorties : victoires par run, runs gagnées, défaites des manches 1 à 3, famine
(part des déclenchements sautés faute de ressources), défaites par manche.

Le joueur automatique est volontairement simple : les chiffres servent à comparer les réglages
entre eux, pas à prédire le taux de victoire d'un joueur. Résultats : onglet Équilibrage du tableur.

## Réserve d'adversaires

```
pnpm --filter @kingsplot/balance opponents -- --runs 300 --keep 12
```

Écrit `packages/data/src/generated/opponents.json` (G-17) : deux passes de runs du joueur
automatique avec les règles du jeu (contre le générateur, puis contre les royaumes de la première
passe), puis au plus 12 royaumes par manche (1 à 14) et par faction, moitié gagnants. Ces runs
partent sans le kit du joueur (G-16) : Village Square 3×2 vide, ni Ferme ni Lumber Camp offerts. À relancer
après tout changement d'équilibrage, puis vérifier avec `runs -- --exp opponents` (ligne
« Réserve d'adversaires du jeu »).

## Laboratoire de règles

```
pnpm --filter @kingsplot/balance lab                        # page jouable : tools/balance/dist/lab.html
pnpm --filter @kingsplot/balance lab:measure -- --runs 400  # comparaison par joueurs automatiques
```

Prototype séparé du jeu (`src/lab/`) : la règle actuelle et cinq autres styles, avec les mêmes
bâtiments et les mêmes combats. Les réglages sont dans `TUNING` (`src/lab/modes.ts`). Le moteur a
deux entrées facultatives pour lui : `orders` (ordres en plein combat) et `hpRatio` (royaume déjà
blessé).

Tous les styles jouent avec les recettes et les soldes du jeu (G-21, G-22) : le moteur s'en charge,
le labo n'ajoute rien. L'ancien style « Recettes » est donc devenu la règle actuelle.

Mesures du 2026-12-26, 400 parties par ligne, réserve d'adversaires réenregistrée avec les soldes et
les recettes. « Réfléchi » achète avec une méthode simple et fait les choix propres au style avec
soin ; les deux autres tirent ces choix, ou tout, au sort.

| Style | Réussites ou score : réfléchi | Choix du style au hasard | Tout au hasard | Échecs de justesse (réfléchi) | Recettes par partie (réfléchi) |
| --- | --- | --- | --- | --- | --- |
| Règle actuelle | 44 % | — | 45 % | 17 % | 1,4 |
| La route | 43 % | 12 % | 12 % | 53 % | 1,2 |
| Quitte ou double | 8,7 couronnes | 3,3 | 3,8 | — | 0,4 |
| Ordres de guerre | 36 % | 20 % | 24 % | 9 % | 0,7 |
| Le bastion | 29 % | 28 % | 28 % | 18 % | 0,8 |
| Pioche royale | 23 % | — | 26 % | 16 % | 0,0 |

Effet de chaque ajout sur la règle actuelle (réfléchi / au hasard, contre l'ancienne réserve) : rien
39 / 49 %, soldes 53 / 61 %, recettes 43 / 50 %, les deux 57 / 61 %, avec l'ingrédient attendu
60 / 57 %. Contre la réserve réenregistrée : 44 / 45 %.

Au bastion (mesuré le 2026-12-25, avant ces changements), réparer sous 70 % de PV et chercher une relique au-dessus réussit 43 % du temps, contre
28 % en ne réparant presque jamais et 35 % en réparant toujours (400 parties chacun).

Un bâtiment évolué au niveau de ses ingrédients ne gagne pas plus de combats que les deux séparés
(13 recettes mesurées, aucune à plus de 1 point au-dessus, jusqu'à 11 points en dessous). Il
arrive donc un niveau au-dessus : 10 recettes sur 13 passent alors devant. À revoir à l'équilibrage.

Un échec de justesse atteint au moins 70 % de l'objectif. Un grand écart entre les joueurs montre
que les décisions comptent ; il ne montre pas que le style est amusant. La méthode d'achat du
joueur réfléchi est rudimentaire : qu'elle ne batte pas le hasard ne prouve pas qu'un humain ne le
ferait pas (le joueur attentif de `sim`, qui essaie ses achats en combat, gagne 99 % des runs).
