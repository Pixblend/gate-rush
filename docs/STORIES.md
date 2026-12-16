# Histoires : personnalités, crises et gazette

Tout le texte du jeu qui « raconte » est écrit à la main dans trois fichiers JSON. Le jeu les combine avec des modèles de phrases et un hasard à graine. **Aucun LLM ne tourne pendant la partie, donc aucun coût en tokens et aucun serveur.** Une même graine redonne exactement les mêmes textes.

Pour ajouter du contenu, il suffit d'ajouter des lignes dans ces fichiers, puis de lancer `python3 build.py`. Les textes visibles par le joueur sont en anglais (US).

## Les trous `{…}`

Dans une phrase, `{first}` est remplacé par le prénom du passager, `{dest}` par sa destination, etc. Un trou inconnu reste affiché tel quel, ce qui le rend facile à repérer.

| Trou | Valeur |
|---|---|
| `{first}`, `{last}`, `{full}` | Prénom, nom, nom complet du passager |
| `{home}`, `{job}`, `{pet}`, `{wish}` | Ville d'origine, métier, animal, rêve (tirés de `stories.json`) |
| `{dest}`, `{airline}`, `{gate}` | Destination, compagnie, numéro de porte |
| `{item}` | Le comptoir ou le commerce concerné (« Check-in », « Croissant Café ») |
| `{ceo}`, `{name}` | Crises : le PDG de l'aéroport (un par partie), une personne au hasard |
| `{n}`, `{f}`, `{money}`, `{sat}`, `{best}` | Gazette : passagers, vols, argent, satisfaction, record de combo |

## `personas.json` : profils et traits

Une ligne par profil (`Kind: "Archetype"`) ou par trait (`Kind: "Trait"`). Chaque passager reçoit un profil et deux traits.

| Champ | Rôle |
|---|---|
| `Weight` | Fréquence relative du tirage |
| `AirlineWeights` | Profils seulement : fréquence par compagnie (`{"polar": 6}` = beaucoup d'hommes d'affaires chez Polar Express) |
| `PatienceMult` | Plus de 1 = s'énerve plus vite dans les files |
| `SpendMult` | Multiplie les dépenses dans les boutiques |
| `NeedBias` | Ajoute ou retire de l'envie (`{"hunger": 0.45}` = a faim plus souvent) |
| `Excludes` | Traits incompatibles (pas « grincheux » et « joyeux » à la fois) |

## `stories.json` : la boîte à phrases

Chaque ligne a un `Kind`, un `Tag` et une liste de phrases `Lines`. Le jeu en choisit une au hasard.

| Kind | Tag | Utilisé pour |
|---|---|---|
| `FirstName`, `LastName`, `Hometown`, `Job`, `Pet`, `Wish` | — | Identité des passagers |
| `Story` | profil (`business`, `tourist`, `vip`…) | Petite histoire du passager |
| `Thought` | moment (`queue`, `queue_long`, `served_hunger`, `delay`, `missed`…) | Pensées en bulle et dans le journal. `Icon` = emoji de la bulle |
| `Thought` | `moment@trait` (`queue@grumpy`) | Variante pour un trait ou un profil, choisie en priorité |
| `Review` | `topic_queue`, `topic_food`… et `stars1` à `stars5` | Avis : une phrase sur le sujet marquant, puis une phrase selon les étoiles |
| `Headline`, `Article` | sujet (`traffic`, `record_combo`, `missed_many`, `ufo`…) | Gros titres et articles de la gazette |
| `Classified`, `Weather` | — / `clear`, `night`, `storm` | Petites annonces et météo |

Moments de pensée reconnus : `arrive`, `queue`, `queue_long`, `missing_checkin`, `missing_security`, `missing_hunger`, `missing_toilet`, `missing`, `served_<besoin>`, `toilet_dirty`, `gate_wait`, `delay`, `panic`, `boarding_happy`, `boarding_grumpy`, `missed`, `scared`, `crisis_<Catégorie>`.

## `crises.json` : les crises

