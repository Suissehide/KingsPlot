# KingsPlot — Architecture

> Stack proposée, à aligner sur celle de Lucko si elle diffère (voir DECISIONS.md, D-01).

## Vue d'ensemble

```
design/Royaume de poche.xlsx ──(scripts/build-data)──► packages/data/*.json (contenu typé, versionné)
                                                             │
                     ┌───────────────────────────────────────┼──────────────────────────────┐
                     ▼                                       ▼                              ▼
         packages/engine (TS pur)               apps/web (Vite + React + Three.js)    tools/balance (CLI)
   règles, simulation de combat, boutique,      UI, plateau 3D, drag & drop,          simule des milliers de
   RNG seedé, zéro dépendance DOM               sauvegarde locale, PWA                combats pour équilibrer
                     ▲                                       │
                     └──────────── même moteur ──────────────┘
                                                             │ (V2)
                                                             ▼
                                          apps/server (Node + Fastify + Prisma/Postgres)
                                    comptes, méta-progression, snapshots de royaumes (ghosts)
```

## Monorepo

```
kingsplot/
├─ apps/
│  ├─ web/            # client jeu (Vite, React pour l'UI, Three.js pour le plateau)
│  └─ server/         # V2 : API méta + ghosts (pas dans le MVP)
├─ packages/
│  ├─ engine/         # moteur de règles déterministe, 100 % testé
│  ├─ data/           # JSON générés depuis le tableur + types + validateur (zod)
│  └─ ui-kit/         # composants UI partagés (optionnel)
├─ tools/
│  └─ balance/        # simulateur headless : winrate par bâtiment, DPS réel, ressources
├─ scripts/
│  └─ build-data.ts   # xlsx → JSON (+ validation)
├─ assets/            # GLB optimisés, icônes, textures (pipeline : ASSETS.md)
├─ design/            # tableur de contenu (source de vérité)
└─ docs/
```
Outillage : pnpm workspaces, TypeScript strict, Vitest, ESLint et Prettier, CI GitHub Actions (lint, test, build-data, build web).

## packages/data : contenu piloté par les données
- `scripts/build-data.ts` lit `design/Royaume de poche.xlsx` (SheetJS) et écrit `buildings.json`, `decor.json`, `plots.json`, `relics.json`, `modifiers.json`, `evolutions.json`.
- Le script valide le contenu avec zod : identifiants uniques, formes connues, ressources dans {Nourriture, Or, Bois, Pierre}, nombres positifs, évolution qui pointe vers des bâtiments existants.
- **Les effets** : la colonne « Effet » du tableur est du texte pour les humains. Le moteur a besoin d'effets structurés. Approche retenue (D-04) :
  - un champ de stats générique (cooldown, dégâts, précision, critique, soin, Armure, PV, coûts, production), lu directement dans le tableur ;
  - une **bibliothèque d'effets** en code (`engine/effects/`), où chaque bâtiment référence un ou plusieurs effets paramétrés. Exemple pour B12 Blacksmith : `{ kind: "aura", target: { tag: "Militaire", area: "adjacent" }, stat: "damageFlat", value: 2 }` ;
  - les effets sont déclarés dans `packages/data/effects.ts`, une entrée par ID, avec un test qui vérifie que chaque ID du tableur a sa déclaration.

## packages/engine : moteur déterministe
Principes :
- **TypeScript pur, sans DOM ni horloge réelle.** On peut le rejouer côté serveur (anti-triche et ghosts) et dans le simulateur d'équilibrage.
- **RNG seedé** (PRNG mulberry32 ou xoshiro) : même seed et mêmes entrées donnent le même combat. On rejoue un combat à partir de `{seed, royaumeA, royaumeB}`.
- **Pas de temps fixe** : 10 ticks par seconde (100 ms). Les cooldowns, la production et les statuts avancent par tick. Le rendu interpole.
- **Journal d'événements** : le combat produit une liste `CombatEvent[]` (déclenchement, attaque ratée ou touchée, critique, dégâts, soin, statut, ressource à court…). Le client **ne recalcule rien** : il joue ce journal. On simule donc le combat entier instantanément, puis on l'anime.

