# Recherche 01 – Modèles d’interface éprouvés en santé et services publics

*Volet : ce qu’on peut reprendre des systèmes de design publics et des outils cliniques pour refondre l’outil de consultation du PIQ.*
*Date : 2026-12-08.*

> **Méthode et limites.** Recherche par moteur (WebSearch). La consultation directe des pages (WebFetch) était bloquée dans cet environnement pour plusieurs domaines (service-manual.nhs.uk, design-system.service.gov.uk). Les constats s’appuient sur les extraits de recherche et sur la documentation publique connue de ces systèmes. Avant de citer textuellement une règle, il faut vérifier la page source. On reprend **des principes, pas des marques** : pas de logo, de police, de palette ni de pictogramme propres au gouvernement du Québec, à Canada.ca, au NHS ou à un autre organisme.

---

## 1. Constats utiles (14)

### C1. Une étiquette de statut doit être un mot, pas seulement une couleur
- **Principe.** Une étiquette (« tag ») sert à indiquer un statut ou une métadonnée. La couleur aide à distinguer les étiquettes, mais le sens doit aussi passer par le texte (WCAG 1.4.1, « Utilisation de la couleur »). Le NHS demande que ce que la couleur « dit » soit aussi disponible autrement.
- **Exemple.** Composant *Tag* du NHS (11 couleurs, texte obligatoire), *Tag* de GOV.UK, *Tag* du NICE (Alpha/Bêta/Live). Le système de Queensland Health précise que l’étiquette n’est pas une étiquette décorative générale.
- **Sources.** https://service-manual.nhs.uk/design-system/components/tag · https://service-manual.nhs.uk/design-system/styles/colour · https://design-system.service.gov.uk/components/tag/ · https://www.w3.org/WAI/WCAG22/Understanding/use-of-color
- **Pour l’outil.** Les trois niveaux de correspondance deviennent des étiquettes **avec texte complet et icône de forme différente** : ✓ « Correspond aux critères » (pastille pleine), ? « À préciser » (contour), ↗ « À consulter » (lien). Les codes G/R/A ne doivent jamais être une lettre colorée seule : afficher « G – Gratuit », ou la lettre avec une infobulle et une légende toujours visible. Il faut se limiter à 3 ou 4 couleurs sémantiques et éviter le rouge, qui est réservé aux vrais avertissements (voir C6).

### C2. Une légende permanente, placée près des données
- **Principe.** Les calendriers vaccinaux du CDC accompagnent les tableaux de couleur d’une légende et de **notes** qu’il faut lire ensemble. Le CDC a d’ailleurs dû redéfinir sa légende en 2024 et en 2025 parce que les couleurs étaient ambiguës (case grise devenue « No Guidance/Not Applicable »).
- **Exemple.** Les tableaux par âge et par indication du CDC, sur le web et dans l’application « CDC Vaccine Schedules ».
- **Sources.** https://www.cdc.gov/vaccines/hcp/imz-schedules/child-adolescent-age.html · https://www.cdc.gov/mmwr/volumes/74/wr/mm7402a2.htm · https://www.cdc.gov/vaccines/hcp/imz-schedules/changes-guidance.html
- **Pour l’outil.** Une légende compacte et fixe en tête des résultats : « G Gratuit · R Recommandé · A Autorisé » et les 3 niveaux de correspondance. Elle doit être reproduite **dans la synthèse PDF**. Chaque cellule du calendrier renvoie à sa note (« Voir note 3 ») plutôt que de tout encoder par la couleur.

### C3. Présenter les recommandations par condition, puis par produit
- **Principe.** Le CDC propose deux entrées complémentaires : « par âge » et « par condition médicale/indication ». Le Guide canadien d’immunisation (GCI) structure sa partie 3 par population particulière (maladies chroniques, immunodépression, etc.).
- **Exemple.** Tableau « by medical condition » du CDC. Chapitre « Immunisation des personnes atteintes de maladies chroniques » du GCI.
- **Sources.** https://www.cdc.gov/vaccines/schedules/hcp/imz/child-indications.html · https://www.canada.ca/fr/sante-publique/services/publications/vie-saine/guide-canadien-immunisation-partie-3-vaccination-populations-particulieres/page-7-immunisation-personnes-atteintes-maladies-chroniques.html
- **Pour l’outil.** Les résultats sont triés par produit, mais chaque carte affiche **« Pourquoi ? »**, c’est-à-dire les critères du profil qui ont déclenché l’indication (ex. « Asplénie », « Âge ≥ 65 ans »). Prévoir une bascule de vue « Par produit / Par critère du profil ». La justification visible fonde la confiance du clinicien et lui permet de repérer une erreur de saisie.

