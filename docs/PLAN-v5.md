# Plan v5 : un parcours guidé, un plan vaccinal, un écran épuré

## 1. Constat (cas réel : 30 ans + grossesse, 10 décembre 2026)

Mesuré sur la version actuelle, capture `captures/v5-avant-grossesse.png` :

- **Un seul produit ressort (dcaT).** L'influenza, le VRS et la COVID-19 visent pourtant la grossesse, mais par des règles « candidates » masquées hors du mode d'essai. L'écran donne donc l'impression qu'il manque des choses, et l'utilisateur part fouiller les listes à la main : Conditions 15, Milieux 18, Situations 38, soit **71 éléments à lire**.
- **On ne sait pas quoi cocher.** Rien ne dit quels facteurs comptent pour *cet* âge. Le risque d'oubli est réel : une personne de 30 ans qui travaille en santé ou qui voyage, par exemple.
- **Trop de texte avant le résultat.** Deux bandeaux explicatifs, un bloc « En bref », la légende, un avertissement : plus de 600 px de texte avant le premier produit. Il y a 16 boutons visibles, des surtitres et des réglettes partout.
- **Pas de notion de vaccins déjà reçus ni de plan.** L'outil s'arrête à « passages à examiner ».

## 2. Principes

1. **L'outil pose les questions, l'utilisateur répond.** Pas de listes à parcourir. Un questionnaire court, adapté à l'âge, avec la garantie qu'aucun facteur qui change un résultat n'est omis (vérifiée par test).
2. **Une chose à la fois à l'écran.** Les étapes ① Profil, ② Questions, ③ Résultat et plan se suivent. Chaque écran porte une seule action principale.
3. **Le résultat est une liste de vaccins à faire, pas une liste de passages.** Le texte du PIQ reste accessible en un clic, dans un panneau de détail.
4. **Jamais de faux sentiment de certitude.** Chaque élément montre sa source (lien PIQ), et les éléments issus de règles non validées portent une mention discrète « à vérifier ». Les dates proposées sont indicatives et calculées à partir des intervalles minimaux du PIQ.
5. **Confidentialité inchangée.** Le profil, les vaccins reçus et le plan restent en mémoire seulement : rien dans l'URL, le stockage ou les journaux.

## 3. Nouveau parcours

| Étape | Écran | Actions |
|---|---|---|
| ① Profil | Centré, une seule carte : **Âge** (ou date de naissance), puis des puces rapides : *Enceinte*, *Travailleur de la santé*, *Voyage prévu*, *Maladie chronique*, *Immunodépression*. Bouton « Continuer ». | 2–3 |
| ② Questions | **Questionnaire adaptatif** généré pour ce profil, en 3 à 5 groupes (Santé, Milieu de vie et travail, Expositions, Antécédents de vaccination). Chaque question se répond **Oui / Non / Je ne sais pas** en un clic. Chaque groupe a un bouton **« Non à tout »**. Une jauge graduée affiche « 6 / 9 répondues ». Les questions inutiles pour l'âge ne sont jamais posées. Les sous-questions n'apparaissent qu'après un « Oui » : grossesse → semaine de grossesse ; maladie rénale → dialyse. Les questions sans réponse restent « à préciser », sans bloquer. | 1 par groupe dans le cas courant |
| ③ Vaccins reçus | Pour chaque produit ressorti, une case **« Déjà reçu »** avec le nombre de doses et la date de la dernière dose (facultatifs). Une option **« Je ne connais pas l'historique »** renvoie vers « Personnes qui ne peuvent pas prouver leur statut vaccinal ». | 0 à n |
| ④ Résultat | Onglet par défaut **Plan vaccinal**, puis Produits (détail), Calendrier et Synthèse. Le bouton « Exporter en PDF » reste toujours visible. | 1 |

Le panneau latéral du profil devient un **résumé compact** (« 30 ans · Enceinte · 3 réponses · Modifier »). Il n'est plus un formulaire permanent de 900 px.

## 4. Plan vaccinal (nouveau)

Le plan est une liste ordonnée « à faire », produit par produit :

- **Statut** : *À faire*, *À préciser* (une question est restée sans réponse), *Déjà reçu / complet*, *À vérifier* (historique inconnu).
- **Pourquoi**, en une ligne : « Grossesse », « 65 ans », « Travailleur de la santé ».
- **Code G/R/A** et indication de gratuité.
- **Schéma** : nombre de doses et **intervalle minimal entre les doses**, repris de la rubrique « Posologie et calendrier » ou « Administration » de la fiche PIQ, avec un lien vers la rubrique. On tient compte des doses déjà reçues : si 1 dose sur 2 est reçue le 2026-10-01, la dose 2 est indiquée « à partir du 2026-10-29 (intervalle minimal 4 semaines) ».
- **Moment** : « maintenant », « à partir de 27 semaines de grossesse », « en saison (automne) », ou une date indicative.
- **Bouton par ligne** « Marquer comme reçu aujourd'hui », pour mettre le plan à jour sur place.
- **Regroupement** : les vaccins qui se donnent à la même visite sont présentés ensemble (« Visite 1 : … »).
- **Export** : le plan est intégré à la synthèse copiée et au PDF.
- **Limites affichées** : en tête, « Plan indicatif selon le PIQ : vérifier l'historique vaccinal, les contre-indications et les intervalles avant d'administrer. » Aucune donnée inventée. Si un schéma n'a pas pu être extrait de façon fiable, la ligne affiche « Schéma : voir la posologie PIQ » avec le lien.

