# @kingsplot/engine

Moteur de règles de KingsPlot : TypeScript pur et déterministe (pas de DOM, pas de `Math.random`, pas d'horloge réelle). Jalon M1 : grille, stats effectives et combat.

```ts
import { buildings } from '@kingsplot/data'
import { simulateCombat } from '@kingsplot/engine'

const byId = new Map(buildings.map((b) => [b.id, b]))
const result = simulateCombat({
  seed: 42,
  defs: (id) => byId.get(id)!,
  a: { placements: [{ uid: 'a1', buildingId: 'B11', origin: { x: 0, y: 5 }, rotation: 0 }] },
  b: { placements: [{ uid: 'b1', buildingId: 'B18', origin: { x: 0, y: 0 }, rotation: 0 }] },
})
result.winner // 'A' | 'B' | 'draw'
result.events // journal à animer côté client
```

## Modules

| Module | Rôle |
|---|---|
| `rng/` | RNG seedé (mulberry32), état sérialisable |
| `grid/` | plateau 9×6, formes et rotations, validation du placement, requêtes adjacent / rayon / ligne / colonne / bord / rangée du bas |
| `effects/` | types d'effets paramétrés et bibliothèque par ID de bâtiment (D-04) |
| `stats/` | stats effectives d'un royaume : PV max, production, auras, coûts, actions de début de combat |
| `combat/` | simulation au tick de 100 ms et journal d'événements |
| `rules.ts` | constantes globales du combat (`DEFAULT_RULES`), surchargeables |

Le moteur ne lit pas le tableur : il reçoit les `BuildingDef` (un `Building` de `@kingsplot/data` s'y passe tel quel). Les tests utilisent les vraies valeurs compilées par `@kingsplot/data`.

## Ordre d'un tick

1. Production (production des bâtiments + régénération de base de la Nourriture).
2. Statuts : dégâts de Brûlure chaque seconde, décroissance de la Brûlure et du Moral.
3. Cooldowns : vitesse × (1 + Ferveur) / (1 + Siège) ; rien pendant un Étourdissement.
4. Bâtiments prêts, royaume A puis B, par position (ligne puis colonne) : paiement de toutes les ressources ou tour sauté, actions de déclenchement, attaque (précision, dégâts, critique, Armure), actions « à chaque frappe ».
5. Fin : 0 PV, ou limite de temps.

Les stocks sont tenus en millièmes d'unité (entiers) pour éviter toute dérive des flottants.

## Couverture

Les 113 bâtiments du tableur sont dans la bibliothèque d'effets. Un bâtiment absent lèverait une erreur explicite (test « couvre tous les bâtiments du tableur »).

Effets de run, sans rôle en combat, déclarés vides en attendant la boucle de run (M2) : Royal Market Hall (reroll gratuit), Royal Workshop (coût en Sceaux), corruption du Graveyard. La croissance des Bosquets (Grove, Moon Spring, Elven Gardens) est dans `run/run.ts` ; les parcelles (Woodland du Lumber Camp) arrivent avec M2.

Mécaniques disponibles pour la bibliothèque, en plus des auras, modificateurs et actions de M1 : bâtiment inactif sous condition (`requires`), écho des effets passifs du bâtiment du dessus (`echo`, Obelisk), bonus de production en %, stock max, défenses du royaume (dégâts reçus, résistance à un statut, soins reçus, Armure contre la magie), réactions sur critique, raté et critique ennemi, retrait de statut, conversion et échange de ressources, tirage, étourdissement, vol de vie, sacrifice et renfort, déclenchement immédiat de voisins, récupération de cooldown, seconde attaque, Armure ignorée en partie.

## Choix provisoires (à confirmer)

- **Embrasement** (G-20) : à partir de 30 s, chaque royaume prend 2 charges de Brûlure par seconde (`blazeFromSeconds`, `blazePerSecond`), pour qu'un combat bloqué se termine. À la limite de sécurité (60 s), le royaume qui a le plus de PV gagne. En run, les PV de base dépendent de la manche (`kingdomHp`).
- **« À chaque frappe » = seulement quand l'attaque touche.** Un tir raté ne pose ni Siège ni Brûlure.
- **Soin et Armure du tableur** : à chaque frappe pour un bâtiment qui attaque, à chaque déclenchement sinon ; Armure d'un bâtiment « Début de combat » donnée au lancement.
- **La Brûlure ignore l'Armure.**
- **Les dégâts magiques ne critiquent pas**, sauf à portée d'une Starlight Spire.
- **« Tours »** = bâtiments dont le nom finit par Tower (`TOWERS`) : le tableur n'a pas de tag Tour.
- **Moral « aux Militaires … »** (Tavern, Herald's Stand, Dwarven Brewery) : le Moral étant un statut du royaume, le bonus est donné une fois s'il y a au moins un Militaire dans la zone.
- **« Retire 1 statut négatif »** (Cathedral, Courthouse) : retire toutes les charges du statut négatif le plus chargé (Brûlure, Peste, Siège, Fumée). « Retire 1 Peste / 1 Brûlure » retire une charge.
- **Résistance à un statut** (Moat, Infirmary) : la fraction résistée s'accumule, une charge sur deux passe avec −50 %.
- **Blood Altar** : le renfort est consommé par la première frappe qui touche d'un Militaire adjacent.
- **Lich Tower** : le vol de vie s'ajoute au soin de 8 de la colonne Soin du tableur (à arbitrer).
- **Moral, Vigilance, Fumée, Peste, Siège et Ferveur sont des statuts du royaume.** Seuls la Brûlure et le Moral décroissent (le GDD ne donne pas de décroissance pour les autres).
- **Les réductions de cooldown s'additionnent**, avec un plancher à 20 % du cooldown de base.
- Les constantes de `DEFAULT_RULES` (stocks de départ, stock max, régénération, coefficients des statuts) viennent du texte du GDD et de l'onglet Légende ; elles ne sont pas encore compilées par `@kingsplot/data`.

## Événements aléatoires (G-18)

`run/events.ts` tire l'événement (35 % au début de la boutique d'une manche non élite, dès la manche 2, jamais deux manches de suite, `RUN_RULES.eventChance` / `eventFromRound`) ; `resolveEvent` applique le choix. Les effets arrivent déjà lus par `@kingsplot/data` (codes de la Légende). Une run sans `catalog.events` n'a pas d'événement : c'est le cas des simulateurs de `tools/balance` et de la réserve d'adversaires.

Choix provisoires :
- **Un événement ne revient pas** pendant la même run.
- **V13 (Atelier abandonné) n'est pas tiré** : les modificateurs ne sont pas encore codés.
- **Un choix impossible reste affiché, grisé** : pas assez de Sceaux (le pire cas d'un tirage compte), dernière vie en jeu, rien à céder, aucun bâtiment à faire monter.
- **`building:` va en réserve** ; réserve pleine, il attend gratuitement dans la caravane (gardé aux relances). **`plot:`** est offert dans la caravane, à poser.
- **`loseBuilding:cheapest`** : prix × niveau le plus bas, la réserve d'abord, jamais la Ferme ni le Lumber Camp de départ.
- **`rerolls:free:N`** reste acquis jusqu'à usage et ne fait pas monter le prix des relances suivantes. **`discount:`** vaut pour les bâtiments de la faction proposés pendant la manche.
- **`elite`** rend élite le combat de la manche en cours (relique en cas de victoire). **`relic`** propose 3 reliques, puis la boutique de la même manche reprend.
- **`next:drain:`** vide la ressource au début du combat, après les gains de début de combat des bâtiments.

## Parcelles

`effects/plots.ts` déclare l'effet de chaque parcelle de l'onglet Terrains (`PLOTS`). `computeKingdom` reçoit les parcelles posées (`KingdomPlot` : ID et cases absolues) ; un bâtiment ne profite d'une parcelle que s'il est entièrement posé dessus. La run les passe au combat (`playerKingdom`, `kingdomPlots`) et la réserve d'adversaires prêts les enregistre (`OpponentBoard.plots`).

Choix provisoires :
- **« Effet +X % »** (Cursed Bog, Riverside) multiplie les stats du tableur du bâtiment (dégâts, soin, Armure, PV, production fixe), comme un niveau de fusion, pas les effets du texte.
- **Training Field** : « +1 Nourriture consommée par frappe » = +1 Nourriture au coût de chaque déclenchement des Militaires.
- **Stone Quarry** : +0,2 Pierre/s quoi qu'il y ait dessus ; +3 Armure au début du combat par bâtiment Défense posé dessus.
- **Holy Ground** : soins des Sacrés ×1,25, arrondis. **Corrupted Earth** : +1 charge à chaque Peste qu'un bâtiment Ténèbres pose sur l'ennemi.
- **Dirt Road** : les bâtiments entièrement posés sur la même route sont adjacents entre eux (pour toutes les règles « adjacent »).
- **Royal Domain** : un bâtiment de la Couronne posé dessus se revend au prix plein × niveau. **Deep Vein** ne se pose (ni ne se déplace) que si elle touche la rangée du bas.
- **Bosquets** : un Bosquet posé grandit d'une case par manche sur place (`Placement.size`, `growGroves`), sans occuper de case de plus ; Moon Spring, Elven Gardens et Enchanted Glade jouent sur cette croissance.
