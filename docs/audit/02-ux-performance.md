# Audit 02 — Rapidité, fluidité, utilisation et accessibilité

*Audit du 8 décembre 2026, en mode rapport seulement : aucun fichier du projet n’a été modifié. Les scripts de mesure sont dans le scratchpad de la session (`audit-ux/`). Les captures sont dans `captures/audit/ux/`.*

**Banc d’essai :** build de production (`vite build`) servi par `vite preview` (compression gzip active) sur 127.0.0.1:5202, Chromium 1.63 (Playwright) sans cache, fenêtre de 1366 × 900. Le « poste lent » est simulé par CDP `Emulation.setCPUThrottlingRate` ×4 (et ×6 pour le chargement). Chaque chargement a été mesuré trois fois ; les interactions, une fois par taux.

Référentiels : `docs/DESIGN.md` §2 (parcours et cibles), `docs/recherche/02-ergonomie-ux-accessibilite.md` (R1 à R16 et check-list).

---

## 1. Synthèse

L’application est **accessible sur le plan technique** : axe-core ne relève aucune violation sur les 9 états de la consultation et aucun contraste calculé n’échoue. Elle ne fait aucune requête externe, s’affiche sans défilement horizontal à 320 px et respecte `prefers-reduced-motion`. **À la souris, les quatre parcours de DESIGN §2 respectent les cibles.**

Elle bute surtout sur quatre points :

1. **Le premier rendu utile est rapide**, mais **le fil principal est bloqué de 0,33 à 0,46 s (×1) et de 1,65 à 1,85 s (×4) juste après** : c’est la construction de l’index de recherche plein texte. Ce gel tombe pendant la frappe de l’âge, au moment où le focus vient d’être placé dans le champ.
2. **La recherche plein texte ralentit sur les requêtes fréquentes** : 0,56 s pour « vaccin » (×1), 3 s (×4). Presque tout ce temps sert à calculer les extraits de *tous* les résultats, alors qu’on n’en affiche que 20.
3. **Les parcours au clavier sont deux à trois fois plus longs que la cible** : 14 actions au lieu de ≤ 5 pour la synthèse à 65 ans, 38 au lieu de ≤ 14 pour le profil complexe. S’y ajoutent deux pièges de focus : le focus est perdu après « Activer le mode d’essai » et il est masqué sous la barre collante en Maj+Tab.
4. **Le sens du « mode d’essai » et du « 0 Indication correspondant aux critères » n’est pas clair** pour un nouvel utilisateur. Le champ Âge accepte aussi des saisies dangereuses : la molette fait passer 65 à 64, et « 6,5 » devient 65.

---

## 2. Mesures

### 2.1 Chargement (à froid, sans cache)

| Mesure | ×1 | ×4 | ×6 | Cible / commentaire |
|---|---|---|---|---|
| First Contentful Paint | 96–124 ms | 220–236 ms | 312–388 ms | Bon |
| Champ Âge inséré / première image avec le champ | 110–147 / 135–191 ms | 345–404 / 424–457 ms | 511–663 / 588–749 ms | Bon (focus bien placé dans Âge) |
| LCP | = FCP (paragraphe) | 220–236 ms | 312–388 ms | Bon |
| JSON du profil (edition, fiches, tableaux, regles) reçus | 116 ms | 325 ms | — | En parallèle, 100 Ko compressés |
| `passages.json` reçu | 251 ms | 579 ms | — | 6,12 Mo bruts / 820 Ko gzip |
| **Longue tâche « index de recherche »** (analyse JSON + MiniSearch) | **326–459 ms** (début vers 300 ms) | **1 645–1 852 ms** (début vers 900 ms) | **2 785–3 099 ms** | **Bloque toute frappe dans Âge** |
| Recherche plein texte disponible (`/recherche` à froid) | 674 ms | 3 138 ms | — | — |
| Délai d’écho d’une frappe faite pendant la tâche | jusqu’à ≈ 0,45 s | **jusqu’à ≈ 1,8 s** (mesuré : champ « prêt » pour Playwright à 2,9 s) | ≈ 3 s | R1 « la vitesse avant tout » |
| CLS au chargement | **0,081** (0,071 police → nav ; 0,011 date du corpus) | identique | — | < 0,1 (« bon »), mais évitable |
| CLS pendant les interactions | 0,00005 | — | — | Excellent |

Banc Node (même code, sans navigateur) : `JSON.parse(passages)` prend 8 à 14 ms ; `new IndexRecherche()` prend **369 à 494 ms**. C’est donc la construction de l’index qui coûte, et non l’analyse du JSON. Le champ `html` représente 3,1 Mo des 6,1 Mo de `passages.json` et ne sert pas à l’index.

### 2.2 Poids

