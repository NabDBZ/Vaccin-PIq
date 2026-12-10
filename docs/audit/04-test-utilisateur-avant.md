# Audit 04 — Test utilisateur « avant » : Francine, infirmière en CLSC

*Test du 10 décembre 2026 sur la version figée servie à http://127.0.0.1:5241/. Rapport seulement : aucun autre fichier du projet n'a été modifié.*

*Banc d'essai : Chromium piloté par Playwright, fenêtre de 1440 × 900 (deviceScaleFactor 1) pour les tâches 1 à 4, profil « iPhone 13 » (390 × 664) pour la tâche 5. Chaque action a été suivie d'une capture, regardée avant de décider de l'action suivante. Scripts et captures : `captures/v5/test-avant/` (le scratchpad peut être vidé ; copier les captures si on veut les garder).*

**Persona.** Francine, 58 ans, infirmière en CLSC depuis 30 ans. Elle connaît bien la vaccination et le PIQ papier, mais elle est peu à l'aise avec l'informatique. Elle lit lentement, a peur de « briser » quelque chose et n'utilise ni les raccourcis clavier, ni les infobulles. Elle ne déplie un « > » que si un libellé l'y invite clairement. Elle se méfie du jargon informatique. Elle a 10 minutes entre deux patients.

**Convention de comptage.** Une *action* est un clic, une frappe de champ ou un choix dans une liste. Un *défilement* est un coup de molette ou un balayage d'environ un écran. Le temps est estimé pour Francine : lecture lente (environ 150 mots/min), hésitations comprises.

---

## 1. Résumé en 5 lignes

