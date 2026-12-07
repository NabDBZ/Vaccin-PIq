# Architecture de l’outil de consultation du PIQ

**Cahier de réalisation • Québec • Version de conception 1**

Le clinicien doit pouvoir partir d’un âge, d’un antécédent ou d’une comorbidité, trouver les vaccins pour lesquels le PIQ décrit une situation correspondante et ouvrir le passage qui explique la correspondance. Un même écran doit répondre à trois questions distinctes. Que dit le PIQ sur l’indication? Que dit-il sur la gratuité dans ce profil? Quelles précisions, précautions ou exceptions faut-il encore lire?

## 1. Pages et navigation

| Route proposée | Fonction | Critère de réception |
|---|---|---|
| `/recherche` | Recherche libre par vaccin, maladie, synonyme ou situation. Recherche guidée facultative par profil. | La recherche libre reste disponible quand une situation n’a aucune règle encodée. |
| `/resultats` | Vaccins ou produits trouvés, motif de correspondance, données manquantes, portée de la couverture. | Chaque libellé clinique affirmatif mène à sa preuve. Une modification du profil recalcule les résultats. |
| `/vaccins/{id}` | Indications pertinentes au profil, produit ou formulation, statut financier, exceptions, renvois et autres rubriques consultables. | La page conserve les termes du PIQ et distingue conditions satisfaites, inconnues et explicitement exclues. |
| `/sources/{id}` | Titre, chapitre, section, tableau, notes, date de la source, date de vérification, lien officiel et version du corpus. | Le lecteur retrouve la cellule ou le paragraphe dans son contexte. |
| `/couverture` | Chapitres inventoriés, consultables, structurés, révisés, en attente ou inaccessibles. | Pour un chapitre indexé sans règles validées, l’usager peut ouvrir les passages et voit la limite du filtrage. |
| Espace de révision, accès restreint | Comparaison des versions, vérification des passages et publication. | Une révision non publiée reste inaccessible au moteur clinique. |

Conserver le profil en mémoire de l’onglet et prévoir une commande « Nouveau profil ». Garder les renseignements de santé hors des URL, des journaux de requêtes et des outils d’analytique. Les liens partageables renvoient au chapitre ou à la fiche générale. Un lien vers une ressource officielle reste utilisable sans profil.

## 2. Composants et circulation des données

1. **Collecteur** — Partir du sommaire officiel, suivre la structure du PIQ et inventorier fichiers, tableaux, archives et renvois. Enregistrer l’état HTTP, l’URL canonique après redirection, le type de fichier, l’horodatage de collecte et l’empreinte. Distinguer les versions courantes des archives et des sources externes. Enregistrer les échecs et réessayer. Un échec de réseau ne supprime jamais une règle.
2. **Extracteur** — Découper par section en gardant titres parents, légendes, listes, notes, liens et identifiants de tableau. Pour une cellule, conserver tous les en-têtes de ligne et de colonne, unités, notes et légende des symboles. Si cette association est incertaine, rendre la source consultable et envoyer le passage en révision.
3. **Atelier de structuration** — Relier passages, produits et termes cliniques. Proposer les critères vérifiables et leurs preuves. La personne responsable de la révision confirme le sens du libellé, les exclusions, le contexte et la date d’effet avant publication.
4. **Éditeur de version** — Produire un ensemble immuable comprenant le catalogue, les règles validées, les dictionnaires, l’index plein texte, les preuves et le manifeste de couverture. Une transaction ou une bascule de pointeur publie l’ensemble.
5. **Application de consultation** — Charger la même version pour recherche libre et guidée. Pour une première réalisation, distribuer un jeu de données versionné et évaluer les critères dans le navigateur. Un traitement côté serveur peut reprendre le même contrat de recherche si la taille du corpus le justifie.

Une base relationnelle et un dépôt de fichiers versionnés suffisent pour l’atelier. Prévoir des index sur produit, cible, concept clinique, section et version. Une recherche textuelle normalisant accents, pluriels et synonymes améliore le repérage. Le classement par pertinence textuelle s’applique aux documents. La détermination des statuts affichés repose sur les règles validées.

## 3. Modèle minimal de données