### C4. « Vérifier ses réponses » : un résumé avec un lien « Modifier » par ligne
- **Principe.** Le modèle *Check answers* s’appuie sur une *Summary list* : une ligne par réponse, avec un lien « Modifier » sur chaque ligne. Le nom du champ est ajouté en texte masqué pour les lecteurs d’écran. Les sections sont séparées par des titres.
- **Exemple.** GOV.UK *Check answers*, NHS *Check answers*, Ontario *Form review*.
- **Sources.** https://design-system.service.gov.uk/patterns/check-answers · https://design-system.service.gov.uk/components/summary-list/ · https://service-manual.nhs.uk/design-system/patterns/check-answers · https://designsystem.ontario.ca/components/detail/form-review.html
- **Pour l’outil.** Un bandeau **« Profil saisi »** au-dessus des résultats : « Âge : 67 ans · Conditions : diabète, asplénie · Milieu : CHSLD » avec « Modifier » par groupe. Un clic ouvre directement le bon champ et, une fois la modification faite, ramène aux résultats mis à jour, sans repasser par toutes les étapes. Libellé du bouton : « Modifier les conditions médicales » (et non un « Modifier » ambigu).

### C5. Pages de questions : une question claire, un titre-question
- **Principe.** GOV.UK recommande « une chose par page » pour les parcours publics. Il admet de regrouper des questions liées quand les utilisateurs sont experts et répètent la tâche. Le titre est la question elle-même, et on ajoute un lien « Retour ».
- **Sources.** https://design-system.service.gov.uk/patterns/question-pages/
- **Pour l’outil.** Le clinicien est un utilisateur expert et répétitif. On n’applique donc **pas** « une question par page » : on fait un formulaire en sections regroupées (Âge · Conditions médicales · Milieux · Situations). On garde en revanche les règles d’écriture : titres formulés comme des questions (« Quelles conditions médicales s’appliquent ? »), aide courte sous le titre, et option explicite « Aucune ».

### C6. Hiérarchiser les messages : contenu, encadré, avertissement, bannière
- **Principe.** GOV.UK distingue l’*inset text* (information complémentaire), le *warning text* (« arrêtez-vous, ceci exige votre attention », à réserver aux vrais risques sinon il perd son effet) et la *notification banner* (information de page, urgente ou temporelle). Si l’information sert directement la tâche, elle va dans le contenu. Le NHS a des *care cards* à 3 niveaux d’urgence et précise que le texte coincé entre deux composants est souvent ignoré.
- **Sources.** https://design-system.service.gov.uk/components/warning-text · https://design-system.service.gov.uk/components/notification-banner · https://service-manual.nhs.uk/design-system/components/care-cards · https://design-system.dwp.gov.uk/design-for/instruction/examples/warning-text
- **Pour l’outil.** On définit trois niveaux et pas plus :
  1. **Note** (encadré neutre) pour les précisions d’intervalle, de produit ou d’ordre d’administration.
  2. **Attention** (icône « ! » et texte en gras) pour les contre-indications et précautions liées au profil, par exemple un vaccin vivant chez une personne immunodéprimée.
  3. **Bannière de page** pour l’état du contenu, par exemple « Contenu du PIQ à jour au JJ-MM-AAAA » ou « Profil incomplet : grossesse non précisée ».
  Aucun avertissement ne doit être affiché s’il ne dépend pas du profil saisi.

