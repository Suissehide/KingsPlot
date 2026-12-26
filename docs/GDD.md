# KingsPlot — Game Design Document

> Nom de code historique : Royaume de poche / PocketKingdom.
> Source de vérité des chiffres : `design/KingsPlot-Reference.xlsx`. Ce document décrit les règles ; le tableur porte les valeurs.

## 1. Pitch

Autobattler roguelike sur navigateur (desktop et mobile), dans la lignée de Backpack Battles et Backpack Brawl.
Le joueur construit un petit royaume médiéval sur une grille de 9×6. Il achète des bâtiments en boutique, les place, puis son royaume affronte automatiquement un autre royaume. Le placement fait tout : adjacence, lignes, colonnes, bords, rayon et parcelles.

- Solo d'abord, contre des royaumes générés ou enregistrés (mode asynchrone). Le 1v1 viendra plus tard.
- Style visuel : bâtiments en 3D façon Age of Empires II, plateau en vue orthographique, rendu temps réel Three.js.
- Contenu : 113 bâtiments, 20 aménagements, 19 parcelles, 33 reliques, 17 modificateurs et 14 évolutions.

## 2. Boucle de jeu

```
Méta (hors run) ──► Run ──► [Boutique ⇄ Placement] ──► Combat ──► Récompenses ──► (manche suivante)
                     ▲                                                         │
                     └──────── fin de run : coffre, Renommée, déblocages ◄──────┘
```

### 2.1 Run
- On choisit un **royaume de départ**, c'est-à-dire une faction : Couronne, Nains, Elfes ou Nécropole. Seuls les bâtiments de sa faction et les neutres apparaissent en boutique.
- On démarre avec la parcelle **Village Square** (3×2) et quelques Sceaux.
- **5 vies**. Une défaite retire 1 vie. La run est gagnée à **10 victoires** et perdue à 0 vie.
- Une manche = une phase de boutique, puis un combat.

Deux modes, choisis au lancement (G-23). La **campagne** : gagner 10 combats avant de perdre ses vies.
**Le bastion** : tenir 10 vagues avec un royaume qui garde ses blessures ; entre deux vagues, une
seule chose à faire (réparer, chercher une relique, prendre des Sceaux), et une seule chute permise.

### 2.2 Monnaie de run : les Sceaux
Les Sceaux se gagnent hors combat : à chaque victoire, en moindre quantité à chaque défaite, et via des événements ou des reliques. On les dépense en boutique :

| Action | Coût |
|---|---|
| Acheter un bâtiment, un aménagement ou une parcelle | prix de l'objet (Commun 2–4, Rare 4–7, Épique 7–10, Légendaire 11–14) |
| Relancer la boutique | 1, puis +1 par relance dans la même manche |
| Réserver un objet | 1 ; il reste en boutique à la manche suivante, au même prix |
| Revendre | rapporte 50 % du prix |

Chaque offre nouvelle (bâtiment ou parcelle) a 10 % de chance d'être **en solde**, à moitié prix, arrondi au Sceau supérieur (G-21).

Valeurs à équilibrer (gains par victoire et par défaite, Sceaux de départ, taille de la boutique) : voir §9.

