# KingsPlot — Design d'interface

> Spécification de l'interface à implémenter dans `apps/web`. Les maquettes de référence sont dans `design/ui/reference/` (une page HTML autonome et un aperçu PNG par écran). Les jetons sont dans `design/ui/tokens.json`. Les icônes et les modèles 3D définitifs arrivent plus tard : le §7 dit comment coder dès maintenant sans les attendre.

Canevas de travail : <https://claude.ai/artifact/8sYLueKLs2UtXqicGdhrog>

## 1. Principes

1. **Le monde d'abord.** L'écran de jeu est une carte continue, en aplats : le domaine, la forêt (zones verrouillées), la route de la caravane, la rivière entre les deux royaumes. L'interface se pose sur la carte, pas dans des panneaux qui l'entourent.
2. **Tout se manipule.** Acheter, vendre, stocker, déplacer : glisser-déposer. Pendant le geste, les destinations possibles s'allument.
3. **Encre et laiton.** Cadres à double filet, coins ornés d'un losange de laiton, rubans à encoches pour les actions majeures, plaques gravées pour le reste. Aplats de couleur : pas de dégradé ni de texture sur les panneaux et les boutons.
4. **Le détail au survol.** La carte reste lisible ; les chiffres complets d'un bâtiment vivent dans l'aperçu au survol (appui long sur mobile).
5. **Jamais la couleur seule.** Rareté = couleur + sceau + libellé ; ressource = jeton + icône ; bonus = coche ou cadenas.

## 2. Fichiers

| Fichier | Rôle |
|---|---|
| `design/ui/tokens.json` | Source de vérité des jetons (couleurs, typo, rayons, ombres, tailles de case). Les clés suivent les identifiants de `@kingsplot/data` (`food`, `crown`, `legendary`, `combatStart`…). |
| `design/ui/tokens.css` | Les mêmes jetons en variables CSS `--kp-*`, générées depuis le JSON. |
| `design/ui/icons/placeholders.svg` | Sprite de 72 symboles provisoires (icônes d'action, compteurs, bannières, reliques, ornement de coin). |
| `design/ui/asset-slots.json` | Liste des emplacements d'assets : symbole provisoire et chemin de l'asset définitif. |
| `design/ui/reference/*.html` | Maquettes autonomes (styles en ligne), ouvrables dans un navigateur pour inspecter tailles et couleurs. |
| `design/ui/reference/png/*.png` | Aperçus des maquettes. |
| `design/ui/logo/emblem.svg` | Emblème du logo (2026-12-20) : une couronne d'or en perspective isométrique, comme la parcelle de 3×3 cases sur laquelle elle est posée. Copié dans `apps/web/public/logo/emblem.svg` (menu) et `apps/web/src/app/icon.svg` (favicon) ; `apple-icon.png` le pose sur un fond prairie. Le mot-symbole reste en texte : « Kings » en `ui.textOnMap`, « Plot » en `ui.brassLight`, police Grenze Gotisch 700 (réservée au logo, variable `--font-logo`). `proposition-{A,B,C}.svg` gardent les pistes étudiées (B retenue). |

Les maquettes sont des références visuelles statiques : ne pas reprendre leur HTML tel quel. Les chiffres affichés sont des exemples ; les vraies valeurs passent par `@kingsplot/data` et le moteur.

## 3. Jetons

Voir `tokens.json` pour les valeurs. Familles :

- `color.world`, `color.terrain` : la carte et les cases.
- `color.ui` : encre, parchemin, laiton, textes.
- `color.action` : rubans et plaques. `primary` (Combattre, Lancer), `buy` (Acheter, valider), `reroll` (Nouvelle caravane), `neutral`, `danger`, `disabled`.
- `color.feedback` : dépôt valide ou impossible, bonus actif, alerte, valeur modifiée.
- `color.resource`, `color.currency`, `color.rarity`, `color.faction`, `color.stat`, `color.trigger`, `color.status`.
- `font` : Cinzel (titres, boutons, noms, chiffres ; graisse 700, capitales lapidaires légèrement espacées) et Spectral (texte). Chiffres alignés (`lining-nums`) partout, tabulaires où une valeur change : `font-variant-numeric: lining-nums tabular-nums` (Spectral a des chiffres elzéviriens par défaut).
- `board` : tailles de case par écran et inclinaison du champ de bataille.

Texte posé sur la carte : crème `color.ui.textOnMap` avec le liseré `shadow.onMapText`, un contour net d'1 px sans ombre portée ni flou (Léo, 2026-12-20 : pas d'ombre sous un texte clair bordé posé sans fond). Texte sur parchemin : encre `color.ui.ink`, sans liseré.

