# Run, boutique et méta : règles provisoires

Le GDD laisse à l'équilibrage les valeurs de la run et de la méta (§9) et le design laisse des écarts à arbitrer (DESIGN.md §10). Pour avoir une run jouable de bout en bout, le moteur (`packages/engine/src/run/`, `ai/`) applique les suppositions ci-dessous. Elles sont regroupées dans `RUN_RULES` (`run/rules.ts`) et `META_RULES` (`run/meta.ts`) pour être remplacées d'un coup par les valeurs du tableur.

## Run

| Sujet | Supposition | Source |
|---|---|---|
| Sceaux de départ | 10 | GDD : « quelques Sceaux » |
| Revenu de fin de manche | 5 + numéro de manche (plafonné à +5) + 2 si victoire | non fixé |
| Vies, victoires | 5 vies, 10 victoires | GDD §2.1 |
| Mode Bastion | 10 vagues, 2 vies, donc une chute permise (le bonus permanent de vie en ajoute une) ; repos de 20 % des PV après une vague (50 % après un boss, vagues 5 et 10) ; campement : réparer 45 %, relique ou 6 Sceaux ; après une chute, on repart à 50 % (`RUN_RULES.bastion`) | G-23 |
| Égalité | ni victoire ni vie perdue | non fixé |
| Caravane | 5 bâtiments (faction choisie + neutres, débloqués) et 1 parcelle | GDD §7 : 5 emplacements |
| Rareté par manche | Communs surtout au début, Légendaires à partir de la manche 6 (`rarityWeights`) | non fixé |
| Soldes | 10 % de chance par offre nouvelle, moitié prix arrondie au Sceau supérieur (`saleChance`) ; une offre épinglée garde son prix | G-21 |
| Recettes | au début de la manche suivante, deux ingrédients posés qui se touchent deviennent leur évolution, un niveau au-dessus du meilleur (3 au plus), à la place qui recouvre le plus leurs cases ; sans place, rien ne change (`evolve`) | GDD §4, G-22 |
| Ingrédient attendu | une chance sur deux par caravane que la dernière offre de bâtiment complète une recette commencée (`recipeOfferChance`) | G-22 |
| Évolution : prix, niveau permanent, fragments | prix cumulé des ingrédients (pour la revente) ; meilleur niveau permanent des deux ; ses fragments vont à ses ingrédients | non fixé |
| Relance | 1 Sceau, +1 par relance dans la manche | GDD §2.2 |
| Épingler | 1 Sceau, l'offre reste une manche au même prix | GDD §2.2 (le design la montre gratuite) |
| Réserve royale | 2 emplacements hors plateau, +1 avec le bonus permanent | design (le GDD parle d'un bonus « +1 emplacement de réserve ») |
| Revente | 50 % du prix, par exemplaire fusionné | GDD §2.2 |
| Fusion | lâcher un bâtiment sur un exemplaire identique de même niveau : niveau 2 puis 3, +50 % de stats par niveau | GDD §4, G-12 |
| Parcelles | on ne construit que dessus ; déplacer une parcelle déplace ses bâtiments ; une parcelle occupée ne pivote pas ; la Village Square ne se vend pas | GDD §2.3 |
| Effets des parcelles | appliqués en combat et en boutique (`effects/plots.ts`) aux bâtiments entièrement posés dessus ; Enchanted Glade fait grandir les Bosquets une case de plus par manche | GDD §2.3, onglet Terrains |
| Élites | une manche sur 3 ; royaume plus fort que la moyenne de la manche ; une victoire d'élite propose 3 reliques | GDD §4, §6 |
| Adversaires | faction au hasard, achats au hasard avec le budget qu'un joueur aurait eu, doublons fusionnés, placement au hasard | GDD §6 (V1) |
| Embrasement | à partir de 30 s, +2 Brûlure par seconde aux deux royaumes ; limite de sécurité à 60 s | G-20 |
| PV de base | 40 en manche 1, +10 par manche, 100 au plus (`kingdomHp`) | G-20 |
| Bosquets | un Bosquet posé grandit d'une case par manche, sur place (4 au plus) ; ×2 près d'une Moon Spring, +1 case max par Elven Gardens adjacent | G-20 |

Reliques prises en charge : 23 sur 33 (`effects/relics.ts`). Les autres ne sont pas proposées tant que leur mécanique manque : Kingdom Map (grille plus large), Cornerstone, Eternal Torch, Architect's Blueprint (les recettes sont déjà visibles), Moonstone, Hunting Horn, Mortar and Pestle, Veteran's Medallion, Censer, Golden Bell.

Pas encore dans la run : modificateurs, aménagements, paliers de tags, boss.

## Méta

| Sujet | Supposition |
|---|---|
| Renommée | 10 par victoire, +30 si la run est gagnée |
| Coffre | 3 fragments par victoire, répartis entre les bâtiments du royaume final ; à partir de 5 victoires, un bâtiment « Renommée » débloqué |
| Niveaux permanents | du niveau n à n + 1 : 2n fragments et 10n Renommée, jusqu'au niveau 10, +5 % de stats par niveau (GDD §5) |
| Royaumes | Couronne d'office ; Nains, Elfes, Nécropole à 250 Renommée chacun |
| Bâtiments « Renommée » | Rare 40, Épique 80, Légendaire 150 |
| Bonus permanents | Sceaux de départ (+1, 3 rangs), vies (+1, 1 rang), réserve (+1, 2 rangs), stock de départ de chaque ressource (+2, 3 rangs) ; le prix monte avec le rang |

La sauvegarde (run en cours, méta, options) est locale, dans IndexedDB (D-05).

## Écrans de la v1 (`apps/web`)

| Écran | Route | Ce qui manque encore |
|---|---|---|
| Menu, choix du royaume | `/`, `/run/new` | — |
| Construction | `/run` | — (pièce en main : aperçu chiffré de ce qu'elle changerait, sous le domaine et dans « Ta ville ») |
| Combat | `/run` | les parcelles ne sont pas dessinées sous les bâtiments |
| Résultat de manche, reliques | `/run` | — |
| Pause | `/run` (Échap ou bouton) | — |
| Fin de run, coffre | `/run/end` | pas d'animation d'ouverture du coffre |
| Royaume (collection, bonus, codex) | `/kingdom` | — |
| Options | `/options` | pas encore de son ; « Qualité 3D » absente (pas de 3D) |

Commandes de la construction : glisser un chariot, un bâtiment ou une parcelle, ou cliquer pour prendre puis cliquer pour poser. R pivote, Échap lâche la pièce (ou ouvre la pause), C lance le combat. Lâcher sur un exemplaire identique de même niveau fusionne. Le marchand rachète à 50 %.
