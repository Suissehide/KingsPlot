# KingsPlot

Autobattler roguelike sur navigateur (desktop et mobile), dans l'esprit de Backpack Battles : on construit un petit royaume médiéval sur une grille de 9×6, puis il se bat tout seul.

- [Game Design Document](docs/GDD.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Décisions](docs/DECISIONS.md)
- [Pipeline d'assets](docs/ASSETS.md)
- [Design d'interface](docs/DESIGN.md) : jetons, composants, écrans, maquettes de référence dans [`design/ui/`](design/ui/)
- [Exploitation : déploiement Dokploy, stockage MinIO](docs/exploitation.md)
- Contenu et équilibrage : [`design/KingsPlot-Reference.xlsx`](design/KingsPlot-Reference.xlsx) : **tableur de référence**, source de vérité des chiffres et du suivi des assets

Statut : socle (M0) et premier moteur de combat (M1) en place ; client web à construire (M2).

## Structure

```
apps/web/          @kingsplot/web : client Next.js 16 (React 19, Three.js à venir)
packages/data/     @kingsplot/data : tableur xlsx → JSON validé par zod
packages/engine/   @kingsplot/engine : moteur de règles déterministe (TS pur)
deploy/            stack Docker locale, Dockerfile du client, compose Dokploy
scripts/           sync-models.mjs : envoi des modèles 3D vers MinIO
design/            tableur de contenu
docs/              conception et exploitation
```

## Démarrer

Prérequis : Node ≥ 22 (voir `.nvmrc`), pnpm via Corepack (`corepack enable`), et Docker pour le stockage des modèles 3D.

```sh
pnpm install                 # installe aussi les hooks Git (lefthook)
cp .env.example .env
pnpm storage:up              # stockage S3 local (bucket kingsplot), console sur http://localhost:9001
pnpm dev                     # client sur http://kingsplot.localhost:3020
```

Les modèles 3D ne sont pas dans le dépôt : ils vivent dans le dossier `models/` du bucket (MinIO en production). Pour en avoir en local, déposer les `<slug>.glb` dans `assets/models/` (ignoré par git) puis lancer `pnpm models:sync`.

## Scripts

| Commande | Rôle |
|---|---|
| `pnpm dev` | lance le client et recompile les packages |
| `pnpm build` / `pnpm typecheck` / `pnpm test` | build, typage et tests de tout le monorepo (Turborepo) |
| `pnpm check` / `pnpm check:fix` | Biome : lint + format |
| `pnpm data:build` / `pnpm data:check` | régénère les JSON depuis le tableur / vérifie qu'ils sont à jour |
| `pnpm storage:up` / `pnpm storage:down` | démarre / arrête le stockage S3 local |
| `pnpm docker:up` / `pnpm docker:down` | stockage + client en conteneurs, image de production (http://localhost:3020) |
| `pnpm models:sync` | envoie les GLB nouveaux ou modifiés vers le bucket (`-- --dry-run` pour voir sans envoyer) |

## Contribuer

- Les commits suivent [Conventional Commits](https://www.conventionalcommits.org/fr/) (vérifié par le hook `commit-msg`), par exemple `feat(engine): résoudre un tick`. Biome formate les fichiers indexés avant chaque commit.
- La CI (GitHub Actions) lance `biome ci`, le contrôle des données, le typecheck, les tests, le build, et construit l'image Docker du client.
- Après une CI verte sur `main`, le déploiement de staging part tout seul sur Dokploy ; la production se lance à la main (voir [exploitation](docs/exploitation.md)).
