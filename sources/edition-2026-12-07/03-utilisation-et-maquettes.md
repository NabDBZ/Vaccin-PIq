# Consulter le PIQ en situation clinique
## Guide d’utilisation et cahier de maquette

**Public visé** · Cliniciens qui consultent le Protocole d’immunisation du Québec (PIQ), concepteurs graphiques et équipe Web. Ce document décrit la plateforme à fabriquer. Les libellés entre crochets sont des emplacements à remplir avec le contenu validé.

**Tâche principale** · Pendant la consultation, retrouver les indications qui correspondent au profil, comprendre les conditions de recommandation et de gratuité, puis ouvrir le passage précis du PIQ. Un résultat représente une indication pour une population, un produit et une période donnés. Un même vaccin peut donc apparaître sous plusieurs indications.

## Mode d’emploi

1. **Choisir le point de départ.** « Par profil » ouvre un questionnaire vide. « Rechercher dans le PIQ » accepte un nom de vaccin, un sigle, une maladie ou un terme du PIQ et donne accès aux sections indexées, même si aucune règle clinique n’en a été extraite.
2. **Préciser l’âge au jour de référence.** Par défaut, le jour de référence est aujourd’hui au Québec. Entrer un âge et son unité ou calculer l’âge à partir d’une date de naissance saisie localement. L’écran réaffiche l’âge et la date de référence. Si un âge arrondi risque de changer le résultat près d’une limite, demander une précision ou laisser le critère indéterminé.
3. **Sélectionner les conditions pertinentes.** Rechercher le terme dans un vocabulaire relié aux libellés sources. Cocher les conditions connues. Distinguer « Présent », « Absent » et « Inconnu ». Un champ laissé vide reste inconnu. Proposer « Aucune des conditions de cette liste » comme choix explicite limité à la liste affichée.
4. **Préciser le contexte demandé par le passage.** Poser les questions qui peuvent changer une correspondance, par exemple l’historique vaccinal, la nature d’un traitement, la grossesse, une exposition ou la date d’une dose. Afficher l’objet de chaque question. Permettre de poursuivre avec « Je ne sais pas ».
5. **Lire les indications repérées.** L’écran présente les correspondances documentées, les possibilités à préciser et les sections documentaires dont la structuration demeure incomplète. Chaque résultat donne accès aux conditions satisfaites, manquantes ou excluantes. La disponibilité des preuves est visible dès la liste.
6. **Vérifier dans le PIQ.** Ouvrir « Voir le passage du PIQ » ou, en l’absence d’ancre fiable, ouvrir la page et donner le titre de la section et du tableau. Consulter les renvois, notes et précautions applicables. L’action « Modifier le profil » conserve la recherche courante. « Nouveau profil » efface tous les paramètres de la consultation précédente.

## De la saisie à la fiche

| Écran | Éléments à dessiner | Comportement attendu |
|---|---|---|
| Accueil | Recherche par profil, recherche dans les textes, accès à la couverture documentaire | Le clinicien peut ouvrir une fiche sans saisir de profil. Afficher la date de l’édition locale. |
| Profil | Date de référence, âge et unité, champ de recherche des conditions, sélection visible, questions conditionnelles, bouton « Voir les résultats » | Expliquer une valeur invalide à côté du champ. Conserver les inconnues. Afficher un résumé avant l’ouverture des résultats. |
| Résultats | Résumé de profil modifiable, filtres de lecture, correspondances, éléments à préciser, accès aux sections connexes | Ordonner par vaccin puis indication. Distinguer la recherche documentaire du résultat obtenu pour le profil. Donner le compte avant et après filtrage. |
| Fiche d’indication | Produit ou famille précisée dans la source, indication, statut(s), portée, justification, exceptions, précautions, notes, source, dates | Garder le contexte de la ligne et de la colonne d’un tableau. Une note peut modifier le sens de toute la ligne. Ouvrir le texte source en un geste. |
| Couverture | Sections intégrées, sections accessibles en lecture seulement, lacunes identifiées, date du dernier passage de collecte et de validation | Permettre de partir de chaque lacune vers le chapitre officiel connu. Une date de collecte et une date de modification affichée par le PIQ ont des libellés distincts. |