## 4. Composants d'interface

Référence visuelle : `ds-composants-ui.html`, `ds-fondations.html`.

| Composant | Description | États |
|---|---|---|
| `RibbonButton` | Ruban à encoches aux deux bouts, losange de chaque côté du libellé. Réservé à l'action majeure de l'écran (hauteur ≥ 64). | normal, survol, enfoncé, désactivé |
| `PlateButton` | Plaque gravée à coins droits, filet intérieur. Peut porter une icône et un coût en Sceaux. | idem ; couleur par intention |
| `RoundButton` | Médaillon brun cerclé de laiton, icône seule (pause, options, vitesse). `aria-label` obligatoire. | normal, actif (vitesse choisie) |
| `Panel` | Parchemin uni, double filet, ornement aux quatre coins (`#ornament-corner`). | — |
| `PanelHeader` | Bande brune entre deux filets de laiton, fanion de couleur, titre en capitales. | — |
| `RibbonTitle` | Grand ruban de titre (« Victoire », « Le royaume est tombé »). | — |
| `Tabs` | Plaques rectangulaires ; l'onglet actif est clair avec un filet de laiton en haut. | actif, inactif |
| `Chip`, `Segmented` | Petites plaques ; l'élément choisi est en laiton avec filet intérieur. | choisi, non choisi |
| `Toggle`, `Slider` | Formes carrées ; poignée de curseur en losange. | — |
| `HudCounter` | Icône + nombre posés sur la carte (manche, vies, victoires, Sceaux, Renommée). | — |
| `ResourceCounter` | Jeton rond de ressource + stock. Rouge si la ressource est à sec. | normal, à sec |
| `HpBar` | Barre incrustée, valeur centrée. | — |
| `ArmorShield` | Bouclier avec la valeur d'Armure. | — |
| `StatusPennant` | Fanion à la couleur du statut : icône + charges. | — |
| `KingdomStandard` | Étendard planté à côté d'un domaine : bannière de faction, nom, `HpBar`, `ArmorShield`, fanions de statut. | — |
| `CombatClock` | Chrono du combat : médaillon de laiton, une graduation par seconde jusqu'à la limite fournie par le moteur, les secondes écoulées au centre ; rouge sur les dix dernières secondes. | normal, fin proche |
| `DropChip` | Pastille posée sur une destination pendant un glisser (« Vendre +3 », « En réserve », « Reposer »). | — |
| `PinButton` | Épingle sur un chariot. | libre, épinglé |
| `BuildingPreview` | Aperçu au survol, voir §4.1. | boutique, posé, combat |
| `CollectionToken` | Jeton rond d'un bâtiment de la collection : niveau permanent, sceau de rareté, barre de fragments. | possédé, sélectionné, prêt à améliorer, verrouillé |
| `RelicNiche` | Niche en arc d'une relique. La rareté tient le cadre de l'arc (`rarity.<r>.frame`, liseré `frameLight`), la clef de voûte (pierre nue, cabochon, gemme taillée, couronne), la lumière de l'alcôve (`cloth`) et la première ligne ; épique et légendaire rayonnent, le légendaire reçoit un reflet unique à l'arrivée. Puis illustration, nom, effet, et en pied catégorie et provenance. | normal, choisie (cadre de laiton, ruban « Choisie », les autres niches reculent), mini (rappel des reliques possédées : arc au cadre de rareté, gemme au sceau) |
| `RewardPlate` | Plaque de récompense : icône, valeur, détail. | — |
| `EventChoiceCard` | Proposition d'un événement : carte-radio avec ses termes (« Tu paies », « Tu reçois », « Tu risques », tirage), voir §4.2. | normale, choisie (double cadre de laiton, losange coché), impossible (filet en tirets, cadenas et raison) |

### 4.1 `BuildingPreview`

Référence : `apercu-survol.html`. Structure fixe, de haut en bas ; une section absente n'est pas affichée :

