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

## Couverture M1

22 bâtiments : Farm, House, Well, Mine, Archery Tower, Barracks, Blacksmith, Stable, Mercenary Camp, Ballista Tower, Bastion, Rampart, Keep, Chapel, Wizard Tower, Sawmill, Belfry, Rune Battery, Bone Pit, Lookout Post, Smoke Pit, Raiders' Camp. Un bâtiment absent de la bibliothèque lève une erreur explicite.

## Choix provisoires (à confirmer)

- **PV de base 100, combat de 60 s max, à la limite le royaume qui a le plus de PV gagne** (GDD §9, questions ouvertes).
- **« À chaque frappe » = seulement quand l'attaque touche.** Un tir raté ne pose ni Siège ni Brûlure.
- **Soin et Armure du tableur** : à chaque frappe pour un bâtiment qui attaque, à chaque déclenchement sinon ; Armure d'un bâtiment « Début de combat » donnée au lancement.
- **La Brûlure ignore l'Armure.**
- **Les dégâts magiques ne critiquent pas** (Starlight Spire, M4, lèvera la règle).
- **Moral, Vigilance, Fumée, Peste, Siège et Ferveur sont des statuts du royaume.** Seuls la Brûlure et le Moral décroissent (le GDD ne donne pas de décroissance pour les autres).
- **Les réductions de cooldown s'additionnent**, avec un plancher à 20 % du cooldown de base.
- Les constantes de `DEFAULT_RULES` (stocks de départ, stock max, régénération, coefficients des statuts) viennent du texte du GDD et de l'onglet Légende ; elles ne sont pas encore compilées par `@kingsplot/data`.