| Ressource | Brut | Transféré (gzip) |
|---|---|---|
| JS (un seul bloc : React, router, MiniSearch, toutes les pages) | 434 Ko | 131 Ko |
| CSS | 113 Ko | 19,6 Ko |
| Police Source Sans 3 latin (seule chargée ; 6 autres sous-ensembles générés mais non chargés) | 29 Ko | 29 Ko |
| Données du profil (5 JSON) | 659 Ko | 100 Ko |
| `pages.json` | 278 Ko | 33 Ko |
| `passages.json` | **6 122 Ko** | **820 Ko** (6,1 Mo sans compression serveur) |
| DOM de la consultation (profil fictif) | ≈ 5 500 nœuds, **dont ≈ 4 500 (82 %) dans des `<details>` fermés** | — |

### 2.3 Recalcul après une action (de l’action à la fin des mutations du DOM, plus une image)

| Action | ×1 | ×4 | INP mesuré (Event Timing, ×4) |
|---|---|---|---|
| Frappe « 6 » (premier résultat) | 18 ms | 83 ms (175 ms en temps réel) | 160 ms |
| Frappe « 5 » (65 ans) | 17 ms | 80 ms | 128 ms |
| Changer l’unité (mois / ans) | 14 ms | 55–74 ms | 112 ms |
| Ajouter « Diabète » (Entrée) | 11 ms | 72 ms | 256 ms (incluant suggestions) |
| Ajouter « Asplénie » | 23 ms | 136 ms | — |
| **Activer le mode d’essai** | 96 ms | **419 ms** (584 ms en temps réel) | **480 ms** |
| Onglet Calendrier | 96 ms | 324 ms | 296 ms |
| Onglet Synthèse | 34 ms | 81 ms | — |
| Retour à l’onglet Produits | 62 ms | 144 ms | — |
| Charger un profil fictif (renal-46) | 67 ms | 339 ms | — |
| **Nouveau profil** | 121 ms | **517 ms** | — |
| Frappe rapide « 100 » (30 ms entre touches) | 101 ms | 239 ms | — |

Le seuil de 200 ms (INP « bon ») est franchi au ×4 par le mode d’essai, le Calendrier et Nouveau profil, et à peine par l’ajout de condition. La frappe dans l’âge reste fluide au ×1.

### 2.4 Recherche plein texte (`/recherche`, Entrée → résultats affichés)

| Requête | Résultats | ×1 | ×4 |
|---|---|---|---|
| hémodialyse | 7 | 41 ms | 102 ms |
| rage postexposition | 26 | 37 ms | 222 ms |
| Zona-SU | 41 | 61 ms | 374 ms |
| travailleur de la santé | 46 | 59 ms | 295 ms |
| grossesse | 110 | 180 ms | 400 ms |
| hépatite B | 164 | 123 ms | 912 ms |
| vaccination enfant (élargie) | 795 | 455 ms | 1 897 ms |
| **vaccin** | 1 119 | **564 ms** | **2 963 ms** |

Banc Node pour « vaccin » : la requête MiniSearch prend **4 ms**, le calcul des extraits des 1 119 résultats **452 ms**. Pour « hépatite B » : 1 ms contre 116 ms.

### 2.5 Parcours de DESIGN §2

Le nombre d’actions suit la convention de DESIGN §2 : une saisie de texte vaut une action, chaque touche de navigation ou chaque clic vaut une action. Le temps humain est estimé par le modèle KLM (frappe 0,28 s, pointage 1,1 s, clic 0,2 s, décision 1,35 s), sans la lecture. Le temps machine était < 1 s pour chaque parcours (×1). Les quatre parcours ont abouti au clavier et à la souris (copie confirmée, `window.print` appelé, onglet Calendrier sélectionné).

| Parcours | Cible | Souris : actions / KLM | Clavier seul : actions (frappes) / KLM | Verdict |
|---|---|---|---|---|
| P1 — 65 ans sans condition → synthèse copiée | ≤ 5 actions, < 15 s | **2** / 4,6 s | **14** (16) / 6,9 s : « 65 », Tab ×12, Entrée | Souris ✓ · clavier ✗ (actions) |
| P2 — 65 ans + diabète → PDF | ≤ 7, < 30 s | **5** / 12,3 s (6 / 15 s avec le mode d’essai) | **17** (22) / 9,9 s : « 65 », Entrée, « diab », Entrée, Tab ×12, Entrée | Souris ✓ · clavier ✗ |
| P3 — 18 mois → Calendrier | ≤ 6, < 30 s | **4** / ≈ 8,5 s | **13** (14) / 8,0 s : « 18 », Tab, « m », Tab ×9, → | Souris ✓ · clavier ✗ |
| P4 — 46 ans, MRC + diabète + asthme, 2 précisions → PDF | ≤ 14, < 60 s | **11** / 30,4 s | **38** (57) / 25,4 s : 4 saisies + 4 Entrée, Maj+Tab ×2, Entrée, Tab, Entrée, **Tab ×24**, Entrée | Souris ✓ · clavier ✗ |

