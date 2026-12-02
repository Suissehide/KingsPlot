# KingsPlot

Autobattler roguelike sur navigateur (desktop et mobile), dans l'esprit de Backpack Battles : on construit un petit royaume médiéval sur une grille de 9×6, puis il se bat tout seul.

- [Game Design Document](docs/GDD.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Décisions](docs/DECISIONS.md)
- [Pipeline d'assets](docs/ASSETS.md)
- Contenu et équilibrage : [`design/Royaume de poche.xlsx`](design/) (source de vérité des chiffres)

Statut : conception terminée, implémentation à démarrer (jalon M0, voir l'architecture).

## Démarrer

Prérequis : Node ≥ 22 (voir `.nvmrc`) et pnpm via Corepack (`corepack enable`).

```sh
pnpm install      # installe aussi les hooks Git (lefthook)
pnpm check        # Biome : lint + format (pnpm check:fix pour corriger)
pnpm typecheck
pnpm test
pnpm build
```

Les commits suivent [Conventional Commits](https://www.conventionalcommits.org/fr/) (vérifié par le hook `commit-msg`), par exemple `feat(engine): résoudre un tick`.
