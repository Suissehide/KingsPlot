# KingsPlot — Architecture

> Stack alignée sur celle de Lucko (`Suissehide/Lucko`) : mêmes outils, mêmes conventions, pour réutiliser le savoir-faire, la CI et le déploiement.

## Stack

| Couche | Choix (comme Lucko) | Rôle dans KingsPlot |
|---|---|---|
| Monorepo | pnpm workspaces + Turborepo, Node ≥ 22 (`.nvmrc`), TypeScript ~6 | `apps/*`, `packages/*` |
| Qualité | Biome (lint + format), lefthook (pre-commit), Vitest | identique |
| Web | Next.js 16 + React 19 + Three.js (+ GSAP pour l'animation d'interface) | client du jeu : écrans en React, plateau en Three.js dans un composant client |
| API | NestJS + Prisma (adapter pg) + PostgreSQL, Better Auth, socket.io, pg-boss, zod, Swagger/OpenAPI | V2 : comptes, méta, ghosts ; plus tard 1v1 en direct via socket.io |
| Client API | OpenAPI → `packages/api-client` (openapi-typescript + openapi-fetch) | identique |
| Partagé | `packages/shared` (schémas zod) | types et schémas communs client/serveur |
| Mobile | navigateur mobile + PWA d'abord ; app stores via Capacitor plus tard si besoin (D-09) | — |
| Observabilité | Sentry (`@sentry/nextjs`, `@sentry/nestjs`) | V2 |
| Déploiement | Docker (compose), Dokploy, GitHub Actions (CI : `biome ci`, typecheck, test, build ; contrôle que le client API est à jour) | identique ; voir [exploitation](exploitation.md) |
| Stockage des modèles 3D | S3 : MinIO sur le serveur, RustFS (compatible) en local | GLB servis depuis le dossier `models/` du bucket, hors du dépôt (D-10) |

## Vue d'ensemble

```
design/KingsPlot-Reference.xlsx ──(packages/data: build)──► JSON typés et validés (zod)
                                                                │
                    ┌───────────────────────────────────────────┼────────────────────────────┐
                    ▼                                           ▼                            ▼
       packages/engine (TS pur)                  apps/web (Next.js + Three.js)        tools/balance (CLI)
   règles, combat, boutique, RNG seedé,          UI, plateau 3D, glisser-déposer,     simule des milliers de combats
   zéro dépendance DOM                           sauvegarde locale, PWA               pour l'équilibrage
                    ▲                                           │
                    └────────────── même moteur ────────────────┤ (V2)
                                                                ▼
                                       apps/api (NestJS + Prisma + Postgres + Better Auth)
                                comptes, méta-progression, snapshots de royaumes (ghosts),
                                rejeu de combats côté serveur (anti-triche)
```

## Monorepo

```
kingsplot/
├─ apps/
│  ├─ web/            # @kingsplot/web : Next.js (App Router), jeu côté client
│  └─ api/            # @kingsplot/api : NestJS (V2, pas dans le MVP)
├─ packages/
│  ├─ engine/         # @kingsplot/engine : moteur de règles déterministe, 100 % testé
│  ├─ data/           # @kingsplot/data : build xlsx → JSON + types + validation zod
│  ├─ shared/         # @kingsplot/shared : schémas zod communs (snapshots, DTO)
│  └─ api-client/     # @kingsplot/api-client : généré depuis l'OpenAPI (V2)
├─ tools/
│  └─ balance/        # simulateur headless (tsx) : winrate, DPS réel, bilan des ressources
├─ assets/models/     # zone d'envoi locale des GLB, ignorée par git : les modèles sont sur MinIO (D-10)
├─ design/            # tableur de contenu (source de vérité)
├─ deploy/            # compose.yaml (local), Dockerfiles, Dokploy (repris de Lucko)
├─ scripts/           # sync-models.mjs : envoi des GLB vers MinIO
└─ docs/
```
Scripts racine, sur le modèle de Lucko : `dev`, `build`, `typecheck`, `test`, `check`, `check:fix`, `lint:ci`, plus `data:build`, `data:check`, `balance`, `storage:up`/`storage:down`, `docker:up`/`docker:down` et `models:sync`.

## packages/data : contenu piloté par les données
- `pnpm data:build` lit `design/KingsPlot-Reference.xlsx` (SheetJS) et génère `buildings.json`, `decor.json`, `plots.json`, `relics.json`, `modifiers.json`, `evolutions.json`. Les fichiers générés (`packages/data/src/generated/`) sont commités, avec le rapport d'incohérences `packages/data/DATA_REPORT.md`. La CI vérifie qu'ils sont à jour (`pnpm data:check`), comme Lucko le fait pour l'api-client.
- Les valeurs du tableur (français) sont traduites en identifiants anglais (`Nourriture` → `food`, `Actif` → `active`…) ; les textes d'effet restent en français. Les colonnes d'assets (prompts, statut des modèles 3D, sols, icônes) ne sont pas compilées : elles changent sans toucher au jeu.
- La génération valide les données avec zod : identifiants uniques, formes connues, ressources dans {Nourriture, Or, Bois, Pierre}, nombres positifs, recettes d'évolution qui pointent vers des bâtiments existants.
- **Effets** : la colonne « Effet » est du texte destiné aux humains. Le moteur utilise (D-04) :
  - les stats génériques lues dans le tableur (cooldown, dégâts, précision, critique, soin, Armure, PV, coûts, production) ;
  - une **bibliothèque d'effets** en code (`engine/effects/`) : chaque ID référence des effets paramétrés. Exemple pour B12 Blacksmith : `{ kind: "aura", target: { tag: "Militaire", area: "adjacent" }, stat: "damageFlat", value: 2 }`. Un test vérifie que chaque ID du tableur a sa déclaration.