1. Francine trouve tout de suite où taper l'âge et cliquer une condition. **La saisie est simple et rassurante**, et le calendrier en frise est très parlant pour le nourrisson.
2. **En mode normal, les résultats sont incomplets pour 3 tâches sur 4** : pas de grippe ni de COVID pour la femme enceinte, rien sur le zona à 67 ans, et **0 produit pour la préposée en CHSLD**. Les bonnes réponses sont cachées derrière un « mode d'essai » qu'elle n'osera pas activer.
3. **L'outil ne demande jamais ce qui change la conduite** : semaines de grossesse, doses déjà reçues, tabagisme, absence de carnet. Francine ne peut pas inscrire « 1 dose de Shingrix l'an dernier » et l'outil lui répond « Zona-SU à 71 ans ».
4. **Le jargon fait peur** (« corpus », « passages », « règle candidate », « mode d'essai », « correspondance ligne par ligne masquée », « repère », « couverture »), et le premier écran de résultats est rempli d'avertissements.
5. **Le document PDF ne contient que ce que l'outil a trouvé** (dcaT seulement pour la femme enceinte). Il s'adresse au clinicien, pas à la patiente, et il « oublie » donc la grippe que Francine avait trouvée par la recherche.

---

## 2. Tableau des tâches

| # | Tâche | Résultat | Actions | Défilements | Temps estimé | Oublis possibles (non demandés par l'outil) |
|---|---|---|---|---|---|---|
| 1 | Femme de 30 ans, enceinte de 28 semaines : vaccins du jour et document | **Réussite partielle** : dcaT trouvé et PDF produit ; grippe trouvée seulement par la Recherche, et absente du PDF ; COVID et VRS non vus | 17 | 9 | **≈ 11 min** (dépasse les 10 min) | Âge gestationnel (trimestre, 32-36 sem.), saison grippale, doses COVID antérieures, dcaT déjà reçu pendant cette grossesse, conditions médicales associées |
| 2 | Homme de 67 ans, diabétique, fumeur, 1 dose de zona l'an dernier | **Réussite partielle** : COVID, grippe et Pneu-C listés ; pour le zona, l'intervalle de 2 à 12 mois est trouvé au bout de 7 clics, mais l'outil affiche « Zona-SU à 71 ans » | 18 | 9 | **≈ 12 min** | Tabagisme (absent du vocabulaire), dose de Zona-SU reçue, date de cette dose, statut dT (« repère dépassé »), type de diabète (insulinodépendant ou non), autres maladies chroniques |
| 3 | Bébé de 2 mois en bonne santé : maintenant et ensuite | **Réussite** (avec un piège sur l'unité d'âge) | 8 | 3 | **≈ 4 min** | Prématurité, saison du VRS (Ac-VRS affiché « âge dépassé »), doses déjà reçues à la naissance, mère AgHBs+ |
| 4 | Préposée aux bénéficiaires de 45 ans en CHSLD, sans carnet | **Échec en mode normal** (0 produit). Réussite partielle hors de la consultation : il a fallu deviner les mots exacts « prouver statut vaccinal » dans la Recherche | 22 | 6 | **≈ 14 min** (abandon probable vers 10 min) | Absence de preuve vaccinale, année de naissance (RRO : née après 1970), antécédents de varicelle, exposition au sang (trouvée en 8e position d'une liste déroulante), grossesse possible |
| 5 | iPhone 13 : refaire la tâche 1 vite | **Réussite partielle** (mêmes limites qu'en tâche 1) | 9 | 5 | **≈ 3 min** | Mêmes oublis qu'en tâche 1 |

---

## 3. Déroulé détaillé, tâche par tâche

### Tâche 1 — Femme enceinte de 28 semaines (bureau)

| Étape | Action de Francine | Ce qu'elle voit et pense | Capture |
|---|---|---|---|
| 1 | Lit la page d'accueil (≈ 45 s) | « Le PIQ, par profil. En quelques secondes. » Rassurant. Mais elle voit en haut à droite « CORPUS 7 décembre 2026 » : « C'est quoi un corpus ? » En bas, « Profil fictif… active le mode d'essai » : « Je touche pas à ça. » | `t1-01-accueil.png` |
| 2 | Clique dans « ex. 65 » et tape 30 | « 30 ans révolus » : OK. Le panneau de droite affiche **0 produit** et « Aucun passage trouvé avec ces critères ». Un bandeau parle de « 77 règles » et du « mode d'essai ». « Zéro ? Pour une femme de 30 ans, il n'y a rien ? » | `t1-02-age30.png` |
| 3 | Clique « Grossesse en cours » | Deux bandeaux d'avertissement, puis « 1 produit, à consulter pour ce profil ». Elle lit « …les lignes COVID-19 L1, dcaT… le visent par une règle candidate, visible seulement en mode d'essai ». « Une règle candidate ? Une ligne L1 ? » Elle ne clique pas. | `t1-03-grossesse.png` |
| 4-5 | Fait défiler la page (2 fois) | Trouve « dcaT… Femme enceinte ». « Bon, la coqueluche, c'est ça. » **Cherche les semaines de grossesse : elles ne sont demandées nulle part.** | `t1-04b-mid.png`, `t1-04-scroll1.png` |
| 6 | Clique « Lignes de la fiche (2) » (libellé assez clair) | Lit « Vacciner les femmes enceintes contre la coqueluche à chaque grossesse ». Le badge « Aucune règle structurée : lire le texte » l'inquiète : « Est-ce que c'est sûr, alors ? » | `t1-07-lignes2.png` |
| 7-8 | « Et la grippe ? On est en décembre ! » Tape « grippe » dans le champ des conditions | La liste propose « Voyage hors du Canada… », « Vit sous le même toit… », « Souhaite réduire son risque… ». Rien ne correspond. Elle efface. | `t1-08-cherche-grippe.png` |
| 9-11 | Onglet Recherche, puis exemple « grossesse » | « 110 passages » : « J'ai pas le temps de lire 110 affaires. » Elle tape « grippe femme enceinte » et obtient 20 passages, avec « Inf injectable — Indications » en tête. | `t1-10-rech-grossesse.png`, `t1-11-rech-grippe.png` |
| 12-13 | « Afficher le passage », puis défile | Trouve « Femmes enceintes en bonne santé qui sont au 2e ou au 3e trimestre ». « Ah ! Pourquoi l'autre page me l'a pas dit ? » | `t1-12-passage-inf.png` |
| 14 | « Consultation par profil » | Le profil est conservé (soulagement). | `t1-14-retour-profil.png` |
| 15-16 | Onglet Synthèse, défile | « Synthèse à copier ou exporter. » Lit « Règles candidates non exercées » sans comprendre. Le tableau dit « 65 ans : Pneu-C-21, **Inf** — à venir en 2060 ». « Ça laisse croire qu'elle aura la grippe à 65 ans seulement ! » | `t1-15-synthese.png`, `t1-16-synthese2.png` |
| 17 | « Exporter en PDF » | La boîte d'impression du navigateur s'ouvre (en vrai Chrome, il faut ensuite choisir « Enregistrer au format PDF », ce qu'elle ne sait pas faire seule). Le PDF de 2 pages ne contient **que le dcaT** et des adresses web, pas le texte de la ligne, même si « Texte complet des lignes » est coché. | `t1-pdf-1.png`, `t1-synthese.pdf` |

**Vérification d'expert (hors persona) :** une fois le mode d'essai activé, l'outil pose exactement les bonnes questions : « La grossesse est-elle au 2e ou au 3e trimestre (13 semaines et plus) ? » et « …entre la 32e et la 36e semaine ? ». Il passe alors à 4 produits : COVID-19, dcaT, Inf injectable et **VPH**. Ces questions utiles sont donc cachées à l'utilisatrice prudente. Proposer le **VPH à une femme enceinte** demande une révision clinique, car ce vaccin n'est habituellement pas administré pendant la grossesse (`t1-x-essai.png`, `t1-x-essai-repondu.png`).

### Tâche 2 — Homme de 67 ans, diabétique, fumeur, zona 1 dose

| Étape | Action | Ce qu'elle voit et pense | Capture |
|---|---|---|---|
| 1 | « Nouveau profil » | Tout s'efface sans confirmation. Ici c'est ce qu'elle voulait. | `t2-01-nouveau.png` |
| 2-3 | Tape 67, clique « Diabète » | « 3 produits ». | `t2-02-67-diabete.png` |
| 4-6 | Tape « fume », puis « fumeur », puis « tabac » | « Aucun terme du vocabulaire ne correspond. » **Trois fois.** « Il fume, c'est important pour le pneumocoque ! » | `t2-03-fume.png`, `t2-05-tabac.png` |
| 7 | Ouvre « Milieux et habitudes de vie » | 18 cases : HARSAH, drogues, détenus… Pas de tabac. | `t2-06-milieux.png` |
| 8-9 | Tape « zona », puis « vaccin » | « zona » ne donne rien. « vaccin » propose « Vaccin VRS reçu lors d'une grossesse antérieure », « Dose antérieure de vaccin contre le rotavirus »… **mais aucune dose de zona.** « Où je coche qu'il a déjà eu sa première dose ? » | `t2-07-zona.png`, `t2-08-vaccin.png` |
| 10-12 | Défile les produits | COVID-19, Inf injectable, Pneu-C. **Pas de Zona-SU.** | `t2-09-produits.png`, `t2-10-produits2.png` |
| 13 | « Non retenus selon les réponses (1) » | Inf intranasal. « Quelles réponses ? J'ai rien répondu. » | `t2-12-nonretenus.png` |
| 14-15 | Onglet Calendrier, clic sur « 71 ans Zona-SU » | « À venir — entre le 11 décembre 2029 et le 10 décembre 2030 ». **« Je dois attendre qu'il ait 71 ans pour la 2e dose ? Ça a pas de bon sens. »** | `t2-13-calendrier.png`, `t2-14-cal-71.png` |
| 16-17 | Lien « Zona-SU », défile la fiche | Ligne L3 « R — Recommandée : 50 ans et plus ». « Donc il est visé, mais c'est pas gratuit ? Pourquoi c'était pas dans la liste ? » | `t2-15-fiche-zona.png`, `t2-16-fiche-zona2.png` |
| 18 | Autres rubriques → Administration → « Passage local » | « Intervalle recommandé : 2 à 12 mois ; minimal : 4 semaines. » « Ça fait un an… Est-ce que je recommence la série ? » **La réponse (« ne pas recommencer une série interrompue ») n'est pas proposée.** | `t2-20-admin2.png` |

### Tâche 3 — Bébé de 2 mois

| Étape | Action | Ce qu'elle voit et pense | Capture |
|---|---|---|---|
| 1-2 | Nouveau profil, tape 2 | **L'outil comprend « 2 ans »** (unité par défaut) et affiche 3 produits. Une utilisatrice pressée peut ne pas le voir. Francine, qui lit lentement, remarque « 2 ans révolus ». | `t3-01-age2ans.png` |
| 3 | Choisit « mois » dans la liste | « 2 mois révolus » : DCaT-HB-VPI-Hib, Pneu-C, Rota. « Parfait, c'est ce que je fais tous les jours. » | `t3-02-2mois.png`, `t3-03-produits.png` |
| 4 | Défile | Rota : « série à compléter avant l'âge de 8 mois ». Très utile. | `t3-04-produits2.png` |
| 5-6 | Onglet Calendrier | La frise est claire : 2 mois, 4 mois, 1 an, 18 mois… avec les dates « entre le 11 janvier 2027 et le 10 février 2027 ». **Son moment préféré.** Mais plus bas : « Aucun produit ne ressort encore pour ce profil. Saisir l'âge… ». « Je l'ai saisi, l'âge ! » | `t3-05-calendrier.png`, `t3-06-calendrier2.png` |
| 7 | Clic sur « Naissance » | « Ac-VRS — **Âge dépassé** — vérifier le statut vaccinal ». Francine passe à côté. **Risque clinique** : un nourrisson de 2 mois en décembre est en pleine saison du VRS et peut encore être visé par l'anticorps. L'outil le présente comme une étape passée. | `t3-07-naissance.png` |
| 8 | Clic sur « 4 mois » | Produits et précisions (Pneu-C-20 à 6 mois pour les enfants à risque). Clair. | `t3-08-4mois.png` |

### Tâche 4 — Préposée aux bénéficiaires de 45 ans en CHSLD, sans carnet

| Étape | Action | Ce qu'elle voit et pense | Capture |
|---|---|---|---|
| 1-2 | Nouveau profil, tape 45 | L'unité est bien revenue à « ans ». | `t4-01-45.png` |
| 3 | Hésite entre « Résidence en CHSLD » et « Travailleur de la santé », puis choisit le second | « Résidence en CHSLD… c'est l'endroit où elle travaille ? Non, c'est pour les résidents, je pense. » **Piège possible** pour une collègue pressée. | `t4-02-travailleur.png` |
| — | Résultat | **0 produit.** « …ne correspond, à lui seul, à aucune ligne des tableaux du PIQ importés ». **« Voyons donc ! Une PAB, c'est l'hépatite B, la grippe, la rougeole… »** | `t4-02-travailleur.png` |
| 4-7 | Tape « dossier », « preuve », « inconnu », « CHSLD » | Rien d'utile. « CHSLD » ne renvoie qu'à « Résident d'un CHSLD ». | `t4-03-cherche-*.png` |
| 8-9 | Tape « travail », défile dans la liste déroulante | L'option utile, « Travailleur de la santé à risque professionnel d'exposition au sang », est en 7e position, sous la ligne de flottaison de la liste. | `t4-04-cherche-travail.png` |
| 10 | La choisit | **Toujours 0 produit.** | `t4-06-sang.png` |
| 11 | Défile | « Cela ne signifie pas qu'aucun vaccin n'est indiqué. » Lien « Personnes qui ne peuvent pas prouver leur statut vaccinal ». | `t4-07-scroll.png` |
| 12 | Clique ce lien | Il ouvre le **site officiel dans un nouvel onglet** (page blanche ici, faute de réseau). Le même texte existe pourtant dans l'outil. | `t4-08-preuve.png` |
| 13 | Découragée, clique « Activer le mode d'essai » | 5 produits : COVID-19, dcaT, HB, Inf, VPH. **Pas de RRO ni de varicelle**, alors que ce sont les deux premières vérifications pour une travailleuse de la santé sans preuve. | `t4-09-essai.png` |
| 14-17 | Recherche « travailleur de la santé » → 1er résultat | Texte général. Le vrai document est « à consulter sur la page officielle ». Cul-de-sac. | `t4-10-rech-tds.png`, `t4-11-passage-tds.png` |
| 18-20 | Clique dans le champ de recherche et tape « sans preuve de vaccination » | **Le texte s'ajoute à l'ancienne requête** : « travailleur de la santésans preuve de vaccination », 0 passage. Elle n'a pas vu le « × ». | `t4-12-rech-sanspreuve.png` |
| 21-22 | Clique le « × », tape « prouver statut vaccinal » | Trouve enfin « Personnes qui ne peuvent pas prouver leur statut vaccinal — Adultes ». Il est trop tard : le patient suivant attend. | `t4-13-rech-prouver.png` |

### Tâche 5 — iPhone 13, tâche 1 en accéléré

| Étape | Action | Observation | Capture |
|---|---|---|---|
| 1-2 | Touche le champ âge, tape 30 | Lisible, grands boutons. | `t5-01-accueil.png`, `t5-02-age.png` |
| 3-4 | Balaie, touche « Grossesse en cours » | Les puces de conditions sont faciles à viser. | `t5-03-scroll.png` |
| 5 | Touche « Voir les résultats (1) » | Bouton explicite, très bien. | `t5-04-grossesse.png` |
| — | Premier écran de résultats | **Deux bandeaux d'avertissement occupent tout l'écran.** Le dcaT n'apparaît qu'au 3e écran. | `t5-05-resultats.png` |
| 6-7 | Balaie deux fois | Trouve le dcaT. Le bouton « Exporter en PDF » est sorti de l'écran : la barre collante n'affiche que « Modifier ». | `t5-06-scroll1.png`, `t5-07-scroll2.png` |
| 8-9 | Remonte, touche « Exporter en PDF » | La feuille d'impression d'iOS s'ouvre. Enregistrer en PDF demande un geste caché (pincer l'aperçu ou passer par « Partager ») que Francine ne connaît pas. | `t5-09-apres-export.png` |

---

## 4. Top 10 des irritants, par gravité

Gravité : **critique** (risque d'erreur clinique ou d'échec de la tâche), **majeure** (perte de temps importante ou abandon), **modérée** (gêne, perte de confiance).

### 1. Critique — En mode normal, des vaccins indiqués manquent ou le résultat est vide

Il n'y a ni grippe ni COVID pour la femme enceinte au 3e trimestre en décembre, ni Zona-SU (code R, 50 ans et plus) à 67 ans, et **0 produit pour une travailleuse de la santé**. L'avertissement « cela ne signifie pas qu'aucun vaccin n'est indiqué » est honnête, mais une infirmière pressée retient « 0 ».
*Captures :* `captures/v5/test-avant/t4-02-travailleur.png`, `captures/v5/test-avant/t1-04b-mid.png`, `captures/v5/test-avant/t2-09-produits.png`
**Recommandation :** ne jamais afficher « 0 produit » seul quand une condition est cochée. Afficher à la place « Lignes du PIQ qui mentionnent cette situation », c'est-à-dire les lignes qui la visent par une règle candidate, au niveau « à consulter » et sans parler de mode d'essai. Pour une condition qui ne trouve rien, ajouter un encadré « À vérifier au minimum » rédigé par l'équipe clinique (par exemple, pour un travailleur de la santé : RRO, varicelle, HB, dcaT, grippe, COVID-19).

### 2. Critique — Impossible d'inscrire les doses déjà reçues

Francine ne peut pas cocher « 1 dose de Zona-SU il y a 12 mois ». L'outil répond donc « Zona-SU à 71 ans, à venir en 2029 », ce qui contredit la bonne conduite (compléter la série sans la recommencer). La même limite empêche de noter « dcaT déjà reçu pendant cette grossesse » ou « aucun carnet ».
*Captures :* `captures/v5/test-avant/t2-08-vaccin.png`, `captures/v5/test-avant/t2-14-cal-71.png`
**Recommandation :** ajouter une étape « 03 · Vaccins déjà reçus » avec, pour chaque produit, les choix « aucune / 1 dose / série complète / inconnu » et une date facultative, ainsi qu'une case « Aucune preuve vaccinale » qui fait remonter la rubrique « Personnes qui ne peuvent pas prouver leur statut vaccinal ». Quand une série est commencée, afficher la ligne d'Administration « Intervalle recommandé 2 à 12 mois » et la règle générale sur les séries interrompues.

### 3. Critique — Les bonnes questions sont cachées derrière le « mode d'essai »

Le mode d'essai pose « 2e ou 3e trimestre ? » et « 32e à 36e semaine ? ». C'est exactement ce que Francine cherchait. Mais « mode d'essai », « règle candidate », « non validées cliniquement » lui font croire qu'elle va dérégler quelque chose. Elle ne l'active qu'en désespoir de cause (tâche 4).
*Captures :* `captures/v5/test-avant/t1-03-grossesse.png`, `captures/v5/test-avant/t1-x-essai.png`
**Recommandation :** sortir les **questions de précision** du mode d'essai. Ce sont des questions de saisie, pas des conclusions : les afficher dès que « Grossesse en cours » est coché. Renommer le mode en « Afficher les suggestions automatiques (à vérifier) » et le présenter comme un interrupteur réversible : « Vous pouvez le désactiver à tout moment ; rien n'est enregistré. »

### 4. Critique — Ac-VRS affiché « Âge dépassé » pour un bébé de 2 mois en décembre

Le repère « Naissance — Ac-VRS » est classé « dépassé ». En saison du VRS, un nourrisson de 2 mois peut encore être visé. Francine passe à côté.
*Capture :* `captures/v5/test-avant/t3-07-naissance.png`
**Recommandation :** pour les produits saisonniers (Ac-VRS, grippe), ne pas utiliser « âge dépassé ». Afficher « Selon la saison et l'âge : vérifier l'admissibilité » et un lien vers la fiche Ac-VRS. À soumettre à la révision clinique, avec la proposition de VPH en grossesse vue en mode d'essai.

### 5. Majeure — Des facteurs courants manquent dans le vocabulaire

« fume », « fumeur » et « tabac » ne donnent rien, tout comme « zona », « dossier », « carnet », « sans preuve » et « préposée ». L'outil ne dit pas quoi faire ensuite, sauf « Essayer la recherche dans le texte du PIQ », sans lien cliquable.
*Captures :* `captures/v5/test-avant/t2-05-tabac.png`, `captures/v5/test-avant/t4-03-cherche-dossier.png`
**Recommandation :** ajouter des synonymes (tabagisme, fumeur, PAB, préposé, préposée aux bénéficiaires, carnet perdu, statut inconnu). Rendre le message « aucun terme » cliquable (« Chercher “tabac” dans le texte du PIQ »). Proposer, à côté de la saisie, une liste courte « Facteurs souvent oubliés » : tabac, semaines de grossesse, doses reçues, preuve vaccinale, milieu de travail.

### 6. Majeure — Le PDF « à remettre ou à classer » ne contient que ce que l'outil a trouvé

Le PDF de la tâche 1 ne mentionne que le dcaT. La grippe trouvée par Francine dans la Recherche n'y figure pas. Le tableau des repères y écrit même « 65 ans : Inf — à venir en 2060 », ce qui peut être lu comme « pas de grippe maintenant ». Le texte des lignes n'apparaît pas malgré la case « Texte complet des lignes » cochée. Le document est rédigé pour un clinicien (adresses web, légende des codes) et ne peut pas être remis à une patiente.
*Captures :* `captures/v5/test-avant/t1-pdf-1.png`, `captures/v5/test-avant/t1-16-synthese2.png`
**Recommandation :** permettre d'**ajouter un produit à la synthèse** depuis une fiche ou un passage (« + Ajouter à la synthèse »), avec une zone de notes libres. Inclure le texte de la ligne quand la case est cochée. Proposer deux gabarits : « Note au dossier » (clinicien) et « Aide-mémoire pour la personne » (langage simple, sans adresses web). Remplacer « à venir » par « au calendrier régulier » pour les repères qui ne disent rien de la situation actuelle.

### 7. Majeure — Trop de jargon et trop d'avertissements avant le résultat

Les mots « corpus », « passages à examiner », « correspondance ligne par ligne masquée », « règle candidate », « règles candidates non exercées », « lecture conseillée », « repère », « couverture », « Ligne L1 » et « Aucune règle structurée : lire le texte » font hésiter Francine à chaque écran. Sur iPhone, les deux bandeaux occupent **tout le premier écran** de résultats.
*Captures :* `captures/v5/test-avant/t5-05-resultats.png`, `captures/v5/test-avant/t1-03-grossesse.png`
**Recommandation :** faire réécrire les libellés par une infirmière. Par exemple : « Passages à examiner » → « Vaccins à vérifier pour cette personne » ; « Corpus du 7 décembre » → « PIQ à jour au 7 décembre 2026 » ; « Aucune règle structurée : lire le texte » → « Lire le texte du PIQ ». Réunir les deux bandeaux en une seule ligne repliable, placée **sous** la liste des vaccins, avec le même avertissement dans le pied de page.

### 8. Majeure — L'unité d'âge vaut « ans » par défaut, même pour un bébé

Taper « 2 » pour un bébé de 2 mois donne « 2 ans » et 3 produits plausibles mais faux. Il faut remarquer puis changer une liste déroulante.
*Capture :* `captures/v5/test-avant/t3-01-age2ans.png`
**Recommandation :** remplacer la liste par 4 boutons visibles (jours, semaines, mois, ans), ou laisser l'unité vide et la demander : « 2… mois ou ans ? ». Comme autre solution, mettre en avant « Saisir la date de naissance », qui évite toute ambiguïté.

### 9. Modérée — Les liens et la recherche mènent à des impasses

« Personnes qui ne peuvent pas prouver leur statut vaccinal » ouvre le **site officiel** alors que le texte existe dans l'outil (page blanche sans réseau). Le passage « Immunisation des travailleurs de la santé » renvoie lui aussi à un document externe. Dans la Recherche, cliquer dans le champ **ajoute** le texte à la requête précédente (« santésans preuve »). Le calendrier affiche « Aucun produit ne ressort encore pour ce profil. Saisir l'âge… » alors que l'âge est saisi et que 3 produits sont listés.
*Captures :* `captures/v5/test-avant/t4-08-preuve.png`, `captures/v5/test-avant/t4-12-rech-sanspreuve.png`, `captures/v5/test-avant/t3-06-calendrier2.png`
**Recommandation :** faire pointer les liens « Vaccination de base et calendriers » vers les passages locaux, avec le site officiel en second lien. Sélectionner tout le texte du champ de recherche au clic ou au focus. Corriger le message du calendrier, par exemple : « Aucun calendrier propre à un produit pour ce profil ; voir le calendrier régulier ci-dessus. »

### 10. Modérée — Des choix ambigus et des actions qui effacent sans prévenir

- La puce « Résidence en CHSLD » peut être prise pour « travaille en CHSLD ».
- « Non retenus selon les réponses » s'affiche alors qu'aucune réponse n'a été donnée.
- La liste « Profil fictif (active le mode d'essai) » est placée dans le formulaire réel.
- **Recharger la page efface le profil** sans avertissement. C'est voulu pour la confidentialité, mais l'impression ou un F5 réflexe peuvent faire perdre la saisie.

*Captures :* `captures/v5/test-avant/t4-02-travailleur.png`, `captures/v5/test-avant/t2-12-nonretenus.png`, `captures/v5/test-avant/t1-01-accueil.png`
**Recommandation :** renommer en « Réside en CHSLD (usager) » et ajouter « Travaille en CHSLD » qui coche « Travailleur de la santé ». Renommer en « Produits écartés par le PIQ pour ce profil ». Déplacer les profils fictifs dans une page « Formation ». Afficher « Quitter cette page effacera le profil » (événement `beforeunload`) dès qu'un critère est saisi.

---

## 5. Ce que Francine a cherché sans le trouver

- « Où j'écris qu'elle est enceinte de 28 semaines ? »
- « Où je coche qu'il a déjà eu sa première dose de Shingrix ? »
- « Il fume : c'est où, le tabac ? »
- « Est-ce que je recommence la série si ça fait plus de 12 mois ? »
- « C'est quoi l'intervalle entre les deux doses ? » (trouvé au bout de 7 clics, dans Administration)
- « Elle a pas de carnet : je coche quoi ? »
- « Pourquoi la grippe est pas là ? »
- « Est-ce que c'est gratuit pour lui, le zona ? »
- « Comment je l'enregistre, ce PDF ? » (boîte d'impression)
- « Où j'ajoute la grippe dans le document ? »

---

## 6. Verbatims de Francine (pensée à voix haute, reconstituée)

> « Le PIQ par profil, en quelques secondes… On va voir ça. »

> « Corpus ? C'est-tu le nom du logiciel ? »

> « Zéro produit pour une femme de 30 ans ? Voyons donc, il y a au moins son dT… Ah non, c'est à 50 ans. Correct. »

> « “Visible seulement en mode d'essai”… Non, non, je veux pas tester, je veux la vraie affaire. »

> « Une règle candidate, c'est-tu comme un candidat aux élections ? »

> « La coqueluche à chaque grossesse, ça je le savais. Mais la grippe ? On est en décembre ! »

> « 110 passages… J'ai un patient dans la salle d'attente, moi. »

> « Bon, le document. “Exporter en PDF”… Il m'ouvre l'imprimante. Je l'imprime-tu ou pas ? »

> « Fume, fumeur, tabac… Rien ? C'est pourtant dans le PIQ, les fumeurs ! »

> « À 71 ans ? Il a eu sa première dose l'an passé ! Je vais pas le faire attendre quatre ans. »

> « 2 à 12 mois. Ça fait 12 mois pile. Je recommence-tu ? Il me le dit pas. »

> « Ça, la ligne du temps pour le bébé, c'est beau. Je l'aurais affichée au mur. »

> « 2 ans ? J'ai écrit 2 pour 2 mois… Ah, il faut changer le petit menu. Une chance que je l'ai vu. »

> « Une préposée, zéro vaccin ? Elle donne des bains à des personnes de 90 ans ! »

> « Le lien m'envoie sur Internet, puis la page est blanche. Je retourne à mon cartable. »

> « Sur mon téléphone, c'est juste des avertissements en partant. Il faut que je descende trois fois pour voir le vaccin. »

> « Au moins, il m'a pas demandé le nom de la patiente. C'est rassurant pour la confidentialité. »

---

## 7. Ce qui l'a rassurée, ce qui l'a effrayée

| Rassurant | Effrayant |
|---|---|
| Aucun bouton « valider » : le résultat change dès qu'on clique | « Mode d'essai », « non validées cliniquement », « règle candidate » |
| Puces de conditions fréquentes, grosses et claires | « 0 produit » sans explication pratique |
| Le profil est conservé en passant par une fiche (« Retour aux résultats (profil conservé) ») | La page blanche du lien externe |
| « Aucun renseignement n'est conservé » | Le PDF qui part tout de suite vers l'imprimante |
| Codes G, R, A avec la légende officielle | « Âge dépassé » sur un vaccin de bébé |
| Frise du calendrier avec dates exactes | Une liste de 18 situations sensibles (drogues, détenus) quand on cherche « tabac » |

---

## 8. Ce qui fonctionne bien

- **La saisie de l'âge et des conditions est immédiate.** Le champ âge a le focus à l'ouverture, les conditions fréquentes s'ajoutent en un clic, et les puces « Présent / Absent » sont compréhensibles.
- **La frise du calendrier régulier** (tâche 3) est l'élément le plus apprécié : repères visuels, produits par âge, dates de la prochaine fenêtre (« entre le 11 janvier et le 10 février 2027 ») et précisions (« série Rota à compléter avant 8 mois »).
- **Le « Pourquoi »** sous chaque produit (« Calendrier régulier › 65 ans », « Conditions médicales › Diabète ») inspire confiance, car Francine voit d'où vient la suggestion.
- **Le texte officiel est à deux clics**, avec la date de mise à jour du PIQ : Francine peut lire la ligne exacte, comme dans son cartable.
- **La Recherche** est tolérante (accents, sigles) et son premier résultat est souvent pertinent (« Inf injectable — Indications », « Immunisation des travailleurs de la santé »).
- **La navigation conserve le profil** entre Consultation, Recherche et Fiches. « Nouveau profil » remet bien l'unité à « ans » et quitte le mode d'essai.
- **Sur iPhone**, la mise en page tient sans défilement horizontal, les cibles tactiles sont grandes et le bouton « Voir les résultats (1) » est exemplaire.
- **Confidentialité visible** : pas de nom, rien d'enregistré, message clair en pied de page.
- **Le mode d'essai, une fois activé, pose les bonnes questions** (trimestre, 32-36 semaines). Le moteur sait déjà quoi demander ; il faut seulement le montrer à tout le monde.

---

## 9. Limites du test

- Il s'agit d'un test simulé par un agent qui joue la persona, pas d'une séance avec une vraie infirmière. Les temps sont des estimations.
- Les liens vers le site du MSSS n'ont pas pu être ouverts (réseau bloqué dans l'environnement de test). En CLSC, ils ouvriraient la page officielle, mais l'utilisatrice quitterait quand même l'outil.
- Sur le banc d'essai, la boîte d'impression n'était pas visible (navigateur sans affichage). L'appel à l'impression a été vérifié et le PDF a été généré à part (`captures/v5/test-avant/t1-synthese.pdf`).
- Les remarques cliniques (VPH en grossesse en mode d'essai, Ac-VRS « dépassé », absence de RRO et de varicelle pour une travailleuse de la santé, Zona-SU R à 67 ans non listé) sont à confirmer par la révision clinique (voir `decisions-cliniques-en-attente.md`).
