# Direction graphique — refonte de lisibilité (lot design)

## Objectif

Accélérer la prise en charge vaccinale. Un clinicien pressé, un étudiant ou une personne peu à l’aise avec l’informatique doit comprendre **en moins de 5 secondes** ce qui ressort pour le profil, et **en un clic** pourquoi, ce que dit le PIQ (code G/R/A) et ce qu’il reste à préciser. Constat actuel : rendu lourd (cartes imbriquées, bordures partout, texte intégral des lignes déroulé, mentions légales répétées sur chaque ligne, badges multiples de même poids, panneau de profil très long).

## Principes

1. **Synthèse d’abord, détail sur demande.** Chaque produit se lit d’abord en une ligne ou un bloc court : sigle + nom, type, état, codes présents, motif principal, question en attente. Le texte complet des lignes, les critères et la provenance se déplient.
2. **Une seule hiérarchie visuelle.** Pas plus d’un niveau de « boîte ». Séparer par l’espace et des filets (`--ligne`), pas par des cadres imbriqués.
3. **Un état = une couleur + une icône + un mot.** Trois niveaux, toujours dans cet ordre et ce vocabulaire exact :
   - ✓ « Indication correspondant aux critères » (`--ok`)
   - ? « À préciser » (`--precis`)
   - → « À consulter pour ce profil » (`--piste`)
   La couleur ne porte jamais seule l’information.
4. **Codes PIQ compacts** : pastille carrée avec la lettre + mot (G Gratuite, R Recommandée, A Autorisée); « Code à clarifier » en rouge pointillé. Légende accessible en un clic, pas répétée.
5. **Les mentions répétitives deviennent une seule mention** (ex. phrase sur la gratuité, rappel « une indication ne signifie pas qu’une dose est due ») : une fois en tête ou en pied, ou dans une infobulle accessible/zone dépliable.
6. **Lisibilité** : corps 16 px, interligne 1.55, longueur de ligne ≤ 72ch pour le texte du PIQ, métadonnées 13–14 px en `--texte-pale`. Cibles tactiles ≥ 44 px. Focus clavier très visible (`--focus`).
7. **Accessibilité non négociable** : WCAG 2.2 AA, redistribution à 320 px, zoom 200 %, ordre de tabulation logique, `aria-live` pour le nombre de résultats sans déplacer le focus, titres hiérarchisés.
8. **Sobriété** : pas d’emblème gouvernemental, pas d’images décoratives, pas de bibliothèque de composants ni de police externe (aucune requête réseau externe).

## Jetons

`src/styles/tokens.css` est la seule source des couleurs, tailles, espacements et rayons. Ne pas inventer de nouvelles couleurs; si un jeton manque, le signaler dans le rapport de lot.

## Répartition des fichiers (aucun chevauchement)

| Lot | Fichiers possédés (modification permise) |
|---|---|
| A — Profil et mise en page | `src/composants/PanneauProfil.tsx`, `src/pages/PageProfil.tsx`, `src/styles/profil.css` |
| B — Résultats | `src/composants/Resultats.tsx`, `src/styles/resultats.css` |
| C — Gabarit et pages secondaires | `src/App.tsx`, `src/composants/communs.tsx`, `src/pages/PageRecherche.tsx`, `src/pages/PageFiche.tsx`, `src/pages/PagePassage.tsx`, `src/pages/PageCouverture.tsx`, `src/styles/base.css`, `src/styles/pages.css` |

Interdit à tous les lots : `src/moteur/`, `src/contrat/`, `src/etat/`, `regles/`, `scripts/`, `public/`, `tests/`, `src/styles/tokens.css`. Aucune logique clinique dans l’interface : on présente autrement ce que le moteur renvoie, sans rien recalculer ni masquer définitivement (une information repliée reste accessible).

## Contenu à préserver (exigences du besoin clinique)

- Pour chaque résultat : pourquoi il ressort (critères concordants), ce que dit le PIQ (code tel que dans la source, texte de la ligne, notes, exceptions, date de la fiche, payeur/période si le texte le précise), ce qui manque (question à trois états Présent / Absent / Inconnu) et où vérifier (lien officiel + passage local).
- Regroupement par produit, puis indications séparées; types distincts : vaccin, immunoglobulines, anticorps monoclonal, test cutané.
- Bandeau de **mode d’essai** bien visible quand actif; état de validation des règles (« candidate ») accessible.
- « Aucun passage trouvé avec ces critères » (jamais « aucun vaccin recommandé »), « Nouveau profil », retour aux résultats avec profil conservé.
- Aucune donnée de profil dans l’URL ni dans un stockage.

## Contrat avec les tests de bout en bout (`scripts/e2e.mjs`)

Garder ces identifiants, classes et textes, ou signaler précisément dans le rapport ce qui doit changer dans le test (l’intégrateur le mettra à jour) :
`#titre-profil`, `#profil-demo`, `#age-valeur`, `#recherche-concept`, `#liste-concepts [role=option]`, `.selection li`, `#produit-<id-fiche>` (titre de carte, dans un `article`), `.ligne-indication` + classe `etat-<etat>` + `.repere` contenant « Ligne L<n> », `.badge.code-clarifier` dans `.carte`, `.ligne-indication .source a` (lien source de chaque ligne), `.resume-mobile`, `.categories label`, `.liste-passages li`, `.extrait mark`, `.html-source`, `.page-passage`, `.badge.categorie.cat-<catégorie>`.
Textes : « Aller au contenu », « Saisir un âge ou ajouter une condition », « À préciser », « Aucun statut n’est attribué », « Précision du tableau remplie », « Afficher le passage local », « Ouvrir la rubrique officielle », « Retour aux résultats », « ← Retour », « Mode d’essai. », bouton « Activer le mode d’essai », bouton « Nouveau profil », « Indication correspondant aux critères — règle candidate (mode d’essai) », « Aucun passage trouvé avec ces critères. », bouton contenant « n’importe lequel des mots », titre « Passage local… », « Code à clarifier ».
Le test vérifie aussi que des éléments sont **visibles** : la carte HB et sa question sur l’hémodialyse doivent être visibles sans clic quand HB est « À préciser »; dans une carte au niveau « indication », les lignes `etat-applicable` doivent être visibles sans clic.

## Vérification par chaque lot

`npx tsc -b` sans erreur. Lancer un serveur sur un port dédié (A : 5181, B : 5182, C : 5183) avec `npx vite --port <port> --strictPort` en arrière-plan, prendre des captures avec Playwright (`require('playwright')`, Chromium déjà installé) en 1366×900 et iPhone 13, avec les profils fictifs « 46 ans, maladie rénale chronique », « 71 ans » et « 46 ans, diabète ». Arrêter le serveur à la fin. Remettre un rapport : changements, captures (chemins), écarts au contrat de test.