### C7. Fatigue d’alerte : des taux de contournement de 46 à 96 %
- **Principe.** Des revues systématiques rapportent des taux de contournement moyens de 46,2 % à 96,2 % pour les alertes médicamenteuses. Une méta-analyse en prépublication estime environ 80 % pour les interactions. Ce qui réduit le plus la fatigue, c’est **adapter l’alerte au rôle** (prescripteur ou pharmacien). Les alertes interruptives inappropriées perturbent le flux de travail.
- **Sources.** https://medinform.jmir.org/2020/7/e15653/ · https://pmc.ncbi.nlm.nih.gov/articles/PMC6748819 · https://journals.sagepub.com/doi/10.1177/14604582211007536 · https://www.metrohealth.org/globalassets/metrohealth-documents/population-health-research-institute/ray-wilson-et-al-2026-alert-fatigue-systematic-review.pdf
- **Pour l’outil.** **Aucune fenêtre modale bloquante** pendant la consultation : les avertissements restent dans la carte du produit concerné (*non interruptif*). Un compteur en tête indique « 2 points d’attention », avec des liens d’ancrage vers eux. Les détails secondaires sont regroupés dans un « Afficher/Masquer ». Le niveau « À consulter » ne doit pas être présenté comme une alerte.

### C8. Une zone réservée et constante pour l’identité du contexte
- **Principe.** Le NISTIR 7804-1 recommande d’afficher l’information critique d’identification du patient **toujours au même endroit réservé** pour éviter les erreurs de patient. Le NISTIR 7804 pose comme principe que le système protège l’utilisateur des erreurs d’utilisation.
- **Sources.** https://nvlpubs.nist.gov/nistpubs/ir/2012/NIST.IR.7804.pdf · https://www.nist.gov/document/nistir7804-1werb100615pdf
- **Pour l’outil.** Le résumé du profil (C4) reste **collant** en haut sur tablette et au même endroit sur chaque vue (résultats, calendrier, synthèse), suivi d’un bouton « Nouveau profil » bien séparé. On évite ainsi d’appliquer des résultats au mauvais usager entre deux consultations. L’outil ne doit stocker aucun nom ni identifiant patient : le profil est anonyme.

### C9. Le résumé en haut, le détail à la demande
- **Principe.** La *Summary box* de l’USWDS met en évidence l’information clé ou les prochaines étapes d’une longue page. Les outils cliniques comme BMJ Best Practice ou UpToDate ouvrent sur un résumé (« Key points », « Summary ») avant le détail.
- **Sources.** https://designsystem.digital.gov/components/summary-box/
- **Pour l’outil.** En tête des résultats, un encadré **« En bref »** : « 4 produits correspondent aux critères · 2 à préciser · 1 point d’attention ». Viennent ensuite les cartes, repliées par défaut pour les niveaux « À consulter ».

### C10. Indicateur d’étapes, seulement si le parcours a des étapes
- **Principe.** Le *Stepper* du Système de design GC affiche l’étape courante, le total et le titre (« Étape 2 sur 4 : Conditions médicales »). L’USWDS a un *Step indicator* équivalent. Le blogue Canada.ca rapporte qu’une liste à une colonne se parcourt plus vite et rend mieux la séquence.
- **Sources.** https://design-system.canada.ca/en/components/stepper · https://designsystem.digital.gov/components/step-indicator/ · https://blog.canada.ca/2017/08/09/taking-steps.html
- **Pour l’outil.** Si l’on choisit le parcours par étapes (section 2), on affiche « Étape 2 sur 4 – Conditions médicales » sous forme textuelle, et chaque étape franchie est cliquable. Dans un formulaire d’une page, on préfère une **navigation par ancres** (Âge · Conditions · Milieux · Situations) avec le nombre de choix par section (« Conditions (2) »).

### C11. Liste de tâches pour signaler ce qui manque
- **Principe.** Le modèle *Task list / Complete multiple tasks* de GOV.UK étiquette chaque section (« Non commencé », « En cours », « Terminé »). Une refonte de 2023 a ajouté des libellés pour tous les statuts et un résumé au-dessus de la liste.
- **Sources.** https://design-system.service.gov.uk/patterns/complete-multiple-tasks · https://designnotes.blog.gov.uk/2023/12/15/working-as-a-community-to-iterate-the-task-list-pattern/
- **Pour l’outil.** On s’en inspire de façon légère, sans en faire l’écran principal. Chaque section du profil porte un statut « Renseigné » ou « Non précisé ». Le résultat « À préciser » renvoie à la section manquante (« Préciser : statut de grossesse »). L’objectif est de distinguer « aucune condition » de « pas encore saisi ».

