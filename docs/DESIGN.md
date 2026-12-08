# Direction d’interface — version 4 « Graduations » (identité MDose.ai)

> La v4 remplace l’habillage de la v3 (« Sarcelle clinique ») ; le **parcours (§2), le contenu à préserver (§6)
> et le contrat e2e (§7) de la v3 restent valides**. Lire aussi `docs/marque/MDOSE-identite.md` (§2 et §4) et
> regarder `docs/marque/captures/*.png` et `captures/v4/assets/planche.png`.

## 0. Intention v4

L’outil est un produit **MDose.ai** : moderne, net, technique, rassurant, au service des pharmaciens. Il doit
avoir l’air conçu pour nous, pas assemblé à partir de composants génériques.

Signature (répétée partout, avec sobriété) :
1. **Encre navy `#001449` sur blanc bleuté**, titres en **Bricolage Grotesque 600** à approche serrée
   (−0,025 em), texte en **Roboto**. Le h1 de l’accueil et les grands chiffres peuvent porter le
   `--degrade-signature` en texte détouré (≥ 24 px seulement, repli `color: var(--navy)` en `forced-colors`).
2. **Les graduations** (motif tiré du logo, échelle d’une seringue) : réglette `--graduations` sous l’en-tête
   ou comme séparateur de section, jauges et frise du calendrier graduées, éventail radial dans la marque.
   Toujours décoratif, jamais derrière du texte.
3. **Grille à filets** plutôt que cartes ombrées : cellules bordées 1 px `--ligne`, rayons 6/10 px, survol
   `--surface-douce` + `--ombre-survol` léger. Un seul niveau de boîte.
4. **Surtitres éditoriaux numérotés** : « 01 · ÂGE », « 02 · CONDITIONS » en Roboto 13 px capitales,
   approche `--surtitre-approche`, couleur `--bleu`.
5. **En-tête en verre** (`--verre`, `backdrop-filter: blur(var(--flou-verre))`), 64 px, filet inférieur
   2 px en `--degrade-signature`, marque `<MarqueOutil>` à gauche.
6. **Assets sur mesure uniquement** : plus aucune icône `lucide-react` dans l’interface. Utiliser
   `src/composants/icones/` :
   - `<Icone nom="…" taille={16|20|24} />` (64 icônes : interface, types de produit, états, catégories de
     condition, jalons du calendrier ; table de correspondance Lucide → nom dans `docs/marque/assets.md`) ;
   - `<MarqueOutil variante="complete|compacte" />` ;
   - `<Illustration nom="accueil|aucun-resultat|calendrier-vide|synthese-prete" />`, `<MotifFond />`,
     `MOTIF_POINTS_URI`, `MOTIF_GRADUATIONS_URI`.
   Les types de produit et les jalons du calendrier **doivent** afficher leur pictogramme ; les catégories de
   condition aussi là où elles apparaissent (puces, raccourcis, filtres).
7. **Teintes de famille** (`--famille-vaccin|immuno|anticorps|test`) en fond de l’en-tête des rangées de
   produit et des pictogrammes, texte toujours navy.

États cliniques et codes G/R/A : mêmes principes que la v3 (couleur jamais seule, icône + mot), nouvelles
valeurs dans `tokens.css`. Le ciel `#2291d1` n’est **jamais** utilisé pour du texte courant ni pour un état ;
pour un accent lisible, `--ciel-texte`. Focus : anneau 3 px `--focus` décalé de 3 px.

Une seule action primaire pleine (navy) par écran : « Exporter en PDF ». Mouvement : transitions
`--duree`/`--courbe`, élévation de −2 px au survol des boutons, aucune animation sous
`prefers-reduced-motion`. Aucune requête externe : polices embarquées via `@fontsource-variable/*`.

---

# Référence v3 « Sarcelle clinique » (parcours, contenu, contrat — toujours valides)

Ce document est la référence de la refonte intégrale. Il synthétise trois recherches :
`docs/recherche/01-sante-services-publics.md`, `02-ergonomie-ux-accessibilite.md`, `03-direction-visuelle.md`.
Lire au minimum ce document en entier et la section 4 de `03-direction-visuelle.md`.

## 1. Intention

Un outil de travail clinique **rassurant, net et rapide** : papier chaud, encre bleu-nuit, une sarcelle signature,
une typographie humaniste (Source Sans 3). Il ne ressemble à aucune institution (pas de charte Québec.ca,
Canada.ca, NHS, CDC ; aucun logo officiel). L’identité vient de trois éléments répétés partout :

