# KingsPlot — Pipeline d'assets

Les outils de génération vivent hors du dépôt, dans le dossier local `Documents\PocketKingdom` sur le PC de génération (GPU 12 Go).

## Chaîne

```
contenu_3d.csv ─► batch_generate.py ─► ComfyUI (Z-Image Turbo FP8) ─► PNG trois-quarts face
                                                                         │ sélection manuelle
                                                                         ▼
                                selection_3d.txt ─► batch_3d.py ─► ComfyUI (TRELLIS.2) ─► .glb brut (~45 Mo)
                                                                                         │
                                                                         gltf-transform optimize
                                                                                         ▼
                                                                         <slug>.glb (~1 Mo)
                                                                                         │
                                                                              pnpm models:sync
                                                                                         ▼
                                                                    MinIO : bucket kings-plot (serveur), models/<slug>.glb
```

### 1. Images 2D
- Modèle : `z-image-turbo_fp8_scaled_e4m3fn_KJ.safetensors` + `qwen_3_4b.safetensors` + `ae.safetensors` ; 8 steps, CFG 1, res_multistep / simple.
- `batch_generate.py --csv contenu_3d.csv [--only ids] [--faction f] [-n variantes]` : seed aléatoire, n'écrase jamais un fichier existant.
- Vues (colonne `vue`) :
  - `face3d` : bâtiment en trois-quarts face style Age of Empires II, sur sa petite fondation, fond gris, sans ombre portée ;
  - variante « prop » pour les aménagements (`faction=decor`) ;
  - `icon` : icône de relique peinte, fond gris foncé.
- Numérotation du CSV : bâtiments 1–113 (= B01–B113), aménagements 201–220 (= A01–A20), reliques 301–333 (= R01–R33).
- Taille d'image selon la forme : 1x1, 2x2 et L en 1024², 2x1 et 3x2 en 1216×832, 1x2 en 832×1216, 3x1 en 1344×768, 1x3 en 768×1344.

### 2. Image → 3D
- Template ComfyUI « Pixal3D & TRELLIS.2: Image to Model », interrupteur réglé sur TRELLIS.2.
- `batch_3d.py` lit `selection_3d.txt` (`image [nom_modele]`) et télécharge les `.glb` dans `modeles_3d\`.
- Environ 30 minutes par modèle si la VRAM est saturée : libérer la VRAM et redémarrer ComfyUI avant un lot.

### 3. Optimisation
```
gltf-transform optimize in.glb out.glb --compress meshopt --texture-compress webp \
  --texture-size 2048 --simplify-ratio 0.15 --simplify-error 0.001
