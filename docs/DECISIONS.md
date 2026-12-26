# KingsPlot — Journal des décisions

Format : ID · décision · raison · statut (✅ actée, 🟡 proposée, à confirmer).

## Design

| ID | Décision | Raison | Statut |
|---|---|---|---|
| G-01 | Thème médiéval « petit royaume » ; noms de contenu en anglais ; bâtiments inspirés d'Age of Empires II | thème lisible, grande variété de bâtiments, cohérent pour l'export | ✅ |
| G-02 | Grille 9×6 (format Backpack Brawl mobile) | tient en portrait sur mobile | ✅ |
| G-03 | Uniquement des bâtiments, pas d'unités | cohérence avec la grille et le placement | ✅ |
| G-04 | Parcelles = « sacs » : on achète de la place, on la place et on la déplace avec ses bâtiments | équivalent des sacs de Backpack Battles, et ajoute un choix de placement | ✅ |
| G-05 | Combat automatique : cooldown par bâtiment, précision, critique, dégâts min–max (modèle Backpack Battles) | profondeur avec des règles simples | ✅ |
| G-06 | 4 ressources de combat (Nourriture, Or, Bois, Pierre) consommées à chaque déclenchement et produites pendant le combat | équivalent de l'endurance de Backpack Battles ; crée la tension entre économie et force | ✅ |
| G-07 | Un bâtiment peut coûter deux ressources ; il ne se déclenche que s'il peut payer les deux | identité des Épiques et Légendaires | ✅ |
| G-08 | Monnaie de run séparée (Sceaux) pour acheter, relancer, réserver et revendre | sépare l'économie de boutique de l'économie de combat | ✅ |
| G-09 | Run à vies : 5 vies, 10 victoires | tolère les combats perdus sur un mauvais tirage | ✅ |
| G-10 | Méta : contenu à débloquer, bonus permanents, niveaux de bâtiment permanents avec coffres (modèle Clash Royale) | rétention ; Léo accepte la progression verticale | ✅ |
| G-11 | 4 factions (Couronne, Nains, Elfes, Nécropole), environ 12 bâtiments chacune, plus des neutres | variété de builds, rejouabilité | ✅ |
| G-12 | Fusion de doublons (niveaux 2 et 3) en plus des évolutions par recette ; les multiplicateurs par niveau sont fixés par la session équilibrage | donne de la valeur à la réserve et des choix en boutique ; garde les Communs utiles en fin de run | ✅ |
| G-13 | Solo d'abord (adversaires générés), asynchrone ensuite (ghosts), 1v1 en direct plus tard | réduit le périmètre du MVP | ✅ |
| G-14 | Combat : 100 PV de base par royaume, 60 s maximum ; valeurs de départ, à revoir pendant les tests | permet de jouer et de tester les premiers combats ; la règle de fin au temps limite reste ouverte (GDD §9) | ✅ |
| G-15 | Chaque bâtiment a un effet propre (attaque, soin, Armure, production, statut ou PV) en plus de son éventuelle aura : plus aucun bâtiment ne sert seulement à renforcer ses voisins | la place sur la grille est limitée ; un soutien pur ne valait rien seul (gain de victoires proche de 0 en simulation) ; modèle Backpack Battles, où chaque objet sert seul et mieux en synergie | ✅ |
| G-16 | Départ : Village Square 3×3 avec une Ferme et un Lumber Camp déjà posés (6 cases libres, comme avant), pour le joueur seulement ; ces deux bâtiments se revendent comme les autres. Les adversaires partent sans ce kit (Village Square 3×2 vide) | en simulation, la famine (déclenchements sautés faute de ressources) passe de 7 % à 3 % sans changer la difficulté contre des adversaires aux mêmes règles ; garantir un producteur dans la caravane retirait un vrai choix et faisait moins bien. Révisée le 2026-12-07 (Léo, simulation `depart-kit-vs-producteur`) : donner aussi le kit à l'adversaire annulait le gain (runs gagnées ≈ 11 % contre ≈ 31 % s'il est réservé au joueur) ; avec la réserve d'adversaires régénérée sans kit, le joueur automatique passe de 27 % à 38 % de runs gagnées. Pas de bâtiment invendable | ✅ |
| G-17 | Adversaires solo tirés d'une réserve de royaumes prêts (`opponents.json`, généré par `tools/balance`), joués avec les mêmes règles que le joueur ; élite = gagnant de la manche précédente ; générateur au hasard en secours avec un budget d'élite ×1,15 | le générateur au hasard dépensait tout le budget sans payer parcelles ni relances et construisait sur tout le plateau (≈ 9 cases occupées en manche 3 contre 6) ; avec la réserve, environ une défaite sur deux par manche, un peu plus contre les élites ; prépare les ghosts de la V2 | ✅ |
| G-18 | Déroulé : la run reste une suite de combats (10 victoires, 5 vies) ; des événements aléatoires (≈ 3 par run, 2 ou 3 choix dont un sûr) apportent la variété ; pas de carte à la Slay the Spire ni de carrefour | garde des parties courtes et le format des ghosts ; la boutique à chaque manche ferait doublon avec les cases marchand et repos d'une carte | ✅ |
| G-19 | Parcelles en boutique : une parcelle neutre (sans bonus) toujours proposée, une seconde (rareté normale) une fois sur deux ; 4 parcelles neutres ajoutées (P19–P22) | en simulation, une offre de parcelle aléatoire (0 à 3) bloque plus souvent le joueur faute de place (43 à 49 % des manches contre 37 %) ; la neutre garantie donne le meilleur résultat (32 %, 4,0 victoires par run contre 3,6) pour moins de Sceaux dépensés en parcelles | ✅ |
| G-20 | Rythme et difficulté : PV de base selon la manche (40 en manche 1, +10 par manche, 100 au plus) ; **embrasement** à partir de 30 s (+2 Brûlure par seconde aux deux royaumes) ; élites tirées parmi les royaumes plus forts que la moyenne de leur propre manche ; réserve d'adversaires choisie d'après la force mesurée de chaque royaume ; les Bosquets grandissent sur place, sans prendre de case | rapport du simulateur : 82 % des combats de la manche 1 allaient à la limite de 60 s, et baisser les PV seul en laissait près de 30 % (royaumes sans attaquant ou soins trop forts) ; les élites n'étaient pas plus dures que les autres manches ; les liens avec les Bosquets ne servaient à rien faute de croissance. Demandé par Léo le 2026-12-25 ; remplace « aucune mort subite » et précise G-14 et G-17 | ✅ |
| G-21 | Soldes : chaque offre nouvelle a 10 % de chance d'être à moitié prix, arrondi au Sceau supérieur | demandé par Léo le 2026-12-26, comme dans Backpack Battles : une bonne surprise qui fait changer de plan | ✅ |
| G-22 | Recettes : deux ingrédients qui se touchent fusionnent après le combat ; l'évolution arrive **un niveau au-dessus** du meilleur ingrédient ; recettes visibles dans la fiche ; une chance sur deux que la caravane apporte l'ingrédient manquant. Chiffres des 14 évolutions ajoutés à l'onglet Évolutions, provisoires là où le texte d'effet ne dit rien (coûts, précision, critique) | demandé par Léo le 2026-12-26 ; au même niveau, l'évolution ne gagnait pas plus que ses deux ingrédients séparés (13 recettes mesurées) ; cachées, les recettes n'arrivaient qu'une fois sur deux parties. Remplace « recettes cachées » du GDD §4 | ✅ |
| G-23 | **Le bastion**, second mode de jeu au choix au lancement : tenir 10 vagues ; les PV perdus le restent ; boss aux vagues 5 et 10, connu à l'avance, qui donne une relique ; entre deux vagues, une seule chose (réparer 45 %, relique, ou 6 Sceaux) ; une chute permise, jamais à la dernière vague ; une égalité compte comme une chute ; pas d'événement | demandé par Léo le 2026-12-26 après l'essai au labo ; les vagues ordinaires viennent de deux manches plus tôt, ce qui donne 43 % de réussite au joueur simulé, comme la campagne (44 %) | ✅ |