| Entité | Champs ou liens obligatoires | Point de contrôle |
|---|---|---|
| Document source et révision | Identifiant stable, URL, type, langue, titre, date officielle si présente, date de collecte, empreinte, état d’accès, version archivée | Une date inconnue reste nulle. Distinguer mise à jour de page, prise d’effet et date de collecte. |
| Passage | Révision, chemin des titres, identifiant de paragraphe ou page PDF, coordonnées de cellule, notes et renvois | Stocker le contexte permettant une vérification indépendante. |
| Cible, vaccin et produit | Identifiants stables, noms PIQ, synonymes, formulations, relations plusieurs-à-plusieurs | Une règle propre à une formulation ne s’étend pas aux autres produits ni à toutes les composantes d’un vaccin combiné. |
| Concept de profil | Identifiant, libellé affiché, définition et source, type, unité, précision permise | Une catégorie comme « immunodépression » peut nécessiter une sous-catégorie, un traitement, un délai ou un niveau défini par la source. |
| Règle versionnée | Identifiant et révision, objet visé, contexte, expression d’applicabilité, exclusions, effet, portée temporelle, références et état de révision | Un effet porte sur une affirmation précise et conserve le libellé source. Une règle peut renvoyer à plusieurs passages. |
| Preuve d’un effet ou critère | Règle, effet ou critère précis, passage, libellé ou renvoi, date de vérification | Une preuve de financement peut différer de la preuve d’indication. |
| Version publiée | Manifeste des révisions exactes, date de publication, état de couverture, identifiant de révision humaine, registre des changements | Chaque résultat indique la version qui l’a produit. |

Prévoir des types distincts pour indication selon le PIQ, gratuité selon le programme, contre-indication, précaution, calendrier et contexte d’intervention. Conserver textuellement le code PIQ et la légende de la section. Toute transformation d’un code en libellé nécessite la légende applicable à cette version. Un statut « autorisé » selon le PIQ doit conserver cette qualification. Une affirmation concernant l’homologation d’un produit exige une source et une définition propres. De même, « code absent » et « gratuité non établie » demeurent distincts d’un énoncé explicite de non-gratuité.

## 4. Saisie et moteur de correspondance

**Saisie minimale.** Privilégier un âge avec unité et précision, ainsi qu’une date de référence. Pour les limites fines, calculer localement l’âge civil à partir de dates ou demander une précision en jours, semaines ou mois. Définir les bornes inclusives ou exclusives dans chaque règle, au lieu d’arrondir un âge. Si un âge approximatif couvre les deux côtés d’une borne, demander la précision manquante. Appliquer les unités exprimées par le PIQ, notamment la différence entre une semaine de sept jours et un mois civil.

**Contexte progressif.** Recueillir uniquement les données utiles à une règle candidate. Prévoir selon les sources l’historique des doses, dates et produits, les affections et traitements, la grossesse, le contexte d’exposition ou de voyage et les facteurs professionnels. Ajouter les critères de programme et les dates pertinentes lorsque le passage l’exige. Une case laissée intacte vaut « réponse manquante ». Si la source fait explicitement du « statut vaccinal inconnu » une indication, encoder ce fait clinique comme une réponse positive au critère correspondant. Une question sans réponse conserve la valeur logique « inconnu ». Une réponse « aucun de ces éléments » s’applique seulement à la liste présentée.

**Évaluation à trois valeurs.** Chaque prédicat vaut vrai, faux ou inconnu. Pour un ET, un faux suffit à conclure faux et tous les prédicats doivent être vrais pour conclure vrai. Pour un OU, un vrai suffit à conclure vrai et tous les prédicats doivent être faux pour conclure faux. Dans les deux autres situations, le résultat est inconnu. NON inverse vrai et faux et préserve inconnu. Une règle avec exception s’évalue comme « critères ET NON(exception) ». Conserver les critères manquants qui peuvent encore changer l’issue. Si une réponse sur un produit ou une dose antérieure est imprécise, préserver l’incertitude.

**Assemblage.** Évaluer séparément chaque effet pour chaque produit, date et contexte. Attacher les critères ayant déclenché la correspondance et les références. Afficher chaque indication concordante, même si plusieurs mènent au même produit. Une indication retrouvée à elle seule ne permet pas d’affirmer qu’une dose est due aujourd’hui. Si un passage de précaution ou de contre-indication s’applique, exposer sa formulation et son périmètre avant toute conclusion opérationnelle. Conserver la distinction entre exclusion d’un programme et contre-indication. Deux conclusions incompatibles sur le même effet, dans la même situation, déclenchent « Passages à comparer » et une tâche de révision. Une préséance nécessite une règle explicite, sourcée et validée.

**Absence de correspondance.** Différencier « Aucun passage structuré concordant », « Critères à préciser », « Couverture partielle » et « Recherche indisponible ». Proposer la recherche textuelle et les sections officielles. Afficher la portée et la date de la couverture à côté des résultats, y compris lorsqu’ils sont vides.

## 5. Contrat de recherche pour l’équipe web

Les deux objets ci-dessous illustrent un test d’intégration fictif. Les identifiants `DEMO` se limitent aux environnements de test. En production, chaque référence se résout dans le manifeste de la version active vers une URL officielle et un emplacement vérifié.

Requête du module de consultation

