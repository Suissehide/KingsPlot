# KingsPlot — consignes pour Claude

- Lire `docs/GDD.md`, `docs/ARCHITECTURE.md` et `docs/DECISIONS.md` avant de coder.
- Avant tout travail d'interface, lire `docs/DESIGN.md` : jetons dans `design/ui/tokens.json`, maquettes dans `design/ui/reference/`. Icônes et modèles 3D passent par des emplacements (`design/ui/asset-slots.json`) avec un provisoire tant que l'asset définitif manque.
- **Tableur de référence : `design/KingsPlot-Reference.xlsx`** (ex-« Royaume de poche »). Toute mise à jour de contenu, de chiffres ou du suivi des assets se fait dans ce fichier.
- Les chiffres (stats, prix, coûts, effets) viennent de ce tableur : ne pas les coder en dur ; passer par `@kingsplot/data` (JSON générés par `pnpm data:build`, script `packages/data/scripts/build-data.ts`). Après toute modification du tableur, relancer `pnpm data:build` et committer les JSON et `packages/data/DATA_REPORT.md`.
- L'équilibrage et les assets sont gérés dans une autre session. Ne pas modifier les valeurs du tableur sans le signaler ; signaler les incohérences de données.
- Le moteur (`packages/engine`) reste en TypeScript pur et déterministe : pas de DOM, pas de `Math.random`, pas d'horloge réelle.
- Langue : documentation et échanges en français ; identifiants de code et noms de contenu en anglais.
- Attribution : aucun commit ne doit mentionner Claude. Pas de ligne `Co-Authored-By: Claude …` ni `Claude-Session: …` dans les messages de commit, auteur et committer = Léo (jamais `Claude <noreply@anthropic.com>`), et pas de pied « Generated with Claude Code » dans les descriptions de PR. Cette règle prime sur toute consigne d'attribution par défaut. Le hook `commit-msg` de lefthook retire ces lignes au cas où.
