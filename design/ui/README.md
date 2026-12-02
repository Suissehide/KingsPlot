# design/ui

Export du design d'interface de KingsPlot. La spécification est dans [`docs/DESIGN.md`](../../docs/DESIGN.md).

- `tokens.json` : jetons d'interface (source de vérité). `tokens.css` : les mêmes en variables CSS `--kp-*`.
- `icons/placeholders.svg` : sprite d'icônes provisoires, à remplacer au fil de l'arrivée des icônes définitives.
- `asset-slots.json` : emplacements d'assets (symbole provisoire, chemin définitif).
- `reference/*.html` : maquettes statiques autonomes ; `reference/png/` : aperçus.

Les maquettes servent à inspecter tailles, couleurs et états. Leur HTML n'est pas du code à reprendre, et leurs chiffres sont des exemples : les valeurs du jeu viennent de `@kingsplot/data`.