```json
{
  "version": "DEMO-1",
  "date_reference": "2030-03-01",
  "profil": {
    "age": {"valeur": 40, "unite": "annees_revolues"},
    "concepts": {"DEMO-condition": "oui", "DEMO-exception": "inconnu"},
    "historique_doses": {"etat": "inconnu"}
  }
}
```

Réponse attendue lorsque l’exception doit être précisée

```json
{
  "version": "DEMO-1",
  "couverture": "partielle",
  "resultats": [{
    "produit": "DEMO-produit",
    "indication": {
      "etat": "a_preciser",
      "criteres_satisfaits": ["DEMO-condition"],
      "criteres_manquants": ["DEMO-exception"],
      "regles": ["DEMO-regle-01"],
      "preuves": ["DEMO-passage-01", "DEMO-note-01"]
    },
    "gratuite": {"etat": "non_documente", "preuves": []},
    "references_documentaires": ["DEMO-section-01"]
  }]
}
```

Le résolveur de preuves retourne le titre, le chemin de section, l’emplacement exact, les notes, l’URL officielle, la révision et la date officielle connue. Le vocabulaire des états de chaque effet doit couvrir `applicable`, `non_applicable`, `a_preciser`, `non_documente` et `conflit`. « Non applicable » porte sur une règle déterminée et son contexte. Une interface ne peut en déduire une conclusion générale sur le vaccin. Le service refuse explicitement une version inconnue et une unité d’âge invalide.

## 6. Changements de source et contrôle des versions

- Recollecter les sources suivant une cadence fixée par le responsable du service et permettre une vérification déclenchée par un avis de mise à jour. Afficher la dernière vérification réussie et l’état des échecs récents.
- Comparer par passage et par dépendance. Une modification de légende, note, programme, borne d’âge, formulation ou définition partagée place les règles dépendantes en révision. Enregistrer séparément modifications de forme et de sens.
- Conserver l’ancienne révision pour l’audit. Dès qu’un changement de sens potentiel est repéré, suspendre la conclusion concernée dans la version servie et orienter vers le passage officiel actuel pendant la vérification.
- Publier après revue clinique et tests des règles touchées. Journaliser l’ancienne et la nouvelle valeur, la preuve, la date d’effet si connue et la personne responsable. Revenir à une version technique précédente doit conserver les suspensions cliniques en vigueur.
- En cas de pages officielles temporairement inaccessibles, identifier les données concernées et la dernière lecture réussie. Une URL redirigée vers l’accueil, un contenu retiré et un échec temporaire ont chacun leur état.

## 7. Tests d’acceptation avant mise en service

| Cas synthétique ou de référence | Résultat contrôlable |
|---|---|
| Âge la veille, le jour et le lendemain d’une borne. Date de naissance en fin de mois ou le 29 février. | Le résultat respecte la borne et l’unité inscrites dans la source. Un âge imprécis qui chevauche la borne déclenche une question. |
| Deux comorbidités reliées par OU, exclusion inconnue, puis explicitement absente. | L’interface demande d’abord la précision, puis montre la règle applicable avec le motif correspondant. |
| Indication établie et financement absent. Autre profil avec financement explicitement décrit. | Le premier conserve « Gratuité non documentée ». Le second montre la preuve de programme appropriée. |
| Deux formulations d’une même famille, une seule visée par le passage. | La conclusion s’affiche uniquement pour la formulation visée. |
| Historique vaccinal inconnu et calendrier à plusieurs doses. | Le lecteur accède au calendrier et à ses conditions. Aucune prochaine dose n’est affirmée si elle exige l’historique. |
| Même indication dans deux sections, avec exception dans une note et renvoi vers un tableau. | Le résultat expose l’exception et permet de retrouver la ligne, la colonne et la note. Un conflit non résolu reste signalé. |
| Changement d’une note et échec simultané de collecte d’un autre chapitre. | Les conclusions dépendant de la note sont suspendues. L’échec du chapitre reste visible et traçable indépendamment. |
| Aucun résultat guidé mais présence d’un chapitre textuel. | L’utilisateur accède au chapitre et lit l’état de couverture. |
| Deux onglets, deux profils, publication pendant la consultation. | Chaque profil conserve son contexte. Une requête utilise une seule version pour ses règles et ses preuves. |
| Fermeture ou réinitialisation d’un profil. | Les choix cliniques disparaissent et ne figurent dans aucun lien ni journal. |

Pour chaque règle candidate au lancement, constituer une fiche de réception à partir de la source réelle, avec au moins un cas concordant, un cas limite ou exclu et un cas où une réponse manque si le critère le permet. Associer la révision PIQ et les attentes à chaque cas. Faire approuver le sens clinique avant d’activer l’affichage d’une conclusion. Les passages hors de ce périmètre restent accessibles dans la recherche documentaire.