### C12. Filtres appliqués visibles et retirables
- **Principe.** Le composant *Filter* du ministère de la Justice britannique (MoJ) affiche les filtres sélectionnés sous forme d’étiquettes retirables au-dessus de la liste. Il note aussi un défaut : devoir remonter en haut pour appliquer les filtres.
- **Sources.** https://design-patterns.service.justice.gov.uk/components/filter · https://design-patterns.service.justice.gov.uk/patterns/filter-a-list
- **Pour l’outil.** Chaque critère du profil est une « puce » avec un × (« Diabète × »). Le retrait recalcule les résultats **immédiatement** : pas de bouton « Appliquer » éloigné. Le recalcul est annoncé dans une région `aria-live` (« Résultats mis à jour : 5 produits »).

### C13. Le calendrier comme frise : âge en colonnes, produits en lignes
- **Principe.** Le calendrier du CDC est une grille : âges en colonnes, vaccins en lignes, barres indiquant la plage recommandée, renvois numérotés aux notes. Le GCI présente des tableaux de calendrier simples et imprimables.
- **Sources.** https://www.cdc.gov/vaccines/hcp/imz-schedules/child-adolescent-age.html · https://www.canada.ca/en/public-health/services/publications/healthy-living/canadian-immunization-guide-part-1-key-immunization-information/page-13-recommended-immunization-schedules.html
- **Pour l’outil.** Sur poste, on affiche une grille avec un **marqueur vertical « Âge actuel : 67 ans »** et des colonnes passées atténuées. Sur tablette en portrait, on passe à une **liste chronologique** (« À 2 mois : … », « À 4 mois : … »), plus lisible qu’une grille à défilement horizontal. Il faut toujours une version tableau HTML accessible, pas une image.

### C14. Une synthèse imprimable autoportante
- **Principe.** Le CDC demande d’utiliser ensemble la couverture, les tableaux, les notes et les annexes : un document sorti de son contexte perd son sens. Les systèmes publics prévoient des feuilles de style d’impression sans navigation.
- **Pour l’outil.** La synthèse PDF ou copiée contient : le titre, la **date et la version du PIQ consultée**, le profil saisi, la légende G/R/A, les produits par niveau, les points d’attention et une mention fixe : « Aide à la consultation ; ne remplace pas le jugement clinique ni le PIQ ». Le copier-coller produit du texte brut structuré (sans couleurs) qu’on peut coller dans un dossier. Le tout tient sur une page recto verso quand c’est possible.

---

## 2. Parcours « saisir un profil, puis voir des recommandations »

| Modèle | Description | Avantages pour un clinicien pressé | Inconvénients |
|---|---|---|---|
| **A. Une page, deux zones (recommandé)** | Profil à gauche (ou en haut sur tablette) et résultats à droite, recalculés en direct | Aucun clic « Suivant » ; on voit l’effet de chaque critère ; idéal pour les profils simples (âge seul) | Densité élevée ; les résultats « bougent » pendant la saisie ; il faut une annonce `aria-live` sobre |
| **B. Étapes guidées + vérification** | 3 ou 4 écrans (Âge → Conditions → Milieux/Situations), puis résumé et résultats | Exhaustivité : réduit les oublis (grossesse, milieu de travail) ; adapté à la tablette ; facile pour un nouvel utilisateur | Lent pour un utilisateur expert ; revenir en arrière coûte cher |
| **C. Hybride (cible proposée)** | Formulaire d’une page en sections repliables avec ancres, bouton « Voir les produits », puis page de résultats **avec bandeau de profil modifiable en place** (C4, C8, C12) | Rapide pour l’expert ; les sections « Non précisé » rendent l’incomplétude visible ; la modification rapide ne demande pas de tout refaire | Deux vues à maintenir synchronisées |