L’enregistrement PDF ajoute au moins 2 actions dans la boîte d’impression du navigateur ; elles ne sont pas comptées. Au poste lent (×4), il faut ajouter jusqu’à 1,8 s si l’âge est tapé dans les 3 premières secondes.

### 2.6 Accessibilité, mesures automatiques

| Vérification | Résultat |
|---|---|
| axe-core 4.14.1 (WCAG 2.0/2.1/2.2 A-AA + bonnes pratiques) sur 18 états : accueil ; 65 ans (Produits, Calendrier, Synthèse) ; renal-46 avec dépliages fermés puis ouverts ; combobox ouverte ; 18 mois et grossesse au Calendrier ; Recherche vide et avec résultats ; Fiches ; fiche HB ; fiche EJ ; Couverture ; 404 ; Passage ; iPhone 13 | **0 violation sur la consultation.** `heading-order` (modérée) sur la fiche HB (2 nœuds), la fiche EJ (1) et la page Passage (1). Contrastes « incomplets » (dégradés, pseudo-éléments) vérifiés à part : voir ligne suivante |
| Contrastes calculés (texte visible et fond opaque le plus proche ; Produits, dépliages ouverts, Calendrier, Couverture) | **0 échec** (≥ 4,5:1, ou ≥ 3:1 pour le gros texte) |
| Requêtes externes | **0** |
| Débordement horizontal (320 × 568, iPhone 13 en portrait et en paysage, iPad en portrait et en paysage, 683 × 384 ≈ zoom 200 %) | **Aucun** |
| Part de l’écran occupée par les éléments collants | Bureau 1280 × 720 : 25 % (barre de contexte 182 px) ; iPad en paysage : 22 % ; iPhone 13 : 9 % ; 320 px et zoom 200 % : 0 % (désactivés). Limite de la check-list : 25 %, soit **à la limite** au bureau |
| `prefers-reduced-motion: reduce` | 0 transition ou animation active ; défilement non animé ✓ |
| `forced-colors: active` | Carrés G/R/A, pilules, onglet actif et précisions restent distinguables (capture `forced-colors-demo.png`) ✓ |
| Noms accessibles | Aucun bouton, lien ou `summary` sans nom (sur 501 contrôles) ✓ |
| Cibles < 24 px | Seulement des cases et des boutons radio inclus dans un libellé plus grand ✓. Sous 44 px (cible DESIGN) : « Retirer » des puces de la barre (36 px), « n précisions demandées » (36 px), bascule Présent/Absent (40 px) |
| Anneau de focus | 2 px `#b4530a` (5:1) partout au clavier ✓ |

---

## 3. Problèmes priorisés

Légende : **B** = bloquant · **M** = majeur · **m** = mineur · **S** = suggestion.

### Volet 1 — Rapidité et fluidité

#### M1. Gel du fil principal de 0,4 s (×1) à 1,8 s (×4) juste après l’affichage, pendant la saisie de l’âge
- **Reproduction :** à froid, au ×4, ouvrir `/` et taper « 65 » dès que le champ apparaît. Les chiffres apparaissent environ 1,8 s plus tard (longue tâche de 1 645 à 1 852 ms qui commence vers 900 ms). Au ×6 : 2,8 à 3,1 s.
- **Impact :** c’est la première impression de l’outil et elle contredit R1. Le gel tombe sur l’étape 2 du parcours, au moment où l’utilisateur pressé tape déjà. Sur un poste de CLSC ou de pharmacie chargé, on obtient des frappes « perdues » ou dupliquées.
- **Cause :** `src/etat/donnees.tsx` charge `passages.json` (6,1 Mo) et construit `new IndexRecherche(passages)` sur le fil principal à chaque chargement, quelle que soit la page. Le `setTimeout(0)` ne fait que reporter le gel d’une image. `src/moteur/recherche.ts` indexe en une seule passe (`ms.addAll`), ce qui prend environ 400 ms dans Node.
- **Correction :**
  1. construire l’index **dans un Web Worker**, qui fait aussi les recherches (le fil principal ne reçoit que les identifiants et les extraits) ;
  2. à défaut, construire l’index **à la demande** (première visite de `/recherche` ou du Calendrier) ou par morceaux avec `requestIdleCallback` / `addAllAsync` de MiniSearch ;
  3. séparer `passages.json` en `passages-index.json` (titre, rubrique, texte, catégorie : environ 1,9 Mo) et en `html` chargé par passage, ou par fiche, à l’ouverture.