### 2.3 Plateau, parcelles et placement
- Plateau de **9×6 cases**. On ne construit que sur des **parcelles** (les « sacs » de Backpack Battles).
- La run commence sur la **Village Square** (3×3, gratuite, invendable) où une **Ferme** et un **Lumber Camp** sont déjà posés : 6 cases restent libres et la nourriture et le bois sont assurés dès le premier combat (G-16). Ces deux bâtiments se revendent, se déplacent et fusionnent comme les autres. Le kit est réservé au joueur : les royaumes adverses partent d'une Village Square 3×2 vide.
- On achète les autres parcelles en boutique : chaque caravane propose toujours une **parcelle neutre** bon marché (sans bonus, environ 0,5 Sceau par case : Meadow, Pasture, Lane, Croft, Commons) et, une fois sur deux, une seconde parcelle tirée selon la rareté, souvent avec un bonus (G-19). On peut les poser, les déplacer et les pivoter. Déplacer une parcelle déplace aussi ses bâtiments.
- Un bâtiment reçoit le bonus d'une parcelle seulement s'il est **entièrement** posé dessus.
- On ne revend une parcelle que vide.
- Formes des bâtiments : `1x1`, `2x1`, `1x2`, `3x1`, `1x3`, `2x2`, `3x2`, `L`. On peut les pivoter de 90°.
- Règles de position utilisées par les effets :
  - **Adjacent** : les 4 voisins orthogonaux de l'empreinte.
  - **Rayon N** : distance de Manhattan ≤ N.
  - **Même ligne / même colonne**.
  - **Bord**, **coin**, **rangée du bas** (thème Nains), **juste au-dessus** (Obelisk).

### 2.4 Phase de combat
Le combat est automatique et dure environ 30 s. Il oppose deux royaumes, chacun avec ses PV.

1. **Initialisation** : PV = base + bonus de PV max. Stocks de ressources de départ. Les effets **Passif** et **Début de combat** s'appliquent.
2. **Boucle temps réel** :
   - chaque bâtiment **Actif** a un cooldown ; quand il arrive à 0, le bâtiment tente de se déclencher ;
   - les bâtiments **Production** génèrent des ressources en continu.
3. **Fin** : le premier royaume à 0 PV perd. À partir de 30 s, tout s'embrase : les deux royaumes prennent 2 charges de Brûlure par seconde (G-20). La limite de 60 s reste une sécurité.

#### Déclenchement d'un bâtiment Actif
1. **Payer** son coût (Ressource 1 + Ressource 2). S'il manque une ressource, le bâtiment **saute son tour** et relance son cooldown ; ses effets « à chaque frappe » ne se produisent pas. Un bâtiment à deux ressources doit pouvoir payer les deux.
2. **Attaque** (si le bâtiment a des dégâts) :
   - tirer un nombre de dégâts uniforme dans [min, max] ;
   - jet de **précision** : précision de base + 5 % par Vigilance − 5 % par Fumée, bornée entre 0 et 100 %. Les dégâts magiques touchent toujours ;
   - jet de **critique** : base 0 % + bonus, plafonné à 100 %. Un critique fait ×2 (×2,5 avec certains effets) ;
   - modificateurs : Moral (+5 % de dégâts par charge), bonus plats (Blacksmith…), bonus en % ;
   - **Armure** : elle absorbe les dégâts physiques avant les PV. Les dégâts magiques et les effets « ignore l'Armure » la contournent.
3. **Effets** : soin, Armure, statuts, vol de ressources, etc.

#### Statuts

| Statut | Effet |
|---|---|
| Armure | Absorbe les dégâts physiques avant les PV. |
| Brûlure | 1 dégât/s par charge ; perd 1 charge toutes les 2 s. |
| Peste | −10 % de soins reçus par charge. |
| Siège | +5 % aux cooldowns ennemis par charge (max 10). |
| Moral | +5 % de dégâts par charge ; perd 1 charge toutes les 3 s. |
| Vigilance | +5 % de précision par charge. |
| Fumée | −5 % de précision par charge. |
| Ferveur | +2 % de vitesse de déclenchement par charge. |
| Étourdissement | Met en pause tous les cooldowns de la cible. |

### 2.5 Ressources de combat
Il y a quatre ressources, équivalentes à l'endurance et au mana de Backpack Battles. Elles repartent de zéro à chaque combat.

| Ressource | Rôle | Consommateurs typiques | Producteurs typiques |
|---|---|---|---|
| Nourriture | endurance | Militaires (à chaque frappe) | Farm, Bakery, Granary ; régénération de base +0,5/s |
| Or | mana | magie, mercenaires, gros bâtiments | Mine, Market, Treasury, Mint |
| Bois | munitions | tirs, siège | Sawmill, Lumber Camp, Grove |
| Pierre | défense | Armure active, réparations | Mine, Quarry, Stonemason's Yard |

