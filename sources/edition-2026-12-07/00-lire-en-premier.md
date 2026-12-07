# Comment utiliser le dossier

**Objectif clinique.** Retrouver ce que le Protocole d’immunisation du Québec (PIQ) dit pour un profil donné, avec la source qui permet de vérifier la réponse. Le classeur sert dès maintenant à faire cette recherche manuellement. Le cahier de réalisation décrit comment la transformer en parcours Web.

## Commencer par une question clinique

1. Ouvrir **Index de consultation du PIQ.xlsx**. Dans *Conditions médicales*, retrouver le terme du PIQ et les produits à considérer. Dans *Calendrier régulier*, vérifier aussi les produits associés à l’âge. Pour une situation particulière ou un rattrapage, utiliser *Rubriques* pour trouver le calendrier approprié.
2. Dans *Indications*, filtrer par fiche et lire les lignes correspondant à l’âge et aux caractéristiques connues. Une seule fiche peut contenir plusieurs codes. Consulter la sous-section et les notes pour savoir à qui s’applique chaque ligne.
3. Suivre le lien officiel. Lire les paragraphes qui entourent le tableau, les contre-indications, les précautions, les doses antérieures et les intervalles lorsque ces éléments sont pertinents. La date de modification de la fiche et la date de collecte répondent à deux questions distinctes.
4. Pour transmettre le dossier à l’équipe de réalisation, utiliser le cahier Word et les fichiers CSV et JSON de l’archive. Chaque agent y trouve son entrée, sa sortie attendue et ses critères de réception.

## Étendue du relevé du 7 décembre 2026

| Unité comptée | Résultat | Interprétation |
|---|---:|---|
| Adresses du portail professionnel inventoriées | 359 | Comprend notamment les rubriques, bulletins de modification et renvois découverts. Plusieurs URL peuvent désigner une même page. |
| Adresses avec une page conservée | 359 | Le manifeste indique pour chaque adresse le fichier, la méthode et l’empreinte de son contenu. Les limites de chaque capture figurent dans le bilan de collecte. |
| Fiches avec lignes d’indication extraites | 40 | Inclut vaccins, immunisation passive et test cutané, distingués par type dans l’onglet Indications. |
| Lignes d’indication | 132 | 82 G, 28 R, 20 A et 2 discordantes. Une seule ligne peut énumérer plusieurs populations ou exceptions. |
| Tableaux d’orientation par profil | 3 | 12 entrées du calendrier régulier, 13 conditions médicales et 17 milieux ou habitudes de vie. |
| Publications associées extraites en texte | 45 | 44 feuillets français pour les personnes à vacciner et une fiche de campagne. Les originaux sont liés dans l’inventaire PDF. |

Le rapprochement avec le miroir officiel du 26 novembre retrouve les 359 chemins publics du PIQ. La copie ministérielle comprend aussi des fichiers de navigation et de redirection. Le contrôle par chemin se trouve dans corpus/rapprochement_miroir.csv.

## Contenu à transmettre aux agents

| Fichier ou dossier | Utilisation |
|---|---|
| Cahier de réalisation.docx | Architecture de la future plateforme, parcours à maquetter, exemples d’API, répartition des lots et réception. |
| Dossier des données.docx | Synthèse clinique, conditions, calendriers, limites et sources. |
| Index de consultation du PIQ.xlsx | Recherche par filtres Excel, avec liens directs au site officiel. |
| corpus/inventaire.csv et corpus/pages/ | Inventaire du portail et contenu de chaque page disponible. Les bulletins historiques servent à comprendre les changements. |
| corpus/ressources_liees.csv | Renvois documentaires et éléments visuels à ouvrir dans leur contexte. Certains algorithmes et schémas de postexposition sont des images ou des outils interactifs. |
| donnees/indications.csv et donnees/indications-contexte.json | Lignes avec pictogrammes, puis contenu contextuel pour interpréter les notes et les paragraphes. |
| donnees/calendrier-regulier.csv, donnees/profils.csv, donnees/tables-calendriers-et-meningocoque.json | Données tabulaires pour la structuration des calendriers et du questionnaire. |
| sources/PIQ-26novembre2026.zip | Copie hors ligne diffusée par le Ministère, datée du 26 novembre 2026. Décompresser ce second ZIP, puis ouvrir index.html à sa racine. |
| sources/inventaire-pdf.csv et sous-dossiers | Notices officielles, textes extraits de publications et empreintes. |
| recette-zona-su.json | 9 cas synthétiques et leurs lignes attendues pour le tableau Zona-SU, y compris des profils incomplets. |

## Avant de rendre un résultat clinique

Une **ligne collectée** permet de retrouver la source. Une **règle applicable à un profil** exige en plus d’avoir encodé et vérifié toutes ses conditions, y compris ses exceptions, les produits concernés et sa période. Le jeu de cas Zona-SU teste cette distinction sur une fiche. Le reste du corpus fournit la matière à structurer et à revoir.

Deux lignes de la fiche d’encéphalite japonaise présentent une discordance entre l’image et son libellé accessible. Pour ces lignes, prévoir « Code à vérifier » et donner le lien direct. Pour le VRS, conserver les conditions et la durée du programme qui finance le produit. Les pages historiques, les notes sous les tableaux et les outils de postexposition demandent une vérification dans leur contexte.

Pour toute diffusion du contenu repris du PIQ sur une plateforme partagée, vérifier les conditions de reproduction du Ministère et l’autorisation applicable. Le dossier fournit la provenance nécessaire à cette démarche. [Mentions légales du PIQ](https://msss.gouv.qc.ca/professionnels/vaccination/piq-informations-generales/mentions-legales-et-credits/)