## 5. Règles candidates

Aujourd'hui, toutes les correspondances fines (77 règles) sont cachées par défaut. C'est la cause principale du « vide » et de la fouille manuelle.

**Proposition, à valider par vous** : par défaut, afficher les correspondances des règles candidates dans le plan, avec un badge discret « à vérifier » et une phrase d'explication au survol ou au clic. Un réglage « Masquer les règles non validées » rétablit l'ancien comportement. Les bandeaux « Mode d'essai » disparaissent de l'écran principal ; le réglage est dans le menu « Options ».

## 6. Interface épurée

- **Une colonne centrale de 760 px** pour les étapes ① et ②. Au résultat : le résumé du profil en haut, puis le plan.
- **Un seul message d'information** par écran. Les avertissements permanents passent dans une ligne repliable « À propos de ce résultat ».
- **Rangées de produit en 2 lignes** : pictogramme, nom, statut, puis le pourquoi en une ligne. Le texte du PIQ, les critères et les liens vont dans un **tiroir de détail** à droite (ou en plein écran sur téléphone).
- **Signature MDose dosée** : marque, navy, Bricolage. Les réglettes graduées sont réservées à la jauge de progression et au calendrier. Les surtitres numérotés restent seulement dans les étapes. Les puces de catégorie et les filets servent moins.
- **Plus d'air, moins de cadres** : on supprime les doubles bordures (panneau dans panneau) et les boutons secondaires visibles en permanence ; on agrandit les cibles et le texte (17 px).
- **Mobile** : les étapes en plein écran, le bouton « Continuer » collé en bas.

## 7. Garanties (tests)

- **Couverture du questionnaire.** Pour chaque âge test (0 j, 2 m, 18 m, 5 a, 15 a, 30 a, 46 a, 65 a, 71 a, 80 a), on prend chaque concept dont la réponse change le résultat d'au moins une ligne (calculé en évaluant les deux réponses). Ce concept doit figurer dans le questionnaire ou en sous-question. Aucun oubli possible.
- **Équivalence.** Répondre au questionnaire donne le même résultat qu'ajouter les concepts à la main.
- **Schémas de doses.** Chaque schéma extrait cite sa source : passage et texte d'origine. Des tests de cohérence vérifient les doses, les unités et un intervalle positif. Un échantillon de 10 fiches est vérifié contre le texte.
- **Plan.** Doses reçues → doses restantes et dates minimales correctes, y compris aux bornes (29 février, changement de mois).
- **Contrats existants.** Les tests e2e sont adaptés au nouveau parcours et un parcours « grossesse » est ajouté. Cible : **30 ans + grossesse → plan exporté en ≤ 6 actions et < 30 s**.

## 8. Organisation des agents

| Phase | Agent | Fichiers (exclusifs) |
|---|---|---|
| 1 | **A. Schémas de doses** : extraction structurée des posologies depuis les fiches, avec source et confiance | `scripts/` (nouveau script), `regles/schemas/`, `public/donnees/…/schemas.json`, `src/moteur/plan.ts`, `tests/plan*.test.ts` |
| 1 | **B. Questionnaire et vaccins reçus (moteur et état)** | `src/moteur/questionnaire.ts`, `src/etat/consultation.tsx`, `src/contrat/types.ts` (ajouts), `tests/questionnaire*.test.ts` |
| 1 | **T0. Testeur naïf (référence)** : professionnel de la santé peu à l'aise avec la technologie, sur la version actuelle | lecture seule, rapport `docs/audit/04-test-utilisateur-avant.md` |
| 2 | **C. Parcours et profil** : étapes ① ② ③, résumé compact, épuration du gabarit | `PageProfil.tsx`, `PanneauProfil.tsx`, nouveau `Questionnaire.tsx`, `App.tsx`, `profil.css`, `base.css` |
| 2 | **D. Plan vaccinal et résultats** : onglet Plan, rangées épurées, tiroir de détail, intégration à la synthèse et au PDF | nouveau `Plan.tsx`, `Resultats.tsx`, `Calendrier.tsx`, `Synthese.tsx`, `resultats.css`, `outils.css` |
| 3 | **T1. Testeur naïf (après)** : mêmes tâches, comparaison | rapport `docs/audit/05-test-utilisateur-apres.md` |
| 4 | Corrections issues de T1, e2e, captures avant/après, commit local | intégrateur |