1. **En-tête** à la couleur `rarity.<r>.frame` : vignette du bâtiment, nom, sceau et libellé de rareté, faction, déclenchement ; à droite la forme (boutique) ou le niveau.
2. **Tuiles de stats** : dégâts, cooldown, DPS (formule de la Légende du tableur). Une valeur modifiée s'affiche en `feedback.modifiedValue` avec la valeur de base barrée au-dessus.
3. **Précision et critique.**
4. **Consommation de ressources** : par ressource, quantité par frappe et équivalent par seconde (`amount / cooldown`).
5. **Effet** : icône + texte (`effectText`), mots-clés colorés.
6. **Bonus de position** : mini-grille 3×3 (bâtiment au centre, source du bonus en vert, emplacement manquant en pointillés) et une ligne par bonus : coche verte si actif, cadenas sinon, valeur à droite. Les lignes viennent de `engine/stats`.
7. **En combat** : barre jusqu'à la prochaine frappe, dégâts infligés, Armure donnée (journal de combat).
8. **Alerte** : ressource ou Sceaux manquants.
9. **Pied** : prix, état épinglé, rappel des gestes.

Ouverture : survol 300 ms sur desktop, appui long sur mobile. Jamais pendant un glisser.

### 4.2 `EventChoiceCard`

Référence : `evenement.html`. Une proposition d'événement ne se résume jamais à son libellé : la carte dit, en clair, ce qui se passe si on la choisit. Les termes sont lus dans les codes d'effet de l'onglet Événements (`apps/web/src/game/event-terms.ts`) et l'état de la run (réserve pleine, bâtiment qui serait cédé) ; aucun texte d'effet n'est écrit à la main dans le tableur.

