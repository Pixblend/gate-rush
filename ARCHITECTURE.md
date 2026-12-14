# Gate Rush — Architecture & plan de refactoring (Alpha 0.12.1)

## 1. État actuel

Le script `build.py` assemble le moteur local, les tables, les modules de rendu et les modèles compressés dans `index.html`. Le jeu peut démarrer hors ligne. Le cœur du trafic reste indépendant de Three.js.

### Rendu 3D de la version 0.12.1

- Dans `src/render/airport.js`, chaque pièce référence une géométrie indexée et une palette de matériaux. Le rendu regroupe les surfaces opaques et vitrées séparément. Les pièces mobiles conservent leurs pivots.
- Dans `src/render/light.js`, la profondeur de la scène sert à renforcer les ombres de contact en qualité Mid et High. Les objets identiques qui restent fixes sur les pistes et les aires de service partagent des instances.
- Les deux halls du terminal réutilisent les voûtes à échelle uniforme. La hauteur du poste de contrôle détermine le trajet de l’ascenseur.
- Le terminal jouable conserve le repère du quadrillage et cinq portes. La façade, la mezzanine et la verrière se soulèvent ensemble. Les passagers, l’économie et les sauvegardes utilisent les coordonnées existantes.
- La collection utilise une scène et une caméra indépendantes. Elle partage le contexte WebGL et libère les géométries d’exposition au changement de modèle. Voir [le format et les commandes](docs/ASSETS.md).
- `RELEASE.json` inventorie aussi les fichiers sans modification, notamment le moteur, ses mentions de licence et les données de navigation.

### Répartition des responsabilités

| Couche | Modules actuels | Couplage problématique |
|---|---|---|
| Données | `catalog.json`, `scenarios.json` (lignes `Name` façon DataTable UE5), `CONFIG` | — (sain) |
| Simulation | `GridManager`, `EconomyManager`, `SimulationEngine` (pax, avions, gates), `Staff`, `Ground`, `Contracts`, `Events`, `Scenario`, `Combo`, **`Traffic`** (nouveau), **`Tower`** (contrôleurs, ascenseur, cadence des clairances) | Les agents stockent leur état dans `mesh.position` (pax, staff). Ils appellent directement `scene.add` et les fabriques de meshes. |
| Rendu | `WORLD` (diorama), fabriques `make*`, tilt-shift, `TrafficOverlay`, bulles | `WORLD` est lu par la simu (positions de dépôts, pistes) |
| UI | `UI`, `Menu`, `Prefs`, panneaux, raccourcis | La simu appelle directement `UI.toast` et `UI.refresh*` |

**Déjà découplé en 0.8** :
- `Traffic` (pur JS, extrait dans `src/core/Traffic.js`).
- La cinématique des avions, avec un état `pl.s = {x,y,z,yaw,rz,rx}` synchronisé vers le mesh par `syncPlane` (modèle cible pour tous les agents).

## 2. Architecture cible

```
src/
  core/                 ← SimulationCore : zéro import Three.js, testable en Node
    Clock.js            pas fixe 10 Hz + vitesse x0/x1/x2/x4 (découplé du framerate)
    EventBus.js         emit/on : 'toast', 'flight:landed', 'grid:changed', 'money'…
    Grid.js             grille, empreintes, accès, plans '__plan'
    Traffic.js          graphe, réservations, moniteur anti-deadlock   ✅
    Agents/
      Passenger.js      FSM + steering (séparation/évitement)
      Plane.js          FSM cinématique (déjà sur pl.s)                ✅
      GroundUnit.js     suivi de chemin + car-following
      Staff.js          RH, affectations
    Economy.js  Contracts.js  Reputation.js  Crisis.js  Scenario.js
    Save.js             serialize()/load() JSON versionné
  render/               ← ThreeRenderer : lit l'état, ne le modifie jamais
    World.js  Factories.js  Sync.js (état → meshes, interpolation)  Overlay.js  PostFX.js
  ui/                   ← DOM : lit l'état, envoie des Commands
    Hud.js  Panels/*  Input.js  Menu.js  Prefs.js
  commands.js           build/move/hire/assign/blueprint.validate… (seule porte d'entrée vers core)
```