1. le **filet sarcelle de 3 px** (haut de l’en-tête, bord gauche de l’élément actif ou sélectionné) ;
2. les **carrés-lettres G / R / A** pleins (lettre blanche sur aplat) suivis du mot ;
3. les **pilules d’état** pâles avec icône de forme distincte : ✓ correspond · ? à préciser · → à consulter · ! alerte.

Diagnostic à corriger (« vide et surchargé à la fois ») : trop de blanc entre des éléments sans lien, trop
d’éléments de même poids dans les zones actives, aucune signature visuelle. Remèdes : un rythme
**intérieur < extérieur** (petit écart dans un groupe, grand entre groupes), 3 niveaux typographiques visibles
par écran, un seul niveau de boîte, une seule action primaire colorée par écran, un état initial utile.

**Test du plissement d’yeux** (à faire sur chaque capture) : en moins de 2 s on distingue 1) le profil,
2) le premier groupe de résultats, 3) l’action d’export — et rien d’autre n’attire l’œil.

## 2. Parcours utilisateur cible

Modèle hybride (recherche 01, §2) : une page de consultation ; profil à gauche en sections, résultats à droite
qui se recalculent immédiatement (pas de bouton « Calculer »), contexte toujours visible.

| # | Étape | Actions |
|---|---|---|
| 1 | Arrivée sur `/` : le focus est dans **Âge** ; la zone de résultats affiche un **accueil utile** (consigne en une phrase, raccourcis de conditions fréquentes, profils fictifs). | 0 |
| 2 | Saisir l’âge (« 65 ») : les résultats apparaissent aussitôt. | 1–2 |
| 3 | Chercher une condition (« diab » + Entrée = Présent) ou cliquer un raccourci. | 2 / condition |
| 4 | Répondre aux **précisions** affichées dans la colonne de profil (Présent / Absent). | 1 / précision |
| 5 | Lire **En bref** puis les groupes ; ouvrir un produit pour ses lignes. | lecture |
| 6 | **Copier** ou **Exporter en PDF** (toujours dans la barre de contexte). | 1 |
| 7 | **Nouveau profil** : tout est effacé, focus dans Âge. | 1 |

Cibles : 65 ans sans condition → synthèse ≤ 5 actions (< 15 s) ; 65 ans + diabète → ≤ 7 actions (< 30 s) ;
profil à 3 conditions + 2 précisions → < 60 s.

## 3. Gabarit

- **En-tête** (56 px, fond surface, filet sarcelle 3 px en haut) : monogramme (icône Lucide `Syringe` ou
  `ShieldPlus` dans un carré sarcelle à rayon 8), nom « Consultation du PIQ », date du corpus en petit (tnum) ;
  navigation à onglets (Consultation, Recherche, Fiches, Couverture) ; « Nouveau profil » à droite.
- **Bandeau du mode d’essai** : discret mais visible, fond `--precis-pale`, bordure gauche 4 px `--precis`,
  une phrase + bouton (rendu par le lot 3 dans `PanneauResultats`, ou déplacé par le lot 2 : à coordonner via
  l’intégrateur ; par défaut il reste dans `PanneauResultats`).
- **Consultation** (≥ 1024 px) : conteneur max 1200 px, colonne profil 360 px **collante** (défilement interne),
  gouttière 32 px, colonne résultats fluide. < 1024 px : une colonne ; résumé du profil replié en tête.
- **Colonne profil** : une seule surface blanche (rayon 12), sections séparées par des filets, chacune avec
  un titre court et un **statut** à droite (« Renseigné », « Non précisé ») :
  1. Âge · 2. Précisions demandées (si présentes, mises en évidence en `--precis-pale`) ·
  3. Conditions et situations (recherche + puces sélectionnées + raccourcis « Parcourir ») ·
  pied : profils fictifs + confidentialité en une ligne.
- **Barre de contexte** (en tête de la colonne résultats, collante) : puces du profil (âge, conditions
  présentes/absentes, retirables), onglets **Produits / Calendrier / Synthèse**, actions **Copier la synthèse**
  et **Exporter en PDF** (une seule action primaire pleine par écran : Exporter en PDF).
