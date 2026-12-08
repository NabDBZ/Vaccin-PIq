# Consultation du PIQ par profil — première version

Outil Web de **recherche documentaire** dans le *Protocole d’immunisation du Québec* (PIQ). Il permet d’entrer un âge et des conditions, des milieux ou des situations, puis de retrouver les vaccins et produits immunisants à examiner, les lignes d’indication du PIQ (avec leurs codes G, R et A) et le passage officiel correspondant. **Le clinicien prend la décision finale** : l’outil ne détermine pas qu’une dose est due.

- Fonctionne localement, sans compte, sans service payant, sans clé d’API et sans modèle de langage.
- Le profil reste **en mémoire pendant la consultation seulement** : aucune donnée dans les URL, les journaux, une analytique ou le stockage du navigateur. « Nouveau profil » efface tout.
- Données de l’instantané du **7 décembre 2026** (copie officielle hors ligne du 26 novembre 2026 en contrôle).

## Commandes

Prérequis : Node.js 20 ou plus récent (testé avec Node 22) et npm.

```bash
npm install          # installer les dépendances
npm run import       # importer l’édition active (sources/ → public/donnees/<édition>/), contrôle des totaux
npm test             # tests unitaires (Vitest) : totaux, recette Zona-SU, bornes d’âge, logique, recherche, confidentialité
npm run test:e2e     # parcours dans Chromium (Playwright) ; captures dans captures/
npm run dev          # lancer l’application : http://127.0.0.1:5173
```