- **Gain attendu :** plus aucune longue tâche > 100 ms après le premier rendu. La saisie de l’âge devient instantanée même au ×6, et environ 3 Mo d’analyse en moins par visite.

#### M2. Recherche plein texte lente sur les requêtes fréquentes (« vaccin » 0,56 s, puis 3 s au ×4)
- **Reproduction :** `/recherche`, saisir « vaccin », Entrée : 564 ms (×1) et 2 963 ms (×4). « hépatite B » : 912 ms au ×4. La recherche élargie « vaccination enfant » : 1,9 s au ×4.
- **Impact :** la page bloque sans indicateur de traitement. Une recherche classique doit répondre en moins de 100 ms.
- **Cause :** `IndexRecherche.rechercher()` (`src/moteur/recherche.ts`) appelle `extraits()` pour **chaque** résultat. `extraits()` normalise le texte caractère par caractère (99 % du temps : 452 ms sur 456 ms), alors que `PageRecherche.tsx` n’en affiche que 20 (`PAR_PAGE`).
- **Correction :** retourner les résultats sans extraits, puis calculer les extraits seulement pour la tranche affichée (`resultats.slice(0, nombre)`), dans le rendu ou dans le Worker. Mettre en cache le texte normalisé de chaque passage.
- **Gain attendu :** « vaccin » passe d’environ 560 ms à environ 25 ms (×1), et de 3 s à environ 120 ms (×4).

#### M3. Recalculs de 300 à 600 ms au poste lent (mode d’essai, Nouveau profil, Calendrier, profil fictif)
- **Reproduction :** au ×4, avec 65 ans et diabète, cliquer « Activer le mode d’essai » : 419 ms (INP 480 ms). « Nouveau profil » : 517 ms. Onglet Calendrier : 324 ms. Profil fictif : 339 ms.
- **Impact :** sensation de lourdeur et INP « à améliorer ». La frappe de l’âge reste correcte (80 ms au ×4).
- **Cause :**
  1. **82 % du DOM (≈ 4 500 nœuds sur 5 500) est rendu dans des `<details>` fermés** : le contenu de « Lignes de la fiche (n) », « Autres lignes », « Règle candidate » et du groupe « Autres indications possibles… » (10 cartes complètes, environ 2 300 à 2 800 nœuds) est monté même replié (`src/composants/Resultats.tsx`, `Secondaires` dans `src/pages/PageProfil.tsx`) ;
  2. `construireSynthese` et le portail `.zone-impression` (`ActionsSynthese`, `src/composants/Synthese.tsx`) sont recalculés et rendus **à chaque changement de profil**, même si personne ne copie ni n’imprime ;
  3. aucune mémoïsation de `CarteProduit` et pas de `useDeferredValue` sur le résultat.
- **Correction :**
  1. ne rendre le contenu d’un `<details>` qu’une fois ouvert (état `open` contrôlé par `onToggle`), en gardant l’en-tête et le compte ;
  2. construire la synthèse et le portail d’impression **seulement** dans l’onglet Synthèse ou au clic sur Copier / Exporter (`flushSync` avant `print()`) ;
  3. utiliser `React.memo(CarteProduit)` et `useDeferredValue(profil)` dans `useResultat` pour que la saisie reste prioritaire.
- **Gain attendu :** DOM ÷ 4 ; recalculs au ×4 ramenés à environ 100 ms ; INP < 200 ms partout.

#### m1. Saut de mise en page au chargement (CLS 0,081)
- **Reproduction :** charger `/` sans cache. Le décalage de 0,071 se produit à t ≈ 105 ms, juste après la réception de la police à 94 ms : `nav-principale` et `entete-actions` bougent. Il s’ajoute 0,011 à l’apparition de « Corpus du … » (`marque-texte`, `pied`).
- **Cause :** police chargée en `font-display: swap` sans préchargement ni repli ajusté (`@fontsource-variable/source-sans-3/wght.css` importé dans `tokens.css`). La date du corpus est insérée après les données (`src/App.tsx`).
- **Correction :** `<link rel="preload" as="font" type="font/woff2" crossorigin>` pour le sous-ensemble latin dans `index.html`, ou police de repli avec `size-adjust` / `ascent-override` ; réserver la hauteur de `.date-corpus`.
- **Gain :** CLS ≈ 0.

#### m2. Un seul bloc JS de 434 Ko (131 Ko gzip), et `passages.json` chargé sur toutes les pages
- **Cause :** aucun découpage du code (`src/App.tsx` importe toutes les pages) ; corpus chargé par `FournisseurDonnees` ; `fetch(..., { cache: 'no-cache' })` force une revalidation à chaque visite. Si l’outil est servi sans compression (hébergement statique simple), on transfère 6,1 Mo.
- **Correction :** `React.lazy` pour Recherche, Fiche, Passage et Couverture (avec MiniSearch) ; `cache: 'default'` avec un nom de fichier versionné par édition (le dossier l’est déjà) ; documenter l’exigence de compression ou livrer des `.json.gz` / `.br` précompressés.
- **Gain :** environ −30 à 40 % de JS au premier rendu ; zéro octet revalidé à la seconde visite.

