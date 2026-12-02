# KingsPlot — consignes pour Claude

- Lire `docs/GDD.md`, `docs/ARCHITECTURE.md` et `docs/DECISIONS.md` avant de coder.
- Les chiffres (stats, prix, coûts, effets) viennent de `design/Royaume de poche.xlsx` : ne pas les coder en dur ; passer par `packages/data` (généré par `scripts/build-data.ts`).
- L'équilibrage et les assets sont gérés dans une autre session. Ne pas modifier les valeurs du tableur sans le signaler ; signaler les incohérences de données.
- Le moteur (`packages/engine`) reste en TypeScript pur et déterministe : pas de DOM, pas de `Math.random`, pas d'horloge réelle.
- Langue : documentation et échanges en français ; identifiants de code et noms de contenu en anglais.
