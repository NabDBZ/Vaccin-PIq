# Décisions cliniques en attente — corrections de l’audit 03

Date : 8 décembre 2026. Édition : `2026-12-07` (corpus du 7 décembre 2026).
Origine : corrections apportées à la suite de `docs/audit/03-information.md`.

Ce document liste les choix **provisoires** faits dans le code ou dans `regles/` pour corriger l’audit, quand la correction demandait un jugement clinique. Règle suivie : ne rien inventer et retenir le comportement le plus prudent. Une donnée qui manque donne « à préciser » plutôt qu’« applicable ». Une contre-indication écrite dans la fiche écarte le produit au lieu de le présenter.

Tous les éléments ci-dessous sont des **règles candidates**. Leur état de validation est `candidate`, rédigées le 2026-12-08. Une personne responsable doit les réviser avant de les marquer `validee`. Pour chaque point, le document donne le passage du PIQ, le choix provisoire, les fichiers touchés et la question à trancher.

---

## 1. ECP-4 — « Tumeur solide maligne » et immunodépression

**Passage du PIQ.** Tableau « Vaccination à considérer selon les conditions médicales », ligne « Conditions amenant une immunodépression » (Autres vaccins recommandés, mise à jour du 24 septembre 2026, <https://msss.gouv.qc.ca/professionnels/vaccination/piq-calendriers-de-vaccination/autres-vaccins-recommandes/#vaccins-selon-les-conditions-medicales>) :

> Conditions amenant une immunodépression :
> Trouble hématologique malin (leucémie, lymphome ou tout autre néoplasme de la moelle osseuse ou du système lymphatique)
> **Certaines** tumeurs solides malignes (cancers non hématologiques)
> Chimiothérapie, radiothérapie ou traitement immunodépresseur
> […]

**Choix provisoire.**
- Le concept `tumeur_solide` (« Tumeur solide maligne (cancer non hématologique) », synonyme « cancer ») **n’a plus** `immunodepression` pour parent. Déclarer un cancer laisse l’immunodépression **inconnue**, donc « à préciser ».
- Nouveau concept `tumeur_solide_immunodepression`, « Tumeur solide maligne ou son traitement entraînant une immunodépression (« certaines tumeurs solides malignes ») ». Ses parents sont `immunodepression` et `tumeur_solide`. Le champ `demande_si: ["tumeur_solide"]` fait poser sa question à la place de la question générale sur l’immunodépression :
  > La tumeur solide maligne ou son traitement entraîne-t-il une immunodépression? Le PIQ range « certaines tumeurs solides malignes (cancers non hématologiques) » parmi les conditions amenant une immunodépression (voir Vaccinologie pratique › Immunodépression).
- Sans le mode d’essai, la ligne « Conditions amenant une immunodépression » ressort aussi « à préciser » quand un cancer est déclaré : Zona-SU, HB, VPH, Pneu-C, Hib, etc., avec cette question.
- Si la personne répond « Présent », l’immunodépression devient présente et les lignes G (Zona-SU L1, HB L4, VPH L3…) redeviennent applicables. Si elle répond « Absent », l’immunodépression reste inconnue, car une autre cause reste possible.
- Inf injectable L1 et COVID-19 L1 citent le cancer en toutes lettres. Ces règles utilisent `tumeur_solide` directement et ne changent pas.

**Fichiers.** `regles/concepts.json`; `src/moteur/logique.ts` (`demande_si`, `precisionDemandee`); `src/moteur/moteur.ts` (piste « à préciser » de la ligne du tableau).

**À trancher.**
1. Quelles tumeurs solides ou quels traitements rendent la personne immunodéprimée au sens du PIQ (renvoi à Vaccinologie pratique › Immunodépression)?
2. Faut-il un concept distinct pour la chimiothérapie ou la radiothérapie en cours? Le concept `traitement_immunodepresseur` existe déjà, avec `immunodepression` pour parent.
3. Vérifier de la même façon `hemato_malin` (« Trouble hématologique malin »), qui reste rattaché sans réserve à l’immunodépression. Le tableau ne dit pas « certains » pour cette condition.

---

## 2. ECP-1 — Inf intranasal (Flumist) : sigle « Inf », contre-indications et « en bonne santé »

**Passages du PIQ.** Fiche Inf intranasal, mise à jour du 24 septembre 2026 (<https://msss.gouv.qc.ca/professionnels/vaccination/piq-vaccins/inf-intranasal-vaccin-intranasal-contre-l-influenza/>) :

- Indications : « Pour la saison 2026-2027, les vaccins fournis gratuitement sont Fluad, Fluviral et Fluzone (voir le vaccin Inf injectable). Cette année, le Flumist n’est pas disponible pour l’application du programme public de vaccination. »
- L1 (R) : « Vacciner les enfants âgés de 2 à 17 ans présentant des : […] ». L4 (A) : « Vacciner les personnes âgées de 2 à 59 ans en bonne santé qui souhaitent réduire leur risque de contracter la grippe ou de la transmettre. »
- Contre-indications (`#contre-indication`) : « États d’immunodépression (voir Vaccinologie pratique, Contre-indications). Grossesse (voir Vaccinologie pratique, Grossesse). Asthme grave (ex. : sous glucocorticothérapie orale) ou respiration sifflante active (ayant nécessité une intervention médicale au cours des 7 jours précédant la vaccination). »

**Choix provisoire.**
- Le sigle « Inf » des tableaux et du calendrier vise toujours les deux fiches. Inf intranasal reçoit toutefois un **qualificatif propre à la fiche** (`regles/pistes.json`, champ `fiche: "inf-intranasal"`) :
  - lignes du tableau des conditions médicales : âge de 2 à 17 ans (ligne L1) **et** ni immunodépression, ni asthme grave ou respiration sifflante active (nouveau concept `asthme_grave_ci`), ni grossesse;
  - lignes des milieux (CHSLD, RPA) et calendrier « 65 ans » : âge de 2 à 59 ans **et** les mêmes contre-indications.

  Une contre-indication présente ou un âge hors bornes donne un qualificatif non rempli : le produit est écarté. Une contre-indication non renseignée donne « à préciser ». Inf injectable n’a pas ce qualificatif.
- Règles L1 à L4 : les trois contre-indications sont ajoutées comme **exceptions**. Leur libellé commence par « Contre-indication (fiche Inf intranasal, rubrique Contre-indications) ». Une contre-indication non renseignée rend la ligne « à préciser », jamais « applicable ».
- L4 (« en bonne santé ») : exception supplémentaire quand une condition médicale chronique est déclarée. La liste comprend la ligne L1, les 13 conditions du tableau des conditions médicales (immunodépression, implant cochléaire et écoulement de LCR compris), la tumeur solide maligne et le trouble hématologique malin. Une condition présente rend la ligne non applicable. Si rien n’est renseigné, la ligne reste à préciser.
- Le moteur écarte un produit (`exclus`, motif `lignes_non_applicables`) quand **chaque** ligne de sa fiche a une règle exercée et que toutes sont « non applicable ». C’est le cas de Inf intranasal à 65 ans et plus en mode d’essai.

**Fichiers.** `regles/pistes.json`, `regles/indications/inf-intranasal.json`, `regles/concepts.json` (`asthme_grave_ci`), `src/moteur/moteur.ts`.

**À trancher.**
1. Les contre-indications explicites doivent-elles **exclure** la piste, comme le fait le choix actuel, ou seulement être signalées?
2. Comment encoder « en bonne santé » dans L4? La liste retenue (ligne L1, tableau des conditions médicales, cancers) est-elle juste? L’asthme léger (concept `asthme`, sans suivi régulier) n’y figure pas.
3. Faut-il cacher toute la fiche tant que le Flumist n’est pas offert au programme public (saison 2026-2027)? Pour l’instant, la mention figure dans le libellé du qualificatif et dans `non_encode`.

---

## 3. INX-2 — Bornes d’âge des règles Ac-VRS

**Passages du PIQ.** Fiche Ac-VRS, lignes L1 à L4 : « Administrer aux nouveau-nés qui naissent pendant la saison du VRS », « … aux nourrissons âgés de moins de 6 mois au début de la saison du VRS … », « … de 6 ou 7 mois au début de la saison … », « … de moins de 19 mois au début de la saison du VRS … (2 premières saisons) ».

**Choix provisoire.** Chaque règle reçoit la borne de plausibilité « 2 ans révolus au plus », c’est-à-dire moins de 36 mois. La borne est volontairement large : une borne d’âge ne peut que rendre une ligne non applicable, et un enfant de 18 mois au début d’une saison peut avoir 24 ou 25 mois en fin de saison. La convention « nourrissons » de `pistes.json` reste à moins de 2 ans pour les qualificatifs des tableaux.

**Fichier.** `regles/indications/ac-vrs.json`.

**À trancher.** La borne définitive, ligne par ligne. Par exemple, faut-il une borne plus courte pour « nouveau-nés » (L1)?

---

## 4. INX-3 — RPA et VRS : « certaines personnes âgées de 75 ans et plus »

**Passage du PIQ.** Tableau des milieux, ligne « Résidents des RPA ou vivant dans d’autres milieux collectifs comportant une proportion élevée de personnes aînées et vulnérables » : « VRS (certaines personnes âgées de 75 ans et plus) ». Fiche VRS, L1 (G) : « Résidents des RPA des catégories 3 et 4 âgés de 75 ans et plus ». L2 (G, programme pilote fédéral temporaire) : « Résidents âgés de 75 ans et plus des RPA des catégories 1 et 2 ».

**Choix provisoire.** Le qualificatif vaut : âge de 75 ans et plus **et** (RPA de catégorie 3 ou 4 **ou** (RPA de catégorie 1 ou 2 **et** programme pilote en vigueur)). Le concept `rpa_criteres_vrs` n’est plus utilisé par le qualificatif. On le garde dans le vocabulaire.

**Fichier.** `regles/pistes.json`.

**À trancher.** Confirmer que « certaines personnes âgées de 75 ans et plus » correspond exactement à VRS L1 et L2.

---

## 5. INX-5 — Fenêtres du calendrier : Rota et Ac-VRS « en saison »

**Passages du PIQ.** Fiche Rota, L1 (G) : « Vacciner les nourrissons âgés de 2 à 7 mois. » Calendrier régulier, repère « Naissance » : « Ac-VRS* (en saison) ».

**Choix provisoire.**
- Le qualificatif de Rota aux repères « 2 mois » et « 4 mois » est « moins de 8 mois ». Il reprend L1, soit 2 à 7 mois révolus. À 9 mois, Rota est écarté au lieu de rester « À consulter ». La règle « ne pas commencer après 20 semaines » (document `02`, cas 4) reste dans la règle Rota L1.
- Le qualificatif de Ac-VRS au repère « Naissance » est le concept `naissance_pendant_saison_vrs`. S’il n’est pas renseigné, le produit est « à préciser » avec la question sur la saison. S’il est absent, la piste du calendrier n’est pas remplie. Les lignes L2 à L4 restent exercées en mode d’essai.

**Fichier.** `regles/pistes.json`. Les qualificatifs peuvent maintenant viser une ligne du calendrier.

**À trancher.** Les fenêtres définitives, dont la borne exacte de Rota (série complétée avant 8 mois) et le traitement d’un nouveau-né né hors saison avant le début de la saison.

---

## 6. INX-6 — Détenus des établissements correctionnels fédéraux (HB L4, HA L4)

**Passage du PIQ.** Fiche HA, L4 (G), et fiche HB, L4 (G), même formulation : « Détenus des établissements correctionnels. Le vaccin est gratuit dans le cas des établissements correctionnels de compétence provinciale. » Le tableau des milieux ne cite que les « Détenus des établissements correctionnels provinciaux ».

**Choix provisoire.**
- Nouveau concept `detenu_federal`, « Détenu d’un établissement correctionnel fédéral ». La ligne du tableau reste rattachée à `detenu_provincial`.
- HB L4 et HA L4 ont une branche supplémentaire : `detenu_federal` **et** `detenu_federal_ligne_confirmee`. Ce nouveau concept porte une question explicite : la ligne vise tous les détenus, mais la gratuité est précisée pour le provincial. Pour un détenu fédéral, la ligne est donc **« à préciser »**. Elle n’est plus « non applicable » d’office et pas encore « applicable » avec le code G.

**Fichiers.** `regles/concepts.json`, `regles/indications/hb.json`, `regles/indications/ha.json`.

**À trancher.** La portée du code G de ces lignes pour les détenus fédéraux. Si la ligne s’applique sans réserve, remplacer la branche par `detenu_federal` seul et préciser la gratuité dans `non_encode`.

---

## 7. INX-8 — Travailleurs de la santé et HB (R)

**Passage du PIQ.** Fiche HB, L5 (R) : « Personnes qui courent un risque professionnel d’être exposées au sang et aux produits sanguins ou qui risquent de subir des piqûres ou des coupures accidentelles, notamment certains travailleurs de la santé […] ».

**Choix provisoire.** Nouveau concept `travailleur_sante_risque_sang`. Ses parents sont `travail_risque_sang` et `travailleur_sante`, et son champ `demande_si` vaut `travailleur_sante`. Quand « travailleur de la santé » est déclaré, HB L5 pose la question de l’exposition au sang, reliée au profil. HB passe des « autres indications possibles » à « à préciser ». Il ne devient jamais applicable sans réponse.

**Fichier.** `regles/concepts.json`.

**À trancher.** La liste des produits à relier au statut de travailleur de la santé (renvoi à « Immunisation des travailleurs de la santé »). Elle comprend par exemple la note du CIQ de Var L2, **non traitée** ici.

---

## 8. INX-9 — Antécédent d’IIM et Men-C-ACWY L1 et L2 (calendrier régulier)

**Passage du PIQ.** Fiche Men-C-ACWY, Indications (mise à jour du 24 septembre 2026) : « Une personne qui a eu une infection invasive à méningocoque n’a pas à être vaccinée, sauf si elle présente l’une des conditions médicales la mettant à risque accru d’infection invasive à méningocoque. » L1 : « Vacciner les enfants âgés de 1 à 9 ans (dose prévue à l’âge de 18 mois). » L2 : « Vacciner les jeunes âgés de 10 à 17 ans (dose prévue en 3e secondaire). »

**Choix provisoire : statu quo prudent.** L’exception reste encodée sur L1 et L2. Sans réponse sur l’antécédent d’IIM, ces lignes restent « à préciser », avec la question « La personne a-t-elle déjà eu une infection invasive à méningocoque? ». Une réponse « Absent » les rend applicables. Rien n’a été retiré : le retrait ferait passer ces lignes à « applicable » sans décision clinique.

**Fichier.** `regles/indications/men-c-acwy.json`, inchangé. Un test fige ce comportement (`tests/audit-03.test.ts`, INX-9).

**À trancher.** L’exception s’applique-t-elle aux lignes de la vaccination de routine (L1, L2)? Si non, la retirer de L1 et L2 ou la transformer en mise en garde (`non_encode`). Les produits passeraient alors à « Indication correspondant aux critères » à 18 mois et en 3e secondaire.

---

## 9. INX-7 — Réponses contradictoires

**Constat.** « Immunodépression : absent » et « Infection par le VIH : présent » donnaient VPH L3 applicable par la branche VIH. Les fiches qui reposent sur l’immunodépression étaient, elles, « non applicable ».

**Choix provisoire (sans enjeu de contenu, consigné par prudence).** Un concept général déclaré absent alors qu’un concept plus précis est déclaré présent forme une contradiction. Les deux concepts sont alors résolus « inconnu » et les lignes concernées passent « à préciser ». La question posée demande de corriger l’une des deux réponses. Le moteur expose la liste (`ResultatConsultation.contradictions`), et la synthèse texte l’affiche en tête.

---

## 10. Points de l’audit non tranchés dans le code (validation requise)

| Constat | Passage ou objet | Comportement actuel |
|---|---|---|
| IMP-3 | Repère « Femme enceinte : dcaT » affiché « Selon la situation » à tout âge | Inchangé : aucune borne d’âge plausible n’a été inventée. |
| IMP-4 | Lignes « élève en 4e année du primaire » et « 3e secondaire » sans plausibilité d’âge | Inchangé : restent « à préciser ». |
| IMP-10 | « 4e année du primaire » encodée de 8 à 10 ans | Inchangé : libellé « à confirmer ». |
| IMP-11 | Convention du 29 février (anniversaire au 28 février) | Inchangé : `src/moteur/age.ts` est hors du périmètre de ces corrections. |

---

## 11. Schémas de doses et plan vaccinal (PLAN-v5, agent A) — points non tranchés

Ces points concernent l’extraction (`scripts/extraire-schemas.ts`, `public/donnees/2026-12-07/schemas.json`), les transcriptions manuelles (`regles/schemas/*.json`) et le plan (`src/moteur/plan.ts`). Chaque choix ci-dessous est **provisoire** et reste à valider. Le plan ne dit jamais qu’une dose est « due » : il indique seulement « à partir du … » et cite le PIQ.

| # | Point | Comportement provisoire | À trancher |
|---|---|---|---|
| S1 | Dates calculées à partir d’un 29 février ou d’une fin de mois (ex. 31 janvier + 1 mois) | Unités civiles. Un jour qui n’existe pas devient le dernier jour du mois (29 févr. + 1 an → 28 févr.). Cohérent avec `age.ts` (IMP-11). | Faut-il arrondir vers le jour suivant (1er mars) pour ne jamais raccourcir un intervalle minimal? |
| S2 | Conversion en jours (champ `jours`) | 1 semaine = 7 j, 1 mois = 30 j, 1 an = 365 j. Ce champ sert aux comparaisons ; les dates sont calculées en unités civiles. | Valider la convention de 30 jours (le PIQ parle parfois de « 4 semaines » et d’« 1 mois » pour des intervalles voisins). |
| S3 | Colonne « Âge à la 1re dose » des tableaux | Évaluée à l’âge actuel de la personne. | Quand la série a commencé plus tôt, faut-il utiliser l’âge à la 1re dose, ce qui demanderait la date de cette dose? |
| S4 | Âge ponctuel dans un tableau (« 1 an » RRO-Var, « 50 ans » dT, « 2 mois ») | Lu comme un âge **minimal**, avec une confiance « moyenne » (réserve). | Faut-il borner l’âge supérieur (rattrapage) ou ne retenir la ligne qu’à cet âge? |
| S5 | Note « administration annuelle » du tableau Inf | Rappel récurrent annuel appliqué à toutes les lignes du tableau. Le schéma n’est jamais « reçu complet » d’office. | Valider l’application de cette note à toutes les tranches d’âge. |
| S6 | dcaT « à chaque grossesse » | Rappel récurrent. Les doses reçues lors d’une grossesse antérieure n’éteignent pas l’indication (une remarque est ajoutée). | Valider ; préciser si une dose reçue plus tôt pendant la grossesse en cours doit être saisie autrement. |
| S7 | Fenêtre de grossesse (dcaT 26–32 semaines, VRS) | Date = date de référence + (début de la fenêtre − semaines actuelles). Sans le nombre de semaines, la date reste inconnue. Après la fin de la fenêtre, remarque seulement. | Conduite à tenir hors fenêtre (après 32 semaines) : simple remarque ou statut « à préciser »? |
| S8 | « Intervalle depuis la dernière dose » (COVID-19, dcaT-VPI, pentavalent à 1 an) | La 1re dose du schéma est placée à partir de la dernière dose reçue + cet intervalle. | Le compteur « doses reçues » doit-il porter sur le produit ou sur tout vaccin contenant le même antigène? |
| S9 | Bornes d’âge transcrites à la main | DCaT-HB-VPI-Hib : moins de 4 ans ; Pneu-C : au plus 59 mois (calendrier) ou 11 mois (2, 4, 6 mois à risque). Extraits cités dans `regles/schemas/`. | Valider ces bornes. |
| S10 | Série mixte HAHB puis HB (1 à 19 ans) | Transcription « 1 dose de HAHB ». La suite avec HB n’est pas modélisée entre produits. | Comment présenter une série qui change de produit? |
| S11 | HB, moins de 1 an : « exception » dans les précisions | **Modifié en v5 (agent E, voir E5)** : l’exception devient l’intervalle minimal de la paire visée (8 semaines entre la 2e et la 3e dose), au lieu d’être écartée. | Valider la lecture de l’exception. |
| S12 | Nombre de doses « 0 ou 1 » (certaines lignes Pneu-C) et nombre variable (Men-C-C, Chol-Ecol-O) | Libellé conservé, `doses: null`. Le plan affiche « à vérifier » ou « à préciser » sans calculer de date. | Faut-il un champ structuré pour ces cas? |
| S13 | Contextes non encodés (rage, RRO 1970–1979 ou « nées depuis 1980 », HB « réponse sous-optimale », COVID « n’ayant jamais été vaccinées ») | Gardés en `precision_non_encodee`. Le schéma n’est jamais choisi d’office ; il est seulement proposé comme possibilité « à préciser ». | Faut-il des concepts ou des questions dédiés? |
| S14 | Vaccins combinés (nourrisson : DCaT-HB-VPI-Hib, HB, Hib, VPI…) | **Modifié en v5 (agent E, voir E7)** : HB, Hib et VPI deviennent « inclus dans DCaT-HB-VPI-Hib » quand toutes leurs lignes applicables sont couvertes par le combiné. Les autres combinés (HAHB, RRO-Var, dcaT-VPI) ne sont pas encore traités. | Valider la règle et l’étendre aux autres combinés? |
| S15 | Visites (regroupement par date) | Les visites ne vérifient ni l’intervalle entre vaccins vivants différents, ni la coadministration. Le texte le signale. | Faut-il intégrer ces règles générales du PIQ? |
| S16 | Alternatives proposées | Un schéma « inconnu » plus spécifique, par exemple le schéma de grossesse, peut être cité en remarque à un profil où il est peu plausible (nourrisson, homme de 67 ans), si le sexe ou la grossesse n’est pas renseigné. | Faut-il masquer ces alternatives selon une plausibilité (âge, sexe)? |
| S17 | Date calculée déjà passée (intervalle écoulé) | La date est ramenée à la date de référence (« dès la date de référence »). | Valider. |
| S18 | `regleCandidate` | Vrai si le produit n’a ni piste de tableau du calendrier ni règle validée. Les fenêtres du calendrier en mode essai comptent donc comme candidates. | Valider la définition. |
| S19 | RRO : schémas en confiance « moyenne » seulement | Le contexte (année de naissance) n’est pas encodé, donc aucun schéma RRO n’est choisi d’office chez l’adulte. | Encoder l’année de naissance (1970–1979 / depuis 1980)? |
| S20 | Produits sans schéma (HBIG, Ig, RIG, TcT, TIG, VarIG) | `confiance: 'aucune'`, avec un lien vers la rubrique à consulter. | Transcriptions manuelles souhaitées? (posologie au poids ou algorithme : hors schéma de doses?) |


---

## 12. Corrections du moteur v5 (agent E) — points non tranchés

Ces points concernent `regles/plan.json` (règles du plan, publiées dans `regles.json` sous `plan`), `src/moteur/plan.ts`, `src/moteur/questionnaire.ts`, `src/moteur/synthese.ts` et `src/moteur/recherche.ts`. Chaque comportement cite un passage du PIQ. L’import vérifie chaque extrait mot pour mot. Les choix ci-dessous sont **provisoires**. Quand le texte ne permettait pas de trancher, le comportement le plus prudent a été retenu.

| # | Point | Comportement provisoire | À trancher |
|---|---|---|---|
| E1 | Grossesse : conduite par fiche | **Après la grossesse** (statut `reporte`) pour VPH, RRO, RRO-Var, Var, Inf intranasal, Typh-O, FJ, BCG, Zona-SU et Inf aviaire, selon la rubrique Contre-indications ou Précautions de chaque fiche (extrait cité). **À préciser** pour Chik (Ixchiq seulement), Chol-Ecol-O (Vaxchora seulement) et Variole (« au cas par cas »). Les autres fiches restent inchangées, car le texte ne dit rien. | FJ (« voir Précautions ») et Inf aviaire : faut-il « à préciser » plutôt que « après la grossesse »? Zona-SU : la fiche dit « on attendra après cette situation », ce qui a été lu comme un report. |
| E2 | Questionnaire : questions complémentaires | Au plus 10 questions essentielles au départ. Les détails de traitement (éculizumab, CAR-T, GCSH…), les emplois rares et les précisions de ligne vont dans « Autres situations (facultatif) ». Le résultat les laisse « à préciser ». | Valider la liste `QUESTIONS_COMPLEMENTAIRES` (src/moteur/questionnaire.ts). |
| E3 | Plausibilité selon l’âge | Détention (provinciale ou fédérale) et travail en santé ne sont pas posés avant 12 ans. Antécédents de RRO, de varicelle ou d’hépatite A : complémentaires avant 12 mois. Hib déjà reçu : complémentaire avant 5 ans. | Valider les seuils (aucun texte du PIQ ne les fixe). |
| E4 | Semaines de grossesse au-delà de 36 | `deductionsSemaines` déduit « 13 semaines et plus » à partir de 13 semaines et « 32 à 36 semaines » de 32 à 36 semaines. **Après 36 semaines, rien n’est déduit** pour la période du VRS (vrs~14 : « de 32 à 36 semaines de grossesse »). | Faut-il déduire « absent » après 36 semaines? Conduite pour une grossesse de 37 semaines et plus? |
| E5 | Intervalles HB : 8 et 16 semaines | Le texte importé **ne prévoit pas** de minimum de 8 semaines entre la 2e et la 3e dose chez l’adulte, ni de 16 semaines entre la 1re et la 3e dose. Fiche HB, 20 ans et plus : « Intervalle minimal : 4 semaines ». Tableau « Intervalles minimaux » : « Calendrier à 3 doses chez les personnes ≥ 1 an : 4 semaines ». Les 8 semaines ne s’appliquent qu’à l’enfant de moins de 1 an (exception, voir S11). Le moteur sait désormais gérer un intervalle non consécutif (1re → 3e dose), mais aucune donnée n’en contient. | Confirmer qu’aucune règle 8/16 semaines ne doit s’ajouter chez l’adulte (source hors PIQ?). |
| E6 | Exception plus stricte appliquée au schéma entier | Quand une précision donne un minimum plus strict pour une paire de doses (« pour les doses administrées avant l’âge de 1 an », « exception »), c’est ce minimum qui est retenu, même si la condition d’âge n’est pas remplie. Exemple : `hb/t3/19-ans-et-moins` passe à 8 semaines entre la 2e et la 3e dose. | Faut-il encoder la condition d’âge de l’exception (date plus tardive que nécessaire après 1 an)? |
| E7 | Monovalent « inclus » dans le combiné | HB (lignes L1 et L3), Hib (L1) et VPI (L1) sont « inclus dans DCaT-HB-VPI-Hib » si DCaT-HB-VPI-Hib est relié au profil et que **toutes** leurs lignes applicables sont couvertes. Une indication propre (ex. mère AgHBs positive, HB L7) garde le produit « à faire ». HB L3 (« jeunes âgés de moins de 18 ans ») est compté comme couvert chez le nourrisson, ce qui est une lecture et non une phrase du PIQ. | Valider L3; étendre la règle aux autres combinés? |
| E8 | Repères du calendrier du nourrisson (**remplacé par H1**) | Les doses de routine suivent les âges énumérés dans le schéma (« 2, 4 mois et 1 an ») ou, à défaut, les repères du calendrier régulier (tableaux.json, jusqu’à 18 mois). L’intervalle minimal reste une borne basse. Il ne décide la date qu’en rattrapage, quand le repère est dépassé. | Valider; faut-il afficher une « date recommandée » distincte de la date « à partir du »? |
| E9 | Ac-VRS : calendrier et plan | Le plan avait raison : la fiche Ac-VRS (L1 à L4, jusqu’à 2 ans) prévoit encore le produit après la naissance. Le calendrier passe donc le repère « Naissance » à « Selon la situation » (champ `prolongement`) quand **tous** ses produits restent possibles selon leur fiche. Sinon, le repère reste « âge dépassé » et le champ informe. | Valider l’affichage; les règles Ac-VRS sont toutes candidates. |
| E10 | Statut vaccinal non prouvé : conduites | Rubrique « Personnes qui ne peuvent pas prouver leur statut vaccinal » : moins de 18 ans → amorcer selon le calendrier adapté à l’âge (**non encodé** : renvoi cité); 18 ans et plus, travail en santé → amorcer; 18 ans et plus, antécédents inconnus → amorcer selon le calendrier des adultes. Le cas « antécédents connus » (poursuivre la vaccination) n’est pas encodé : sans conduite applicable (âge inconnu), les produits restent « à vérifier ». | Encoder les calendriers de rattrapage des enfants? Valider qu’« historique inconnu » vaut « antécédents inconnus ». |
| E11 | Calendrier des adultes, RRO selon l’année de naissance | Née depuis 1980 : 2 doses. Née entre 1970 et 1979 : 1 dose, ou 2 pour les travailleurs de la santé et les voyageurs. **Née avant 1970 : « à préciser »**, car le tableau ne prévoit pas de dose contre la rougeole; rubéole : 1 dose. Une naissance à cheval sur deux tranches donne aussi « à préciser ». | Conduite pour les personnes nées avant 1970 (rubéole, femmes en âge de procréer)? |
| E12 | RRO ou RRO-Var, Var | Le calendrier des adultes nomme « RRO ou RRO-Var ». Le plan ajoute RRO et Var séparément, avec une remarque sur le RRO-Var. « Sauf si protégée » : si la question est sans réponse, le produit est ajouté avec une remarque (prudence : la personne ne peut pas prouver son statut). | Faut-il proposer le RRO-Var d’office? Faut-il « à préciser » tant que la protection n’est pas répondue? |
| E13 | Calendrier des adultes : dates | 1re visite à la date de référence, puis la borne basse du moment écrit : dT « 4 semaines à 2 mois après la 1re visite » → + 4 semaines; « 6 à 12 mois après la 2e visite » → + 6 mois. | Valider l’usage des bornes basses. |
| E14 | Code unique par élément | Le code affiché est celui **d’une** ligne applicable (`ligneCode`), jamais un mélange « G/R/A ». Si plusieurs lignes applicables ont des codes différents, on prend G, puis R, puis A (le plus favorable à la personne). Sans ligne applicable (à préciser), il n’y a pas de code. | Valider la priorité G > R > A. |
| E15 | HB à 67 ans avec diabète | **Cause** : la feuille niée « Exclusion non remplie : Poids à la naissance inférieur à 2 000 g » (HB L8, branche fausse) comptait comme critère rempli. HB passait donc pour « relié au profil » alors que le diabète ne figure dans aucune ligne HB (L4 : foie, immunodépression, rein, hémophilie…). **Correction** : une exclusion non remplie ne compte plus comme critère rempli quand la règle ne s’applique pas. HB reste « à préciser », sans code, et ne figure plus parmi les produits principaux. | Aucun : correction technique, à confirmer à la relecture. |
| E16 | Tabagisme | La recherche de conditions répond : « Le tabagisme n’est pas, à lui seul, une indication de vaccination dans le PIQ ». Ce n’est pas une condition cochable. Le PIQ ne mentionne le tabagisme que dans HB (réponse moins satisfaisante au vaccin, hb~18, cité) et dans le TCT. | Valider la formulation. Le test utilisateur proposait une règle Pneu-C : aucun texte importé ne la justifie. |
| E17 | Synonymes ajoutés | « préposée aux bénéficiaires », « préposé aux bénéficiaires » et « PAB » renvoient à « Travailleur de la santé »; « carnet » et « pas de carnet » mènent à l’information « historique inconnu »; « zona » mène à Zona-SU. | Un préposé en CHSLD est-il toujours un « travailleur de la santé » au sens du PIQ? |

## 13. Plan v6 (agent H) — calendrier du nourrisson, motifs, noms courants et noms commerciaux

Ces points concernent `src/moteur/plan.ts`, `regles/plan.json` (`motifs_schemas`, `calendrier_nourrisson`), `regles/noms-courants.json`, `regles/produits-commerciaux.json` et `scripts/importer.ts` (contrôle des extraits). Chaque extrait est vérifié mot pour mot à l’import. Les choix ci-dessous sont **provisoires**.

| # | Point | Comportement provisoire | À trancher |
|---|---|---|---|
| H1 | Doses du nourrisson aux repères du calendrier régulier | **Remplace E8.** Pour un enfant de moins de 2 ans, les doses d’un produit du calendrier suivent **tous** les repères de tableaux.json où il figure (ex. DCaT-HB-VPI-Hib à 2 et 4 mois, puis DCaT-VPI-Hib à 1 an; RRO-Var à 1 an et 18 mois). Dose k = k-ième repère. Le schéma de chaque dose est celui de la fiche dont le vaccin est celui du repère (ex. `pentavalent-1-an`), sinon celui dont la condition d’âge est remplie à la date de la dose. Date : jour du repère, jamais avant la date de référence, l’intervalle minimal du schéma ou l’âge minimal. Un schéma propre à une situation (concept, ex. Nunavik, risque élevé d’IIP) garde la main. | Valider. Le « nombre de doses » du schéma (ex. 2 pour l’hexavalent) n’est plus le total de la série : l’interface doit afficher `dosesRestantes` ou `prochaines` plutôt que `schema.doses` quand `calendrierRegulier` est vrai. |
| H2 | Repères dépassés sans dose déclarée, moins de 1 an | Doses listées depuis la 1re, aux intervalles minimaux puis aux repères : c’est la suite du « Calendrier pour amorcer la vaccination des enfants âgés de 3 mois à moins de 1 an » (1re visite, 4 semaines après, âge de 1 an avec 6 mois depuis la dernière DCaT-HB-VPI-Hib, « Par la suite, poursuivre la vaccination avec le calendrier régulier »). Rota : aucune dose si le schéma n’est plus valide à l’âge de la dose (« doit débuter avant l’âge de 20 semaines »). | Valider; Pneu-C-20 « au moins 2 mois après la dernière dose » est approché par l’intervalle minimal de 8 semaines du schéma. |
| H3 | Repères dépassés sans dose déclarée, 1 an ou plus | **Prudence** : le calendrier des 1 à 3 ans diffère (DCaT-HB-VPI-Hib puis DCaT-VPI, Pneu-C-20 en 2 doses…) et n’est pas encodé. Seules les doses des repères en cours et à venir sont listées (ex. dose 3 de DCaT-VPI-Hib à 1 an), avec la remarque « vérifier le carnet » et le renvoi cité au « Calendrier pour amorcer la vaccination des enfants âgés de 1 à 3 ans ». | Encoder le calendrier des 1 à 3 ans? « Aucune dose déclarée » doit-il valoir « aucune dose reçue »? |
| H4 | Men-C-C | Le calendrier régulier importé ne nomme pas Men-C-C (18 mois : HAHB, RRO-Var, **Men-C-ACWY**). Aucune dose de Men-C-C n’est ajoutée au calendrier du nourrisson. | Confirmer. |
| H5 | dcaT chez l’adulte de 67 ans | **Cause** : la ligne L1 de la fiche « dcaT, dcaT-VPI et dT » (« Vacciner les personnes âgées de 4 ans et plus », G, règle candidate) est applicable; le motif affiché était sa borne d’âge. Le schéma retenu est `dcat-dt/dt-50-ans` : le vaccin proposé est le **dT**, pas le dcaT. **Correction** : motif « Vaccination des adultes : 1 dose additionnelle de dT à l’âge de 50 ans, sauf dose reçue à partir de 40 ans » (calendrier des adultes et fiche, cités), vaccin `dT`, remarque « Aucune dose de rappel n’est nécessaire si une dose a été administrée à partir de l’âge de 40 ans : vérifier le carnet ». Le statut reste « à faire ». | Faut-il « à préciser » tant que la date de la dernière dose n’est pas connue? La fiche permet aussi un dcaT à la place du dT « selon la disponibilité des produits » : seul le dT est proposé. |
| H6 | Motif réduit à une borne d’âge | Une borne d’âge (« Âge : 4 ans ou plus », « … révolus ») n’est plus jamais affichée. À défaut de ligne du calendrier, de tableau, de motif de schéma ou de concept, le motif devient « Selon l’âge (ligne Ln de la fiche) ». Le calendrier des adultes remplace ce renvoi pour l’amorce (statut non prouvé). | Valider le libellé; rédiger d’autres motifs de schéma (`motifs_schemas`) au besoin. |
| H7 | Noms en langage courant | Table `regles/noms-courants.json` : titre de la fiche sans sigles ni « vaccin contre », simplifié; « Grippe » cite « … contre la grippe … » (le titre dit « influenza »). Par vaccin : dcaT « Coqueluche, diphtérie, tétanos », dcaT-VPI « … poliomyélite », dT « Diphtérie, tétanos » (la fiche : « la composante coqueluche est non requise »), DCaT-HB-VPI-Hib avec « hépatite B », DCaT-VPI-Hib sans. « Hæmophilus influenzæ de type b » est gardé tel quel (aucun nom courant dans le texte). | Relecture clinique des 40 noms. |
| H8 | Noms commerciaux : source | Nom tiré de la phrase « … sont distribués au Canada : … » (ou « disponible au Québec ») de la rubrique Composition de chaque fiche. Le vaccin visé (dcaT, dT, Pneu-C-20…) cite le tableau « Noms commerciaux des vaccins disponibles au Québec ». **Écarts entre les deux pages** : la page des noms commerciaux (mise à jour du 26 novembre 2026) nomme encore des vaccins quadrivalents contre la grippe (Afluria Tetra, Fluzone Quadrivalent, Flulaval Tetra, Supemtek…), Prevnar 13 et Synflorix, alors que les fiches (saison 2026-2027) nomment des trivalents et disent Prevnar 13 et Synflorix « ne sont plus distribués » : la fiche est retenue. Varivax (fiche) / Varivax III (page), Priorix-Tetra / Priorix Tetra : nom de la fiche. | Quelle page fait foi? |
| H9 | Noms commerciaux : filtres | Selon le vaccin proposé, la légende du tableau du schéma (« Calendrier de … »), et les phrases citées : grossesse → Abrysvo seulement (« Utiliser le vaccin Abrysvo »); Fluad Pédiatrique 6 à 23 mois; Fluad et Fluzone Haute dose 65 ans et plus (« homologués » — la gratuité de ces deux produits est réservée à des groupes prioritaires, non filtrée); Arexvy 50 ans et plus ou GCSH, CAR-T, greffe pulmonaire (le délai « dans les 2 années précédentes » n’est pas encodé); mRESVIA 75 ans et plus (programme pilote fédéral). Pneu-C à 65 ans : Capvaxive, d’après le repère « Pneu-C-21 » du calendrier. Exclus : DCaT-VPI (Quadracel, Infanrix-IPV : « le vaccin DCaT-VPI n’est pas disponible au Québec »), HA-Typh-I, Pneu-P, Inf aviaire (plus disponibles). VPH : Cervarix et Gardasil 9 restent listés (le texte ne permet pas de filtrer selon le profil). | Valider chaque filtre; faut-il filtrer la grippe à haute dose selon les groupes prioritaires du programme gratuit? |

## 14. Plan v7 (agent J) — produit commercial choisi, vaccins déjà reçus, catégories G / R / A

Ces points concernent `src/moteur/plan.ts` (`optionsProduits`, `produitsChoisis`, `vaccinsHistoriquePourProfil`, `categorie`, `LIBELLES_CATEGORIE`, `libelleCategorie`), `regles/plan.json` (`historique_adultes`), `regles/produits-commerciaux.json` (champ `calendrier`) et `scripts/importer.ts` (contrôle des extraits). Chaque extrait est vérifié mot pour mot à l’import ou par les tests (`tests/plan-v7.test.ts`). Les choix ci-dessous sont **provisoires**.

| # | Point | Comportement provisoire | À trancher |
|---|---|---|---|
| J1 | Posologie propre à un produit | Dans l’édition importée, la plupart des produits d’une même fiche partagent **un seul tableau** : « Calendrier régulier d’Engerix-B et Recombivax HB (10 µg/ml) », « Calendrier de Twinrix », « Calendrier d'Avaxim, Havrix et Vaqta », « Calendrier de Rotarix et RotaTeq », « Calendrier de Cervarix et Gardasil 9 », « Calendrier d’Abrysvo, Arexvy et mRESVIA », « Calendrier de Fluad, Fluad Pédiatrique, Flucelvax, Fluviral, Fluzone, Fluzone Haute dose et Influvac ». Pour eux, `schemaId` vaut null et le plan ne change pas. Un schéma est propre au produit quand le tableau ne nomme qu’une partie des produits de la fiche (Men-B : « Calendrier de Bexsero » / « Calendrier de Trumenba »; Pneu-C : tableaux « Capvaxive et Prevnar 20 », « Prevnar 20 »; COVID-19 : « Calendrier recommandé de Spikevax pour les enfants âgés de 6 mois à 4 ans »), quand le vaccin du produit a son schéma (DCaT-VPI-Hib : Pentacel, Infanrix-IPV/Hib) ou quand le choix du produit lève une ambiguïté. | Valider la règle. Les différences de **posologie** (ml, µg) ne changent pas le nombre de doses : elles sont seulement reprises dans le résumé de l’option quand le tableau nomme le produit (HA, HB 40 µg/ml). |
| J2 | Rotarix / RotaTeq | **2 doses pour les deux** : « Calendrier de Rotarix et RotaTeq Le calendrier régulier inclut l’administration de 2 doses à 2 et 4 mois. » et « le CIQ considère acceptable d’utiliser un calendrier à 2 doses de vaccin RotaTeq … » (rota~14, repris en remarque quand RotaTeq est choisi). Le calendrier à 3 doses de RotaTeq n’apparaît que dans les données d’immunogénicité (rota~13) : **non retenu**. | Confirmer. |
| J3 | Twinrix Junior | Absent de la fiche HAHB importée (seule mention : bibliographie). Twinrix : 1 dose de 1 à 19 ans (« 1 vaccin HAHB + 1 vaccin HB »), 3 doses à 20 ans et plus, selon l’âge. Les calendriers « antérieurs » de la page « Liste des calendriers des vaccins contre les hépatites » (« ne sont plus en vigueur ni recommandés ») ne servent pas au plan. | Aucun, sauf si une autre source fait foi. |
| J4 | Cervarix (VPH-2) | Même calendrier que Gardasil 9 (« Une personne peut tout de même recevoir le VPH-2 selon le même calendrier que le VPH-9, sans gratuité … Toutefois, l’administration d’une dose de VPH-4 ou de VPH-9 sera aussi nécessaire … ») : phrase reprise en remarque quand Cervarix est choisi. Chez la personne immunodéprimée ou infectée par le VIH, seul Gardasil 9 est proposé (« Administrer 3 doses de VPH-9 »). | Faut-il ne pas proposer Cervarix du tout (le PQI ne le prévoit pas)? |
| J5 | Trumenba et personnes à risque accru | Le tableau de Trumenba prévoit un sous-calendrier de 3 doses « pour les personnes à risque accru d’infection invasive à méningocoque en raison d’une condition médicale », non encodé. Quand Trumenba est choisi, la réserve est citée et un élément « à faire » passe **« à préciser »** (prudence), hors des visites. Même règle pour tout schéma imposé par un produit choisi dont la lecture signale un « sous-calendrier pour un autre groupe ». | Encoder les conditions du sous-calendrier (asplénie, déficience en complément…)? |
| J6 | Produit choisi sans tableau univoque | Si le schéma retenu sans choix ne nomme pas le produit choisi et qu’aucun tableau qui le nomme ne correspond de façon univoque au profil, l’élément passe au choix ambigu (« voir la posologie PIQ ») plutôt que d’emprunter le calendrier d’un autre produit. Un nom absent des options (ex. Twinrix pour l’élément HB) n’est pas appliqué (remarque). Le calendrier régulier du nourrisson et l’amorce du statut non prouvé ne sont jamais modifiés par un choix. | Valider. |
| J7 | Chol-Ecol-O (Dukoral / Vaxchora) | Le tableau donne des doses propres au produit dans la même cellule (« 3 doses de Dukoral OU 1 dose de Vaxchora »), selon l’infection prévenue (choléra ou ECET-TL), non encodée. Aucun schéma propre n’a été transcrit : le plan reste « voir la posologie PIQ ». | Transcrire un schéma par produit et encoder l’infection prévenue (L1 choléra, L2 ECET)? |
| J8 | Men-B chez l’adulte et l’adolescent sans indication encodée | Sans choix, Bexsero (≥ 1 an, calendrier régulier) et Trumenba (≥ 10 ans) sont deux schémas aussi précis : le plan reste ambigu. Le choix du produit tranche. | Valider. |
| J9 | Vaccins déjà reçus, moins de 18 ans | Repère atteint selon la borne basse de la fenêtre d’âge de la ligne du calendrier (regles/pistes.json : « 4 à 6 ans » dès 4 ans, « 4e année du primaire » dès 8 ans, règles candidates). Doses attendues = nombre de repères atteints où figure le produit; **null** quand un repère atteint ne vise qu’une partie des enfants : « Ac-VRS* (en saison) », « HA pour les enfants nés avant le 1er juin 2019 », « Vaccin HB pour les enfants ayant fait leur 4e année du primaire depuis 2019-2020 ». Les doses additionnelles à 6 mois (« à risque accru ») ne sont pas comptées. | Valider; faut-il compter la dose d’un repère en cours (ex. dcaT-VPI à 5 ans)? |
| J10 | Vaccins déjà reçus, 18 ans et plus | Tableau « Critères pour considérer comme adéquatement vaccinés les adultes âgés de 18 ans et plus » (cité ligne par ligne). dT 3 doses (coqueluche : 1 dose, même fiche); polio : null (« 0 à 3 doses »); RRO : 2 doses si née depuis 1980, 1 dose de 1970 à 1979 (2 pour les travailleurs de la santé et les voyageurs; null si la question est sans réponse), **1 dose avant 1970 (rubéole)**; varicelle : 2 doses si née depuis le 1er avril 2009, sinon null (« 1 dose … si la dose est donnée avant l'âge de 13 ans … OU 2 doses »); VPH : null de 18 à 20 ans, **non proposé à 21 ans et plus** (« 0 dose »); Pneu-C 1 dose et grippe 1 dose à 65 ans; zona 2 doses à 71 ans. **HB n’est pas proposé à l’adulte** : il ne figure pas dans ce tableau. Pneu-P-23 (« OU 1 dose de vaccin Pneu-P-23 ») est compté sous Pneu-C. | Ajouter HB (14 à 16 ans) et Pneu-P à la liste de l’adulte? Une naissance à cheval sur deux tranches donne null. |
| J11 | Catégories G / R / A | Libellés courts tirés de la légende officielle (« Signification des lettres correspondant aux différentes indications de vaccination ») : G « Gratuit », R « Recommandé, non gratuit », A « Autorisé, non gratuit » (« non soutenue financièrement par le MSSS »; l’indication « peut être financée par d’autres instances »). « À administrer — gratuit » (décision du client du 10 décembre 2026) n’est donné que pour un élément « à faire » de lettre G (`libelleCategorie`), conformément à « Le professionnel habilité doit recommander le vaccin selon cette indication ». La lettre reste celle d’**une** ligne applicable (E14). | Valider le libellé « À administrer » pour G; faut-il un libellé d’action pour R (« doit informer ») et A (« peut informer »)? |

## Décisions prises par le client (10 décembre 2026)

- **Affichage par défaut** : les vaccins issus de règles en cours de validation sont affichés par défaut (marque ◦), tant qu'ils ne sont pas cochés « Déjà reçu ». Le réglage « Options » permet de les masquer.
- **Préposés aux bénéficiaires** : les préposés ne sont pas des utilisateurs de l'outil. Comme patients, ils restent traités comme travailleurs de la santé exposés aux patients ; le synonyme « préposée → Travailleur de la santé » est conservé.
- **« Dû » et « à administrer » (10 décembre 2026)** : ces termes sont désormais permis, car l’outil s’adresse à des professionnels. Verbatim : « oui mais c'est des professionnels qui vont utiliser la plateforme, ils pourront utiliser ça pour dire ce qui est dû ou pas ». Limites retenues : jamais « aucun vaccin recommandé »; « à administrer » ne s’applique jamais à un élément « à préciser », « à vérifier » ou « après la grossesse » (ni inclus ou déjà reçu). Dans le moteur, seul `libelleCategorie` produit « À administrer — gratuit », pour un élément « à faire » de lettre G; les tests (`lignesTermesInterdits`, tests/aide.ts) vérifient cette règle.