#### S1. Indicateur de traitement
Pendant une recherche de plus de 150 ms ou pendant la construction de l’index, afficher « Recherche en cours… » (`aria-busy` sur la liste).

### Volet 2 — Utilisation et accessibilité

#### M4. Parcours au clavier 2 à 3 fois plus longs que la cible
- **Reproduction :** tableau 2.5. Après « 65 », il faut **12 Tab** pour atteindre « Copier la synthèse » et **24 Tab** dans le profil complexe pour atteindre « Exporter en PDF ».
- **Impact :** les cibles ≤ 5, ≤ 7, ≤ 6 et ≤ 14 actions ne sont pas atteintes au clavier (le temps reste sous la cible grâce à la frappe rapide). La check-list de la recherche 02 exige que « tout le parcours se fasse sans souris » efficacement.
- **Cause :** l’ordre DOM fait passer par Date de naissance, Date de référence, la recherche, les puces du profil (2 arrêts chacune), les 3 `summary` de « Parcourir les listes », le sélecteur de profils fictifs, puis les puces de la barre (2 à 6 arrêts) avant les onglets et les actions (`src/composants/PanneauProfil.tsx`, `PucesProfil` dans `src/pages/PageProfil.tsx`). Le lien « Aller aux résultats » prévu par la check-list n’existe pas : « Aller au contenu » mène au profil.
- **Correction :**
  1. ajouter un **second lien d’évitement « Aller aux résultats et à l’export »** et un raccourci annoncé dans l’aide, par exemple Alt+Maj+C pour copier, Alt+Maj+P pour le PDF et Alt+Maj+R pour les résultats (`aria-keyshortcuts`) ;
  2. dans la recherche de conditions vide, faire passer Entrée au bouton « Voir les résultats » ou aux onglets, comme Entrée dans l’âge passe déjà aux conditions ;
  3. sortir les profils fictifs de l’ordre principal (pied de page ou accueil seulement).
- **Gain attendu :** P1 en 4 actions (« 65 », Alt+Maj+C) ; P2 en 6 ; P4 sous 14.

#### M5. Focus perdu après « Activer / Quitter le mode d’essai »
- **Reproduction :** au clavier, avec un profil saisi, focus sur « Activer le mode d’essai », Entrée : `document.activeElement` = `body`. Même chose avec « Quitter le mode d’essai ». Le Tab suivant repart du début de la page (lien d’évitement).
- **Impact :** WCAG 2.4.3 (ordre du focus). L’utilisateur de lecteur d’écran n’entend aucun changement et perd sa place, après une action qui change tout le contenu.
- **Cause :** `src/composants/Resultats.tsx` remplace `bandeau-info` par `bandeau-essai` : le bouton focalisé est démonté.
- **Correction :** après le basculement, `requestAnimationFrame(() => bouton opposé.focus())`, ou garder un seul bouton dont le libellé change avec `aria-pressed`, et annoncer « Mode d’essai activé : n indications correspondant aux critères ».
- **Gain :** aucune perte de contexte.

#### M6. Focus masqué sous la barre de contexte collante (WCAG 2.4.11)
- **Reproduction :** profil renal-46, se placer dans les résultats et remonter avec Maj+Tab. « Filtres de lecture », « Légende officielle des codes » et le compteur « À consulter » reçoivent le focus **entièrement sous** la barre de 182 px. Le lien « Conditions médicales » est à moitié masqué (capture `focus-masque-barre-collante.png`).
- **Cause :** `html { scroll-padding-top: var(--e-4) }` (16 px) dans `src/styles/base.css`, alors que `.barre-contexte` est collante (`src/styles/profil.css`, l. 332) et mesure 182 px. Le `scroll-margin-top: 9rem` ne vise que les `[id]` de `.vue-resultats`.
- **Correction :** à partir de 1024 px, `html { scroll-padding-top: calc(var(--hauteur-barre, 190px) + 8px) }`, en mesurant la barre avec `ResizeObserver` et en écrivant la hauteur dans `--hauteur-barre`. Réduire aussi la barre : options d’export sur une ligne avec les onglets, case « Texte complet » déplacée dans l’onglet Synthèse. On peut viser environ 120 px.
- **Gain :** conformité 2.4.11 ; part collante ramenée à environ 15 %.

