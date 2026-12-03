# ✈️ Gate Rush — WebGL proto

**Construis le petit aéroport le plus fréquenté de l'île.**
Gate Rush est un jeu de gestion d'aéroport en 3D, jouable dans le navigateur, en vue maquette tilt-shift. On y aménage le terminal, on recrute le personnel, on signe des contrats avec des compagnies et on fait tourner les avions sans bouchon sur les pistes.

C'est le prototype R&D (**Alpha**) d'un jeu PC plus ambitieux, **AirPort Mania** (Unreal Engine 5).

> **Version : Alpha 0.8.8** · [▶ Jouer](https://claude.ai/artifact/7NA9qSwQwtpjsy4bfBH8wN) · JavaScript + Three.js r160, aucun framework, aucune installation

<!-- Captures 3D à ajouter (prises dans le jeu, Chrome, qualité High) :
![Vue d'ensemble de l'île](docs/screenshots/gameplay-overview.png)
![Terminal ouvert (toit levé)](docs/screenshots/gameplay-terminal.png)
![Rotation au sol : tracteurs, avitailleur, placeur](docs/screenshots/gameplay-ground-ops.png)
![Nuit sur l'aéroport](docs/screenshots/gameplay-night.png)
-->

<p align="center"><img src="docs/screenshots/ui-main-menu.png" width="420" alt="Menu principal"></p>

---

## Sommaire

1. [Le jeu en bref](#1-le-jeu-en-bref)
2. [Commandes](#2-commandes)
3. [Interface](#3-interface)
4. [Modes de jeu](#4-modes-de-jeu)
5. [Construire le terminal](#5-construire-le-terminal)
6. [Personnel](#6-personnel)
7. [Passagers](#7-passagers)
8. [Vols, compagnies et pistes](#8-vols-compagnies-et-pistes)
9. [Économie](#9-économie)
10. [Sauvegarde](#10-sauvegarde)
11. [Pour les développeurs](#11-pour-les-développeurs)
12. [Feuille de route](#12-feuille-de-route)

---

## 1. Le jeu en bref

- **Un aéroport-maquette** sur une presqu'île : terminal à 5 portes, deux pistes (arrivées et départs), tour de contrôle, bureau des contrats, entrepôt bagages, hangars, caserne, parkings.
- **Le terminal se construit** sur une grille de 18 × 9 cases : comptoirs d'enregistrement, sûreté, boutiques, restaurants, salon VIP, aire de jeux, bancs, plantes…
- **Les passagers** arrivent en voiture, passent l'enregistrement puis la sûreté, flânent selon leurs envies et le temps qu'il leur reste, puis embarquent. Leur satisfaction fait gagner (ou perdre) de l'argent.
- **Les avions** atterrissent, roulent, se garent, sont ravitaillés, chargés et inspectés, puis repartent. Un contrôle du trafic empêche tout conflit sur les pistes.
- **Tout est généré** : modèles 3D faits de formes simples, musique et bruitages synthétisés en temps réel, sans aucun fichier externe.

## 2. Commandes

| Action | Souris / clavier |
|---|---|
| Tourner la caméra | clic gauche + glisser |
| Déplacer la caméra | clic droit + glisser |
| Zoomer | molette, défilement ou pincement au trackpad |
| Poser un objet | clic gauche (l'outil reste actif pour en poser d'autres) |
| Tourner l'objet | **R** |
| Annuler l'outil | clic droit |
| Annuler les 3 dernières actions | **Ctrl/Cmd + Z** ou ↶ |
| Pause / reprise | **Espace** |
| Vitesse ×1 / ×2 / ×3 | **1** / **2** / **3** |
| Ouvrir le toit du terminal | **T** |
| Nuit / jour | **N** |
| Contrats | **C** |
| Afficher les chemins des avions, véhicules et passagers | **B** |
| Musique | **M** |
| Fermer les panneaux | **Échap** |

Cliquer sur un bâtiment (tour, bureau, entrepôt, dépose-bagages) rapproche lentement la caméra et lève son toit. Cliquer sur un employé ou un véhicule ouvre sa fiche et le suit.

## 3. Interface

```
┌ Terminal info (flux cliquable) ─────────────── Caméras : île · pistes · terminal · tour · bureau · parking ┐
│ + tutoriel                                                                         Construction (rail) ▐ │
│                                                                                    Son · Save · Préfs ▐ │
│                                          vue 3D                                                         │
│ Argent + alertes                                                                                        │
│ Passagers · Satisfaction · Happiness           [ Scénario ]              Date · ↶ ⏸ ▶ ×2 ×3 🌙            │
└─────────────────────────────────────────────────────────────────────────────────────────────────────────┘
```

| Statistiques | Horloge et vitesses | Rail de construction |
|---|---|---|
| <img src="docs/screenshots/ui-stats.png" width="300"> | <img src="docs/screenshots/ui-clock.png" width="200"> | <img src="docs/screenshots/ui-rail.png" width="44"> |

- **Terminal info** : chaque message est une carte (rouge = problème, or = combo) **cliquable**, qui amène la caméra sur l'avion, la porte, l'employé ou le bâtiment concerné.
- **Rail de droite** : Inspect, Business, Decor, Building, Staff, Contracts, Sell.

| Terminal info | Construction | Fiche employé |
|---|---|---|
| <img src="docs/screenshots/ui-fids.png" width="240"> | <img src="docs/screenshots/ui-build-business.png" width="260"> | <img src="docs/screenshots/ui-staff-card.png" width="240"> |

## 4. Modes de jeu

| Mode | Principe | Départ | Durée |
|---|---|---|---|
| 🎓 **Tutorial** | Terminal vide, 20 étapes guidées ; le premier avion arrive dès le premier comptoir | 30 000 $ | libre |
| 🏝️ **Normal** | Bac à sable : faire grandir l'aéroport, objectifs de croissance | 25 000 $ | libre |
| 🛸 **Aliens** | Une soucoupe enlève voitures et passagers et bloque les portes : 3 clics pour la chasser | 25 000 $ | 5 min |
| 🧟 **Zombies** | Des zombies-jouets sortent des parkings : les neutraliser et évacuer un maximum de passagers | 25 000 $ | 5 min |
| ⛈️ **Storm** | Vols déroutés pleins de passagers secoués à réconforter (cafés, bancs) | 25 000 $ | 5 min 30 |
| ⚡ **Rush mode** | Heures de pointe : vols express chronométrés, prime de ponctualité | 25 000 $ | 6 min |

« Start new airport » lance directement le mode Normal ; « Load scenario » commence par le tutoriel, et les autres modes se débloquent à la fin ou si on le passe.

## 5. Construire le terminal

- La pose vérifie la grille : case libre, entrée et portes dégagées, **case d'accès** devant l'objet libre, et **aucun passage coupé**. En cas de refus, une raison s'affiche (« Access blocked — press R to rotate »…).
- Les décors sans service (plantes, poubelles) se posent partout, même contre les vitres.
- **Vendre** rend 50 % du prix ; **déplacer** (Inspect → Move) est gratuit ; **annuler** rend 100 %.

| Objet | Prix | Entretien / h | Rôle |
|---|---|---|---|
| 🛂 Check-in Desk | 550 $ | 45 $ | étape obligatoire 1 |
| 🛃 Security Checkpoint | 900 $ | 70 $ | étape obligatoire 2 |
| ℹ️ Information Desk | 600 $ | 30 $ | passagers perdus |
| ☕ Croissant Café | 750 $ | 65 $ | faim |
| 🍝 Bistro Restaurant | 1 800 $ | 120 $ | faim |
| 🛍️ Duty-Free Shop | 1 100 $ | 85 $ | shopping |
| 🧸 Kids Play Area | 900 $ | 40 $ | jeux (exigée par Sunny Holidays) |
| 👑 VIP Lounge | 2 500 $ | 140 $ | VIP (exigé par Azure Wings) |
| 🛋️ Comfort Bench | 200 $ | 5 $ | repos |
| 🌿 Potted Plant | 150 $ | 5 $ | bonne humeur autour |
| 🗑️ Trash Bin | 120 $ | 3 $ | moins de déchets |

Toilettes, salle de sûreté et local d'entretien sont fixes (côté est du hall).

## 6. Personnel

Chaque employé a un **salaire**, une **compétence** et un **moral** (efficacité = compétence × moral). La charge de travail fatigue, le repos et les augmentations remontent le moral ; en dessous d'un seuil, l'employé démissionne. On peut l'augmenter (+15 %) ou le former (250 $).

| Terminal | Prix | Salaire / h | | Au sol | Prix | Salaire / h |
|---|---|---|---|---|---|---|
| 🧑‍💼 Check-in Agent | 200 $ | 18 $ | | 🦺 Aircraft Marshaller | 200 $ | 16 $ |
| 🎫 Boarding Agent | 250 $ | 20 $ | | 🧳 Baggage Handler (tug) | 220 $ | 18 $ |
| 👮 Security Officer | 300 $ | 30 $ | | ⛽ Fuel Truck Operator | 260 $ | 20 $ |
| 💁 Information Agent | 200 $ | 18 $ | | 🔧 Aircraft Mechanic | 300 $ | 25 $ |
| 🧽 Janitor | 150 $ | 15 $ | | 🅿️ Parking Attendant | 180 $ | 15 $ |
| 🤵 VIP Host | 350 $ | 35 $ | | 🎧 Air Traffic Controller | 600 $ | 30 $ |
| 💼 Business Manager | 1 500 $ | 60 $ | | | | |

- Sans agent, un comptoir sert **2,2 fois plus lentement** ; sans équipe au sol, un sous-traitant lent s'en charge.
- Les **contrôleurs aériens** montent à la tour par l'ascenseur : délai entre deux autorisations d'atterrissage ou de repoussage de 8 s sans contrôleur, 3 s avec un, 1,2 s avec deux, 0,4 s avec trois.
- Le **Business Manager** travaille au bureau : frais de vol +15 %, primes de signature +25 %.

## 7. Passagers

1. Arrivée en voiture (1 à 3 par voiture), rattachés à un vol.
2. **Enregistrement → sûreté**, dans cet ordre (80 % déposent un bagage).
3. S'il reste plus de 17 s (29 s pour un vol express) : ils satisfont leurs envies (faim, shopping, repos, toilettes, jeux, VIP, info), en choisissant le service le moins chargé et le plus proche.
4. Porte d'embarquement, puis montée à bord par la passerelle, cadencée par l'agent d'embarquement.

La **satisfaction** (0–100) baisse dans les files et à la porte, et monte avec les services. Un passager embarqué à 70 ou plus fait monter le **combo** (×1,5 dès 5 d'affilée, ×2 dès 12, ×3 dès 25), qui multiplie les recettes. Un passager mécontent ou manqué le casse.

## 8. Vols, compagnies et pistes

| Compagnie | Profil | Condition | Frais / vol | Prime de signature |
|---|---|---|---|---|
| 🐦 Pelican Air | low-cost, gros volumes | — | 220 $ | 400 $ |
| 🏝️ Island Hopper | petits avions, rotations rapides | — | 180 $ | 250 $ |
| ☀️ Sunny Holidays | familles, enfants | aire de jeux | 300 $ | 600 $ |
| ⚡ Polar Express | navettes d'affaires, express | 2 postes de sûreté | 420 $ | 800 $ |
| 👑 Azure Wings | premium, beaucoup de VIP | salon VIP | 520 $ | 1 200 $ |

<img src="docs/screenshots/ui-contracts.png" width="420" align="right" alt="Contrats">

- Chaque avion sous contrat génère un vol à intervalle régulier. Sans porte libre, le vol attend en vol ; trop longtemps, il est annulé (−250 $) et la relation se dégrade. Une compagnie mécontente retire un avion.
- Le panneau des contrats indique le **goulot d'étranglement** (portes, enregistrement, sûreté) et combien d'avions on peut encore absorber.
- **Rotation au sol** : un avion ne repart qu'avec le **plein**, tous ses **bagages** chargés et sans panne (15 % de risque s'il n'est pas inspecté par un mécanicien).
- **Retards** : 12 $ par minute de jeu ; au-delà d'un délai, l'avion part et les passagers restants sont manqués (−60 $ chacun).
- **Trafic sans conflit** : avions et véhicules réservent pistes, croisements et postes avant de bouger ; un contrôle détecte et débloque automatiquement tout blocage. Touche **B** pour le voir (voies réservées en rouge).

<br clear="right">

<img src="docs/screenshots/ui-flight-board.png" width="560" alt="Tableau des vols de la tour">

## 9. Économie

- **Recettes** : frais de vol, taxe de 45 $ par passager embarqué (VIP ×2,5), boutiques (VIP ×3), parking, bonus (avion plein +400 $, express à l'heure +600 $), tous multipliés par le combo.
- **Charges horaires** (à chaque heure de jeu, soit 25 s de simulation) : 180 $ de base + l'entretien de chaque objet + les salaires.
- **Pénalités** : retards, passagers manqués, bagages laissés (−30 $), annulations, ruptures de contrat.
- **Faillite** à −5 000 $ : le jeu s'arrête et propose un renflouement de 15 000 $.

<img src="docs/screenshots/ui-financial-report.png" width="760" alt="Rapport financier">

## 10. Sauvegarde

- **Automatique** dans le navigateur toutes les 30 s et à la fermeture ; reprise par **Continue** au menu principal.
- **Fichier** : Préférences → System → ⬇️ Export / ⬆️ Import (`.json`), pour garder une copie ou changer d'ordinateur.
- Sont sauvegardés : mode, argent et comptes, aménagement, personnel, contrats, jour et heure, statistiques, nuit, caméra. Les avions et passagers en cours ne le sont pas : le trafic redémarre.

<img src="docs/screenshots/ui-preferences.png" width="420" alt="Préférences">

## 11. Pour les développeurs

### Lancer

Le jeu tient dans un seul `index.html`. Il suffit d'un serveur statique (les modules ES et les JSON ne se chargent pas en `file://`) :

```bash
python3 -m http.server 8000      # puis http://localhost:8000
```

Three.js r160 est chargé depuis esm.sh, avec jsDelivr en secours.

### Construire

```bash
python3 build.py    # injecte catalog.json et scenarios.json dans template.html → index.html
```

| Fichier | Rôle |
|---|---|
| `template.html` | **source** du jeu (HTML, CSS, JS dans un module unique) |
| `index.html` | build généré, à publier |
| `catalog.json` | objets, pièces, personnel (lignes au format DataTable Unreal, colonne `Name`) |
| `scenarios.json` | modes de jeu, tutoriel, effectifs et contrats de départ |
| `src/core/Traffic.js` | cœur de trafic (graphe, réservations, anti-blocage), sans Three.js |
| `src/core/TrafficGraph.json` | graphe exporté pour Unreal Engine |
| `ARCHITECTURE.md` | architecture et plan de migration vers Unreal |

À la publication, envoyer `index.html` **et** les JSON modifiés : le jeu lit d'abord les fichiers externes.

### Déboguer

`window.GateRush` expose tous les systèmes (`Sim`, `Grid`, `Eco`, `Traffic`, `Staff`, `Contracts`, `SaveGame`…), par exemple `GateRush.Traffic.exportGraph()` dans la console. La touche **B** affiche les chemins et les réservations.

### Tests

La bibliothèque *AirPort Mania Skills* fournit un harnais (Playwright + Three.js simulé) et 9 tests de comportement : exclusivité des pistes, absence de blocage, flux des passagers, transitions des avions, pose, économie, sauvegarde.

## 12. Feuille de route

- **Alpha (en cours)** : équilibrage du mode Normal, débarquement et récupération des bagages, contrôle des passeports, catering, réputation (étoiles), cartes de chaleur, sauvegarde v2.
- **Beta — AirPort Mania** : portage des systèmes validés vers Unreal Engine 5, assets modulaires (Blender, Substance), interface CommonUI, sortie PC.

---

*Captures de l'interface : rendu de l'interface seule, sans la scène 3D. © Alexandre Panizzoli / PixBlend.*
