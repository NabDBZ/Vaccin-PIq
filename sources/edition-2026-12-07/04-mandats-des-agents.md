# Cahier de réalisation pour l’équipe de développement

## Résultat attendu du premier lot

Un professionnel saisit un âge et quelques caractéristiques, voit les passages du PIQ qui correspondent, comprend pourquoi ils apparaissent et ouvre le texte officiel à la bonne rubrique. Une donnée inconnue donne lieu à une question seulement si la réponse peut modifier la correspondance. La consultation libre des autres rubriques reste possible.

Construire d’abord une tranche complète, depuis une fiche officielle jusqu’à l’écran du clinicien. Choisir une fiche dont la source, les notes et les catégories sont vérifiées. Étendre ensuite la couverture par famille vaccinale. Conserver un registre public de la couverture de chaque version.

## Répartition et ordre de travail

| Lot et responsable | Entrées à utiliser | Travail confié | Livrable à remettre au suivant | Acceptation |
|---|---|---|---|---|
| 1. Agent de collecte documentaire | Portail du PIQ, documents de collecte du dossier | Parcourir sommaires et renvois internes, inventorier les nouveaux formats, enregistrer les erreurs, conserver tableaux, en-têtes et notes | Manifeste des URL, instantanés datés avec empreintes, liste des renvois non résolus | Chaque entrée du sommaire a un état. Un échantillon de chaque format se relit comme l’original. |
| 2. Agent de structuration clinique | Instantanés du lot 1, architecture, dictionnaire de critères | Découper par produit, indication et population. Encoder ET, OU, exclusions, unités d’âge et périodes. Conserver l’extrait et son emplacement. Signaler toute ambiguïté. | Règles candidates versionnées, vocabulaire et file de questions au réviseur | Chaque condition renvoie à une phrase, une ligne de tableau ou une note. Un même code peut avoir plusieurs indications distinctes. |
| 3. Réviseur clinique humain responsable, appuyé d’un agent de contrôle | Règles candidates et pages officielles | Comparer aussi les passages omis, vérifier les exceptions, arbitrer les divergences, approuver le périmètre affichable et les cas d’essai | Décision datée par règle, cas attendus et liste explicite des retraits | Seules les versions approuvées alimentent les correspondances cliniques. Les autres passages restent consultables comme documentation identifiée. |
| 4. Agent de conception graphique et d’expérience utilisateur | Guide d’utilisation, exemples synthétiques, critères révisés | Maquetter profil, résultats, détail de source, couverture partielle et données manquantes sur ordinateur et petit écran | Maquettes annotées avec libellés, ordre de tabulation, comportements et états | Une personne peut expliquer le motif, distinguer les mentions PIQ et retrouver la preuve sans interpréter une couleur. |
| 5. Agent de développement des données et de l’API | Contrat de l’architecture, règles révisées, cas attendus | Implémenter le calcul d’âge civil, évaluer les critères, retourner les preuves et la version, traiter les notes et renvois | Service testé, import reproductible et paquet de données publié atomiquement | Une même requête sur une même version retourne les mêmes motifs. Une valeur inconnue reste visible. |
| 6. Agent de développement Web | Maquettes et exemples de réponses de l’API | Relier les champs aux critères, afficher toutes les correspondances et conditions ouvertes, gérer effacement et retour au profil | Interface intégrée, parcours clavier et version mobile | Aucune règle médicale dupliquée dans l’interface. Effacer le profil retire ses données et ses résultats. |
| 7. Agent d’assurance qualité et d’exploitation | Version intégrée, cas révisés et registre de couverture | Tester les limites, parcours partiels et changements de source. Comparer les résultats à la version précédente et exercer un retour arrière. | Rapport par scénario, écarts attribués, procédure de publication et restauration | Chaque écart clinique est expliqué et revu. La version et ses sources sont lisibles après restauration. |

## Consignes de coordination

- Le lot 1 attribue un identifiant persistant à la source. Le lot 2 attribue un identifiant à la règle et un identifiant à chaque version. Les lots suivants les réutilisent dans les réponses, les maquettes et les tests.
- Les lots 4 et 5 peuvent démarrer en parallèle à partir d’exemples fictifs clairement étiquetés. Le lot 6 utilise ces mêmes exemples jusqu’à disponibilité du service.
- Dans chaque remise, indiquer les entrées utilisées, les fichiers produits, les vérifications exécutées, les écarts restants et leur propriétaire. Pour un litige sur une indication, joindre les deux passages et leurs versions au lot 3.
- Confier une famille vaccinale à un seul éditeur à la fois. Un second lecteur vérifie les exceptions et la complétude à partir du sommaire. Le responsable des données intègre les modifications au vocabulaire partagé avant fusion.
- À la publication, le responsable de l’exploitation associe interface, API et corpus à une version commune. Si une source change, identifier les règles touchées et les faire réviser. En cas de retrait officiel, suspendre sans délai les correspondances visées et afficher un lien vers la source actuelle.

## Bon de travail réutilisable

**Objet** — Famille ou rubrique, identifiant de source, version à traiter, lot responsable et personne qui accepte le résultat.

**À remettre** — Chemins des fichiers, liste des identifiants créés ou modifiés, preuves, cas limites, résultats de vérification et questions ouvertes.

**Exemple de recette de bout en bout** — Partir d’un profil fictif à la borne d’âge d’une règle approuvée. Essayer la veille, le jour même et le lendemain. Répéter avec une comorbidité présente, absente et inconnue. Comparer chaque motif et chaque mention affichés à la réponse attendue par le réviseur. Ouvrir la source depuis le résultat et vérifier sa note de tableau. Modifier le profil, puis le réinitialiser.