#### M7. Saisie de l’âge : la molette et la virgule modifient l’âge sans avertissement
- **Reproduction :**
  1. taper « 65 » (le focus est déjà dans le champ), laisser le pointeur sur le champ et faire tourner la molette : **l’âge devient 64** et les résultats sont recalculés ;
  2. taper « 6,5 » (virgule décimale française, par exemple 6 mois et demi) : **la valeur devient 65**, sans message, que la langue du navigateur soit fr-CA ou en-CA ;
  3. « 130 » ans est accepté sans signal de vraisemblance.
- **Impact :** un risque d’erreur clinique (65 → 64 change le repère « 65 ans » ; 6,5 → 65). Le champ a le focus automatiquement et se trouve dans une colonne collante, donc souvent sous le pointeur pendant le défilement.
- **Cause :** `<input type="number">` dans `SaisieAge` (`src/composants/PanneauProfil.tsx`).
- **Correction :** `type="text" inputMode="numeric" pattern="[0-9]*"` avec analyse explicite. Si l’utilisateur tape une virgule ou un point, afficher « Âge en nombre entier d’unités révolues (ex. 6 mois) ». Au minimum, `onWheel={(e) => e.currentTarget.blur()}`. Ajouter un avertissement non bloquant au-delà de 110 ans.
- **Gain :** les modifications silencieuses disparaissent.

#### M8. « Mode d’essai » et « 0 Indication correspondant aux critères » sont mal compris
- **Constat :**
  - Par défaut (aucune règle validée), la tuile « ✓ 0 Indication correspondant aux critères » est toujours à zéro. Pour 65 ans et diabète, un nouvel utilisateur lit « 0 indication » et peut conclure qu’il n’y en a aucune.
  - Il faut activer le mode d’essai pour voir 6 produits « Indication correspondant aux critères », contre 0 sans.
  - Les profils fictifs activent le mode tout seuls : la démonstration montre des indications, puis un vrai profil n’en montre plus.
  - Le bandeau gris parle de « niveaux », de « règles candidates » et de « validées cliniquement » sans dire ce que l’utilisateur perd ni ce qu’il gagne.
  - Captures : `bureau-04-65ans-diabete.png` et `bureau-05-65ans-diabete-essai.png`.
- **Impact :** fausse réassurance ou résultats incohérents d’une session à l’autre. La compréhension du produit repose sur ce bandeau.
- **Cause :** `PanneauResultats` (bandeaux et tuiles « En bref ») dans `src/composants/Resultats.tsx`.
- **Correction :**
  1. hors du mode d’essai, remplacer la tuile par « Indications — désactivées (règles non validées) » plutôt que « 0 » ;
  2. réécrire le bandeau en une phrase d’action, par exemple : « Les correspondances ligne par ligne ne sont pas encore validées. Les afficher à titre indicatif ? [Afficher (mode d’essai)] » ;
  3. rappeler l’état du mode dans la barre de contexte, par exemple une puce « Mode d’essai », pour qu’il reste visible en défilant.
- **Gain :** les quatre niveaux deviennent interprétables sans formation.

#### M9. Ligne marquée « Indication correspondant aux critères » qui affiche aussi un ✗
- **Reproduction :** 65 ans + diabète + mode d’essai, Inf injectable, ligne L1. Sous le badge vert, on lit « ✓ Âge : 6 mois ou plus et au plus 74 ans · ✓ Diabète · ✗ Cette ligne exige : Âge : 75 ans ou plus ». Même chose pour COVID-19 L1 (renal-46).
- **Impact :** le signal est contradictoire. Le clinicien pressé peut penser que la ligne ne s’applique pas, ou douter de l’outil.
- **Cause :** l’affichage des critères d’une règle à branches OU (`un_parmi`) liste aussi les branches non satisfaites (`src/composants/Resultats.tsx`, critères ✓ ? ✗).
- **Correction :** si la règle est applicable, n’afficher que la branche satisfaite. Placer les autres dans « Autres conditions de cette ligne (non requises ici) » en gris, sans ✗.

#### M10. Les raccourcis « Conditions fréquentes » disparaissent dès que l’âge est saisi
- **Reproduction :** taper « 65 » : l’accueil (et ses 8 raccourcis) est remplacé par les résultats.
- **Impact :** l’étape 3 de DESIGN (« ou cliquer un raccourci ») n’est possible qu’**avant** l’âge, donc à l’inverse de l’ordre de l’entrevue (R1, R8). Il faut alors taper dans la recherche ou ouvrir « Parcourir les listes ».
- **Cause :** `Accueil` n’est rendu que si `!saisi` (`src/pages/PageProfil.tsx`).
- **Correction :** afficher les raccourcis sous le champ « Conditions et situations » (puces compactes) tant qu’aucune condition n’est ajoutée.

