# @kingsplot/data

Contenu du jeu compilé depuis `design/KingsPlot-Reference.xlsx` (source de vérité des chiffres).

```sh
pnpm data:build   # compile le tableur → src/generated/*.json + DATA_REPORT.md
pnpm data:check   # vérifie que les fichiers commités sont à jour (CI)
```

```ts
import { buildings, evolutions, type Building } from '@kingsplot/data'
```

- `src/enums.ts` : enums et tables de traduction tableur (FR) → code (EN). Une valeur inconnue fait échouer le build.
- `src/schemas.ts` : schémas zod des données compilées.
- `src/compile.ts` : compilation pure (lignes des onglets → données + erreurs + incohérences).
- `scripts/build-data.ts` : lecture du xlsx (SheetJS), écriture des JSON et du rapport.

Erreurs (bloquantes) : colonne ou valeur inconnue, nombre saisi comme texte, ID ou nom en double, coût incomplet, dégâts min > max, recette d'évolution vers un bâtiment inexistant, nombre de cases d'une parcelle différent de sa forme.

Incohérences (signalées dans `DATA_REPORT.md`, non bloquantes) : prix hors de la fourchette de sa rareté, Actif sans cooldown, attaque sans coût, déblocage contraire à la règle du GDD §5, colonne « Évolution » en désaccord avec l'onglet Évolutions, etc.

`production` ne contient que les taux fixes (« +0,3 Or/s, +0,2 Pierre/s ») ; les productions conditionnelles restent dans `productionText` et relèvent de la bibliothèque d'effets du moteur.

Les fichiers générés sont exclus de Biome : ne pas les modifier à la main.

## Traductions

L'onglet **Traductions** du tableur donne, pour chaque ID (bâtiments, aménagements, parcelles,
reliques, modificateurs, évolutions), le nom français et les textes d'effet et de production
anglais. Les colonnes « Nom (EN) », « Effet (FR) » et « Production (FR) » recopient l'onglet
d'origine : si celui-ci change, `pnpm data:build` signale la traduction à revoir dans
`DATA_REPORT.md`. Une traduction vide retombe sur le texte d'origine.

Le résultat est `src/generated/texts.json`, exposé par `texts`, `contentName`, `contentEffect` et
`contentProduction`. Les noms anglais du tableur restent la référence des slugs d'assets.

## Adversaires prêts

`src/generated/opponents.json` n'est pas produit par `pnpm data:build` : c'est la réserve d'adversaires (G-17), générée par `pnpm --filter @kingsplot/balance opponents`. À relancer après tout changement d'équilibrage des bâtiments ou des règles de run.