```
- Résultat : environ 100 000 triangles et 1,7 à 5 Mo par modèle ; à l'œil, indiscernable du brut (700 000 triangles, 50 à 75 Mo).
- Une simplification plus forte (4 %, réglage initial) crée des éclats et des traînées noires dans les textures, car la géométrie s'effondre sur les coutures UV.
- `meshopt` divise la taille par 2 par rapport à `quantize`. Le client doit appeler `GLTFLoader.setMeshoptDecoder(MeshoptDecoder)` (`three/addons/libs/meshopt_decoder.module.js`).

## Conventions pour le jeu
- Nom de fichier : `<slug>.glb` (ex. `ballista-tower`). Le jeu recalcule le slug depuis le nom anglais avec cette règle (`assetSlug`, `apps/web/src/lib/assets.ts`) : minuscules, accents et apostrophes retirés, tout autre caractère devient un tiret (« Herald's Stand » → `heralds-stand`, « King's Standard » → `kings-standard`).
- Stockage : les GLB ne sont **pas dans git** (D-10). Ils vivent dans le dossier `models/` du bucket MinIO, lisible publiquement, et le client les charge depuis `NEXT_PUBLIC_ASSETS_URL/models/<slug>.glb`. Le dossier local `assets/models/` (ignoré par git, ou tout dossier pointé par `MODELS_DIR`) sert de zone d'envoi : `pnpm models:sync` envoie les fichiers nouveaux ou modifiés, sans jamais rien supprimer. Voir [exploitation](exploitation.md#modèles-3d-minio).
- Orientation : façade vers +Z, base posée sur y = 0. Le jeu calcule l'échelle à partir de l'empreinte de la forme (`Box3.setFromObject(obj, true)`). Les modèles TRELLIS.2 n'ont normalement besoin d'aucune correction d'angle.
- Icônes de reliques : `assets/icons/relics/<slug>.png`, 512², fond détouré ; servies depuis le bucket en `icons/relics/<slug>.png` (même règle de slug), avec l'illustration provisoire tant qu'une icône manque.
- Suivi : colonne « Modèle 3D » du tableur (À générer, À refaire, TRELLIS.2 OK, Intégré au jeu). La source de vérité est le contenu du bucket : un modèle présent dans `models/` est « Intégré au jeu », et le tableur est remis à jour d'après le bucket.

## Assets hors bâtiments (onglet « Assets visuels » du tableur)
Suivi dans `design/KingsPlot-Reference.xlsx`, onglet **Assets visuels** ; les évolutions ont leurs colonnes « Sujet 3D » et « Modèle 3D » dans l'onglet Évolutions. Numéros dans `contenu_3d.csv` :

| Plage | Contenu | Vue ComfyUI | Destination |
|---|---|---|---|
| 401–414 | Modèles 3D des 14 évolutions | `face3d` | `models/<slug>.glb` |
| 501–514 | Icônes colorées : 5 compteurs, 4 ressources, 5 bannières de faction | `icon` | `icons/ui/<id>.png` (512², détourées) |
| 601–612 | Modèles 3D de la caravane (4 chariots par rareté, chariot du marchand, bœuf) et de la carte (arbres, buisson, rochers, roseaux) | `face3d` (gabarit « prop ») | `models/props/<slug>.glb` |
| 701–704 | Textures de la carte du monde : herbe, route, eau, sous-bois | `sol` | `textures/<slug>-<n>.webp` (1024², 2 ou 3 variantes) |
| 705–720 | Sols de parcelle (un par terrain ; colonne Texture de l’onglet Terrains, qui reprend aussi grass, dirt-road et forest-floor) | `sol` | `textures/<slug>-<n>.webp` (1024², 2 ou 3 variantes) |

- Les **54 icônes d'action au trait** (`uiIcons` de `design/ui/asset-slots.json`) restent en **SVG** dessinés à la main : elles prennent `currentColor` et changent de couleur selon l'état ; une image générée ne le permet pas.
- **Textures de sol** : générées en vue de dessus réaliste (style des terrains d'Age of Empires II), puis rendues raccordables par `make_tiles.py` (fondu enchaîné des bords opposés, couleur moyenne égalisée entre variantes). Le prompt ne doit contenir ni « seamless », ni « tileable », ni « game » : ces mots font dessiner une mosaïque de dalles et un style dessin animé.
- **Pose des textures côté client** : chaque variante ne se raccorde qu'avec elle-même et sans rotation. Il faut donc la plaquer en coordonnées monde (UV = position / 3 à 4 cases, `RepeatWrapping`), sans la pivoter ni la recommencer à chaque case. Pour casser la répétition, mélanger deux variantes avec un masque de bruit basse fréquence et semer des décors (601–612). Poser une variante au hasard par case ferait apparaître les jointures.
- Les icônes colorées, chariots, décors 3D et textures demandent une adaptation du client (aujourd'hui SVG et aplats dans `caravan.tsx`, `world.tsx`, `terrain.module.css`) : décision de design à prendre côté implémentation.

## À faire
- Le suivi détaillé (images à choisir, modèles à générer) est dans le tableur, onglets Bâtiments, Aménagements, Évolutions et Assets visuels.
