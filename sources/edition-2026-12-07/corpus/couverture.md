# Couverture documentaire du PIQ

Instantané du 7 décembre 2026, en français. Point de départ consulté : [Protocole d’immunisation du Québec](https://msss.gouv.qc.ca/professionnels/vaccination/protocole-d-immunisation-du-quebec-piq/).

Le parcours a identifié **359 adresses** dans l’accueil et les 18 chapitres, y compris les renvois entre pages et les anciennes adresses. Le dossier contient **359 captures**, dont **359** avec structure HTML ciblée. Les dates éditoriales sont celles affichées par le ministère sur chaque page. Plusieurs adresses peuvent aboutir au même contenu.

## Fichiers

- [Inventaire des pages](inventaire.csv) — adresse, chapitre, origine du lien, titre, date éditoriale, mode d’extraction, compte de tableaux et d’images, chemin du fichier et empreinte SHA-256 du contenu HTML UTF-8.
- [Ressources liées](ressources_liees.csv) — une ligne par adresse de ressource distincte dans chaque page, avec le libellé lorsqu’il est disponible. Les références en dehors du périmètre comprennent entre autres des articles, feuilles, figures et outils interactifs.
- [Captures](pages/) — un objet JSON par adresse récupérée. Le champ contenu_html conserve le texte et la structure. Résoudre les liens relatifs contre url_finale. Stocker ce contenu comme donnée et assainir le balisage avant affichage dans une application.

## Méthode et portée

Le menu de deux chapitres, les 18 liens du portail et les renvois internes ont servi de points de découverte. Les adresses avec ancre ou barre finale ont été regroupées lors de la découverte. Le service d’extraction TinyFish a lu les pages du domaine ministériel. La première passe a inventorié les hyperliens. La seconde a capturé le bloc éditorial avec le sélecteur CSS .contenu-page-publication et, pour l’accueil, main. Les monographies et les calendriers ont également bénéficié de captures HTML ciblées. Une capture est une représentation livrée par le service à la date du travail. Une date de mise à jour visible ne garantit pas la fraîcheur de son cache.

Les captures contiennent 1261 occurrences de tableaux HTML et 851 balises image. Ces décomptes comprennent les alias, les icônes et les archives. Le relevé comporte 599 ressources liées distinctes. Les binaires référencés, les éléments graphiques et les branches interactives des aides externes nécessitent une collecte distincte. Les fiches de données livrées avec le dossier signalent les traitements additionnels effectués.

Les entrées « historique des modifications » servent à retracer un changement. Les entrées « renvoi interne à vérifier » peuvent correspondre à un ancien nom, une redirection ou une annexe. Pour produire une règle, contrôler la version en vigueur, les dates d’application, les notes du tableau, les exceptions et les autres sections pertinentes sur la page officielle. Les noms de fichiers et les textes alternatifs des pictogrammes peuvent diverger.

## Bilan par chapitre

| Chapitre ou accueil | Adresses repérées | Captures | Blocs HTML |
|---|---:|---:|---:|
| administration des produits immunisants | 14 | 14 | 14 |
| bibliographie | 31 | 31 | 31 |
| calendriers de vaccination | 15 | 15 | 15 |
| communication | 3 | 3 | 3 |
| description des maladies evitables par la vaccination | 31 | 31 | 31 |
| feuilles d information pour le consentement | 2 | 2 | 2 |
| gestion des vaccins | 10 | 10 | 10 |
| immunoglobulines | 8 | 8 | 8 |
| immunologie de la vaccination | 13 | 13 | 13 |
| impacts des programmes de vaccination | 7 | 7 | 7 |
| informations generales | 6 | 6 | 6 |
| manifestations cliniques apres la vaccination | 9 | 9 | 9 |
| principales modifications | 106 | 106 | 106 |
| programmes et noms commerciaux des vaccins | 12 | 12 | 12 |
| responsabilites professionnelles et legales | 14 | 14 | 14 |
| urgences liees a la vaccination | 4 | 4 | 4 |
| vaccinologie pratique | 22 | 22 | 22 |
| vaccins | 51 | 51 | 51 |
| protocole d immunisation du quebec piq | 1 | 1 | 1 |

## Rapprochement avec l’archive officielle du 26 novembre 2026

Les 359 adresses du corpus correspondent aux 359 chemins publics distincts du PIQ dans l’archive. Le rapprochement utilise l’adresse d’origine inscrite par HTTrack dans chaque document, ramène l’hôte éditorial à l’hôte public et regroupe les variantes de barre finale. Le ZIP contient 401 fichiers HTML. Parmi les 361 fichiers du périmètre PIQ, 351 contiennent une page et 10 une redirection. Deux fichiers reproduisent des chemins déjà représentés. Les 40 autres fichiers HTML sont connexes ou techniques, dont deux pages d’erreur 404. Les 10 anciennes adresses qui redirigent ont une colonne « redirection » dans l’inventaire. Pour citer une fiche, retenir son adresse finale. [Comparaison fichier par fichier](rapprochement_miroir.csv) · [Miroir original](../sources/PIQ-26novembre2026.zip)

Pour chacun des 351 fichiers de page du miroir, la date éditoriale et le nombre de tableaux concordent avec la capture du site. Sur 349 fichiers, le texte du bloc éditorial concorde après normalisation des blancs. Les deux écarts concernent l’encodage des traits d’union de « c’est-à-dire » dans « Antigènes dans les vaccins » et le style et le script du formulaire dans « Commentaires sur le PIQ ». Ce contrôle compte les tableaux et compare leur texte. L’interprétation des en-têtes, des codes par pictogramme et des exceptions relève de la validation clinique et sémantique.

Le miroir conserve également des médias consultables hors ligne. Pour les liens externes, vérifier la ressource ou la couverture décrite dans le dossier des sources.