### Filtres du formulaire et filtres de lecture

L’âge, les conditions, le contexte et l’historique modifient la recherche. Les filtres « Vaccin », « Correspondance à préciser » et « Statut documenté » modifient uniquement l’affichage. Les présenter en deux groupes visuels. Si le clinicien filtre pour voir les indications gratuites, conserver un décompte et un accès aux indications dont la gratuité reste à vérifier.

| Élément du profil | Décision d’interface |
|---|---|
| Plusieurs comorbidités | Garder chaque sélection visible. Évaluer séparément les alternatives du texte et les combinaisons exigées. Montrer quelle combinaison s’applique. |
| Terme général | Si le qualificatif du PIQ est plus précis, poser la question qui permet de le déterminer. Une sélection « maladie rénale » ne renseigne pas automatiquement un stade ou un traitement. |
| Doses | Demander, selon la règle, produit, nombre ou dates. Historique inconnu, historique partiel et zéro dose confirmé ont trois états distincts. |
| Dates et intervalles | Respecter l’unité écrite dans le PIQ. Une durée en mois calendaires se calcule en mois. Prévoir les anniversaires, fins de mois et dates manquantes dans les tests. |
| Programmes et campagnes | Afficher période applicable et condition de population si la source les précise. Une campagne terminée apparaît en consultation historique, identifiée par ses dates. |
| Données personnelles | Aucun champ de nom, de numéro d’assurance maladie ou de texte libre sur le patient. Proposition pour la première version : garder le profil en mémoire de session et exclure ses valeurs des URL, de la télémétrie et de l’historique de recherche. |

## Spécimen pour la maquette des résultats

> **[Nom du vaccin ou du produit selon le PIQ]**  
> [Intitulé court de l’indication]  
> **Correspondance à préciser** · [Donnée manquante]  
> **Recommandation** · [Formulation pour cette indication]  
> **Gratuité** · [Condition du programme ou « À vérifier dans le PIQ »]  
> **Autorisation au sens du PIQ** · [Formulation documentée ou « Non renseignée dans ce passage »]  
> **Pourquoi ce résultat apparaît** · [Âge ou condition en concordance]. [Précision qui peut changer l’interprétation].  
> **Passage source** · [Chapitre › Vaccin › Sous-section › Ligne et note].  
> [Voir le passage du PIQ]   [Préciser le profil]

Sous les statuts, afficher la légende officielle liée au passage. Reprendre la combinaison d’effets définie par cette légende pour le code concerné. Éviter de produire trois valeurs booléennes à partir de la seule présence ou absence des lettres G, R et A. Toute affirmation affichée doit conserver son lien vers une preuve et son contexte. Si le clinicien cherche une homologation réglementaire, distinguer explicitement cette notion de la catégorie d’indication du PIQ.

### États à produire pour l’intégration

| Situation | Texte ou action proposée |
|---|---|
| Toutes les conditions d’une indication vérifiée sont satisfaites | « Correspondance documentée » et accès à chaque condition. Toute précaution pertinente demeure visible. |
| Une donnée nécessaire demeure inconnue | « À préciser » avec le nom de la donnée et un lien vers le bon champ. |
| Une condition exclut cette indication | Dans le détail, « Cette indication exige [condition source] ». D’autres indications du même vaccin peuvent encore correspondre. |
| Deux passages semblent incompatibles ou une note reste à interpréter | « Vérification du PIQ requise » et accès aux deux passages. Suspendre toute conclusion automatique pour ce point. |
| Aucune correspondance parmi les règles validées | « Aucune indication repérée dans les règles consultées. » Afficher le périmètre et les raccourcis vers le calendrier et les chapitres officiels. |
| Un filtre masque tous les résultats | « Aucun résultat avec ces filtres » et bouton « Effacer les filtres de lecture ». Conserver le profil. |
| Source modifiée depuis la dernière validation | « Passage modifié depuis la validation » et lien officiel. Placer l’indication sous vérification jusqu’à la révision. |
| Lien d’ancre indisponible | Fournir le lien de la page officielle et le repère textuel. Si la page est indisponible, indiquer la date de dernière vérification et le chapitre parent. |