Une ligne par crise. Le directeur en tire une en continu : c'est le cœur du « Gate Rush ». La pause entre deux crises compte à partir de la décision précédente et raccourcit avec le **niveau de rush** (1 à 5), qui monte avec les passagers embarqués (0, 60, 150, 300, 600). Au niveau 1 : 20 à 35 s de répit ; au niveau 5 : 3 à 10 s, et 20 % de temps en moins pour décider. Les modes à événements (aliens, zombies, tempête, rush) vont un peu moins vite (`modePace`). Tout se règle dans `CONFIG.crises.rush` (`src/story/crises.js`). La carte de crise affiche « ⚡ Rush N ».

| Champ | Rôle |
|---|---|
| `Category` | `Strike`, `VIP`, `Weather`, `Scandal`, `Fire`, `Cartel`, `Airside` (tarmac, avions, bagages, tour), `Movie` (clins d'œil à des films, avec des titres et des noms inventés), `Viral` (délires internet : sac oublié, influenceur, sosie du King) (sert aux pensées et aux avis) |
| `Title`, `Text` | Ce que lit le joueur |
| `Weight`, `ModeWeights` | Fréquence, et fréquence par mode (`{"storm": 3}`) |
| `When` | Conditions : `staff:staff_security:1`, `item:viplounge`, `need:hunger`, `flights:1`, `boarded:5000` (après N passagers embarqués), séparées par des virgules |
| `TimeOfDay` | `any`, `day` ou `night` |
| `MinElapsedSec`, `CooldownSec` | Pas avant N secondes de jeu ; pas deux fois en moins de N secondes |
| `DecideSec`, `DefaultChoice` | Temps pour choisir ; réaction appliquée si le joueur ne choisit pas |
| `FollowUpOnly` | Crise qui n'arrive que comme suite d'une autre |
| `OnOpen` | Effets immédiats à l'ouverture (le séisme fait paniquer) |
| `Choices` | 2 ou 3 réactions (ci-dessous) |

Chaque réaction : `Label`, `Hint` (ce que le joueur voit), `Minigame` (`find_kid` : le joueur doit retrouver l'enfant au ballon rouge 🎈 dans la foule et cliquer dessus en `MinigameSec` secondes ; trouvé = `Success`, sinon `Fail`), `Cost`, `Requires` (mêmes conditions que `When`), `Chance` (0 à 1), `ChanceBonusStaff` + `ChanceBonus` (bonus par employé de ce type), `ChanceFromSat` (la chance vaut la satisfaction), puis `Success` et `Fail`, chacun avec `Text`, `Headline` (gros titre de la gazette), `Good` et `Effects`.

**Effets** (tous facultatifs) :

| Effet | Ce qu'il fait |
|---|---|
| `Money` | Gain (positif) ou amende (négatif) |
| `Sat` | Satisfaction des passagers présents |
| `Rep` | Réputation (satisfaction moyenne de l'aéroport) |
| `Morale` + `MoraleStaff` | Moral du personnel (d'un type, ou de tous) |
| `Wage` + `WageStaff` | Hausse de salaire (0.15 = +15 %) |
| `Rel` + `RelAirline` | Relation avec les compagnies (une compagnie, ou toutes) |
| `BreakCombo` | Casse la série de passagers heureux |
| `SlowNeed` + `SlowMult` + `SlowSec` | Un poste travaille N fois plus lentement pendant N secondes |
| `CloseNeed` + `CloseSec` | Un type de poste n'accepte plus de clients |
| `GroundStopSec` | Aucun nouveau vol pendant N secondes |
| `Panic` | N passagers paniquent (`-1` = tous) |
| `VipFlight` | Ajoute un vol express (charter VIP) |
| `FollowUp` + `FollowUpInSec` + `FollowUpChance` | Déclenche une autre crise plus tard |

**Ce qui rend les crises prenantes :** un compte à rebours, des choix risqués avec un pourcentage visible, des choix verrouillés tant qu'on n'a pas le bon personnel (une raison de construire et d'embaucher), des suites qui reviennent hanter le joueur (l'enveloppe à l'inspecteur, l'argent du cartel), et une prime « sang-froid » qui grandit à chaque crise bien gérée d'affilée.

## Ce qui n'est pas encore fait

- Les personnalités, crises et éditions ne sont pas sauvegardées (le format de sauvegarde ne change pas). Elles repartent à zéro au chargement.
- Les avis ne changent pas encore la note de l'aéroport (les étoiles viennent toujours de la satisfaction).
- Défis quotidiens : même graine pour tous chaque jour, possible sans serveur IA, plus tard.
