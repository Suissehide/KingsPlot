# @kingsplot/balance

Simulateur headless d'équilibrage (ARCHITECTURE §tools/balance).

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