1. **Libellé** en Cinzel 18, sans le coût entre parenthèses quand il est listé plus bas (« Acheter une babiole (3 Sceaux) » → « Acheter une babiole »). À droite, un losange : vide, puis en laiton coché quand la carte est choisie.
2. **Registre**, une section par camp, chacune avec une marge verticale de 3 px et son intitulé en italique de la même encre :
   - « Tu paies » : marge `feedback.alert` (Sceaux, vie, bâtiment cédé, malus de combat) ;
   - « Tu reçois » : marge `feedback.bonusActive` (bâtiment, parcelle, relique, niveau, bonus de combat, rabais, relances) ;
   - « Tu risques » : marge `ui.inkSoft` (élite forcée).
   Une ligne = un jeton rond de 28 px (cire `currency.seal` pour les Sceaux, cœur pour les vies, `resource.<id>` ou `status.<id>` avec son icône, sinon icône d'action sur parchemin), le texte en Spectral 600, puis en petit la précision (où arrive le cadeau, ce que fait le statut) et en italique la durée (« Au prochain combat », « Pendant les 3 prochains combats »).
3. **Tirage** (`chance`) : une pièce de 22 px coupée à la probabilité (part verte = réussite), l'intitulé (« Une chance sur deux »), puis deux branches « Si ça réussit » (marge verte) et « Sinon » (marge rouge) ; les montants y gardent leur signe (+4, −3).
4. **Sans effet** : « Rien ne change. » en italique.
5. **Impossible** : filet en tirets, contenu à 55 %, cadenas et raison du moteur (`eventChoiceBlocked`) en `feedback.alert` en bas de la carte.

Interaction : les cartes sont des boutons radio (flèches au clavier, focus sur la carte) ; on choisit, puis le `RibbonButton` « Valider ce choix » applique. Un niveau au choix (`levelUp:choose`) ouvre ensuite la liste des bâtiments.

## 5. Composants de jeu

Référence : `ds-composants-jeu.html`, `boutique.html`, `combat.html`.

- **Plateau** (`Board`, Three.js) : grille 9×6 vue du dessus, caméra orthographique. Cases de parcelle selon `color.terrain` ; case ouverte sans parcelle `openCell` ; prochaine extension `soonCell` ; zone verrouillée = forêt du paysage.
- **États d'un bâtiment posé** : normal ; bonus actif (halo clair) ; se déclenche (halo orangé, anneau de cooldown plein) ; en recharge (anneau partiel) ; à court de ressource (désaturé + étiquette « Manque de <ressource> ») ; tenu pendant un glisser (soulevé, incliné, ombre décalée).
- **Chariot** (`Wagon`) : une offre de la boutique. Modèle 3D de trois quarts sur le plateau du chariot, drap à la couleur `rarity.<r>.cloth`, halo de rareté, étiquette de prix, nom, pastille de consommation (« 2 Nourriture + 1 Pierre / 3 s »). États : normal, en solde (étiquette « Solde », prix barré), épinglé (ruban « Épinglé », cales sous les roues), vendu (plateau vide).
- **Marchand** (`MerchantWagon`) : chariot bâché en tête de caravane, « Rachat · 50 % ». Destination de vente.
- **Réserve royale** (`RoyalReserve`) : cour fortifiée vue du dessus avec des emplacements ; compteur « 1/2 ».

## 6. Interactions

Tout passe par les pointer events (souris et doigt). `R` ou un second doigt pivote le bâtiment tenu.

| Geste | Résultat | Moteur |
|---|---|---|
| Chariot → case valide du domaine | achat et placement | `shop` : achat ; `grid` : placement |
| Chariot → Réserve royale | achat et stockage | achat + mise en réserve |
| Domaine → autre case | déplacement | `grid` |
| Domaine ou Réserve → Réserve ou domaine | stockage, ou pose | `run` |
| Domaine ou Réserve → Marchand | vente à 50 % | `shop` : revente |
| Clic sur l'épingle d'un chariot | épingle : l'offre reste à la manche suivante, au même prix | `shop` : réservation |
| « Nouvelle caravane » | relance (1 Sceau, +1 par relance de la manche) | `shop` : relance |
| Survol / appui long | `BuildingPreview` | lecture seule |

Pendant un glisser : cases valides en `dropValidCell`, cases impossibles en `dropInvalidCell`, destinations hors plateau entourées de `dropGlow` avec un `DropChip` qui annonce le résultat (dont le gain de vente). Lâcher hors destination : le bâtiment revient à sa place.

## 7. Icônes et modèles 3D à venir

Coder contre des **emplacements**, pas contre des fichiers. `design/ui/asset-slots.json` liste chaque emplacement avec son symbole provisoire et le chemin de l'asset définitif.

### Icônes

- Un seul composant `<Icon name="pin" />`. Les 54 icônes d'action définitives viennent du jeu [Lucide](https://lucide.dev) (licence ISC, `design/ui/icons/ui/LICENSE-lucide.txt`), trait 2 : sources une par une dans `design/ui/icons/ui/<name>.svg`, sprite `design/ui/icons/ui.svg` copié dans `public/icons/ui.svg` (`design:sync`) et lu par `<use>`, ce qui garde `currentColor`. Une icône encore absente affiche le symbole `#i-<name>` du sprite provisoire.
- Les icônes d'action sont au trait, en `currentColor`, grille 24, trait 2 (style Lucide). Les icônes de compteur (`heart`, `seal`, `trophy`, `renown`) sont pleines et colorées.
- Garder les mêmes identifiants et le même cadrage (24×24, marge de 2) pour les icônes définitives.
- Ressources : jeton rond `color.resource.<id>` + icône. Bannières : `#banner-<faction>`.
- Reliques : `assets/icons/relics/<slug>.png` (512², détouré, cf. `ASSETS.md`). Six illustrations provisoires existent (`#relic-<slug>`) ; pour les autres, afficher l'icône de la catégorie dans la niche.

### Modèles 3D

Un composant `<BuildingModel slug view />` avec trois vues du même GLB, servi depuis le bucket S3 (`kings-plot` sur le MinIO du serveur, `kingsplot` en local) : `${NEXT_PUBLIC_ASSETS_URL}/models/<slug>.glb` (D-10, `apps/web/src/lib/assets.ts`). Les GLB ne sont pas dans le dépôt : en local, `assets/models/` (ignoré par git) est envoyé sur le stockage S3 par `pnpm models:sync`.

| Vue | Où | Rendu |
|---|---|---|
| `board` | plateau (boutique, combat, royaume final) | vue « top-down » de jeu (projection cavalière) : l'emprise au sol reste exactement sur ses cases, la hauteur monte vers le haut de l'écran (0,7 case par unité) et montre la façade ; la vignette dépasse de son emprise vers le haut, une rangée plus basse passe devant |
| `wagon` | chariot de la caravane | trois quarts face ; mini-viewport, ou vignette pré-rendue `thumbs/<slug>.webp` dans le même bucket si 5 viewports coûtent trop cher sur mobile |
| `token` | jeton de collection, en-tête de l'aperçu | vue du dessus, cadrée dans un cercle |

Implémentation (`apps/web/src/lib/model-sprites.ts`, `game/building-model.tsx`) : un seul moteur WebGL hors écran charge chaque GLB une fois (décodeur meshopt), le rend en vignette, puis l'interface pose l'image à la place du bloc provisoire. Pas un contexte WebGL par bâtiment, donc rien de plus lourd sur mobile. Le slug vient du nom anglais du bâtiment (`Ballista Tower` → `ballista-tower`). Sur le plateau, la vignette tourne avec la pièce ; le liseré de faction, le niveau, le sceau et les étiquettes restent par-dessus.

Tant qu'un GLB manque (colonne « Modèle 3D » du tableur ≠ « Intégré au jeu ») : bloc à l'emprise exacte du bâtiment, teinté `color.faction.<id>`, nom en surimpression. Les dessins de bâtiments des maquettes sont des remplaçants de ce type ; ne pas les reproduire.

L'interface ne dépend d'aucune dimension du modèle : la place réservée est l'emprise (`shape`) sur le plateau, un cadre de 128×104 sur un chariot, un cercle de 96 dans un jeton.

## 8. Écrans

Desktop 1440×900 de référence, mise en page fluide. Mobile en portrait 390×844.

| Écran | Maquette | Contenu |
|---|---|---|
| Menu principal | `menu` | logo, Nouvelle run (ruban), Continuer, Royaume, Codex, Options ; le dernier domaine en décor ; Renommée |
| Choix du royaume | `choix-royaume` | quatre étendards (choisi, disponible, verrouillé avec coût en Renommée), conditions de départ |
| Boutique | `boutique` | domaine au centre, caravane sur la route en bas, Réserve royale à gauche, marchand à droite ; HUD : manche, vies, victoires, Sceaux |
| Combat | `combat` | refonte 2026-12-07, la maquette `combat.html` est dépassée : les deux domaines face à face (joueur à gauche, adversaire à droite, même taille de case, enclos 9×6 en pointillés), plus de rivière ; bandeau de cuir en haut avec blason, nom, PV (barres en miroir), Armure et statuts de chaque royaume, `CombatClock` au centre ; ressources sous chaque domaine ; journal flottant repliable en bas à droite (sans horodatage, noms en gras à la couleur du royaume, chiffres colorés, statuts en italique) ; lecture en bas à gauche, menu en haut à droite. Écran étroit : domaines empilés, adversaire en haut. Pas de traits de tir : impact et chiffre de dégâts sur la cible |
| Événement | `evenement` | `RibbonTitle` au nom de l'événement ; sous le ruban, sur la carte : manche, Sceaux (`SealCoin`) et vies ; un `Panel` avec la situation en italique 20 px puis 2 ou 3 `EventChoiceCard` côte à côte (empilées sur écran étroit) ; « Valider ce choix » en bas à droite (pleine largeur sur mobile). Une relique gagnée s'y choisit ensuite comme après une victoire |
| Victoire et reliques | `victoire-reliques` | `RibbonTitle`, trois `RewardPlate`, trois `RelicNiche`, rappel des reliques possédées |
| Fin de run | `fin-de-run` | bilan, dégâts par bâtiment, royaume final ; coffre, déblocage, fragments ; Renommée gagnée |
| Royaume : collection | `royaume-collection` | onglets ; filtres par faction ; grille de `CollectionToken` ; fiche du bâtiment choisi (`BuildingPreview` + niveau permanent) |
| Royaume : bonus | `royaume-bonus` | liste des bonus permanents, paliers, achat en Renommée |
| Codex | `codex` | catégories ; définitions (textes de l'onglet Légende du tableur) |
| Options | `options` | son, jeu, affichage, raccourcis, sauvegarde |
| Pause | `pause` | reprendre, codex, options, quitter, abandonner |
| Mobile : boutique | `mobile-boutique` | domaine en haut, réserve et vente au milieu, caravane à faire défiler en bas |
| Mobile : combat | `mobile-combat` | domaines empilés sans inclinaison, journal replié sur sa dernière ligne |

Non dessinés : variante « Défaite » de la fin de manche, autres écrans en mobile, achat de parcelles et d'aménagements dans la caravane, évolutions et fusions, tutoriel.

## 9. Accessibilité

- Cibles tactiles ≥ 44 px ; focus clavier visible (contour `color.ui.brassLight`, 2 px, décalé de 2 px).
- Contraste texte ≥ 4,5:1. Le texte sur la carte garde son liseré.
- Vrais `<button>`, `<a>`, `<input>` + `<label>` ; `aria-label` sur les boutons à icône seule ; `role="progressbar"` sur les barres.
- Alternative au glisser-déposer au clavier : sélectionner un bâtiment, choisir la destination avec les flèches, valider.
- Respecter `prefers-reduced-motion` (halos, étincelles, chiffres flottants).

## 10. Écarts avec le GDD à arbitrer

Ces choix ont été faits pendant la session de design. Ils ne sont pas reportés dans `GDD.md` ni `DECISIONS.md`.

| Sujet | Design | GDD actuel |
|---|---|---|
| Épingler | gratuit | « Réserver » coûte 1 Sceau (§2) |
| Réserve royale | stockage hors plateau de bâtiments achetés, distinct de l'épingle | « réserve » = offre gardée en boutique |
| Vente | glisser vers le marchand, 50 % | revente à 50 %, geste non précisé |
| Grille | la zone constructible s'agrandit pendant la run (maquettes : 7×4 en manche 4, extensions en manches 6 et 9) | grille 9×6 d'emblée |
| Combat | les maquettes affichent une mort subite à 30 s et une fin à 60 s, à titre d'exemple | règle non actée (§9) ; le moteur garde une limite de temps de sécurité (`maxDurationSeconds`, 60 s provisoire) |
| Méta | coûts de déblocage, fragments par niveau, prix des bonus | non fixés ; les maquettes affichent des exemples ou « [prix] » |

## 11. Son

Tous les bruitages sont dessinés par le code (`src/lib/synth.ts` : outils ; `src/lib/sounds.ts` : une recette par son), sans fichier à charger. La planche `/design-system` les fait écouter un par un.

- **Matières du jeu** : bois, pierre, acier, cloche, cuivre, pièces. Pas de bip électronique.
- **Une arme, un son** : arc, arbalète et baliste, lame, cavalerie, pierre de siège, canon, magie, spectre, arbre. L'arme vient des tags du bâtiment, ou de la table `WEAPONS` (`src/game/combat-sound.ts`) quand ils ne suffisent pas.
- **Hiérarchie** (niveau perçu, champ `level`) : boutons ≈ −31 dB, soins et statuts ≈ −27, coups ≈ −20, critique et fanfares ≈ −15, coup de grâce −12.
- **Un son dit quelque chose** : cor au début, embrasement, deux battements quand ton royaume passe sous 25 % de ses PV, critique posé par-dessus l'arme. Le son vient du côté du royaume concerné.
- **Hors combat** : prendre, pivoter, poser, acheter, vendre, fusionner, épingler, nouvelle caravane, refus, étendard, relique, événement, déblocage. Pas de son au survol.
- **Réglage rapide** (`SoundControl`, `src/ui/sound-control.tsx`) dans le menu principal et le menu pause : couper d'un clic, volume général au curseur. Musique et effets se règlent à part dans les Options.
- Les sons fréquents ont plusieurs prises ; `gap` et la limite de voix évitent la bouillie en ×4.

## 12. Où vit chaque élément dans `apps/web`

| Élément | Fichier |
|---|---|
| Carte du monde (sol, bosquets, nuages), rivière | `src/ui/world.tsx` (`World`, `WorldBackdrop`, `River`) ; semis à graine fixe, même rendu serveur et client |
| Sol du domaine (lisière de forêt, terre ouverte, motifs de parcelle) | `src/game/terrain.module.css` |
| Bloc provisoire d'un bâtiment (emprise soudée, teinte de faction, sceau de rareté) | `src/game/building-block.tsx` |
| Chariot, marchand, route de la caravane ; emprise d'une pièce (`ShapeLoad`, emplacement des vues `wagon` et `token`) ; place prise sur le domaine (`Footprint`, toujours affichée sous le chariot) | `src/game/caravan.tsx` |
| Sceau de cire chiffré (prix, trésor, coûts en Sceaux ; terni quand on ne peut pas payer) | `src/ui/components.tsx` (`SealCoin`) |
| Stats de la ville à la construction (PV, Armure de départ, dégâts/s, cases, bilan des ressources ; moteur : `summarizeKingdom`) | `src/game/city-stats.tsx` |
| Passage de l'étendard entre deux écrans : l'étendard du royaume de la run traverse l'écran sur sa hampe (droite → gauche en avant, gauche → droite vers le menu), le nom de l'écran d'arrivée brodé sous le médaillon ; le changement de page ou de phase (combat, manche suivante) se fait sous le tissu, le combat attend la fin du passage. Fondu sur place en mouvement réduit | `src/ui/standard-pass.tsx` (`StandardPass`, `useStandardRouter`, `passStandard`) |
| Écran Événement ; proposition d'événement (`EventChoiceCard`) ; termes lus dans les codes d'effet (`choiceTerms`) | `src/screens/event.tsx` ; `src/game/event-choice.tsx` ; `src/game/event-terms.ts` |