- Stocks de départ : 5 Nourriture, 0 Or, 3 Bois, 3 Pierre.
- Stock max : 20 par ressource. Granary, Treasury, Warehouse et certaines reliques l'augmentent.
- Certains bâtiments convertissent une ressource en une autre (Foundry, Charcoal Kiln, Grand Bazaar). D'autres en volent à l'ennemi (Raiders' Camp, Ghoul Pit, Saboteur's Kit).

### 2.6 Types de déclenchement
`Actif` (cooldown) · `Passif` (permanent) · `Début de combat` (une fois) · `Production` (continu) · `Fin de manche` (après le combat ; rare).

### 2.7 Tags et paliers
Tags : Militaire, Défense, Siège, Sacré, Arcane, Nature, Ténèbres, Économie, Commerce, Nourriture, Habitat.
Avoir 3, 5 ou 7 bâtiments d'un même tag débloque un bonus global. Le contenu des paliers reste à écrire (§9).

## 3. Contenu (résumé)

Le détail est dans le tableur.

Règle de conception (G-15) : chaque bâtiment fait quelque chose seul (attaque, soin, Armure, production, statut ou PV). Une aura qui renforce les voisins vient en plus, jamais à la place. Les valeurs sont vérifiées au simulateur `tools/balance` (onglet Équilibrage du tableur).

| Onglet | Nombre | Rôle |
|---|---|---|
| Bâtiments | 113 (B01–B113) | Neutres 62, Couronne 13, Nains 13, Elfes 13, Nécropole 12 |
| Aménagements | 20 (A01–A20) | Petits décors 1×1 bon marché à effet léger |
| Terrains | 19 (P00–P18) | Parcelles, dont 4 propres à une faction |
| Reliques | 33 (R01–R33) | Bonus permanents pour la run (boutique, élite, boss, événement) |
| Modificateurs | 17 (M01–M17) | Variantes aléatoires d'un bâtiment en boutique (Fiery, Swift…) |
| Évolutions | 14 (E01–E14) | Deux bâtiments adjacents fusionnent en un bâtiment plus fort |
| Événements | 19 (V01–V19) | Situations aléatoires entre deux combats, 2 ou 3 choix (dont 4 propres à une faction) |

### Identité des factions
- **Couronne** : bonus par bâtiment Couronne, économie d'Or, Moral, armée régulière.
- **Nains** : rangée du bas, Pierre et Or, gros canons qui ignorent l'Armure.
- **Elfes** : Bosquets qui grandissent à chaque manche (sur place, 4 cases au plus), critique, précision, Bois.
- **Nécropole** : Peste, Cimetières, vol de ressources, dégâts magiques.

## 4. Progression dans la run
- **Niveaux par fusion** : deux bâtiments identiques donnent un niveau 2, trois un niveau 3 (+50 % de stats par niveau, à équilibrer). Les réservations prennent alors de la valeur.
- **Évolutions** : une recette de deux bâtiments adjacents différents fusionne après le combat en un bâtiment évolué, un niveau au-dessus du meilleur des deux, s'il y a la place pour sa forme (G-22). La fiche de chaque bâtiment montre ses recettes. Une évolution n'apparaît jamais en boutique ; quand on possède un des deux ingrédients, la caravane apporte l'autre plus souvent.
- **Reliques** : gagnées tous les ~3 combats, contre des élites ou des boss, ou achetées.
- **Modificateurs** : un bâtiment en boutique a une chance de porter un modificateur.
- **Événements aléatoires** (G-18) : au début de la boutique d'une manche non élite, à partir de la manche 2, 35 % de chance qu'un événement survienne (jamais deux manches de suite, environ 3 par run). Une courte situation propose 2 ou 3 choix, dont toujours un choix sûr : dépenser des Sceaux contre un bâtiment ou une parcelle, risquer une vie contre une relique, un bonus ou un malus pour le prochain combat… Certains événements sont propres à une faction. Les 19 événements, leurs effets codés et leur valeur estimée sont dans l'onglet Événements du tableur ; le vocabulaire des effets est dans la Légende. Pas de carte ni de carrefour : la run reste une suite de combats.