- **Produits** : bloc **En bref** (compteurs par niveau avec icône + mot ; légende G/R/A compacte toujours
  visible) puis un **panneau par niveau** (surface blanche, rayon 12) contenant des **rangées de produits
  séparées par des filets** (pas de carte dans la carte). Rangée = sigle sarcelle 600 + nom, pilule d’état,
  carrés G/R/A, une phrase « Pourquoi », dépliage des lignes du PIQ (texte tronqué à 3 lignes + « Lire la
  ligne complète », critères ✓ ? ✗, liens). La question à préciser est visible sans dépliage. Bordure gauche
  3 px à la couleur de l’état.
- **Calendrier** : ≥ 900 px, **frise horizontale** des repères (rail 2 px, pastilles, âge en tnum, sigles
  empilés, marqueur pointillé `--focus` « Âge actuel ») ; < 900 px, liste verticale. Toujours une structure
  lisible au lecteur d’écran. Puis « Calendrier propre à chaque produit » en rangées avec liens « Posologie et
  calendrier ».
- **Synthèse** : feuille blanche façon document (marges généreuses, en-tête sarcelle), identique à l’impression.

## 4. Système (les valeurs sont dans `src/styles/tokens.css`)

- Typo : 14 (méta) / 17 (corps) / 20 (h3) / 25 (h2) / 31 (h1) ; interligne 1,5 / 1,2 titres ; ≤ 68 ch.
- Espacements 4·8·12·16·24·32·48. Rayons 8 (contrôles) / 12 (panneaux) / pilule (tags).
- Ombre « papier » au repos, ombre haute pour les éléments flottants seulement.
- Icônes : **sur mesure** (`src/composants/icones/Icone.tsx`), trait 1,75, 16–20 px, `aria-hidden` ; jamais seules pour porter un sens. *(v4 : lucide-react n’est plus utilisé.)*
- Liens soulignés dans le texte ; focus = anneau 2 px `--focus` décalé de 2 px, jamais masqué (WCAG 2.4.11).
- Couleur jamais seule : icône + mot. Rouge réservé à « Code à clarifier » et aux vrais avertissements.
- Mouvement : `--duree` (150 ms) ease-out, coupé si `prefers-reduced-motion`.
- Cibles ≥ 44 px ; 320 px sans défilement horizontal ; zoom 200 % ; `forced-colors` lisible.
- Aucune requête externe ; police embarquée (`@fontsource-variable/source-sans-3`, importée dans tokens.css).

## 5. Répartition des fichiers (aucun chevauchement)

| Lot | Fichiers modifiables |
|---|---|
| **1 — Gabarit, système, pages secondaires** | `src/App.tsx`, `src/composants/communs.tsx`, `src/pages/PageRecherche.tsx`, `src/pages/PageFiche.tsx`, `src/pages/PagePassage.tsx`, `src/pages/PageCouverture.tsx`, `src/styles/base.css`, `src/styles/pages.css` |
| **2 — Profil, parcours, page de consultation** | `src/composants/PanneauProfil.tsx`, `src/pages/PageProfil.tsx`, `src/styles/profil.css` |
| **3 — Produits** | `src/composants/Resultats.tsx`, `src/styles/resultats.css` |
| **4 — Calendrier et synthèse** | `src/composants/Calendrier.tsx`, `src/composants/Synthese.tsx`, `src/styles/outils.css` |
| **5 — Assets (v4)** | `src/composants/icones/*`, `src/assets/*`, `index.html` (favicon), `docs/marque/assets.md` |

v4 : les lots 1–4 **lisent** `src/composants/icones/` sans le modifier ; un besoin d’icône manquante ou un
défaut d’icône est signalé (ou demandé au lot 5). Les lots 1–4 retirent tous les imports `lucide-react` de
leurs fichiers.

Interdits à tous : `src/moteur/`, `src/contrat/`, `src/etat/`, `src/demo/`, `regles/`, `scripts/`, `public/`,
`tests/`, `src/styles/tokens.css`, `package.json`. Signaler un jeton manquant au lieu d’inventer une couleur.
Les lots travaillent **en même temps** : ne pas toucher aux fichiers des autres, même pour corriger.

Dépendances entre lots :
- `communs.tsx` (lot 1) est utilisé par les lots 2–4 : garder ses exports et props (ajouts facultatifs permis).
- Les classes `.badge`, `.niveau-*`, `.etat-*`, `.code-*`, `.bouton*`, champs : styles de base dans `base.css`
  (lot 1). Les icônes des badges de niveau/état viennent de `base.css` : les autres lots **n’en ajoutent pas**
  à l’intérieur de ces badges.