## packages/engine : moteur déterministe
- **TypeScript pur, sans DOM ni horloge réelle.** On peut le rejouer côté serveur (anti-triche, ghosts) et dans le simulateur d'équilibrage.
- **RNG seedé** (mulberry32 ou xoshiro) : la même seed et les mêmes entrées donnent le même combat.
- **Pas de temps fixe** : 10 ticks par seconde (100 ms). Le rendu interpole entre les ticks.
- **Journal d'événements** : le combat produit `CombatEvent[]` (déclenchement, touché ou raté, critique, dégâts, soin, statut, ressource à court…). Le client ne recalcule rien : le combat est simulé instantanément, puis le client l'anime en jouant le journal.

| Module | Rôle |
|---|---|
| `grid/` | plateau 9×6, parcelles, formes, rotation, collisions, requêtes de position (adjacent, rayon, ligne, colonne, bord, rangée du bas) |
| `shop/` | tirage par rareté et faction, relance, réservation, revente, modificateurs, déblocages |
| `run/` | état de la run : Sceaux, vies, victoires, manche, reliques, fusions, évolutions |
| `combat/` | simulation : initialisation, cooldowns, paiement des ressources, attaque, statuts, fin de combat |
| `effects/` | bibliothèque d'effets (auras, à chaque frappe, début de combat, production, conversions, vols) |
| `stats/` | stats effectives d'un bâtiment selon sa position, les auras, son niveau, ses modificateurs et les reliques |
| `ai/` | génération des royaumes adverses (V1) |

Ordre de résolution d'un tick :
1. production de ressources ;
2. tic des statuts ;
3. cooldowns réduits de dt, en tenant compte de Siège, Ferveur et Étourdissement ;
4. résolution des bâtiments prêts, dans un ordre stable (royaume A puis B, puis par position) : paiement puis action ;
5. vérification de la fin du combat.

## apps/web : client (Next.js)
- **App Router**. Le jeu tient dans une route client (`"use client"`), sans rendu serveur pour le plateau. Les pages statiques (accueil, aide) bénéficient de Next.
- **Three.js** dans un composant client qui gère son propre canvas, comme le fait déjà Lucko. Le plateau 3D du prototype (`jeu/index.html` du dossier local PocketKingdom) sera porté ici :
  - caméra orthographique ;
  - GLB chargés via `GLTFLoader` et mis en cache ;
  - mise à l'échelle sur l'empreinte (`Box3.setFromObject(obj, true)`) ;
  - ombres PCF.
- **GSAP** pour les animations d'interface : chiffres flottants, boutique, transitions.
- **État** : un store léger (Zustand) qui contient l'état sérialisable du moteur. Les actions passent par les fonctions du moteur.
- **Entrées** : pointer events, qui couvrent souris et doigt ; glisser-déposer ; rotation au bouton ou avec la touche R.
- **Sauvegarde** : IndexedDB en V1, synchronisation via l'API en V2.
- **PWA** installable ; GLB d'environ 1 Mo maximum ; au plus 54 instances sur le plateau.
- **Compatible Capacitor** : le client de jeu doit pouvoir être exporté en statique (`output: 'export'`) ; pas de dépendance au rendu serveur pour l'écran de jeu.

## apps/api : serveur (V2, NestJS comme Lucko)
- NestJS + Prisma (adapter pg) + Postgres ; Better Auth pour les comptes ; Swagger/OpenAPI, d'où est généré `@kingsplot/api-client`.
- **Méta côté serveur** : Renommée, niveaux, déblocages ; les coffres sont tirés côté serveur pour éviter la triche.
- **Ghosts** : en fin de manche, le client envoie un snapshot du royaume. Le matchmaking renvoie un snapshot au même numéro de manche et de niveau proche.
- **Validation** : rejeu du combat avec `@kingsplot/engine`.
- **pg-boss** pour les tâches de fond (purge des ghosts, saisons) ; **socket.io** pour le 1v1 en direct, plus tard.

## Tests et CI
- Moteur : tests unitaires par effet, plus des tests de propriétés : aucune ressource négative, aucun PV au-dessus du max, et une même seed redonne le même journal.
- Données : validation zod et contrôle « JSON à jour » dans la CI.
- `tools/balance` produit des rapports CSV et HTML (winrate par bâtiment et par faction, DPS effectif comparé au théorique), utilisés dans la session d'équilibrage.
- CI GitHub Actions copiée de Lucko : `biome ci`, typecheck, test, build web (plus build api en V2).

## Jalons
1. **M0 — Socle** : monorepo pnpm + Turbo + Biome + lefthook (copié de Lucko), `packages/data` (build xlsx → JSON), CI.
2. **M1 — Moteur de combat** : grille, stats, 15 à 20 bâtiments représentatifs (attaque, production, aura, statut, coût en deux ressources), journal d'événements, tests.
3. **M2 — Run jouable en 2D** : boutique, Sceaux, vies, placement sur parcelles, adversaires générés ; rendu 2D simple (cases colorées) pour valider le gameplay.
4. **M3 — Plateau 3D** : intégration des GLB, animation du journal de combat, mobile et PWA.
5. **M4 — Tout le contenu** : 113 bâtiments, reliques, modificateurs, évolutions, fusions.
6. **M5 — Méta locale** : Renommée, coffres, niveaux, déblocages.
7. **M6 — API** : NestJS, comptes, méta côté serveur, ghosts ; déploiement Dokploy.