## Exemples de parcours à simuler

Ces scénarios servent à tester le comportement du produit. Les valeurs cliniques et libellés de statuts des tests de production seront tirés d’une édition du PIQ et validés par un réviseur clinique.

- **Adulte avec deux comorbidités.** Saisir 46 ans, sélectionner diabète et maladie rénale, laisser le stade inconnu. Injecter en maquette une indication fictive reposant sur le stade et une autre sur le seul critère diabète. La première demande la précision, la seconde reste lisible. La modification du stade actualise les justifications et conserve l’âge.
- **Enfant près d’une limite d’âge.** À partir d’une règle validée, créer trois profils synthétiques situés la veille, le jour et le lendemain de la limite. Le texte justifie la borne et son caractère inclusif ou exclusif. Vérifier également l’état affiché lorsque la précision de l’âge ne permet pas de trancher.
- **Personne avec carnet incomplet.** Saisir une dose datée et laisser les autres inconnues. Une indication dépendante d’un intervalle impossible à établir se retrouve dans « À préciser ». La fiche montre quelle date manque et le passage qui l’exige.
- **Question ciblée sur les frais.** Ouvrir une fiche par son sigle, utiliser le filtre de gratuité, puis consulter la note liée à la population visée. Le lien source et le retour aux autres indications du vaccin restent accessibles.
- **Condition recherchée sans règle intégrée.** La recherche documentaire présente les occurrences et leur section d’origine. Le bilan de couverture explique qu’aucune règle de profil validée n’est disponible pour cette section. Aucune conclusion clinique n’est affichée.

## Matériel attendu de la conception graphique

Produire les cinq écrans du tableau en large et petit format, avec une version clavier et un ordre de lecture annoté. Sur ordinateur, présenter le résumé du profil à côté des résultats. Sur téléphone, afficher un résumé repliable au-dessus des fiches. Réserver la couleur à l’identification complémentaire d’un état, toujours accompagner celle-ci d’un libellé explicite. Vérifier le contraste WCAG 2.2 AA, la redistribution à 320 pixels CSS, l’utilisation à 200 % de zoom et la navigation clavier. Associer chaque groupe de réponses à sa question et annoncer les mises à jour du nombre de résultats aux lecteurs d’écran sans déplacer le focus.

Dans le fichier de maquette, livrer les variantes du sélecteur de condition, de la question à trois états, de la carte de résultat, de l’extrait de tableau avec note et de l’avis de couverture. Joindre à chaque composant les champs de données attendus et les règles de visibilité. Prévoir les titres de vaccins longs, plusieurs critères simultanés, un renvoi à deux sources et les dates non publiées. Les noms de marque, emblèmes et éléments d’identité visuelle du gouvernement ne servent pas à identifier la plateforme.

## Recette avant remise aux développeurs

Faire réaliser trois tâches par un utilisateur clinicien sur le prototype : retrouver le passage applicable à un profil, expliquer pourquoi la gratuité peut rester indéterminée et récupérer une information quand le profil est incomplet. Observer le temps de repérage du passage, les clics et les erreurs d’interprétation. Comparer sur les mêmes questions au parcours manuel dans l’édition du PIQ utilisée. Consigner les écarts, le libellé qui a induit l’erreur et la modification à tester.

La maquette est prête pour l’intégration lorsque chaque statut affiché se rattache à une preuve visible, que les trois états d’un critère sont distinguables au clavier et au lecteur d’écran, et qu’un second profil commence vide. Pour une mise en pratique, chaque scénario clinique du jeu de recette doit aussi être relu sur les passages officiels correspondants et associé à une version précise du corpus.