## Technique

| ID | Décision | Raison | Statut |
|---|---|---|---|
| D-01 | Même stack que Lucko : pnpm + Turborepo, TypeScript ~6, Node ≥ 22, Biome, lefthook, Vitest, CI GitHub Actions, Docker + Dokploy | réutiliser la stack et l'outillage déjà maîtrisés | ✅ |
| D-02 | Client en Next.js 16 + React 19, plateau en Three.js dans un composant client (comme Lucko), GSAP pour l'animation d'interface | stack de Lucko ; prototype déjà en Three.js | ✅ |
| D-03 | Moteur de règles en TS pur, déterministe (RNG seedé, pas fixe de 100 ms), qui produit un journal d'événements | rejouable, testable, réutilisable côté serveur et simulateur | ✅ |
| D-04 | Contenu piloté par les données : le tableur xlsx est la source de vérité, compilé en JSON validé ; effets = bibliothèque paramétrée en code | équilibrage sans toucher au code ; les effets complexes restent typés | ✅ |
| D-05 | Sauvegarde locale (IndexedDB) en V1 ; API NestJS + Prisma + Postgres + Better Auth en V2, client généré depuis l'OpenAPI (comme Lucko) | MVP hors ligne, puis même backend que Lucko | ✅ |
| D-06 | Assets 3D : image trois-quarts face (Z-Image Turbo) → TRELLIS.2 → gltf-transform (≈ 1 Mo/GLB) | meilleure qualité constatée ; Pixal3D déformait les modèles depuis la vue isométrique | ✅ |
| D-07 | Reliques en icônes 2D, pas en 3D | affichées dans l'interface seulement | ✅ |
| D-08 | Caméra orthographique | lisibilité de la grille | ✅ |
| D-09 | Mobile : navigateur et PWA d'abord ; si les stores deviennent un objectif, emballer le client web avec Capacitor (pas Expo) | un seul client à maintenir ; Capacitor réutilise tel quel le plateau Three.js et l'interface DOM, alors qu'Expo imposerait de refaire l'interface en composants natifs | ✅ |
| D-10 | Modèles 3D (GLB) stockés dans le dossier `models/` d'un bucket MinIO, pas dans git ; en local, RustFS (compatible S3, comme Lucko) | ≈ 113 fichiers d'environ 1 Mo régénérés souvent : ils alourdiraient l'historique git ; le client les charge par URL publique | ✅ |
| D-11 | Interface en français et en anglais : textes d'interface dans `apps/web/src/i18n` (français de référence, l'anglais doit avoir les mêmes clés), contenus du jeu traduits dans l'onglet « Traductions » du tableur, compilés en `texts.json` ; langue du navigateur par défaut, réglable dans Options | une seule source pour le contenu (le tableur) ; pas de dépendance i18n pour une application entièrement côté client | ✅ |

## Abandonné (pour mémoire)
- Sprites 2D isométriques ou de face assemblés : murs en diagonale, éclairage incohérent à la rotation.
- img2img sur maquettes grises : rendu de mauvaise qualité.
- Checkpoints SDXL (Illustrious) : incohérents d'une image à l'autre.
- Rendu de sprites via Blender : remplacé par la 3D temps réel.
- Unités (Ballista, Catapult) : remplacées par des bâtiments (Ballista Tower, Bastion).
- Or, bois, pierre comme monnaies d'achat : remplacés par les Sceaux ; ce sont maintenant des ressources de combat.

## Répartition du travail
- **Session « équilibrage + assets »** : chiffres du tableur, prompts, génération ComfyUI, modèles 3D.
- **Sessions d'implémentation** (ce dépôt) : code. Elles ne modifient pas les valeurs d'équilibrage sans le signaler ; elles signalent les incohérences de données.
