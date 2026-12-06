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