Les règles :
1. Le **core** n'importe jamais `render/` ni `ui/`. Il émet des événements et expose un état sérialisable.
2. Le **render** maintient une table `id → Object3D` et interpole entre deux ticks.
3. L'**UI** n'appelle que `commands.js` et écoute l'`EventBus`.

## 3. Migration (sans casser le jeu, une étape = un build jouable)

1. **EventBus + Commands.** Remplacer les appels `UI.*` et `SoundFX.*` dans la simu par `bus.emit`. Coût faible, gain immédiat.
2. **État des agents hors mesh.** Passagers et staff passent sur `agent.s = {x,z,yaw}` comme les avions. `Sync.js` copie l'état vers les meshes.
3. **Positions monde.** Les points métier (dépôts, pistes, LANE) quittent `WORLD` et vont dans une DataTable `Layout.json`, lue à la fois par le core et par le render.
4. **Clock à pas fixe** et contrôle de vitesse (x0 / x1 / x2 / x4).
5. **Save/Load JSON.** `core.serialize()` produit `{version, grid, staff, contracts, eco, flights, rng}`. Il est trivial une fois l'étape 2 faite.
6. **Découpage en fichiers ES modules**, `build.py` devenant un bundler simple (concat + inline).

## 4. Implémenté en Alpha 0.8

### Graphe de navigation et réservations (`Traffic`)
- **Graphe sol** : voie de service `LANE`, nœuds de croisement `X{i}` (ressource `XING{i}`), bretelles de service `S_bag|fuel|mech|mar{i}` (ressource `SVC_*`) et dépôts `B_*`.
- **Graphe air** : APP, TD, R_i, C_i, ST_i, PB_i, DEP_END, OUT. Ses ressources sont `RWY_ARR`, `RWY_DEP`, `COL{i}`, `STAND{i}` et les zones d'envergure `WZ{k}` (bandes de 8 m partagées par les deux pistes).
- **`acquire(id, [res…])` tout-ou-rien.** Un avion obtient sa clairance d'atterrissage seulement si la piste, la colonne, le stand et les zones d'envergure sont libres. Sinon il reste en attente (holding) au-dessus de l'approche.
- **Les ressources sont rendues au fil de l'avancement** (zones dépassées, pistes franchies). Un véhicule ne quitte jamais sa voie. La circulation se fait à droite, avec un décalage perpendiculaire sur toutes les arêtes, et suit le véhicule de devant (car-following) dans le même sens uniquement.
- **Moniteur (1 Hz)** :
  - Purge les réservations orphelines.
  - Détecte les cycles d'attente sur les ressources et entre agents (`waitFor = 'AG:id'`). La victime est l'agent de plus basse priorité :
    - un avion en vol remet les gaz ;
    - un avion au sol libère ses ressources ;
    - un véhicule recule et recalcule son itinéraire avec une pénalité.
  - Débloque un agent immobile depuis plus de 5 s sans attente légitime.
  - Anti-famine : un agent qui a cédé 3 fois passe prioritaire pendant 2,5 s.
- **Debug** : touche **B** (arêtes rouges = réservées). `Traffic.exportGraph()` produit `src/core/TrafficGraph.json` pour UE5.

