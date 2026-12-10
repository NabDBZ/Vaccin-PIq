# Audit 05 — Test utilisateur « après » : Francine, infirmière en CLSC

*Test du 10 décembre 2026 sur la nouvelle version figée servie à http://127.0.0.1:5242/. Rapport seulement : aucun autre fichier du projet n'a été modifié (hors captures copiées dans `captures/v5/test-apres/`).*

*Banc d'essai : Chromium piloté par Playwright, fenêtre de 1440 × 900 (deviceScaleFactor 1) pour les tâches 1 à 4, profil « iPhone 13 » (390 × 664, DSF ramené à 1 pour les captures) pour la tâche 5. Chaque action a été suivie d'une capture, regardée avant de décider de l'action suivante. Les boîtes « quitter la page » ont été acceptées. Scripts et captures de travail : scratchpad `t1-travail/` ; captures citées : `captures/v5/test-apres/`.*

**Persona et conventions** : identiques au rapport 04 (Francine, 58 ans, CLSC, peu à l'aise avec l'informatique, lit lentement, ne survole pas, ne déplie un « > » que s'il est clairement libellé). Une *action* = un clic, une frappe de champ ou un choix. Un *défilement* = un coup de molette ou un balayage d'environ un écran. Temps estimé lecture comprise (environ 150 mots/min, hésitations comprises).

---

## 1. Résumé en 5 lignes

1. **Le parcours en 3 étapes (Profil → Questions → Plan vaccinal) est clair, calme et beau.** L'outil demande l'unité d'âge (« 30 ans ou 30 mois ? »), pose enfin les bonnes questions (trimestre, 32-36 semaines, doses reçues, absence de carnet) et le « mode d'essai » a disparu.
2. **Les résultats sont nettement meilleurs** : grippe, COVID-19 et dcaT pour la femme enceinte ; Zona-SU avec « Déjà reçu » qui donne « Dose 2 dès aujourd'hui » ; 5 produits au lieu de 0 pour la préposée ; Ac-VRS proposé au bébé.
3. **Mais 4 points cliniques sont dangereux** : VPH « dose 1 dès aujourd'hui » chez la femme enceinte ; HB et Hib en double du DCaT-HB-VPI-Hib chez le bébé de 2 mois ; RRO et varicelle absents pour la préposée sans carnet ; dates de doses calculées sur les intervalles minimaux (HB dose 3 à 4 semaines de la dose 2).
4. **Un bogue de saisie a une conséquence clinique** : le champ « Semaines de grossesse » perd la main après le 1er chiffre ; « 28 » devient « 2 » et le dcaT est reporté au 27 mai 2027, après l'accouchement (ordinateur et iPhone).
5. **Le questionnaire est trop long** (16 à 33 questions selon le profil, dont éculizumab, LCR, GCSH/CAR-T, « détention » pour un bébé), et des questions apparaissent, disparaissent ou changent de place pendant qu'on répond. Le PDF a une très bonne 1re page, mais il fait 6 à 7 pages et reste un document de clinicien.

---

## 2. Tableau des tâches : avant / après

| # | Tâche | Avant (rapport 04, port 5241) | Après (port 5242) | Actions avant → après | Défilements avant → après | Temps avant → après |
|---|---|---|---|---|---|---|
| 1 | Femme de 30 ans, enceinte de 28 semaines : vaccins du jour et document | Réussite partielle : dcaT seul ; grippe trouvée par la Recherche, absente du PDF ; COVID non vue | **Réussite partielle** : COVID-19, grippe et dcaT trouvés, PDF propre en page 1. **Mais VPH proposé « dès aujourd'hui »**, HB « à préciser » sans raison claire, et le champ des semaines a d'abord donné « 2 » (dcaT reporté après l'accouchement) | 17 → **23** | 9 → **9** | ≈ 11 min → **≈ 10 min** |
| 2 | Homme de 67 ans, diabétique, fumeur, 1 dose de zona l'an dernier | Réussite partielle : pas de Zona-SU ; « Zona-SU à 71 ans » ; intervalle trouvé au bout de 7 clics | **Réussite** : Zona-SU listé ; « Déjà reçu » → 1 dose + date → « Dose 2 dès aujourd'hui » et « Intervalle recommandé (2 à 12 mois) dépassé ». **Tabac toujours introuvable** ; 33 questions | 18 → **24** | 9 → **8** | ≈ 12 min → **≈ 11 min** |
| 3 | Bébé de 2 mois en bonne santé : maintenant et ensuite | Réussite (piège de l'unité « ans ») ; Ac-VRS « âge dépassé » | **Réussite partielle** : unité demandée (piège corrigé), Ac-VRS proposé. Mais le plan liste **HB et Hib en plus** du DCaT-HB-VPI-Hib et place la visite 2 au 7 janvier (intervalle minimal) au lieu de 4 mois. L'onglet Calendrier, lui, est juste | 8 → **12** | 3 → **6** | ≈ 4 min → **≈ 6 min** |
| 4 | Préposée de 45 ans en CHSLD, sans carnet | Échec (0 produit) ; réussite partielle par la Recherche à ≈ 14 min | **Réussite partielle** : 5 produits (COVID-19, dcaT, HB, grippe, VPH), case « Pas de carnet », lien vers le texte du PIQ **dans l'outil** (« Amorcer la vaccination »). **RRO et varicelle absents** : ajoutés à la main par Francine | 22 → **24** | 6 → **9** | ≈ 14 min → **≈ 12 min** |
| 5 | iPhone 13 : refaire la tâche 1 vite | Réussite partielle ; 2 bandeaux occupaient tout le 1er écran | **Réussite partielle** : parcours fluide, bouton « Exporter en PDF » toujours visible en bas. Même VPH, même bogue des semaines (« 2 » → dcaT au 27 mai 2027) | 9 → **12** | 5 → **6** | ≈ 3 min → **≈ 4 min** |

**Nombre de questions du questionnaire** (étape 2) : 21 pour la femme enceinte, **33** (puis 31) pour l'homme de 67 ans, 16 pour le bébé, **30** (puis 28) pour la préposée. Le bouton « Non à tout » par section rend l'exercice faisable (il ne remplace pas les « Oui » déjà cochés, c'est rassurant), mais 30 questions ne sont **pas raisonnables entre deux patients**. Francine a répondu en 6 à 8 minutes, lecture comprise, ce qui ne laisse presque rien pour le plan et le document.

**Impression visuelle** : beau, aéré, calme, typographie lisible, couleurs sobres. Plus du tout intimidant au premier écran (une question, un champ, un bouton). Le questionnaire, lui, paraît **long** (une barre de 30 graduations), et le plan est un peu **chargé** : chaque ligne porte une pastille « à vérifier », un code, « Déjà reçu » et « Détails ».

---

## 3. Déroulé détaillé

### Tâche 1 — Femme enceinte de 28 semaines (bureau)

| Étape | Action | Ce qu'elle voit et pense | Capture |
|---|---|---|---|
| 1 | Lit l'accueil (≈ 20 s) | « Qui vaccinez-vous aujourd'hui ? » Un champ, 4 boutons d'unité, « Continuer ». « Ça, c'est simple. » « PIQ à jour du 7 déc. 2026 » : compris. | `t1-01-accueil.png` |
| 2-3 | Tape 30, clique « ans » | « 30 ans ou 30 mois ? Choisissez l'unité. » « Bonne idée. » Les situations apparaissent : « Enceinte » en premier. | `t1-02-age30.png` |
| 4-5 | Clique « Enceinte », puis « Continuer » | « Quelques questions pour ne rien oublier » — « 1 sur 21 ». « 21 ? Ouf. » Elle voit tout de suite « 2e ou 3e trimestre ? » et « 32e à 36e semaine ? » : **c'est ce qu'elle cherchait la dernière fois.** | `t1-05-questions.png` |
| 6-7 | « Immunodéprimée ? » Non, puis vise « 2e ou 3e trimestre : Oui » | **Son 2e clic tombe dans le vide** : une nouvelle question (« maladie chronique ») s'est insérée au-dessus et a tout décalé. « Voyons, j'ai cliqué où, moi ? » | `t1-06-trimestre.png` |
| 8-12 | Défile, répond chronique Non, trimestre Oui, 32-36 Non, IIP Non | Une question « risque élevé d'IIP » apparaît en surbrillance. Puis la question VRS change de place. « Ça bouge tout le temps. » | `t1-13-nonatout.png` |
| 13-14 | « Non à tout » (Milieu), « Non à tout » (Expositions) | Rassurant : un seul clic par bloc. | — |
| 15-17 | Antécédents : varicelle Oui, méningocoque Non, HB avant 18 ans « Je ne sais pas » | La question RRO a disparu (logique en grossesse, mais rien ne le dit). Une « Nouvelle question » (recrues militaires) est annoncée à l'écran, sans qu'elle la voie. | — |
| 18 | « Voir le plan vaccinal » | **Visite 1 aujourd'hui : COVID-19, Inf injectable, VPH** ; Visite 2 : VPH dose 2 en mai 2027 ; Moment à préciser : dcaT ; À préciser : HB. « La grippe et la COVID, enfin ! … **Le VPH, enceinte ? Non, ça se donne pas.** » | `t1-19-plan.png`, `t1-20-plan2.png` |
| 19 | Tape 28 dans « Semaines de grossesse » | **Le champ affiche « 2 »** : la page s'est redessinée après le 1er chiffre et le « 8 » s'est perdu. Le dcaT passe en « Visite 3 à partir du 27 mai 2027 (actuellement 2 semaines) ». Francine, qui lit lentement, voit le « 2 ». Une collègue pressée ne l'aurait pas vu. | `t1-21-semaines28.png` |
| 20 | Reclique dans le champ, tape 8 | « 28 semaines » → dcaT « Dose 1 dès aujourd'hui ». La carte remonte d'un coup dans la page. | `t1-23-dcat-28.png` |
| 21-22 | « Détails » du VPH, puis × | Rien sur la grossesse. « Règle candidate », « règle non validée », « Ligne L5 » : « C'est encore du chinois. » Aucun moyen de retirer le VPH du plan. | `t1-24-vph-details.png`, `t1-25-vph-details2.png` |
| 23 | « Exporter en PDF » | La boîte d'impression s'ouvre (comme avant). Le PDF : **page 1 très claire** (tableau Vaccin / Pourquoi / Doses / Prochaine dose / Statut), page 2 Notes et signature, puis 4 pages d'annexes. Le VPH y figure, et « (à vérifier : règle non validée) » est écrit dans chaque ligne. | `t1-pdf-p1hr-1.png`, `t1-pdf-planche.png`, `t1-document.pdf` |
| — | Ouvre « Options » par curiosité | « Masquer les règles non encore validées cliniquement : les éléments marqués « à vérifier » disparaissent ». Or **tout** est marqué « à vérifier ». « Si je coche ça, il me reste rien ? Je touche pas. » | `t1-27-options.png` |

**Plan vaccinal (tâche 1)** : juste pour COVID-19, grippe et dcaT (avec la fenêtre « 26 à 32 semaines » et « actuellement 28 semaines », très parlant). **Faux pour le VPH** (dose 1 aujourd'hui pendant la grossesse). HB : « Relié au profil par le PIQ », 3 doses, « Dose 1 dès aujourd'hui », alors que rien dans le profil ne le justifie (à préciser). Les délais du VPH (« à partir du 10 mai 2027, intervalle minimal 5 mois ») sont compréhensibles, mais ils montrent l'intervalle **minimal** et pas l'intervalle recommandé (6 mois).

### Tâche 2 — Homme de 67 ans, diabétique, fumeur, 1 dose de zona

| Étape | Action | Ce qu'elle voit et pense | Capture |
|---|---|---|---|
| 1-5 | Nouveau profil (aucune confirmation, ce qu'elle voulait), 67, « ans », « Maladie chronique », Continuer | « Enceinte » n'est plus proposé pour cet âge : bien vu. | — |
| — | Questionnaire | **« 1 sur 33 »**. Santé : 20 questions (cancer, asplénie, foie, cœur, poumons, reins, diabète, asthme, hémophilie, maladie métabolique, sang, implant cochléaire, trisomie 21, **éculizumab**, **écoulement de LCR**, **GCSH, CAR-T**…). « C'est quoi, une GCSH ? » | `t2-03-questions.png` |
| 6-12 | Répond immunodépression Non, puis 5 « Non » et « Diabète : Oui » | Hésite sur « maladie métabolique chronique » : « Le diabète, c'est métabolique, non ? Je réponds quoi ? » La question « cancer » disparaît puis réapparaît ailleurs. | `t2-07a.png` |
| 13 | « Non à tout » (Santé) | Elle a peur d'effacer le diabète. **Le « Oui » est conservé** : soulagement. | `t2-08-nonatout.png` |
| 14-15 | « Non à tout » (Milieu, Expositions) | Aucune question sur le zona ni sur le tabac dans les antécédents. | — |
| 16-18 | Tape « fumeur », « tabac », « zona » dans « Autre condition non listée ? » | « Aucune condition ne correspond. Essayez un autre mot, ou la Recherche dans le PIQ. » **Trois fois.** | `t2-11-fumeur.png` |
| 19 | « Voir le plan vaccinal » | COVID-19, dcaT, grippe, VRS (A), **Zona-SU (R) « 2 doses, dose 1 dès aujourd'hui »**, Pneu-C (« 0 ou 1 selon la situation »), HB à préciser. « Bon, le zona est là. Mais il a déjà eu sa 1re dose… » | `t2-14-plan.png` |
| 20-22 | « Déjà reçu » sur Zona-SU, laisse « 1 » dose, tape la date (15 novembre 2025) | Un petit panneau « Doses reçues [−] 1 [+] / Dernière dose / Série complète ». Le plan affiche aussitôt **« Dose 2 dès aujourd'hui · 1 dose reçue le 15 novembre 2025 »** et « **Intervalle recommandé (2 à 12 mois) dépassé** depuis la dose 1 : voir la posologie du PIQ ». « Parfait. Je recommence pas la série, je donne la 2e. » Le champ de date est au format **mm/jj/aaaa** (américain). | `t2-16-date.png` |
| 23 | OK | Le bouton devient « Reçu » en vert, alors que la série n'est pas finie : léger doute. | `t2-17-ok.png` |
| 24 | « Détails » du Pneu-C | Le texte du PIQ explique « 1 dose de Pneu-C-21, sauf si déjà reçu… ». Compris. Le tabac n'a joué aucun rôle. | `t2-19-pneuc.png` |

**Plan vaccinal (tâche 2)** : bon dans l'ensemble, et la conduite pour le zona est la bonne (série non recommencée, dose 2 aujourd'hui). À valider : VRS code A « autorisé, non gratuit » à 67 ans avec diabète ; dcaT « Âge : 4 ans ou plus, dose 1 dès aujourd'hui » chez un adulte dont on ne connaît pas le statut dT (le repère de 50 ans aurait été plus clair) ; HB « Relié au profil par le PIQ » sans facteur de risque déclaré.

### Tâche 3 — Bébé de 2 mois

| Étape | Action | Ce qu'elle voit et pense | Capture |
|---|---|---|---|
| 1-3 | Nouveau profil, 2, « mois » | **Plus de piège « 2 ans »** : l'unité est demandée. Situations adaptées : « Né prématurément ». | `t3-01-2mois.png` |
| 4 | Continuer | 16 questions. « La personne vit-elle en CHSLD… **dans un établissement de détention** ? », « protégée contre la rougeole ? », « reçu 2 doses de varicelle ? » : « Pour un bébé de 2 mois ? Voyons donc. » Les bonnes questions sont là aussi : mère AgHBs+, saison du VRS, Ac-VRS déjà reçu. | `t3-03-antecedents.png` |
| 5-8 | « Non à tout » × 4 | Rapide. | — |
| 9 | « Moins de 19 mois au début de la saison du VRS » : Oui | — | — |
| 10 | « Voir le plan vaccinal » | Visite 1 : **DCaT-HB-VPI-Hib, HB, Hib, Pneu-C, Rota**. « **Le HB et le Hib sont déjà dans l'hexavalent !** Une jeune infirmière pourrait piquer trois fois. » Visite 2 « à partir du 7 janvier 2027 » : « C'est à 4 mois, la 2e visite, pas à 3 mois. » Puis visites 3, 4, 5 éclatées (Hib dose 3 en février, HB dose 3 en juin, Pneu-C dose 3 en octobre). RRO-Var et Var « Moment à préciser — voir la posologie du PIQ (site officiel) ». | `t3-06-plan.png`, `t3-07-plan2.png` |
| 11 | Ac-VRS « à préciser » : « moins de 6 mois au début de la saison ? » Oui | Ac-VRS passe dans la visite d'aujourd'hui (la carte **disparaît de sous ses yeux**). Clinique : bien, l'Ac-VRS n'est plus « âge dépassé » dans le plan. | — |
| 12 | Onglet « Calendrier » | **La frise est juste et toujours aussi belle** : 2 mois = DCaT-HB-VPI-Hib, Pneu-C-20, Rota ; 4 mois ; 1 an ; 18 mois… « Ça, c'est mon calendrier. Pourquoi le plan dit autre chose ? » | `t3-10-calendrier.png` |
| 13 | Clique « Naissance » | « Ac-VRS — **Âge dépassé** — vérifier le statut vaccinal », alors que juste en dessous « Ac-VRS — Dose 1 dès aujourd'hui ». Contradiction. « Fenêtres d'âge… rédigées pendant le développement, candidates à la révision clinique » : incompris. | `t3-11-naissance.png` |

### Tâche 4 — Préposée de 45 ans en CHSLD, sans carnet

| Étape | Action | Ce qu'elle voit et pense | Capture |
|---|---|---|---|
| 1-5 | Nouveau profil, 45, « ans », « **Travaille en santé ou en CHSLD — soins, clinique, préposé** », Continuer | « Préposé » est écrit : plus d'hésitation avec « Réside en CHSLD ». | `t4-01-45-travaille.png` |
| 6-7 | « Non à tout » (Santé) ; une question IIP apparaît après coup, elle répond Non | « Non à tout » ne couvre pas la question qui vient d'apparaître. | `t4-03-milieu.png` |
| 8 | « Risque professionnel d'exposition au sang » : Oui | 14 questions dans « Milieu de vie et travail », dont gardien de zoo, primates, eaux usées, recherche VHA… | — |
| 9-10 | « Non à tout » (Milieu, Expositions) | — | — |
| 11 | Coche « **Pas de carnet ni de preuve de vaccination** » | « Enfin une case pour ça ! » Mais les questions varicelle / RRO juste au-dessus restent sans réponse : « Je réponds quoi, si elle a pas de carnet ? » | — |
| 12 | « Voir le plan vaccinal » | **5 produits « à vérifier »** : COVID-19, dcaT, HB (R, non gratuit), grippe, VPH. L'interrupteur « Historique vaccinal inconnu » est activé. Chaque ligne dit « **Vérifier le carnet ou le registre** ». « Elle en a pas, de carnet ! » **Pas de RRO ni de varicelle.** | `t4-08-plan.png` |
| 13 | Clique « Personnes qui ne peuvent pas prouver leur statut vaccinal (texte du PIQ dans l'outil) » | La page s'ouvre **dans l'outil**. Le tableau dit : « 18 ans et plus / travail en santé : Oui / preuve : Non → **Amorcer la vaccination** ». « Bon, ça c'est clair. Mais le plan me disait de vérifier le carnet… » | `t4-09-sanspreuve.png`, `t4-10-tableau.png` |
| 14 | « Retour » | Le profil est conservé. | — |
| 15-19 | « 3 questions à préciser », répond varicelle et RRO « Je ne sais pas », puis « Voir le plan » | Le lien ramène en haut du questionnaire, pas aux questions manquantes. **Toujours pas de RRO ni de varicelle.** | `t4-15-plan2.png` |
| 20-24 | « Ajouter un vaccin au plan » : tape « rougeole » → RRO « Ajouter », puis « varicelle » → Var « Ajouter » | Fonctionne bien (« Ajouté manuellement », bouton × pour retirer). L'icône de loupe chevauche le texte tapé. | `t4-16-ajout-rro.png`, `t4-17-rro-ajoute.png` |

### Tâche 5 — iPhone 13, tâche 1 en accéléré

| Étape | Action | Observation | Capture |
|---|---|---|---|
| 1-3 | Touche le champ, tape 30, touche « ans » | Grand champ, gros boutons. **Les situations sont sous la ligne de flottaison** : on voit seulement « Continuer ». Une utilisatrice pressée peut continuer sans cocher « Enceinte » (la question revient heureusement dans le questionnaire). | `t5-01-accueil.png`, `t5-02-age.png` |
| 4-5 | Balaie, touche « Enceinte », « Continuer » | Cartes faciles à viser. | `t5-03-scroll.png` |
| 6-7 | Balaie, trimestre Oui, 32-36 Non | Elle ne répond qu'à ces deux-là. Elle évite « Non à tout » pour la santé (qui aurait mis « Non » au trimestre s'il n'avait pas été répondu). | — |
| 8 | « Voir le plan vaccinal » | 1er écran : profil, « 17 questions à préciser » (un peu inquiétant), « 4 à faire ». **Plus de bandeaux qui mangent l'écran.** « Copier la synthèse » et « Exporter en PDF » restent collés en bas : excellent. | `t5-08-plan.png` |
| — | Balaie 3 fois | COVID-19, grippe, **VPH dose 1 aujourd'hui**, dcaT. | `t5-10-plan3.png` |
| 9-10 | Touche « Semaines de grossesse », tape 28 | **Même bogue** : « 2 », clavier refermé, dcaT « à partir du 27 mai 2027 ». | `t5-12-semaines.png` |
| 11 | Retouche, tape 8 | 28 semaines ; la carte du dcaT saute hors de l'écran. HB affiche maintenant « G R A — G ou R ou A selon la ligne du PIQ » : « Gratuit ou pas, finalement ? » | `t5-13-semaines28.png` |
| 12 | « Exporter en PDF » | La feuille d'impression d'iOS s'ouvre (même difficulté qu'avant pour enregistrer). Le PDF fait 7 pages, et sa page 1 est propre. | `t5-pdf-1.png`, `t5-document.pdf` |

---

## 4. Top 10 des irritants restants, par gravité

Gravité : **critique** (risque d'erreur clinique ou d'échec), **majeure** (perte de temps importante, abandon probable), **modérée** (gêne, perte de confiance). Les irritants sont numérotés dans l'ordre de gravité global, puis regroupés en deux familles.

### A. Points cliniques à valider (équipe clinique)

#### 2. Critique — VPH proposé « dose 1 dès aujourd'hui » à une femme enceinte

On le retrouve dans le plan (ordinateur et iPhone) et dans le PDF, avec « Visite 2 à partir du 10 mai 2027 ». La règle « 21 à 45 ans » s'applique sans tenir compte de la grossesse, et la fiche « Détails » ne dit rien. Le défaut était déjà signalé en mode d'essai dans le rapport 04 ; il est maintenant visible par tout le monde.
*Captures :* `captures/v5/test-apres/t1-19-plan.png`, `t1-pdf-p1hr-1.png`, `t5-10-plan3.png`
**Recommandation :** exclure le VPH quand « Enceinte = Oui » (ou le classer dans « Différé : après la grossesse », avec le texte du PIQ sur la vaccination pendant la grossesse). Ajouter ce cas aux tests de non-régression cliniques.

#### 3. Critique — Bébé de 2 mois : HB et Hib en double de l'hexavalent, visites au rythme des intervalles minimaux

La visite 1 liste DCaT-HB-VPI-Hib **et** HB (3 doses) **et** Hib (3 doses). La visite 2 tombe « à partir du 7 janvier 2027 » (4 semaines) au lieu de 4 mois. Les doses 3 de Hib, HB et Pneu-C sont éclatées sur 3 visites qui n'existent pas au calendrier régulier. L'onglet Calendrier, lui, est juste, et les deux vues se contredisent. Le risque est une double administration par une infirmière moins expérimentée.
*Captures :* `captures/v5/test-apres/t3-06-plan.png`, `t3-07-plan2.png`, `t3-10-calendrier.png`
**Recommandation :** quand un produit combiné couvre un antigène (HB, Hib), ne pas proposer le monovalent. Pour un enfant suivi au calendrier régulier, construire les visites à partir des **âges du calendrier** (2, 4, 12, 18 mois), et garder les intervalles minimaux pour le rattrapage, avec un libellé explicite (« au plus tôt le… »).

#### 4. Critique — Travailleuse de la santé sans preuve : RRO et varicelle absents ; « Vérifier le carnet » au lieu d'« Amorcer »

Même avec « Pas de carnet » coché et « Je ne sais pas » pour la varicelle et le RRO, le plan ne propose ni RRO ni varicelle. Chaque ligne dit « Vérifier le carnet ou le registre », alors que le texte du PIQ ouvert depuis le plan dit « 18 ans et plus, travail en santé, pas de preuve → **Amorcer la vaccination** ». Francine a dû ajouter le RRO et la varicelle à la main.
*Captures :* `captures/v5/test-apres/t4-08-plan.png`, `t4-15-plan2.png`, `t4-10-tableau.png`
**Recommandation :** pour « Travailleur de la santé + sans preuve », appliquer la conduite du tableau PIQ : afficher « Amorcer la vaccination » et faire ressortir au minimum RRO, varicelle (sauf antécédent fiable), HB, dcaT, grippe et COVID-19. Remplacer « Vérifier le carnet ou le registre » par « Aucune preuve : considérer comme non vacciné(e) selon le PIQ » quand la case est cochée.

#### 5. Majeure — Dates et codes discutables : HB dose 3 à 4 semaines de la dose 2, HB proposé sans indication, codes changeants

- Dans le PDF de la tâche 1 : HB dose 1 le 10 décembre, dose 2 le 7 janvier, **dose 3 le 4 février 2027**. Or l'intervalle minimal est de 8 semaines entre les doses 2 et 3, et de 16 semaines entre les doses 1 et 3.
- HB est proposé « Relié au profil par le PIQ » à une femme enceinte de 30 ans et à un homme de 67 ans, sans facteur de risque déclaré.
- Le code de l'HB varie : « G » au bureau, « G R A — G ou R ou A selon la ligne » sur iPhone avec moins de réponses, « R, non gratuit » pour la préposée exposée au sang.
- À valider aussi : VRS code A à 67 ans avec diabète, et VPH dose 2 « à partir du » minimum de 5 mois (6 mois recommandés).

*Captures :* `captures/v5/test-apres/t1-pdf-p1hr-1.png`, `t5-13-semaines28.png`, `t4-08-plan.png`
**Recommandation :** faire relire par l'équipe clinique le moteur de dates (intervalles entre doses non consécutives) et la règle qui rattache l'HB à « Relié au profil par le PIQ ». Afficher « date recommandée » avant « date au plus tôt ». Ne montrer qu'un seul code par ligne, avec la raison.

### B. Irritants d'ergonomie

#### 1. Critique — Le champ « Semaines de grossesse » ne garde que le 1er chiffre (dcaT reporté après l'accouchement)

Le champ perd la main après le 1er caractère : la page se redessine et le 2e chiffre se perd. « 28 » devient « 2 », et le dcaT passe à « **Dose 1 à partir du 27 mai 2027** (actuellement 2 semaines) ». Reproduit au clavier sur ordinateur et au toucher sur iPhone. Si l'infirmière exporte à ce moment, le PDF reporte la coqueluche après la naissance. Le bogue est classé en ergonomie, mais sa conséquence est clinique.
*Captures :* `captures/v5/test-apres/t1-21-semaines28.png`, `t5-12-semaines.png`, `t1-23-dcat-28.png`
**Recommandation :** ne recalculer le plan qu'à la sortie du champ (ou après 600 ms sans frappe) sans redessiner l'élément actif. Mieux encore, demander les semaines **dans le questionnaire**, avec « Enceinte » (liste 1 à 42), plutôt que dans le plan.

#### 6. Majeure — Questionnaire trop long, pas assez filtré par l'âge, et qui bouge pendant qu'on répond

- Le questionnaire compte 21, 33, 16 et 30 questions selon le profil.
- Certaines n'ont pas de sens : « établissement de détention », « protégé contre la rougeole » et « 2 doses de varicelle » pour un bébé de 2 mois ; éculizumab, LCR, GCSH/CAR-T, gardien de zoo et eaux usées dans le parcours courant.
- Des questions **apparaissent, disparaissent ou changent de place** après une réponse : le 2e clic de Francine est tombé dans le vide à la tâche 1, et les questions « cancer », « RRO » et « VRS » se sont déplacées.
- « Non à tout » ne couvre pas une question qui vient d'apparaître.
- « N questions à préciser » renvoie en haut du questionnaire, pas aux questions manquantes.

*Captures :* `captures/v5/test-apres/t2-03-questions.png`, `t1-06-trimestre.png`, `t1-13-nonatout.png`, `t3-03-antecedents.png`
**Recommandation :** montrer d'abord 5 à 8 questions « essentielles » selon l'âge et la situation, et mettre le reste dans « Autres situations (facultatif) ». Filtrer par âge (rien sur la détention ni sur le RRO avant 12 mois). Ajouter les sous-questions **sous** la question parente sans déplacer les autres, et ne jamais réordonner une question déjà affichée. Faire pointer « questions à préciser » vers la 1re question sans réponse.

#### 7. Majeure — Le tabac reste introuvable ; « zona » non reconnu dans les conditions

« fumeur », « tabac » et « zona » donnent « Aucune condition ne correspond ». Le tabagisme ne figure dans aucune des 33 questions. L'ajout des doses reçues dans le plan règle le zona, mais Francine ne le sait qu'après avoir ouvert le plan.
*Capture :* `captures/v5/test-apres/t2-11-fumeur.png`
**Recommandation :** ajouter « Fume (tabac) » aux questions Santé des adultes, avec les synonymes fumeur, cigarette et tabagisme, et faire valider par l'équipe clinique la règle Pneu-C qui s'y rattache. Pour « zona », « vaccin » ou « dose », afficher : « Les doses déjà reçues se notent dans le plan, avec le bouton “Déjà reçu” ».

#### 8. Majeure — Jargon résiduel et « à vérifier » partout

- Restent : « Règle candidate », « règle non validée », « Ligne L5 », « Indication correspondant aux critères », « Relié au profil par le PIQ », « Moment à préciser selon le PIQ », « Déduit d'une autre réponse », « Fenêtres d'âge… candidates à la révision clinique », « IIP », « GCSH ».
- Presque toutes les lignes portent la pastille « ? à vérifier ».
- L'option « Masquer les règles non encore validées cliniquement » ferait donc disparaître presque tout le plan, et Francine n'ose pas y toucher.

*Captures :* `captures/v5/test-apres/t1-25-vph-details2.png`, `t1-27-options.png`, `t1-20-plan2.png`
**Recommandation :** faire réécrire ces libellés par une infirmière (« Relié au profil par le PIQ » → la vraie raison ; « Moment à préciser » → « Moment selon l'âge ou la situation »). Réserver « à vérifier » aux lignes réellement incertaines et expliquer une seule fois, en haut, que tout plan est à vérifier. Retirer l'option de masquage de l'interface courante.

#### 9. Modérée — Le PDF : excellente page 1, mais 6 à 7 pages pour un clinicien et toujours l'impression

- **Page 1** : tableau clair, date, profil, « La décision revient au professionnel de la santé ».
- Page 2 : notes et signature (bonne idée) sur une page presque vide.
- Puis 4 pages d'annexes, dont un bloc « ABSENT » qui liste « Nouveau-né dont la mère… », « Élève en 4e année du primaire »… pour une femme de 30 ans.
- « (à vérifier : règle non validée) » est répété dans chaque ligne.
- Le document n'est pas adapté à une patiente, et « Exporter en PDF » ouvre encore la boîte d'impression.

*Captures :* `captures/v5/test-apres/t1-pdf-planche.png`, `t1-pdf-p1hr-1.png`
**Recommandation :** proposer deux choix au moment d'exporter : « Note au dossier (1 page) » et « Aide-mémoire pour la personne » (langage simple, prochaines dates, sans codes ni adresses web). Mettre les annexes en option, ne garder dans « Absent » que les réponses données, et mettre la mention de validation dans le pied de page plutôt que dans chaque ligne. Si possible, générer un vrai fichier PDF à télécharger.

#### 10. Modérée — Incohérences et petites ruptures qui minent la confiance

- Calendrier : « Naissance — Ac-VRS — Âge dépassé » alors que le plan propose l'Ac-VRS aujourd'hui.
- Des cartes **sautent** dans la page après une réponse (Ac-VRS, Zona-SU, dcaT), et Francine perd sa place.
- L'icône de loupe recouvre la 1re lettre dans « Ajouter un vaccin au plan ».
- La date de dernière dose est au format mm/jj/aaaa.
- Le bouton « Reçu » s'affiche en vert alors que la série de Zona-SU n'est pas finie.
- « Pas de carnet » ne répond pas aux questions d'antécédents.
- Sur iPhone, les situations (« Enceinte ») sont sous la ligne de flottaison, derrière un « Continuer » collant.

*Captures :* `captures/v5/test-apres/t3-11-naissance.png`, `t4-16-ajout-rro.png`, `t2-16-date.png`, `t2-17-ok.png`, `t5-02-age.png`
**Recommandation :** aligner le calendrier sur le plan (« Selon la saison : voir le plan »). Garder la carte en place et afficher un court message (« Déplacé dans Visite 1 »). Corriger le décalage de l'icône. Forcer le format jj/mm/aaaa ou utiliser 3 listes jour / mois / année. Libeller « 1 dose reçue sur 2 ». Faire répondre « Je ne sais pas » aux antécédents quand « Pas de carnet » est coché. Sur mobile, afficher « Une situation particulière ? » avant le bouton « Continuer ».

---

## 5. Ce que Francine a cherché sans le trouver

- « Il fume : c'est où, le tabac ? » (toujours introuvable)
- « Comment j'enlève le VPH de la liste ? Elle est enceinte. » (pas de bouton pour retirer un produit proposé ; seulement pour un produit ajouté à la main)
- « Pourquoi le RRO est pas là pour une préposée sans carnet ? »
- « C'est gratuit ou pas, l'hépatite B ? » (G, puis G/R/A, puis R)
- « Le plan dit de vérifier le carnet… elle en a pas ! »
- « Comment je l'enregistre, ce PDF ? » (toujours la boîte d'impression)
- « Une version simple à donner à la patiente ? »
- « Je suis rendue où dans les questions ? » (après un décalage)

**Ce qu'elle cherchait la dernière fois et a trouvé** : les semaines de grossesse (dans le plan, et le trimestre dans les questions), la 1re dose de zona déjà reçue, la case « pas de carnet », la grippe pour la femme enceinte, « préposé » écrit en toutes lettres, le texte « ne peuvent pas prouver leur statut vaccinal » dans l'outil, le moyen d'ajouter un vaccin au document.

---

## 6. Verbatims (pensée à voix haute, reconstituée)

> « Qui vaccinez-vous aujourd'hui ? Ah, c'est plus simple qu'avant. Une question à la fois. »

> « “30 ans ou 30 mois ?” Ben oui, c'est intelligent, ça. »

> « 2e ou 3e trimestre ! Enfin, il me le demande. »

> « J'ai cliqué sur Oui… pis c'est pas coché. Ça a bougé ? »

> « 33 questions pour un monsieur diabétique ? Éculizumab ? Je connais même pas ça. »

> « Non à tout… est-ce qu'il va m'effacer son diabète ? … Non. OK, correct. »

> « Fumeur, tabac… Toujours rien ! »

> « Déjà reçu, 1 dose, l'an passé : “Dose 2 dès aujourd'hui, intervalle dépassé.” C'est exactement ça. Bravo. »

> « La grippe pis la COVID pour ma femme enceinte, enfin. … Mais le VPH ? On donne pas ça enceinte, voyons. »

> « J'ai écrit 28, il a mis 2 ! Pis là il me dit le dcaT en mai… elle va avoir accouché ! »

> « Le HB pis le Hib, ils sont dans l'hexa. Si je suis ça à la lettre, je pique le bébé cinq fois. »

> « La ligne du temps, elle est toujours aussi belle. Mais elle dit pas la même chose que l'autre page. »

> « Une préposée, enfin il me sort quelque chose. Mais pas de rougeole ? En CHSLD ? »

> « “Vérifier le carnet”… J'ai coché qu'elle en avait pas ! »

> « Le texte du PIQ s'ouvre ici, pas sur Internet. Là, je suis contente. »

> « La première page du PDF, je la mettrais au dossier telle quelle. Les cinq autres, non. »

> « Sur mon téléphone, le bouton PDF reste en bas. Ça, c'est pratique. »

> « Il m'a demandé si je voulais quitter la page. Une chance, j'allais tout perdre. »

---

## 7. Ce qui rassure, ce qui effraie

| Rassurant | Effrayant |
|---|---|
| Un écran d'accueil d'une seule question, en 3 étapes numérotées | Le VPH proposé à une femme enceinte |
| « 30 ans ou 30 mois ? Choisissez l'unité » | Le champ des semaines qui « mange » un chiffre et reporte le dcaT après l'accouchement |
| « Non à tout » qui garde les « Oui » | Des questions qui bougent sous la souris |
| « Déjà reçu » avec le nombre de doses et la date | 33 questions, dont des mots inconnus (éculizumab, GCSH, LCR) |
| « Anonyme : rien n'est conservé ni transmis » | « à vérifier » sur presque tout, et « règle non validée » dans le PDF |
| Confirmation avant de quitter la page (F5) | HB et Hib en double pour un bébé |
| Texte du PIQ ouvert **dans** l'outil, avec « Retour » qui garde le profil | « Vérifier le carnet » alors qu'il n'y en a pas |
| La frise du calendrier et la page 1 du PDF | « Masquer les règles non validées » (Francine craint de tout perdre) |

---

## 8. Ce qui s'est amélioré (par rapport au rapport 04)

- **Le « mode d'essai » a disparu** : les questions utiles (trimestre, 32-36 semaines, saison du VRS, mère AgHBs+, exposition au sang) sont posées à tout le monde. Recommandation n° 3 du rapport 04 appliquée.
- **Les doses reçues se saisissent** (« Déjà reçu » : nombre, date, « Série complète »), et le plan se recalcule : Zona-SU « Dose 2 dès aujourd'hui » et « intervalle dépassé ». Recommandation n° 2 appliquée.
- **La case « Pas de carnet ni de preuve de vaccination »** et l'interrupteur « Historique vaccinal inconnu » existent, avec un lien vers le texte du PIQ **dans l'outil**.
- **Plus de « 0 produit »** : 5 produits pour la préposée, et 4 « à faire » pour la femme enceinte (grippe et COVID-19 enfin présents). Recommandation n° 1 appliquée en partie.
- **L'unité d'âge est demandée** au lieu de « ans » par défaut. Recommandation n° 8 appliquée.
- **« Travaille en santé ou en CHSLD — soins, clinique, préposé »** se distingue de « Réside en CHSLD ou en RPA ». Recommandation n° 10 appliquée.
- **« Ajouter un vaccin au plan »** (marqué « ajouté manuellement » et retirable). Recommandation n° 6 appliquée en partie.
- **Le PDF a une vraie page 1** : tableau Vaccin / Pourquoi / Doses / Prochaine dose / Statut, plus des notes et une signature.
- **Ac-VRS** est proposé au bébé de 2 mois en saison (n'est plus « âge dépassé » dans le plan).
- **Plus de bandeaux d'avertissement en tête** : un seul encart discret, « Plan indicatif… à vérifier ». Sur iPhone, les résultats sont visibles dès le 2e écran et le bouton PDF reste collé en bas.
- **Confirmation « quitter la page »** quand un profil est en cours.
- **Visuel** : plus beau, plus aéré, plus calme ; pastilles de code G / R / A lisibles ; vocabulaire « Visite 1 aujourd'hui / Visite 2 à partir du… » très parlant pour une infirmière.

---

## 9. Limites du test

- C'est un test simulé par un agent qui joue la persona, pas une séance avec une vraie infirmière. Les temps sont des estimations.
- Le PDF a été produit avec le rendu « impression » du navigateur (la boîte d'impression n'est pas visible sans affichage), en vérifiant que le bouton appelle bien l'impression (`captures/v5/test-apres/t1-document.pdf`, `t5-document.pdf`).
- Le bogue du champ des semaines a été reproduit avec une frappe à 150 ms et à 300 ms par caractère, et au toucher sur le profil iPhone. Il faut le confirmer sur un vrai Safari iOS.
- Les remarques cliniques (VPH en grossesse, HB/Hib en double, RRO et varicelle pour une travailleuse de la santé sans preuve, intervalles HB, codes de l'HB et du VRS, tabac et Pneu-C) sont à confirmer par la révision clinique (voir `decisions-cliniques-en-attente.md`).