#### m3. Annonce perdue après un clic sur un raccourci de l’accueil
- **Reproduction :** cliquer « Diabète » dans l’accueil : le message « Diabète : ajouté comme présent. » est écrit dans la région live d’`Accueil`, qui est démontée dans le même rendu. Rien n’est annoncé, sauf les compteurs.
- **Cause :** la région `role="status"` se trouve dans `Accueil` (`src/pages/PageProfil.tsx`).
- **Correction :** utiliser une région d’annonce unique et persistante dans `PageProfil` (contexte ou fonction `annoncer()`), partagée avec `PanneauProfil`.

#### m4. Le compteur `aria-live` n’est pas monté au premier résultat
- **Constat :** les annonces ne sont **pas bavardes**, ce qui est positif. Une seule mise à jour est faite par changement de résultat : « 3 produits : 0 avec indication…, 0 à préciser, 3 à consulter ». En revanche, la région `.compte` (`src/composants/Resultats.tsx`) est **créée avec son contenu** à la première frappe. NVDA et JAWS n’annoncent généralement pas une région insérée déjà remplie : le premier résultat (« 6 ») est muet.
- **Correction :** monter la région en permanence (vide à l’accueil). Retarder d’environ 500 ms l’annonce pendant la frappe de l’âge pour n’annoncer que « 65 » et pas « 6 » puis « 65 ».

#### m5. Résumé mobile tronqué qui masque « 2 précisions demandées »
- **Reproduction :** 320 px ou iPhone 13, profil renal-46 : « Profil 46 ans · Maladie rénale chronique · 2… » (`-webkit-line-clamp: 2` ; scrollHeight 59 contre clientHeight 39). Capture `320px-02-demo.png`.
- **Impact :** l’information qui demande une action est celle qui est coupée.
- **Cause :** `.resume-texte` dans `src/styles/profil.css` (≤ 63,99 rem).
- **Correction :** placer le compte de précisions en premier, ou dans un bouton distinct (« 2 précisions ») hors de la zone tronquée.

#### m6. Les précisions répondent par « Présent / Absent » à des questions fermées, et une question paraît redondante
- **Constat :**
  - Pour « La personne est-elle en hémodialyse… ? », les boutons « Présent » et « Absent » ne répondent pas à la question.
  - Après « Maladie rénale chronique » (présente), l’outil demande « La personne présente-t-elle une insuffisance rénale chronique ? », ce qui semble déjà dit pour un non-spécialiste. Le lien entre la condition déclarée et la sous-catégorie du PIQ n’est pas expliqué.
  - Capture `bureau-renal-precisions.png`.
- **Correction :** boutons « Oui » et « Non » pour les questions, en gardant les valeurs `present` / `absent` en interne. Ajouter une ligne d’aide : « Le PIQ distingue l’IRC de la maladie rénale chronique en général (ligne HB L…) ». Fichier : `src/composants/PanneauProfil.tsx`, questions de `regles/concepts.json`.

#### m7. Dates et date de référence peu lisibles
- **Constat :**
  - L’en-tête affiche « Corpus du 2026-12-07 » (ISO) alors que le reste affiche « 7 décembre 2026 ».
  - La synthèse juxtapose trois dates : « Corpus du : 7 décembre 2026 · Date de référence : 8 décembre 2026 · Édition : 2026-12-07 ».
  - La **date de référence** est repliée dans un `<details>` et n’apparaît ni dans la barre de contexte ni dans le résumé mobile. Si on la modifie (par exemple pour calculer l’âge au début de la saison du VRS), rien ne le signale hors de la colonne de profil.
- **Correction :** utiliser `dateLisible()` dans `src/App.tsx`. Ajouter une puce « au 1er nov. 2026 » dans la barre quand la date de référence ≠ aujourd’hui. Fusionner « Corpus » et « Édition » dans la synthèse (`src/composants/Synthese.tsx`).

#### m8. Codes G/R/A : compteurs non expliqués
- **Constat :** sous chaque produit, on lit « G 4 R 2 A 1 ». Le nombre de lignes par code n’est expliqué que par un `title` (survol), inaccessible au toucher et au clavier (`src/composants/communs.tsx`, `ResumeCodes`). La légende compacte (« G Gratuite, R Recommandée, A Autorisée ») est bien visible, ce qui est positif.
- **Correction :** texte visible ou `sr-only` : « G ×4 » avec « 4 lignes Gratuite », ou « Lignes : 4 G · 2 R · 1 A ».