Raccourci : `npm run demarrer` (import puis lancement). Pour une version optimisée : `npm run build` puis `npm run preview` (http://127.0.0.1:4173).

Pour `npm run test:e2e`, Playwright doit trouver Chromium. Si ce n’est pas déjà fait sur le poste : `npx playwright install chromium`.

## Ce que fait l’application

| Écran | Rôle |
|---|---|
| **Par profil** (`/`) | Profil modifiable à gauche (date de référence, âge en jours/semaines/mois/ans ou date de naissance, conditions avec recherche et états Présent/Absent/Inconnu, profils fictifs de démonstration). Résultats à droite, groupés par produit, puis indication par indication. |
| **Rechercher dans le PIQ** (`/recherche`) | Recherche plein texte locale sur 1 518 passages (359 pages et 45 feuillets), sans égard à la casse ni aux accents, avec sigles et synonymes. Distingue les fiches courantes, les bulletins historiques, la bibliographie et les feuillets. Sans résultat : « Aucun passage trouvé avec ces critères » et options pour élargir. |
| **Fiche** (`/fiches/:id`) | Lignes d’indication et correspondance avec le profil courant, section « Indications » en contexte (tableau, notes, paragraphes), autres rubriques avec liens officiels. Retour aux résultats avec le profil conservé. |
| **Passage** (`/passages/:id`) | Texte local d’une rubrique, chemin des titres, dates, lien officiel (ancre exacte, ancre parente ou page avec le titre à repérer). |
| **Couverture** (`/couverture`) | Totaux, état de validation des règles, chapitres, empreintes des fichiers d’entrée, légende officielle. |

### Onglets de la colonne de résultats : Produits, Calendrier, Synthèse

- **Produits** — les cartes par produit décrites ci-dessous.
- **Calendrier** — les 12 repères du calendrier régulier du PIQ situés selon l’âge saisi : *correspond au profil* (●), *à venir* (◷, avec la date ou l’intervalle de dates où l’âge sera atteint), *âge dépassé — vérifier le statut vaccinal* (✓, regroupés), *selon la situation* (◆, ex. grossesse). Un repère dépassé ne signifie pas qu’une dose manque. Sous « Selon la situation » : les produits visés par les conditions, milieux et situations du profil, avec un lien vers la rubrique **Administration** de leur fiche (posologie, nombre de doses et intervalles). Les fenêtres d’âge autour des repères sont des règles candidates (`regles/pistes.json`).
- **Synthèse** — document prêt à coller ou à enregistrer : profil, précisions à apporter, produits par niveau avec ligne, code G/R/A et texte (complet ou résumé), liens officiels, repères du calendrier, légende officielle et rappels. Seuls les lignes et critères liés au profil déclaré sont repris; les autres sont comptés (« Non repris ici… — voir la fiche »).

Boutons toujours disponibles dès qu’un profil est saisi :

- **Copier la synthèse** — copie le texte brut et une version mise en forme (collage dans un traitement de texte ou un dossier).
- **Exporter en PDF** — ouvre l’impression du navigateur; choisir « Enregistrer au format PDF ». Seule la synthèse est imprimée; le nom de fichier proposé ne contient aucune donnée de profil.
- **Texte complet des lignes** — décocher pour une version courte (première phrase et élément de liste qui rejoint le profil).

La synthèse contient le profil saisi : elle est produite seulement à la demande, rien n’est conservé par l’outil. Le document copié ou enregistré relève des règles de confidentialité du milieu.

### Deux niveaux de résultat

1. **« À consulter pour ce profil »** — le calendrier régulier (12 entrées) ou un tableau transversal (13 conditions médicales, 17 milieux ou habitudes de vie) associe le produit à l’âge ou à la condition. Fonctionne sur l’ensemble des tableaux importés. Les qualificatifs entre parenthèses (ex. « HB (si hémodialyse, dialyse péritonéale ou insuffisance rénale chronique) ») sont affichés tels quels; s’ils dépendent d’une précision non fournie, l’état est **« À préciser »** avec la question correspondante. Aucun statut n’est attribué à partir de la seule case cochée.
2. **« Indication correspondant aux critères »** — une règle structurée relie les réponses à une ligne précise de la fiche. Si un critère manque : « À préciser » et la question. Chaque règle a un **état de validation**. Toutes les règles de cette version sont **candidates** : elles ne sont exercées qu’en **mode d’essai**, toujours signalé par un bandeau (activé automatiquement par les profils fictifs).

Les codes G, R et A sont conservés **par ligne d’indication**, tels qu’ils figurent dans la source, avec la légende officielle. Les deux lignes discordantes de la fiche d’encéphalite japonaise (L2, L3) affichent « Code à clarifier » avec les valeurs brutes et leur lien. L’absence de code ne permet de conclure ni à la non-gratuité ni à l’absence d’indication.

## Design de l’interface

Direction v4 « Graduations », à l’identité de MDose.ai : référence dans `docs/DESIGN.md` (§0 pour la v4 ; parcours, contenu à préserver et contrat des tests repris de la v3), identité relevée dans `docs/marque/MDOSE-identite.md`. Jetons dans `src/styles/tokens.css` ; polices Bricolage Grotesque et Roboto embarquées (`@fontsource-variable/*`, aucune requête externe). Icônes, marque de l’outil et illustrations dessinées sur mesure dans `src/composants/icones/` (catalogue : `docs/marque/assets.md`, planche : `captures/v4/assets/planche.png`).

Audits A à Z (fonctionnement, ergonomie et performance, exactitude de l’information) : `docs/audit/`. Les choix cliniques provisoires à valider sont listés dans `docs/audit/decisions-cliniques-en-attente.md`.

## Organisation du dépôt

```
sources/
  PIQ-collecte-et-conception.zip    archive livrée, conservée telle quelle
  edition-2026-12-07/               archive décompressée sans modification (documents, CSV, JSON, corpus HTML, feuillets)
regles/                             fichiers rédigés à la main, versionnés et révisables
  editions.json                     éditions importables, dossier source et totaux attendus
  produits.json                     identifiants courts des fiches; sigles des tableaux → fiches
  concepts.json                     vocabulaire du profil (conditions, milieux, situations, précisions, synonymes, questions)
  pistes.json                       fenêtres d’âge du calendrier régulier; qualificatifs des tableaux transversaux
  indications/<fiche>.json          règles d’indication candidates, avec cas d’essai
  RAPPORT-REGLES.md                 lignes encodées / non encodées et points à soumettre au réviseur
scripts/
  importer.ts                       import reproductible + contrôle des totaux + validation des règles
  comparer-editions.ts              comparaison de deux éditions et liste des règles à réviser
  lignes.ts                         affiche les lignes d’une fiche avec leur identifiant et leur empreinte
  e2e.mjs                           parcours de bout en bout dans le navigateur
public/donnees/<édition>/           paquet importé (versionné) : edition.json, fiches.json, tableaux.json, pages.json, passages.json, regles.json
src/contrat/types.ts                contrat de données commun (import, moteur, interface, tests)
src/moteur/                         âge civil, logique à trois valeurs, pistes et règles, recherche, validation
src/                                interface React (pages, composants, état en mémoire)
tests/                              tests unitaires
```

## Import et contrôle des totaux

`npm run import` lit le dossier source déclaré dans `regles/editions.json`, puis :

- calcule l’empreinte SHA-256 de chaque fichier d’entrée (consignée dans `edition.json` et affichée dans « Couverture »);
- construit les fiches et les 132 lignes d’indication (CSV) avec la section HTML en contexte (JSON), assainie (liste blanche de balises, liens absolus, pictogrammes remplacés par leur lettre et leur libellé);
- découpe les 359 pages du corpus en passages par titre (h2 à h5) avec ancres officielles, en regroupant les 24 adresses au contenu identique;
- relie chaque sigle des tableaux transversaux à une fiche;
- valide les fichiers de `regles/` (références, empreintes) et **rejoue tous les cas d’essai**;
- **s’interrompt** si un total diffère des attendus (132 lignes sur 40 fiches dont 82 G, 28 R, 20 A et 2 à clarifier; 12 entrées de calendrier; 13 conditions; 17 milieux; 359 pages) ou si une référence est invalide, en indiquant la cause.

## Ajouter ou réviser une règle

1. Afficher les lignes de la fiche et leur empreinte : `npm run lignes -- hb`.
2. Dans `regles/indications/<fiche>.json`, ajouter ou modifier une entrée (voir `zona-su.json` comme modèle) :
   - `indication` : `<fiche>#L<n>`; `empreinte_source` : l’empreinte affichée à l’étape 1;
   - `applicabilite` : expression avec `tous` (ET), `un_parmi` (OU), `non`, `age` (`min`/`max`, unité `jours|semaines|mois|ans`, `inclusif`) et `concept`;
   - `exceptions` : la règle vaut « applicabilité ET NON(exception) »; `non_encode` : ce qui reste à lire dans la fiche;
   - `cas_essai` : au moins un cas concordant, un cas limite ou exclu et, si possible, un cas avec donnée manquante (`attendu` : `applicable`, `non_applicable` ou `a_preciser`).
3. Si un concept manque, l’ajouter à `regles/concepts.json` (avec `parents`, `synonymes` et une `question`).
4. Exécuter `npm run import` (rejoue les cas d’essai) puis `npm test`.
5. **Validation clinique** : après relecture du passage officiel par la personne responsable, remplacer dans `validation` : `"etat": "validee"`, `"revise_par"`, `"revise_le"` et une `note`. Une règle validée est exercée sans le mode d’essai. Les états `suspendue` et `retiree` retirent une règle des correspondances sans la supprimer.

Une règle ne doit jamais viser une ligne au code « À clarifier » (l’import le refuse).

## Comparer une nouvelle édition du PIQ

1. Déposer la nouvelle collecte dans un nouveau dossier (ex. `sources/edition-2027-03-15/`, même structure) sans modifier l’ancien.
2. Ajouter l’édition dans `regles/editions.json` avec ses totaux attendus (relevés dans son document de collecte). Laisser `active` sur l’ancienne édition pour l’instant.
3. `npm run import -- 2027-03-15` : en cas d’écart de totaux, l’import s’arrête et nomme l’écart.
4. `npm run comparer -- 2026-12-07 2027-03-15` : produit `rapports/comparaison-2026-12-07-2027-03-15.md` (lignes ajoutées, retirées, déplacées ou modifiées avec texte avant/après, codes, dates, tableaux, pages, fichiers d’entrée) et la **liste des règles, pistes et concepts à réviser**. Code de sortie 2 s’il y a des révisions à faire.
5. Les règles dont le texte source a changé sont **suspendues automatiquement** (empreinte différente) et l’interface affiche « Passage modifié depuis la rédaction ». Réviser, mettre à jour `empreinte_source` et les cas d’essai, puis passer `active` à la nouvelle édition et relancer `npm run import` et les tests.

L’ancienne édition reste dans `public/donnees/` et `sources/` pour l’audit.

## Limites connues de cette version

- Toutes les règles, fenêtres de calendrier et qualificatifs sont **candidats à la révision clinique** (voir « Couverture » et `regles/RAPPORT-REGLES.md`).
- Non couverts par les règles : historique des doses et intervalles, contre-indications et précautions, algorithmes de postexposition (images, outils interactifs), exigences propres aux pays pour les voyageurs, âge à une date autre que la date de référence (ex. début de saison du VRS, posé comme question).
- Les fenêtres d’âge du calendrier régulier sont une convention de repérage (ex. « 4e année du primaire » ≈ 8 à 10 ans).
- Les feuillets sont des textes extraits de PDF (tableaux aplatis) : lire le PDF officiel.
- Convention d’âge civil : un anniversaire tombant un jour inexistant (29 février, 31) est retenu le dernier jour du mois.
- Avant toute diffusion du contenu repris du PIQ sur une plateforme partagée, vérifier les [mentions légales et conditions de reproduction](https://msss.gouv.qc.ca/professionnels/vaccination/piq-informations-generales/mentions-legales-et-credits/).
