# Données du PIQ pour la recherche par profil

**Québec · relevé du 7 décembre 2026 · dossier de conception**

Pour partir d’une case cochée, chercher d’abord une **piste** dans les calendriers et les tableaux par profil. Ouvrir ensuite chaque fiche produit pour retrouver l’**indication** applicable, son code, ses critères et ses exceptions. Distinguer enfin les **doses déjà reçues** des doses prévues. Ces trois recherches répondent à des questions différentes. Le PIQ demande d’évaluer le statut vaccinal maladie par maladie avant de choisir un produit, notamment pour les vaccins combinés. [Conseils d’utilisation du PIQ](https://msss.gouv.qc.ca/professionnels/vaccination/piq-informations-generales/conseils-d-utilisation/)

## Fichiers de travail

| Fichier | Contenu utilisable | Unité de lecture |
|---|---|---|
| [Profils médicaux et milieux de vie](donnees/profils.csv) | Les 13 lignes du tableau des conditions médicales et les 17 lignes des milieux ou habitudes de vie | Une ligne du PIQ avec sa liste de produits à considérer. Conserver entre parenthèses les conditions propres à chaque produit. |
| [Calendrier régulier](donnees/calendrier-regulier.csv) | Les 12 lignes du tableau, dont les programmes scolaires et la grossesse | Un âge ou une situation, les produits et les précisions. Certaines lignes renvoient à un critère de cohorte ou à des doses antérieures. |
| [Indications avec codes](donnees/indications.csv) | 132 lignes d’indication provenant de 40 fiches, avec notes à l’intérieur des cellules | Une ligne du tableau officiel, susceptible de contenir plusieurs branches. Le repère L1, L2, etc. est local à la fiche et à cette collecte. |
| [Sections Indications en contexte](donnees/indications-contexte.json) | Mêmes lignes, liens et fragment HTML comprenant également les paragraphes, titres et listes situés avant ou après les tableaux dans la section | Une section par fiche. Les consignes d’administration et précautions figurent ailleurs dans la fiche source. |
| [Tables des calendriers et de la synthèse méningocoque](donnees/tables-calendriers-et-meningocoque.json) | 19 tableaux provenant du parcours des 14 pages « Calendriers de vaccination » et de la page de synthèse méningocoque. Une page exclusivement narrative a une liste de tableaux vide. | Lignes, cellules, en-têtes, pieds, étendues de fusion et liens. Relire également les paragraphes de la page. |

Les CSV sont encodés en UTF-8 avec marqueur d’encodage, séparés par des points-virgules. Les sauts de ligne dans une cellule font partie du texte. Les dates de mise à jour sont celles affichées sur chaque page. La date du relevé identifie cet instantané. Les fichiers servent à préparer et vérifier le futur index. Aucune validation clinique indépendante de la conversion en règles exécutables n’a été effectuée.

## Couverture des indications

| Nature du produit | Fiches | Lignes | Exemples |
|---|---:|---:|---|
| Vaccins | 33 | 115 | Vaccins de base, antigrippaux, COVID-19, zona, vaccins de voyage |
| Immunoglobulines | 5 | 11 | Ig, HBIg, RIg, TIg, VarIg |
| Anticorps monoclonal | 1 | 4 | Ac-VRS, prévention du VRS du nourrisson |
| Test cutané | 1 | 2 | TCT, dépistage |
| **Total** | **40** | **132** | **82 G, 28 R, 20 A et 2 codes discordants** |

Le décompte couvre les lignes accompagnées d’un pictogramme dans les sections « Indications ». Les tableaux de synthèse, graphiques, algorithmes interactifs et pages narratives du PIQ nécessitent d’autres traitements. Le nombre de lignes recensées ne mesure donc ni le nombre de règles cliniques ni le nombre de vaccins à offrir.

### Contrôle sur la copie officielle

La version téléchargeable du PIQ du 26 novembre 2026 a servi de second point de lecture. Un contrôle automatisé a comparé les 132 lignes des 40 fiches dans leur ordre d’origine, en vérifiant le texte de la cellule après normalisation des espaces, la lettre du fichier image et son libellé alternatif. Les 132 comparaisons concordent. Les deux contradictions internes de la fiche EJ apparaissent aussi dans la copie officielle. Les 30 lignes des tableaux par profil et les 12 lignes du calendrier régulier concordent également, cellule par cellule, avec la copie officielle. Ce contrôle confirme la fidélité du relevé pour ces champs. La validation des prédicats, exceptions et calculs cliniques relève d’une étape ultérieure. [Archive officielle conservée dans le dossier](sources/PIQ-26novembre2026.zip) · [Procédure de téléchargement du PIQ](https://msss.gouv.qc.ca/professionnels/vaccination/piq-informations-generales/conseils-d-utilisation/)

## Signification de G, R et A

| Code de la ligne | Portée dans le PIQ | Conséquence pour le professionnel habilité |
|---|---|---|
| **G — Gratuite** | La légende générale indique un financement dans le Programme québécois d’immunisation (PQI). Lire les précisions propres à l’indication, dont les programmes temporaires. | Doit recommander selon cette indication. Préserver le verbe exact de la fiche dans le résultat. |
| **R — Recommandée** | Indication recommandée par le Comité sur l’immunisation du Québec (CIQ) ou le Comité consultatif national de l’immunisation (CCNI), sans financement du MSSS au titre de cette indication. Le PIQ donne préséance au CIQ en cas de divergence. | Doit informer individuellement les personnes visées. |
| **A — Autorisée** | Autorisation selon la monographie ou le CIQ, sans financement du MSSS au titre de cette indication. | Peut informer les personnes visées. |

Pour R et A, une autre instance peut payer, par exemple le gouvernement fédéral ou un employeur. Afficher la source du financement lorsqu’elle est documentée et conserver « autre payeur inconnu » sinon. La lettre A renseigne sur une **indication du PIQ**. Une question distincte sur l’homologation d’une présentation, d’un âge ou d’un usage exige sa propre preuve. [Responsabilités du professionnel habilité selon les indications de vaccination](https://msss.gouv.qc.ca/professionnels/vaccination/piq-responsabilites-professionnelles-et-legales/responsabilites-du-vaccinateur-selon-des-differentes-recommandations-de-vaccination/)

**Exemple de financement.** La fiche VRS du 26 novembre 2026 porte un G pour la ligne « Programme pilote fédéral temporaire » concernant mRESVIA et certaines personnes de 75 ans ou plus. D’autres lignes concernent les vaccins sous-unitaires, d’autres milieux de vie ou un autre code. L’écran doit préciser le produit, le programme et les critères retenus avant d’afficher la gratuité. [VRS, indications](https://msss.gouv.qc.ca/professionnels/vaccination/piq-vaccins/vrs-vaccin-contre-virus-respiratoire-syncytial/#indications)

## Illustrations à reproduire dans la maquette

**Cas 1 — Deux profils du même âge.** À 46 ans, « immunodépression » documentée fait retrouver la ligne G de Zona-SU pour les personnes immunodéprimées de 18 ans ou plus. À 46 ans avec asthme bronchique et sans immunodépression, le même produit apparaît avec A. La fiche donne une liste explicite pour la ligne A des 18 à 49 ans, qui comprend notamment l’asthme bronchique, les maladies rénales chroniques et le diabète insulinodépendant. Si la personne coche seulement « diabète » et que le caractère insulinodépendant demeure inconnu, demander cette précision. Associer la note à la ligne A. [Zona-SU, indications](https://msss.gouv.qc.ca/professionnels/vaccination/piq-vaccins/zona-su-vaccin-sous-unitaire-contre-le-zona/#indications)

**Cas 2 — Une borne d’âge change le financement.** Sans autre critère connu, à 70 ans la fiche Zona-SU contient la ligne R « 50 ans et plus ». Dès 71 ans, elle contient aussi la ligne G « 71 ans et plus ». Présenter un seul produit avec la gratuité applicable par l’âge et les deux preuves. Avec une immunodépression documentée à 70 ans, la ligne G des personnes immunodéprimées s’applique déjà. Dans chaque cas, l’historique des doses, les antécédents de zona, les précautions et les contre-indications restent à consulter avant toute administration. [Fiche Zona-SU, mise à jour du 29 janvier 2026](https://msss.gouv.qc.ca/professionnels/vaccination/piq-vaccins/zona-su-vaccin-sous-unitaire-contre-le-zona/)

**Cas 3 — Une comorbidité génère plusieurs pistes.** Pour « maladie rénale chronique », le tableau officiel mentionne vaccination de base, Inf, Pneu-C, HB et COVID-19. HB comporte une précision sur l’hémodialyse, la dialyse péritonéale ou l’insuffisance rénale chronique. Si seul « maladie rénale » est coché, montrer cette précision sur la carte HB et ouvrir la fiche. Pour Pneu-C, ouvrir la « Liste des conditions » pour qualifier le risque d’infection invasive, puis « Administration » pour le produit et l’historique appropriés. Le tableau transversal ne fournit aucun G, R ou A pour cette personne. [Vaccins à considérer selon les conditions médicales](https://msss.gouv.qc.ca/professionnels/vaccination/piq-calendriers-de-vaccination/autres-vaccins-recommandes/#vaccins-selon-les-conditions-medicales) · [Pneu-C](https://msss.gouv.qc.ca/professionnels/vaccination/piq-vaccins/pneu-c-vaccin-conjugue-contre-le-pneumocoque/)

**Cas 4 — Une phrase après la table change l’interprétation.** La ligne G du rotavirus vise les nourrissons de 2 à 7 mois. Le paragraphe qui suit exige de commencer avant 20 semaines et de terminer avant 8 mois. À 20 semaines exactement, sans dose antérieure, le simple âge en mois produirait une fausse piste pour commencer la série. L’interface doit retrouver ensemble la ligne, le paragraphe et le calendrier d’administration. [Rota, indications](https://msss.gouv.qc.ca/professionnels/vaccination/piq-vaccins/rota-vaccin-contre-le-rotavirus/#indications)

**Cas 5 — Une indication concorde, une précaution demeure.** Chez une personne de 72 ans avec antécédent de zona ophtalmique avec atteinte oculaire, l’âge fait retrouver la ligne G de Zona-SU. La fiche demande aussi un délai d’au moins 12 mois depuis le début de l’épisode et d’au moins 6 mois depuis la fin du traitement actif. Avec une date manquante, présenter l’indication liée à l’âge et la précaution à vérifier. Aucun calcul de dose due ne peut découler du seul G. [Zona-SU, précautions](https://msss.gouv.qc.ca/professionnels/vaccination/piq-vaccins/zona-su-vaccin-sous-unitaire-contre-le-zona/#precautions)

## Contrôles pour les agents chargés de l’indexation

1. **Décoder les pictogrammes en HTML.** Garder le fichier de l’icône, son texte alternatif et le titre. Une conversion en texte peut laisser la première colonne vide. Deux lignes d’EJ, repérées L2 et L3, présentent « indication-R.svg » avec un texte alternatif et un titre « Autorisée ». Les annexes les marquent « À clarifier ». Suspendre l’affichage d’un code pour ces deux lignes jusqu’à clarification documentée. [EJ, indications](https://msss.gouv.qc.ca/professionnels/vaccination/piq-vaccins/encephalite-japonaise-ej/#indications)
2. **Conserver les listes imbriquées et le contexte.** Une ligne peut associer un âge à plusieurs maladies, limiter seulement une de ces maladies à un degré de gravité et contenir des exceptions. Importer le fragment HTML de la section pour préserver cette hiérarchie. Utiliser le CSV pour rechercher et relire. La mise en production appelle un découpage clinique vérifié de chaque branche.
3. **Distinguer un fait absent d’une réponse négative.** Mémoriser au minimum « présent », « absent confirmé » et « inconnu ». Tenir compte de l’âge à la visite, à la première dose, au début de la saison ou à l’exposition selon le texte. Conserver les unités exactes et les bornes inclusives ou exclusives. Une case sans réponse maintient le résultat conditionnel.
4. **Conserver les niveaux de preuve documentaire.** L’index de profil propose un produit à consulter. La fiche justifie un code sous conditions. Le calendrier et l’historique servent à apprécier le statut vaccinal. Conserver les preuves de chaque étape avec URL, titre, rubrique et date de version. Les contradictions entre sources ou versions appellent une revue humaine.
5. **Conserver le type de produit.** Ac-VRS figure dans le calendrier régulier à la naissance, en saison. L’interface le présente comme anticorps monoclonal. La prévention VRS comporte aussi de véritables vaccins avec leurs propres critères. [Calendrier régulier du Québec](https://msss.gouv.qc.ca/professionnels/vaccination/piq-calendriers-de-vaccination/calendrier-regulier-de-vaccination/)
6. **Attribuer les extraits.** Source des annexes documentaires : Gouvernement du Québec, *Protocole d’immunisation du Québec*, URL et mise à jour dans chaque enregistrement. Pour le déploiement, tenir compte des conditions de reproduction et de diffusion du Ministère. [Mentions légales et crédits](https://msss.gouv.qc.ca/professionnels/vaccination/piq-informations-generales/mentions-legales-et-credits/)