Modules :
| Module | Rôle |
|---|---|
| `grid/` | plateau 9×6, parcelles, formes, rotation, collisions, requêtes de position (adjacent, rayon, ligne, colonne, bord, rangée du bas) |
| `shop/` | tirage par rareté et faction, relance, réservation, revente, modificateurs, déblocages |
| `run/` | état de la run : Sceaux, vies, victoires, manche, reliques, fusions et évolutions |
| `combat/` | simulation : init, file des cooldowns, paiement des ressources, attaque, statuts, fin |
| `effects/` | bibliothèque d'effets (auras, déclencheurs, à chaque frappe, début de combat, production, conversions) |
| `stats/` | calcul des stats effectives d'un bâtiment selon sa position, les auras, le niveau, les modificateurs et les reliques |
| `ai/` | génération de royaumes adverses (V1) |

Ordre de résolution d'un tick :
1. production de ressources ;
2. tic des statuts (Brûlure, perte de Moral…) ;
3. cooldowns −dt, en tenant compte de Siège, Ferveur et Étourdissement ;
4. bâtiments prêts, dans un ordre stable (royaume A puis B, puis par position de lecture) : paiement, puis action ;
5. vérification de fin.

## apps/web : client
- **Vite + React** pour les écrans (menu, boutique, méta, infobulles). **Three.js** dans un canvas pour le plateau (ou react-three-fiber, voir D-02).
- **État** : un store (Zustand) qui contient l'état moteur sérialisable. Les actions passent par les fonctions du moteur.
- **Plateau 3D** : caméra orthographique, modèles GLB chargés via `GLTFLoader` et mis en cache, instanciés par bâtiment, mis à l'échelle de leur empreinte (`Box3.setFromObject(obj, true)`), ombres PCF. Le prototype est dans le dossier `jeu/` du projet local PocketKingdom.
- **Entrées** : pointer events unifiés souris et doigt, glisser-déposer, rotation (touche R ou bouton).
- **Sauvegarde** : IndexedDB pour la run en cours et la méta (V1 hors ligne), migrée vers le serveur en V2.
- **PWA** : installable sur mobile, assets en cache.
- **Performance mobile** : GLB à environ 1 Mo max (quantize + webp + simplify), environ 54 instances max, un seul matériau par modèle.

## apps/server (V2)
- Node + Fastify + Prisma + Postgres.
- Comptes, méta (Renommée, niveaux, déblocages, coffres côté serveur pour éviter la triche).
- **Ghosts** : en fin de manche, le client envoie le snapshot du royaume (bâtiments, positions, niveaux, reliques). Le matchmaking renvoie un snapshot du même numéro de manche et de niveau proche.
- **Validation** : le serveur peut rejouer un combat avec le même moteur.

## Tests
- Moteur : tests unitaires par effet, et tests de propriétés (aucune ressource négative, aucun PV au-dessus du max, déterminisme : même seed donne le même journal).
- Données : validation du schéma dans la CI.
- `tools/balance` : rapports (CSV et HTML) de winrate par bâtiment et par faction, et de DPS effectif comparé au DPS théorique, réutilisés dans la session d'équilibrage.

## Jalons proposés
1. **M0 — Socle** : monorepo, build-data, schéma et types, CI.
2. **M1 — Moteur de combat** : grille, stats, 15 à 20 bâtiments représentatifs (attaque, production, aura, statut, deux ressources), journal d'événements, tests.
3. **M2 — Run jouable en 2D** : boutique, Sceaux, vies, placement sur parcelles, adversaires générés ; rendu 2D simple (cases colorées) pour valider le gameplay.
4. **M3 — Plateau 3D** : intégration des GLB, animation du journal de combat, mobile.
5. **M4 — Tout le contenu** : 113 bâtiments, reliques, modificateurs, évolutions, fusions.
6. **M5 — Méta** : Renommée, coffres, niveaux, déblocages (local).
7. **M6 — Serveur** : comptes et ghosts.