## 5. Méta-progression
- **Renommée** : gagnée en fin de run selon le nombre de victoires.
- **Déblocages** (colonne `Déblocage` du tableur) :
  - **Départ** : Couronne et neutres Communs ou Rares, soit 44 bâtiments ;
  - **Renommée** : à acheter (Épiques et Légendaires de la Couronne et des neutres, Rares de la Couronne) ;
  - **Royaume à débloquer** : arrive avec le royaume Nains, Elfes ou Nécropole.
- **Coffres** : à chaque fin de run, plus gros selon les victoires. Ils contiennent de la Renommée, des fragments de bâtiments et parfois un déblocage.
- **Niveaux permanents** : fragments + Renommée, jusqu'au niveau 10, à +5 % de dégâts, soins, Armure et production par niveau (modèle Clash Royale).
- **Bonus permanents** : achetés avec la Renommée (+1 Sceau au départ, +1 vie, +1 emplacement de réserve, +2 à un stock de départ…).
- Pour le multijoueur, il faudra un matchmaking par niveau et un mode à niveaux plafonnés.

## 6. Adversaires
- **V1 (solo)** : royaumes « prêts » tirés d'une réserve (G-17) : une douzaine par manche et par faction, enregistrés dans des runs du simulateur jouées avec les mêmes règles que le joueur (parcelles, boutique, économie), sauf le kit de départ (G-16) : ils partent d'une Village Square 3×2 vide, sans Ferme ni Lumber Camp offerts. Un combat d'élite (toutes les 3 manches) tire un royaume plus fort que la moyenne de la manche (G-20). Sans réserve, un générateur au hasard sert de secours (budget de Sceaux de la manche, ×1,15 pour une élite).
- **V2 (asynchrone)** : snapshots de royaumes de vrais joueurs au même numéro de manche, comme les « ghosts » de Backpack Battles.
- **V3** : 1v1 en direct, éventuellement.

## 7. Interface
- Écran de boutique : la grille au centre, la boutique (5 emplacements), la réserve, les Sceaux et les vies.
- Pendant la préparation, indicateur vert / orange / rouge du bilan de chaque ressource : production par seconde comparée à la consommation moyenne par seconde.
- Combat : 4 jauges de ressources par royaume, les PV, l'Armure et les statuts, une jauge de cooldown sur chaque bâtiment, des chiffres de dégâts flottants, et l'indication des tours sautés faute de ressource.
- Infobulle de bâtiment : stats calculées avec les bonus de position actuels et le DPS effectif.
- Mobile : le 9×6 tient en portrait. Glisser-déposer au doigt, rotation par bouton.

## 8. Direction artistique
- Bâtiments en 3D façon Age of Empires II, générés image → 3D (voir `ASSETS.md`).
- Caméra orthographique en vue plongeante légère ; lumière cohérente puisque les modèles sont en vraie 3D.
- Sols de parcelles stylisés (procéduraux ou textures peintes, à décider).
- Reliques : icônes 2D peintes.

## 9. Questions ouvertes (équilibrage, à traiter dans la session équilibrage)
- Sceaux : départ, gain par victoire et par défaite, courbe par manche.
- Taille de la boutique, probabilités de rareté par manche, taux d'apparition des modificateurs.
- PV de base (40 à 100 selon la manche) et embrasement à 30 s : valeurs actées en G-20, à revoir pendant les tests.
- Bonus des paliers de tags (3/5/7).
- Stats par niveau de fusion (2 et 3) et coût des évolutions en ressources.
- Valeurs de la méta : Renommée par run, contenu des coffres, coûts des niveaux 1→10.
- Événements de run (carte de run façon Slay the Spire ?) : pas encore conçus.