- `PageProfil.tsx` (lot 2) rend `PanneauResultats` (lot 3), `VueCalendrier`, `DocumentSynthese` et
  `ActionsSynthese` (lot 4) : leurs props actuelles restent valides ; le lot 2 place `ActionsSynthese` dans la
  barre de contexte. Le lot 3 rend « En bref » en tête de `PanneauResultats`.

## 6. Contenu à préserver (exigences cliniques)

Tout ce qui est affiché aujourd’hui reste accessible (éventuellement replié) : pourquoi le produit ressort,
ce que dit le PIQ (texte de ligne, code G/R/A tel que dans la source, légende officielle, notes), données
manquantes et où vérifier (liens officiels, passage local), date de fiche, type de produit, état de validation
des règles (« règle candidate », mode d’essai), rappel « une indication documentée ne suffit pas à déterminer
qu’une dose est due », « Code à clarifier » pour EJ L2/L3. Jamais « aucun vaccin recommandé » ni « à
administrer ». Aucune donnée de profil dans l’URL, le stockage ou la console.

## 7. Contrat avec les tests de bout en bout (`scripts/e2e.mjs`)

Garder ces identifiants, classes et textes, ou signaler précisément ce qui doit changer :
`#titre-profil`, `#profil-demo` (un `<select>` visible), `#age-valeur`, `#recherche-concept`,
`#liste-concepts [role=option]`, `.selection li` (une par concept précisé), `#produit-<id>` (titre de produit
dans un `article`), `.ligne-indication` + `etat-<etat>` + `.repere` contenant « Ligne L<n> »,
`.badge.code-clarifier` dans `.carte` (page fiche EJ), `.ligne-indication .source a`, `.resume-mobile`
(visible sur téléphone), `.categories label` (avec « (n) »), `.liste-passages li`, `.extrait mark`,
`.html-source`, `.page-passage`, `.badge.categorie.cat-<catégorie>`, `#champ-recherche`.
Onglets : `role="tab"` nommés « Produits », « Calendrier », « Synthèse », ids `#onglet-produits|calendrier|synthese`,
flèches gauche/droite. Calendrier : `.repere.statut-actuel h3` (« 71 ans »), `.reperes-passes summary`
(« repères dépassés »), `.repere.statut-a_venir .etat-repere` contenant « entre le », `.produit-situation`
avec un lien « Posologie et calendrier ». Synthèse : `.vue-synthese .document-synthese`, bouton
« Copier la synthèse », `.message-copie` contenant « copiée », `.zone-impression .document-synthese`
visible en impression, `#racine` masqué en impression.
Textes : « Aller au contenu », « Saisir un âge ou ajouter une condition », « À préciser » (badge exact),
« Aucun statut n’est attribué », « Précision du tableau remplie », « Afficher le passage local », « Ouvrir la
rubrique officielle », « Retour aux résultats », « ← Retour », « Mode d’essai. » (une seule occurrence),
bouton « Activer le mode d’essai », bouton « Nouveau profil », « Indication correspondant aux critères — règle
candidate (mode d’essai) », « Aucun passage trouvé avec ces critères. », bouton contenant « n’importe lequel
des mots », titre « Passage local… », « Code à clarifier ».
Visibles sans clic : la carte HB et sa question sur l’hémodialyse (fieldset avec option « Oui » — v4 : les questions fermées se répondent Oui / Non / Inconnu) quand HB
est « À préciser » ; les rangées `.ligne-indication.etat-applicable` (au moins l’en-tête et le badge) des
produits au niveau « indication ».
Le test complet se lance avec `npm run test:e2e` (port 5179) : à exécuter à la fin si les autres lots ne
l’utilisent pas en même temps ; sinon copier `scripts/e2e.mjs` dans le scratchpad et changer le port.

## 8. Vérification par chaque lot

`npx tsc -b` sans erreur. Serveur de vérification sur le port du lot (1 : 5191, 2 : 5192, 3 : 5193, 4 : 5194) :
`npx vite --port 519X --strictPort --host 127.0.0.1` en arrière-plan. Captures Playwright
(`require('playwright')`) en 1366×900 et `devices['iPhone 13']`, profils fictifs via
`page.selectOption('#profil-demo', id)` : `renal-46`, `age-71`, `diabete-46`, `nourrisson-20-sem`, `grossesse-30`.
Captures finales dans `captures/v4/lot<N>/` (v4 ; port du lot 5 : 5195). Appliquer le test du plissement d’yeux. Arrêter le serveur.
Pas de commit. Rapport final : changements, captures, écarts au contrat, dépendances.