#### m9. Libellés ambigus ou jargon
- **« Texte complet des lignes »** se trouve dans la barre de l’onglet Produits, mais ne modifie que la synthèse. Le renommer « Synthèse : texte complet des lignes » ou le déplacer dans l’onglet Synthèse.
- **« Passages à examiner »** est suivi de « 3 produits » : deux unités différentes pour le même compte. Choisir « Produits à examiner ».
- **« Filtres de lecture », « Couverture », « Corpus », « règle candidate »** : termes d’équipe projet. Proposer « Affiner l’affichage », « Données et sources », « Version du PIQ » et « règle non validée ».
- **« Autres indications possibles selon des renseignements non fournis (10 produits) »** est replié **sous** « Vaccination de base » en bas de page : facile à manquer. Le remonter sous « En bref » sous la forme d’un compteur, par exemple « 10 autres selon des renseignements non fournis ».
- La ligne « Pourquoi » à deux motifs est mal alignée : le second motif est décalé et précédé d’un grand blanc (`bureau-04-65ans-diabete-pleine.png`).

#### m10. Message d’erreur de l’âge affiché pendant la frappe
- **Constat :** taper « - » déclenche immédiatement `role="alert"` (« Entrer un nombre entier… »). R10 demande une validation à la sortie du champ.
- **Correction :** afficher l’erreur au `blur` ou après 800 ms d’inactivité (`src/composants/PanneauProfil.tsx`).

#### m11. `heading-order` (axe, modérée) sur les pages Fiche et Passage
- Fiche HB : `#produit-hb` et un `h4` qui suit directement un `h2` ; fiche EJ : `#produit-ej` ; Passage : un `h3` sans `h2`. Fichiers : `src/pages/PageFiche.tsx`, `src/pages/PagePassage.tsx`. Corriger les niveaux.

#### m12. Cibles de 36 à 40 px dans la barre et le profil
- « Retirer » des puces de contexte (36 px), « n précisions demandées » (36 px), bascule Présent/Absent (40 px). C’est conforme à WCAG 2.5.8 (24 px), mais sous la cible DESIGN de 44 px (tablette).

#### S2. Doublon « Profil / Profil » sur mobile
Le résumé « Profil âge non saisi [Masquer] » est suivi du titre « Profil » (`iphone13-01-accueil.png`). À l’accueil, masquer le résumé tant que rien n’est saisi.

#### S3. Lancer la recherche pendant la frappe
Sur `/recherche`, lancer la recherche avec un délai de 200 ms pendant la frappe, une fois M2 corrigé.

#### S4. Mesure en continu
Intégrer au test de bout en bout les mesures de ce rapport : longue tâche > 200 ms après le rendu, INP d’« Activer le mode d’essai » < 200 ms au ×4, focus non masqué en Maj+Tab, et un axe-core sur chaque vue.

---

## 4. Points conformes à souligner

- Focus automatique dans Âge à l’arrivée et après « Nouveau profil ». « Entrée » dans l’âge passe aux conditions. « diab » + Entrée ajoute la condition comme présente et laisse le focus dans le champ.
- Après une réponse à une précision, le focus passe à la précision suivante, puis à la recherche. Après le retrait d’une puce, il passe à la puce suivante. Les onglets suivent l’APG (flèches, `aria-selected`, `tabindex` mobile).
- Annonces sobres : une seule annonce résumée par changement de résultat, aucune pendant la frappe dans la combobox.
- Le premier rendu utile arrive en environ 0,1 s (×1) et en environ 0,45 s (×4). Aucune requête externe. La police est locale et seul le sous-ensemble latin est chargé.
- 320 px, zoom 200 %, iPhone 13 et iPad sans débordement. `prefers-reduced-motion` et `forced-colors` sont respectés. Aucun contraste en échec.
- À la souris, les 4 parcours respectent les cibles en actions et en temps.

---

## 5. Captures (`captures/audit/ux/`)

| Fichier | Contenu |
|---|---|
| `bureau-01-accueil.png` | État initial (focus dans Âge, raccourcis, profils fictifs) |
| `bureau-02-65ans(-pleine).png` | 65 ans, onglet Produits |
| `bureau-03-65ans-synthese.png` | Onglet Synthèse |
| `bureau-04-65ans-diabete(-pleine).png` | 65 ans + diabète, hors du mode d’essai (tuile « 0 Indication ») |
| `bureau-05-65ans-diabete-essai.png` | Même profil en mode d’essai (✗ dans une ligne applicable) |
| `bureau-06-defilement-barre-collante.png` | Barre de contexte collante (182 px) en défilement |
| `focus-masque-barre-collante.png` | Focus partiellement masqué par la barre en Maj+Tab |
| `bureau-renal-precisions.png`, `bureau-renal-demo.png` | Précisions demandées (Présent/Absent) |
| `bureau-18mois-calendrier(-pleine).png` | Calendrier à 18 mois |
| `recherche-vaccin.png`, `fiche-hb.png` | Recherche et fiche |
| `ipad-*.png`, `iphone13-*.png`, `320px-*.png`, `zoom200-*.png` | Formats réduits (troncature du résumé à 320 px) |
| `forced-colors-demo.png` | Mode contraste élevé |