**Soak tests** (Standard 600 s, Rush 400 s, Storm 400 s, Standard surchargé à 16 avions + 7 véhicules pendant 900 s) :
- 0 violation d'exclusivité de piste.
- 0 véhicule dans la trajectoire d'un avion.
- Plus aucun agent bloqué (avant : jusqu'à 887 s ; maintenant ≤ 12 s, uniquement des attentes de piste légitimes).

Limite connue : dans les cours de dépôt, les véhicules qui arrivent traversent les engins garés. C'est une zone libre volontaire, à remplacer par des places de parking réservables.

### Contrôleurs aériens (staff)
- Le staff Air Traffic Controller (max 3) entre par la porte de la tour, attend l'ascenseur vitré, monte à la vigie et s'installe à un pupitre.
- Le délai entre deux clairances (atterrissage ou repoussage) dépend du nombre de contrôleurs en poste : 8 s sans contrôleur, 3 s avec un, 1,2 s avec deux, 0,4 s avec trois.

### Visualisation des chemins (touche B)
- Avions en orange : trajectoire prévue selon la phase de vol.
- Véhicules en jaune, piétons au sol en violet, foule en cyan : chemin restant.
- Réseau en vert, voies réservées en rouge.

## 5. Mapping UE5

| Gate Rush | UE5 |
|---|---|
| `catalog.json`, `scenarios.json`, `TrafficGraph.json` | `UDataTable` (`FCatalogRow`, `FScenarioRow`, `FNavNodeRow`, `FNavEdgeRow`) |
| `Traffic` | `UGateTrafficSubsystem : UWorldSubsystem` (TMap<FName, int32> Holders, Dijkstra sur le graphe chargé, Tick 1 Hz du moniteur) |
| FSM avion/véhicule | `UStateTreeComponent` ou un composant C++ avec un enum de phase ; spline par arête |
| Passagers | Mass Entity + MassCrowd (steering et évitement natifs) |
| Contrôleurs / ascenseur | `UTowerSubsystem` + séquence ascenseur (Level Sequence ou Timeline) |
| EventBus | Delegates multicast / `UGameplayMessageSubsystem` |
| Save JSON | `USaveGame` ou `FJsonObjectConverter` sur les mêmes structs |

## 6. Suite (cahier des charges, par priorité)

1. **Steering des foules.** Séparation et évitement local (forces de Reynolds sur une grille spatiale), files d'attente en serpentin aux comptoirs.
2. **Chorégraphie du turnaround.** Catering truck sur la bretelle `S_cat{i}`. Séquence marshal → passerelle → bagages ∥ fuel ∥ catering → pushback, avec des dépendances bloquantes affichées dans l'inspecteur du vol.
3. **Contrats et étoiles.** Réputation 1 à 5 ★ calculée sur la ponctualité, la satisfaction et la propreté ; débloque des compagnies et des slots.
4. **Crises activables** (pref on/off + fréquence) : grève, panne radar, tempête, VIP.
5. **Vitesse de jeu** x0/x1/x2/x4 (Clock) et **Save/Load JSON** (étapes 4–5 de la migration).

## Rendu v0.9.0 — refonte visuelle « golden hour » (dream-loop)

- **Lumière** : soleil bas et chaud (`COLORS.sunClear` #ffa35a, `LIGHT.sun` 4.6), hémisphère faible, brume chaude légère (`LIGHT.fog` 0.0015).
- **IBL** : `ENV` génère trois environnements PMREM (jour, orage, nuit) à partir d'un ciel procédural ; `updateStorm` choisit le plus proche. Matériaux mats à `envMapIntensity` 0.5, métaux à 1.
- **Post-process** : rendu MSAA 4× (HalfFloat) → `UnrealBloomPass` à seuil (0.86 le jour, 0.72 la nuit) → tilt-shift + étalonnage (split-toning chaud/froid, contraste en S qui préserve le HDR) → `OutputPass`. Le flou du tilt-shift s'atténue quand la caméra se rapproche.
- **Matériaux** : toit en bac acier à joints debout (texture canvas), panneaux solaires et verrières, vitrages éclairés de l'intérieur, béton d'aire de trafic plus propre, herbe plus verte, mer plus profonde.
- **Avions** : rangée de hublots (texture partagée `PLANE_WIN`), cheatline élargie.
- **Personnages** : gabarit « figurine » commun `makeFigure()` (grosse tête, bras, chaussures, cheveux, bouche, 6 teintes de peau). Six profils de passagers (décontracté, affaires, touriste, senior, routard, enfant) ; personnel en tenue par métier (gilet haute visibilité et casque antibruit pour l'équipe au sol, casquettes, cravates, tablette). Les noms `legL/legR/armL/armR/gem` restent ceux qu'utilisent les animations.
- **UI** : skin « Ops Dark Glass » (verre bleu nuit, accent bleu, chiffres en Barlow Semi Condensed, avec repli sur Nunito ou la police système). Les positions des blocs ne changent pas.
- **Caméra** : vue d'ensemble plus haute et plus reculée, l'île est entière dans le cadre.
- Aucune dépendance obligatoire ajoutée (seulement `UnrealBloomPass` des exemples Three.js r160, même CDN). Le format de sauvegarde v1 est inchangé.

### 0.9.1 (WIP) — géométrie et contenu
- `W.litGlass` (défini avant le tarmac) : verre éclairé à carreaux ambrés et meneaux, partagé par les pignons, les verrières, les passerelles et les rotondes. Son intensité suit `W.setNight`.
- Le débord du toit passe de `fw + 2.2` à `fw + 1.0` pour que les façades se voient depuis la caméra par défaut.
- L'habillage des postes (cônes, zone rouge, numéro peint) est purement décoratif : il n'est ni dans la grille ni dans le graphe de trafic.
- Les écrans des départs du hall sont suspendus à 2,3 m, contre la façade côté piste, donc hors de la grille de construction.

## 0.10.0 (WIP) — interface « Ops Center », île agrandie, niveaux de performance
- **`OC`** (après `UI`) : construit la nouvelle disposition (logo, onglets, temps/météo, colonnes gauche et droite, minicarte, dock) et y déplace les anciens éléments (`#buildbar`, `.sp`, `#ui-date`, `#ui-clock`, `#fids`, `#scen-drop`, `#tutorial`, son et préférences). Les anciens conteneurs `tp-*` et `#statbar` sont masqués (classe `oc-hidden`) mais leurs gestionnaires restent actifs. `OC.update()` est appelé avec `UI.refresh()` (5 fois par seconde) et ne réécrit les listes que si leur signature change.
- **Minicarte** : vectorielle en Canvas 2D (contour de l'île `WORLD.mapIsland`, pistes, aires, routes), sans second rendu WebGL. Un rendu vers une cible hors écran cassait l'image du `EffectComposer` en r160.
- **`PERF`** : niveaux `low`, `medium` et `high` (clé `Prefs.data.quality` inchangée). `PERF.apply()` règle la résolution, les ombres et leur type (les matériaux sont recompilés), le bloom, le MSAA des cibles du composer, les échantillons du tilt-shift (`uN`), le nombre d'arbres instanciés (ordre aléatoire, donc l'éclaircissement est uniforme) et le plafond de FPS. `PERF.guess()` choisit le niveau au premier lancement.
- **`staticBatch(WORLD.root, WORLD)`** : fusion par matériau « équivalent » (mêmes réglages) à l'intérieur de chaque groupe. Sont exclus les objets et matériaux référencés par `WORLD` (sauf `tiles`), les objets nommés ou porteurs de `userData`, les matériaux transparents ou multiples.
- **`bakeColors(model)`** (appelé par `wrapEntity` pour les passagers, le personnel, les voitures, les avions et les engins) : fusionne les pièces fixes en couleurs par sommet (`BAKE_MAT`). Les pièces animées (`legL/R`, `armL/R`, `gem`, `tool`, `wand*`, `bag*`), émissives ou texturées restent à part. `scene.remove` libère la géométrie fusionnée.
- L'extension de l'île est un décor pur : les pistes prolongées, le taxiway nord, l'aire éloignée, le cargo et la maintenance ne sont pas dans `Traffic` ni dans la grille.