**Recommandations pour le parcours :**
- Le **seul champ obligatoire est l’âge** (ou la date de naissance), saisi en premier. Des résultats partiels s’affichent dès que l’âge est connu.
- Chercher les conditions par **autocomplétion avec synonymes** (« asplénie », « splénectomie ») plutôt que dans une longue liste de cases.
- Le bandeau de profil est collant et modifiable sur la page de résultats. « Nouveau profil » réinitialise tout, avec confirmation si le profil contient plus de deux critères.
- On conserve l’état dans l’URL ou la session pour que le bouton Retour du navigateur fonctionne.

---

## 3. Pièges à éviter

1. **Surcharge d’alertes.** Ne pas transformer chaque note du PIQ en avertissement : trois niveaux au maximum (C6), aucune modale bloquante (C7).
2. **Couleur seule.** Le feu tricolore vert/jaune/rouge est illisible pour les daltoniens et à l’impression en noir et blanc. Il faut toujours associer texte, icône de forme distincte et légende (C1, C2).
3. **Rouge pour « À consulter ».** Le rouge signifie danger ; s’en servir pour un simple renvoi crée une fausse alarme.
4. **Jargon et sigles non expliqués.** On écrit « G – Gratuit » au long et on explique la différence entre « Recommandé » et « Autorisé » dans une infobulle ou un glossaire. Les libellés suivent la microrédaction en français clair : verbes d’action (« Modifier l’âge », « Copier la synthèse »).
5. **Confondre « aucune condition » et « non renseigné ».** Prévoir des états explicites (C11).
6. **Grilles à défilement horizontal sur tablette.** Utiliser une liste chronologique en portrait (C13).
7. **Résultats sans justification.** Un produit affiché sans « Pourquoi ? » est invérifiable (C3).
8. **Synthèse sans date ni version.** Un PDF imprimé circule : il doit dater sa source (C14).
9. **Imiter une identité officielle.** Ne pas reprendre le logo, la signature, la palette, la typographie ou les pictogrammes de Québec.ca, Canada.ca, du NHS ou du CDC. On peut s’inspirer des principes (accessibilité, microrédaction, résumé modifiable). Le nom et l’apparence de l’outil doivent montrer qu’il s’agit d’un outil local non officiel.
10. **Texte coincé entre composants.** Le NHS observe qu’il est souvent ignoré. Les informations critiques vont *dans* la carte concernée.
11. **Cibles tactiles trop petites.** Viser au moins 44 × 44 px sur tablette, gants inclus ; les liens « Modifier » ne doivent pas être minuscules.

---

## Sources principales
- NHS Digital Service Manual : https://service-manual.nhs.uk/design-system (Tag, Colour, Care cards, Check answers, Summary list)
- GOV.UK Design System : https://design-system.service.gov.uk (Check answers, Summary list, Question pages, Tag, Warning text, Notification banner, Complete multiple tasks)
- Système de design GC (Stepper) : https://design-system.canada.ca/en/components/stepper · Canada.ca, blogue « Taking steps » : https://blog.canada.ca/2017/08/09/taking-steps.html
- Système de design gouvernemental du Québec : https://design.quebec.ca (fiches Afficher/Masquer, Microrédaction, Tableau de données ; principes seulement)
- USWDS : https://designsystem.digital.gov/components/summary-box/ · https://designsystem.digital.gov/components/step-indicator/
- MoJ Design System, Filter : https://design-patterns.service.justice.gov.uk/components/filter
- Ontario, Form review : https://designsystem.ontario.ca/components/detail/form-review.html
- CDC, calendriers vaccinaux : https://www.cdc.gov/vaccines/hcp/imz-schedules/ · MMWR 2025 : https://www.cdc.gov/mmwr/volumes/74/wr/mm7402a2.htm
- Guide canadien d’immunisation : https://www.canada.ca/fr/sante-publique/services/guide-canadien-immunisation.html
- NIST, ergonomie des DME : https://nvlpubs.nist.gov/nistpubs/ir/2012/NIST.IR.7804.pdf · NISTIR 7804-1
- Fatigue d’alerte : https://medinform.jmir.org/2020/7/e15653/ · https://pmc.ncbi.nlm.nih.gov/articles/PMC6748819 · https://journals.sagepub.com/doi/10.1177/14604582211007536
- WCAG 2.2, 1.4.1 : https://www.w3.org/WAI/WCAG22/Understanding/use-of-color
