# Audit 03 — Exactitude de l’information

Date de l’audit : 8 décembre 2026. Édition auditée : `2026-12-07` (corpus du 7 décembre 2026, copie officielle hors ligne du 26 novembre 2026).
Mode : rapport seulement. Aucun fichier du projet n’a été modifié. Les scripts de contrôle sont dans `/tmp/claude-0/s/793654026499/scratchpad/audit-info/` (`imp2.py`, `miroir3.py`, `dump.py`, `bornes.py`, `age.ts`, `profils.ts`).

Échelle de gravité :

- **Erreur clinique potentielle (ECP)** : l’information affichée ou exportée peut orienter vers un produit contre-indiqué ou non indiqué, ou masquer une indication gratuite.
- **Inexactitude (INX)** : l’information diffère de la source, sans conséquence clinique directe probable.
- **Imprécision (IMP)** : l’information est incomplète, ambiguë ou mal formulée.
- **Suggestion (SUG)** : amélioration de robustesse ou de lisibilité.

Pour chaque constat, la correction est séparée en **Code** (correctif technique) et **Validation clinique** (décision à faire prendre par un réviseur; l’audit ne la tranche pas).

---

## 1. Résumé

| Gravité | Nombre |
|---|---:|
| Erreur clinique potentielle | 5 |
| Inexactitude | 9 |
| Imprécision | 11 |
| Suggestion | 6 |
| **Total** | **31** |

**Les 5 constats prioritaires**

1. **ECP-1** : le sigle « Inf » des tableaux est relié aussi à **Inf intranasal**. Ce vaccin vivant est donc présenté « À consulter pour ce profil » chez des personnes immunodéprimées (contre-indication), chez les 65 ans et plus (indication limitée à 2–59 ans) et pour l’asthme grave. Le Flumist n’est en outre pas offert au programme public en 2026-2027.
2. **ECP-2** : la **synthèse** (copie, PDF) ne reprend aucun qualificatif entre parenthèses. Un produit dont le qualificatif est **faux** reste listé « À consulter pour ce profil ». Exemples : HB pour un porteur de l’hépatite B, Ac-VRS (nourrissons) pour un adulte, VPH (21 à 45 ans) à 46 ans.
3. **ECP-3** : au niveau « Indication correspondant aux critères », la synthèse ne garde que les lignes applicables. Les autres sont annoncées comme « sans lien avec le profil déclaré », alors que certaines y sont liées. Exemple : à 76 ans en RPA, seule la ligne VRS **A** (60 ans et plus) est reprise. Les lignes **G** RPA catégories 3–4 et programme pilote disparaissent, ainsi que leurs questions.
4. **ECP-4** : le concept « Tumeur solide maligne » (synonyme « cancer ») a pour parent « immunodépression ». Le tableau du PIQ dit pourtant « **Certaines** tumeurs solides malignes ». Résultat : tout cancer déclaré rend applicables les lignes G Zona-SU L1, HB L4 et VPH L3 des personnes immunodéprimées.
5. **ECP-5** : la version courte de la synthèse tronque des phrases et en change le sens. Pour une femme enceinte, Inf L1 est résumée par « …le vaccin peut être administré, quel que soit le stade de la grossesse. ». La condition « présentant l’une des conditions susmentionnées » disparaît, alors que la branche des femmes enceintes en bonne santé exige 13 semaines et plus.

**Ce qui est conforme.** L’import est fidèle aux sources sur tous les champs vérifiés de façon exhaustive : 132 lignes sur 132, codes, textes, dates, tableaux transversaux, calendrier, ancres et légende (section 2). Le calcul de l’âge civil est exact : contrôle exhaustif par force brute sans écart (section 4.1). La majorité des 77 règles reprend fidèlement les bornes et les branches de la ligne citée (section 3). Les problèmes se concentrent dans la **présentation** des résultats (pistes et synthèse) et dans quelques **concepts**.

---

## 2. Import — vérifications conformes

| Contrôle | Méthode | Résultat |
|---|---|---|
| Totaux | `edition.json` comparé aux documents `00` et `02` | 132 lignes sur 40 fiches (33 vaccins, 5 immunoglobulines, 1 anticorps monoclonal, 1 test cutané); 82 G, 28 R, 20 A, 2 « À clarifier ». 12 entrées du calendrier, y compris la grossesse et les programmes scolaires. 13 conditions et 17 milieux, tirés des deux tableaux de « Autres vaccins recommandés » du 24 septembre 2026. 359 adresses, dont 24 alias. **Conforme** au sens des documents : une ligne n’est ni une règle ni un vaccin. |
| Lignes : CSV → `fiches.json` | `imp2.py`, exhaustif (analyseur CSV Python indépendant) | 132/132 identiques : texte, `code_piq`, pictogramme, libellé accessible, URL, date, sous-section. |
| Lignes : HTML en contexte (`indications-contexte.json`) → CSV | `imp2.py`, exhaustif, lettre du fichier `indication-X.svg`, `alt` et texte de cellule normalisé | 132/132 concordants. |
| Lignes : **miroir officiel du 26 novembre** (`PIQ-26novembre2026.zip`) → CSV | `miroir3.py`, exhaustif | 132/132 concordants (lettre, `alt`, texte). Dates « Dernière mise à jour » du miroir identiques à celles des fiches. |
| Lignes EJ L2 et L3 | `fiches.json` | `code_piq` « À clarifier », pictogramme R, libellé « Autorisée », `discordance: true`. Aucune règle ne les vise (refus à l’import, `src/moteur/validation.ts:68`). Le badge « Code à clarifier » s’affiche sur les cartes (`src/composants/communs.tsx:31`). Voir toutefois INX-1. |
| Dates des fiches | Date de la fiche comparée à la page du corpus | 40/40 concordantes. Trois pages portent en plus l’heure (voir IMP-9). |
| Tableaux transversaux | `profils.csv` → `tableaux.json` | 30/30 textes identiques. Produits découpés sans perte, y compris « Men-B et Men-C-ACWY (si …) » séparé en deux produits avec le même qualificatif. Les 16 qualificatifs entre parenthèses sont tous repris dans `regles/pistes.json`. |
| Calendrier | `calendrier-regulier.csv` → `tableaux.json` | 12/12 âges, produits et précisions identiques. « Ac-VRS* (en saison) » est conservé avec sa précision. Date : 30 juin 2026, identique au document `05` et au miroir. |
| Liens et ancres | Recherche des `id` dans le HTML collecté | `#vaccins-selon-les-conditions-medicales` et `#vaccins-milieux-les-habitudes-de-vie` existent. `#indications` existe dans les 40 fiches. Les 1 368 passages hors feuillets pointent vers `https://msss.gouv.qc.ca/professionnels/vaccination/…`. |
| Légende G/R/A | `edition.json` comparé à la page « Responsabilités du vaccinateur… » (21 décembre 2022) | Libellés, significations, actions et note « * » repris mot pour mot. Voir SUG-2 pour la mise en relief. |

---

## 3. Règles — relecture ligne par ligne

Les 77 règles ont été comparées au texte de leur ligne (`dump.py`). Sont **conformes** au texte, avec bornes inclusives correctes :

- HB L2, L3, L5–L9; HA L1–L3, L5–L8; HAHB L1, L2, L5;
- Pneu-C L1–L5; Inf injectable L1–L7 (sous réserve du point 2 de `RAPPORT-REGLES.md`); Inf intranasal L1–L3;
- VRS L1–L6; COVID-19 L1–L3; dcaT/dT L1–L2; Hib L1–L2; Rota L1 (paragraphe « avant 20 semaines / avant 8 mois » intégré, conforme au cas 4 du document `02`);
- RRO-Var L2; Var L1–L2; Men-B L1–L4; Men-C-ACWY L1–L6; VPH L1–L6; Zona-SU L1–L4 (recette `recette-zona-su.json` respectée).

Les points d’interprétation déjà signalés dans `regles/RAPPORT-REGLES.md` (points 1 à 17) ne sont pas répétés, sauf quand l’audit en mesure une conséquence nouvelle. Les écarts constatés figurent dans les sections 5 à 8.

---

## 4. Moteur — vérifications conformes

### 4.1 Âge civil (`src/moteur/age.ts`)

- **Contrôle exhaustif par force brute** (`age.ts` du dossier d’audit) : 182 saisies (années 0–100, mois 0–59, semaines, jours) à 7 dates de référence, dont le 29 février 2028, le 28 février 2027, le 31 mars 2026 et une date antérieure à 1970. Pour chaque naissance voisine, l’appartenance à l’intervalle calculé coïncide avec l’âge révolu. **Aucun écart.** Les seuls écarts signalés par le script sont des artefacts : naissances postérieures à la date de référence pour la valeur 0.
- Bornes : une personne née le 8 décembre 1976 donne « 50 ans et plus » **faux** le 7 décembre 2026 et **vrai** le 8 décembre 2026. « 4 ans » donne « ≤ 59 mois » vrai et « ≤ 47 mois » faux. Une unité trop grossière donne « inconnu », avec la question de préciser l’âge (exemples : « 4 mois » pour « < 20 semaines », « 1 an » pour « ≥ 18 mois »).
- 29 février : une personne née le 29 février 2024 a 1 an le 28 février 2025 et 4 ans le 29 février 2028. C’est la convention documentée dans le README; voir IMP-11.

### 4.2 Logique trivalente (`src/moteur/logique.ts`, `moteur.ts:35-80`)

- ET, OU et NON sont conformes aux tables de Kleene.
- « Applicabilité ET NON(une exception) » : une exception vraie donne « non applicable » même si l’applicabilité est inconnue. Une applicabilité vraie avec une exception inconnue donne « à préciser ». Ce comportement est correct.
- Hiérarchie : un descendant présent rend le parent présent; un ancêtre absent rend le descendant absent; une réponse explicite prime. Les contradictions ne sont pas détectées (INX-7).

### 4.3 Libellés

- Aucune formulation n’affirme qu’une dose est due ou qu’aucun vaccin n’est recommandé.
- L’état vide indique « Cela ne signifie pas qu’aucun vaccin n’est indiqué » (`src/composants/Resultats.tsx:280`).
- Le rappel « Une indication documentée ne suffit pas à déterminer qu’une dose est due… » figure dans l’interface (`Resultats.tsx:269`) et dans la synthèse (`synthese.ts:304`).
- Les libellés des niveaux sont identiques dans le README, l’interface (`Resultats.tsx:22-26`) et la synthèse (`synthese.ts:296-300`).
- Le bandeau du mode d’essai et la mention « Règles candidates non exercées » sont présents (`synthese.ts:306-310`).

---

## 5. Erreurs cliniques potentielles

### ECP-1 — Inf intranasal présenté pour des profils où il est contre-indiqué, hors indication ou non offert

**Preuve**

- `regles/produits.json:54` : `"Inf": ["inf-injectable", "inf-intranasal"]`. Toute piste « Inf », issue du calendrier (65 ans) ou des tableaux de conditions et de milieux, ajoute Inf intranasal.
- Source, fiche Inf intranasal, rubrique Contre-indications (`passages.json`, `…/inf-intranasal-…/#contre-indication`) : « États d’immunodépression […] Grossesse […] Asthme grave (ex. : sous glucocorticothérapie orale) ou respiration sifflante active ».
- Source, même fiche, Indications : « Cette année, le Flumist n’est pas disponible pour l’application du programme public de vaccination. » Les lignes visent 2 à 17 ans (R) et 2 à 59 ans en bonne santé (A).
- Profils simulés avec `profils.ts` :
  - 46 ans, immunodépression, mode par défaut : « piste inf-intranasal — conditions-11/Inf ». En mode d’essai : « a_preciser inf-intranasal … L4:A:a_preciser », parce que « en bonne santé » n’est pas encodé dans L4.
  - 65, 70, 76 (RPA) et 80 ans (CHSLD) : « piste inf-intranasal — calendrier-11/Inf ». Les quatre règles sont « non applicable », mais le produit reste au niveau « À consulter pour ce profil ».
  - 30 ans, asthme grave : « a_preciser inf-intranasal ».
  - Synthèse de 70 ans : « À CONSULTER POUR CE PROFIL (1) ■ Inf intranasal … Pourquoi : Calendrier régulier › 65 ans ».
- L’information « Flumist non disponible en 2026-2027 » ne figure que dans `non_encode` (`regles/indications/inf-intranasal.json:75`). Elle n’est donc visible qu’en mode d’essai, dans le détail d’une règle.

**Correction proposée**

- *Code* : ajouter dans `regles/pistes.json` des qualificatifs pour le sigle « Inf » visant `inf-intranasal`, au minimum `age 2–59 ans`. Il faut alors que les qualificatifs puissent viser une fiche et pas seulement un sigle. À défaut, ne relier « Inf » qu’à `inf-injectable` et proposer Inf intranasal comme « fiche apparentée ».
- *Code* : ne pas classer « À consulter pour ce profil » un produit dont toutes les règles exercées sont « non applicable » et dont les pistes n’ont pas de qualificatif (voir aussi ECP-2).
- *Code* : afficher le paragraphe de disponibilité de la saison sur la carte (texte source, pas une règle).
- *Validation clinique* : décider si les contre-indications explicites (immunodépression, grossesse, asthme grave) doivent exclure la piste ou seulement être signalées. Décider aussi s’il faut encoder « en bonne santé » dans Inf intranasal L4.

### ECP-2 — Qualificatifs absents de la synthèse; produit au qualificatif faux présenté « À consulter »

**Preuve**

- `src/moteur/moteur.ts:117-137` : la piste est poussée quel que soit `qualificatif.valeur`, y compris `faux`.
- `moteur.ts:207-210` : avec un qualificatif faux et sans règle applicable, le niveau reste `piste`, soit « À consulter pour ce profil ».
- `src/moteur/synthese.ts:151-163` (`motifsDe`) : seul le libellé de la ligne du tableau est repris. Ni `texte_source`, ni la précision, ni la valeur du qualificatif ne sont transmis. `Synthese.tsx:139-141` affiche ces motifs tels quels.
- Exemple, 40 ans, porteur de l’hépatite B, mode par défaut :
  ```
  À CONSULTER POUR CE PROFIL (6)
  ■ HB : vaccin contre l'hépatite B (vaccin) …
    Pourquoi : Conditions médicales › Maladies hépatiques chroniques
  ```
  La source dit « HB (sauf pour porteurs de l’hépatite B) ».
- Exemple, 46 ans, immunodépression, mode par défaut : « Ac-VRS … Pourquoi : Conditions médicales › Conditions amenant une immunodépression : » et « VPH … ». Les qualificatifs « (nourrissons) » et « (personnes de 21 à 45 ans) » sont tous deux faux et absents de la synthèse.
- Autres cas reproduits : asthme grave à 30 ans avec « Pneu-C (personnes âgées de 50 ans et plus) » [faux]; résident de CHSLD de moins de 60 ans avec « VRS (personnes âgées de 60 ans et plus) ».
- Le README (ligne 51) annonce pourtant que « les qualificatifs entre parenthèses […] sont affichés tels quels ». C’est vrai pour la carte (`Resultats.tsx:718-730`, mention « ✗ Selon les réponses, la précision du tableau n’est pas remplie »), mais faux pour la synthèse, qui est le document transmis.

**Correction proposée**

- *Code* : dans `ProduitSynthese`, ajouter pour chaque piste le `texte_source` (ex. « HB (sauf pour porteurs de l’hépatite B) ») et l’état du qualificatif (rempli, non rempli, à préciser), puis les afficher dans `syntheseEnTexte` et `DocumentSynthese`.
- *Code* : classer dans un groupe distinct (« Précision du tableau non remplie ») ou en « autres » un produit dont **toutes** les pistes ont un qualificatif faux et qu’aucune règle ne rend applicable ou à préciser.
- *Validation clinique* : aucune; c’est un problème de fidélité de présentation.

### ECP-3 — Synthèse au niveau « Indication » : lignes G liées au profil masquées et étiquetées « sans lien »

**Preuve**

- `synthese.ts:198` : `let retenues = p.niveau === 'indication' ? evs.filter((e) => e.etat === 'applicable') : …`. Au niveau indication, aucune ligne à préciser n’est gardée, même liée au profil.
- `synthese.ts:235` : `const q = p.niveau === 'indication' ? { questions: [], omises: 0 } : …`. Les questions sont supprimées.
- `synthese.ts:385` : la mention imprimée est « Non repris ici (sans lien avec le profil déclaré) ».
- Exemple, 76 ans, résident de RPA, mode d’essai :
  ```
  ■ VRS : vaccin contre le virus respiratoire syncytial …
    Pourquoi : Milieux et habitudes de vie › Résidents des RPA …
    Ligne L4 [A — Autorisée] : Vacciner les personnes âgées de 60 ans et plus.
    Non repris ici (sans lien avec le profil déclaré) : 4 autres lignes à préciser — voir la fiche.
  ```
  Les lignes VRS L1 (G, « Résidents des RPA des catégories 3 et 4 âgés de 75 ans et plus ») et L2 (G, programme pilote, « RPA des catégories 1 et 2 ») sont précisément liées au milieu déclaré. La question sur la catégorie de RPA n’apparaît pas. La synthèse montre un code A et cache une gratuité possible; le document `02` demande pourtant de « préciser le produit, le programme et les critères retenus avant d’afficher la gratuité ».

**Correction proposée**

- *Code* : au niveau indication, conserver aussi les lignes `a_preciser` dont `lieeAuProfil(e, proches)` est vrai, avec leurs questions.
- *Code* : calculer la mention « sans lien » à partir de `lieeAuProfil`. Sinon, la reformuler (« autres lignes à préciser — voir la fiche »).
- *Validation clinique* : aucune.

### ECP-4 — « Tumeur solide maligne » rattachée sans réserve à l’immunodépression

**Preuve**

- Source, tableau des conditions médicales (document `05`, § 3) : « Conditions amenant une immunodépression : […] • **Certaines** tumeurs solides malignes (cancers non hématologiques) ».
- `regles/concepts.json:418` : `tumeur_solide` porte le libellé « Tumeur solide maligne (cancer non hématologique) », le synonyme « cancer » et le parent `immunodepression`.
- Profil 40 ans, `tumeur_solide` présent : « indication zona-su … L1:G:applicable », « indication hb … L4:G:applicable », « indication vph … L3:G:applicable ». Ce sont les lignes des personnes **immunodéprimées**. Le même mécanisme vaut pour Inf L1 et COVID-19 L1 (« un cancer »), sans conséquence, car ces fiches visent le cancer en toutes lettres.

**Correction proposée**

- *Code ou règles* : renommer le concept « Certaines tumeurs solides malignes (voir Vaccinologie pratique › Immunodépression) ». Ne pas le faire hériter automatiquement de `immunodepression`, ou demander une précision (« entraînant une immunodépression ? »).
- *Validation clinique* : fixer quelles tumeurs solides ou quels traitements rendent la personne immunodéprimée au sens du PIQ, puis vérifier de la même façon `hemato_malin`.

### ECP-5 — Version courte de la synthèse : extraits tronqués qui changent le sens

**Preuve**

- `synthese.ts:402-420` (`resumeLigne`) :
  - l’extrait retenu est le **premier** élément de liste qui contient une racine de quatre lettres d’un mot du profil;
  - si cette racine se trouve au-delà du 90e caractère, le début de l’élément est coupé (`:414`).
- Femme enceinte de 30 ans, version courte :
  ```
  Ligne L1 [G — Gratuite] (à préciser) : Vacciner les personnes à risque élevé de complications : …le vaccin peut être administré, quel que soit le stade de la grossesse.
  ```
  Texte source : « Femmes enceintes **présentant l’une des conditions susmentionnées**; le vaccin peut être administré, quel que soit le stade de la grossesse. » L’élément voisin, « Femmes enceintes en bonne santé qui sont au 2e ou au 3e trimestre (13 semaines et plus) », n’est pas montré.
- Résident de RPA de 76 ans, version courte d’Inf L1 : « Vacciner les personnes à risque élevé de complications : Les enfants âgés de moins de 6 mois sont considérés comme étant à risque élevé de complications, mais le vaccin n’est pas indiqué pour eux. » La racine « elev » de « élevée », tirée du libellé RPA, retrouve « élevé » dans la note sur les nourrissons. La branche « Résidents de tout âge des RPA » n’apparaît pas.

**Correction proposée**

- *Code* :
  - ne jamais couper le début d’un élément; afficher l’élément entier, quitte à tronquer la fin;
  - choisir l’élément lié à une feuille **satisfaite** ou **manquante** de l’évaluation (concept), et non un appariement lexical;
  - exclure les lignes « Note » et « Notes ».
- *Code* : par défaut, cocher « Texte complet des lignes » pour l’export.
- *Validation clinique* : aucune.

---

## 6. Inexactitudes

### INX-1 — EJ L2 et L3 : « R — Autorisée » affiché sans « Code à clarifier » dans la section en contexte et dans les passages

**Preuve**

- `scripts/importer.ts:127-135` : chaque `img indication-X.svg` devient `X — {alt}`.
- `fiches.json`, section `ej` : `<span class="picto picto-R">R — Autorisée</span>` (deux occurrences). Le même texte se retrouve dans `passages.json`, dans l’écran Recherche et dans l’écran Passage.
- `src/pages/PageFiche.tsx:110` affiche ce HTML sans avertissement.
- Le document `02` (« Contrôles », point 1) demande pourtant de « suspendre l’affichage d’un code pour ces deux lignes jusqu’à clarification documentée ».

**Correction proposée**

- *Code* : dans `assainir`, quand la lettre du fichier et le libellé `alt` divergent, produire « Code à clarifier (pictogramme R, libellé « Autorisée ») » avec la classe `picto-autre`.
- *Validation clinique* : clarification par le MSSS (hors outil).

### INX-2 — Règles Ac-VRS sans aucune borne d’âge

**Preuve**

- `regles/indications/ac-vrs.json` (L1:5, L2:60, L3:139, L4:266) : aucune feuille `age`.
- À 40, 46, 70 et 76 ans, Ac-VRS ressort « À préciser » (dès qu’une piste « Ac-VRS (nourrissons) » existe) ou figure dans « Autres indications possibles selon des renseignements non fournis : Ac-VRS, … » (synthèse de 70 ans).
- Les questions posées sont alors du type « S’agit-il d’un nouveau-né qui naît pendant la saison du VRS? ».

**Correction proposée**

- *Règles* : ajouter une borne d’âge plausible, par exemple moins de 2 ans comme la convention « nourrissons » de `pistes.json`, ou moins de 19 mois plus la durée d’une saison.
- *Validation clinique* : fixer la borne.

### INX-3 — Qualificatif VRS de la ligne RPA non relié aux concepts des règles VRS

**Preuve**

- `regles/pistes.json:626` : le qualificatif de `milieux-17`/VRS est le concept `rpa_criteres_vrs` (`concepts.json:806`), qui n’a pour enfant ni `rpa_categorie_3_4` ni `rpa_categorie_1_2`.
- Profil 76 ans avec `rpa_categorie_3_4` présent : « VRS (certaines personnes âgées de 75 ans et plus)[inconnu] » alors que « L1:G:applicable ». La carte demande encore si la personne fait partie de « certaines personnes ».

**Correction proposée**

- *Concepts* : définir le qualificatif par `age ≥ 75 ET (rpa_categorie_3_4 OU (rpa_categorie_1_2 ET programme_pilote_vrs_en_vigueur))`, ou faire de ces concepts des enfants de `rpa_criteres_vrs`.
- *Validation clinique* : confirmer que « certaines personnes âgées de 75 ans et plus » correspond à VRS L1 et L2.

### INX-4 — « Exclusion : … » présenté comme motif

**Preuve**

- `src/moteur/logique.ts:86-95` : sous un `non`, la feuille devient « Exclusion : X » avec une valeur inversée. Elle passe ainsi parmi les critères `satisfaits` quand X est absent.
- `synthese.ts:159-160` en fait un motif. Exemple, 40 ans, maladie hépatique chronique, porteur HB **absent** : « Pourquoi : Conditions médicales › Maladies hépatiques chroniques; Maladie hépatique chronique; **Exclusion : Porteur de l’hépatite B** ». Lu tel quel, le motif laisse croire que la personne est exclue.

**Correction proposée**

- *Code* : libellé « Sans : Porteur de l’hépatite B (réponse : absent) » ou « Exclusion non remplie : … ».
- *Code* : ne pas compter les feuilles niées comme motifs, ni comme « critère lié au profil » dans `lieeAuProfil` et `estSecondaire`.

### INX-5 — Pistes du calendrier hors de la fenêtre d’indication du produit

**Preuve**

- `regles/pistes.json:52` : la fenêtre « 4 mois » va de 4 mois à moins de 1 an.
- À 9 mois : « piste rota — calendrier-03/Rota | L1:G:non_applicable ». Rota apparaît donc « À consulter pour ce profil » alors que la fiche exige une série « complétée avant l’âge de 8 mois ».
- « Ac-VRS* (en saison) » (`pistes.json:5`, fenêtre de moins de 2 mois) : la précision « en saison » n’est jamais évaluée (`moteur.ts:91-107`, qualificatif `null` quand la fenêtre est vraie). Le produit ressort hors saison sans mention « à préciser ».

**Correction proposée**

- *Code* : permettre des qualificatifs sur les produits du calendrier, comme pour les tableaux transversaux. Par exemple Rota avec un âge de 7 mois révolus au plus, et Ac-VRS « en saison » relié à `naissance_pendant_saison_vrs`.
- *Code* : ne pas laisser au niveau « À consulter » un produit dont la seule règle est « non applicable » par l’âge.
- *Validation clinique* : fenêtres définitives.

### INX-6 — Détenus des établissements fédéraux exclus des lignes HB L4 et HA L4

**Preuve**

- Source, HB L4 : « Détenus des établissements correctionnels. Le vaccin est gratuit dans le cas des établissements correctionnels de compétence provinciale. » HA L4 a la même formulation.
- Les règles n’utilisent que `detenu_provincial` (`concepts.json:680`). Une personne détenue dans un établissement fédéral qui répond « absent » obtient « non applicable », alors que la ligne la vise; seule la gratuité lui est propre.

**Correction proposée**

- *Règles* : ajouter un concept `detenu_correctionnel` (parent de `detenu_provincial`) pour l’indication et signaler la gratuité limitée au provincial.
- *Validation clinique* : confirmer la portée du code G de la ligne pour les détenus fédéraux.

### INX-7 — Réponses contradictoires non signalées

**Preuve**

- `logique.ts:49-57` : la réponse explicite prime, sans contrôle de cohérence avec les descendants.
- Profil 30 ans, `immunodepression: absent` et `vih: present` : « vph L3:G:applicable » par la branche VIH, alors que Zona-SU, COVID-19, Inf et HB, tous définis par l’immunodépression, sont « non applicable ».

**Correction proposée**

- *Code* : détecter un ancêtre explicitement absent avec un descendant présent, afficher un avertissement et poser une question de résolution. `consultation.tsx:78` pourrait aussi effacer la réponse du parent quand un enfant devient présent.

### INX-8 — Travailleur de la santé : HB (R) relégué parmi les « autres »

**Preuve**

- HB L5 (R) vise « certains travailleurs de la santé » à risque d’exposition au sang (`travail_risque_sang`). Ce concept n’a aucun lien avec `travailleur_sante` (`concepts.json:1628`).
- Profil 35 ans, travailleur de la santé : HB n’est ni principal ni à préciser. Il figure seulement dans « Autres indications possibles… ». Var L2 (note du CIQ sur les travailleurs de la santé) est dans le même cas.

**Correction proposée**

- *Concepts* : faire de `travail_risque_sang` une précision demandée lorsque `travailleur_sante` est présent, par exemple en l’ajoutant aux « proches ».
- *Validation clinique* : liste des produits à relier au statut de travailleur de la santé (renvoi à « Immunisation des travailleurs de la santé »).

### INX-9 — Exception « antécédent d’IIM » sur la vaccination de routine (point 1 du rapport des règles), conséquence visible

**Preuve**

- À 18 mois et à 15 ans, Men-C-ACWY est « À préciser » (`a_preciser men-c-acwy … calendrier-05` et `calendrier-08`), alors que le calendrier régulier l’inscrit sans condition à ces âges. L’affichage contredit le repère « 18 mois » et le programme de 3e secondaire.

**Correction proposée**

- *Validation clinique* : décider si l’exception s’applique aux lignes L1 et L2. Le paragraphe source vise « une personne qui a eu une IIM »; l’encoder seulement comme mise en garde éviterait l’état « à préciser » par défaut.
- *Code* : selon la décision, retirer l’exception de L1 et L2 ou la transformer en `non_encode`.

---

## 7. Imprécisions

| # | Constat | Preuve | Correction |
|---|---|---|---|
| IMP-1 | La synthèse omet « Vaccination de base », alors que chaque ligne des tableaux transversaux commence par ce renvoi. | `ResultatConsultation.vaccinationDeBase` (`moteur.ts:145`) n’est pas transmis à `construireSynthese`. L’interface l’affiche (`Resultats.tsx:424-433`), mais pas l’export. | *Code* : ajouter une ligne « Vaccination de base (tableau X) — voir le calendrier » à la synthèse. |
| IMP-2 | Le regroupement des repères dépassés est ambigu : « Naissance à 14 à 16 ans (8 repères) », « Naissance à 50 ans (9 repères) ». La plage paraît inclure « Femme enceinte » (rang 9) et omet les produits. | `synthese.ts:354`; `Calendrier.tsx:158-160`. | *Code* : « 8 repères dépassés : Naissance, 2 mois, … » avec les produits, ou « de Naissance jusqu’à 14 à 16 ans ». |
| IMP-3 | « Femme enceinte : dcaT — Selon la situation » s’affiche pour un nourrisson d’un mois, un enfant de 5 ans ou une personne de 70 ans. | `calendrierPourProfil`, `synthese.ts:61-66`. | *Code* : masquer le repère ou le replier sous un âge plausible. *Validation* : bornes. |
| IMP-4 | Les lignes « élève en 4e année du primaire » et « élève en 3e secondaire » n’ont aucune plausibilité d’âge. Elles restent « à préciser » à tout âge, et le niveau scolaire est demandé à 70 ans dans le détail des cartes. | VPH L1, HA L1, HB L2, HAHB L2. | *Règles* : borne d’âge souple (ex. 8–11 ans et 13–17 ans) ou masquage hors plage. *Validation* : rattrapage scolaire des adultes. |
| IMP-5 | Des cas d’essai manquent aux bornes. | `bornes.py` : Pneu-C L3 (64/65 et 17/18 ans), Pneu-C L4 (18 ans), Inf injectable (exception à 6 mois, testée seulement à 5 mois), Inf intranasal L2/L3/L4 (1/2 ans, 17/18 ans), Rota L1 (2 mois), VRS L5 (60 ans), Zona-SU L4 (17/18 ans), Men-B L3 et Men-C-ACWY L5 (1/2 mois), Men-C-ACWY L2 (9 ans). | *Règles* : ajouter un cas de part et d’autre de chaque borne. |
| IMP-6 | Pas de lien « Administration » pour VPH et Variole : leur titre h3 n’a pas d’ancre, et la synthèse VPH n’a aucun lien « Posologie et calendrier ». | `fiches.json` (`rubriques`, ancre `null`); `synthese.ts:146-149`. | *Code* : repli sur l’URL de la page plus « rubrique Administration », comme le fait la page Passage. |
| IMP-7 | Le motif garde le deux-points final et des doublons : « Conditions amenant une immunodépression : »; « Maladies hépatiques chroniques; Maladie hépatique chronique ». | `motifsDe`, `synthese.ts:155-160`. | *Code* : retirer le « : » final (comme `Resultats.tsx:717`) et dédoublonner concept et ligne. |
| IMP-8 | Le concept « Trouble cognitif, convulsif ou neuromusculaire… » n’a pas de synonymes pour « lésion médullaire » et « trouble cognitif », pourtant cités par Inf L1, Inf intranasal L1 et COVID-19 L1. | `concepts.json`, `evacuation_secretions`. | *Concepts* : ajouter ces synonymes. |
| IMP-9 | Les dates n’ont pas un format homogène. Les pages EJ, RIg et Typh-I affichent « 02 novembre 2018, 09:26 », la fiche « 02 novembre 2018 ». La synthèse mêle « 02 novembre 2018 » (source) et « 8 décembre 2026 » (`dateLongue`). 53 pages portent l’heure. | `pages.json`, `date_affichee`. | *Code* : normaliser l’affichage (sans l’heure et sans zéro initial), en conservant la valeur brute. |
| IMP-10 | « 4e année du primaire » est encodée de 8 à 10 ans, ce qui inclut des élèves de 3e année. | `pistes.json:156`. | *Validation clinique* : 9–10 ans (âge au 30 septembre) ou niveau scolaire seulement. Le libellé dit déjà « à confirmer ». |
| IMP-11 | Convention du 29 février (anniversaire au 28 février) : choix raisonnable, mais non sourcé. | README, « Limites connues »; `age.ts:6-8`. | *Validation* : confirmer la convention (ex. 1er mars dans certains usages). |

---

## 8. Suggestions

| # | Suggestion | Détail |
|---|---|---|
| SUG-1 | Garde latente dans `intervalleNaissance` | `age.ts:77` : `while (min - 1 >= 0 && …)` empêche l’ajustement vers le bas pour les naissances antérieures à 1970 (jour négatif). Aucun écart observé, car l’estimation initiale n’est jamais trop jeune. Retirer la condition `>= 0`. |
| SUG-2 | Légende : mise en relief et contrôle | La page source met en gras « **doit recommander** », « **doit informer** » et « **peut informer** ». Les reprendre. Le contrôle d’import (`importer.ts:540`) ne vérifie que la première phrase de l’action, pas la signification : vérifier les trois champs. |
| SUG-3 | Avertissement de date de référence | Si la date de référence est postérieure de plus de quelques mois au corpus, ou change de saison grippale, signaler que les mentions de campagne (« 2026-2027 », Flumist, programme pilote VRS) peuvent être caduques. |
| SUG-4 | Encoder DCaT-HB-VPI-Hib L1 | « 2 à 47 mois (moins de 4 ans) » est un simple critère d’âge, utile puisque ce produit figure à 3 repères du calendrier. |
| SUG-5 | Nature des 40 fiches | La tuile « 40 fiches » (Couverture) pourrait préciser 33 vaccins, 5 immunoglobulines, 1 anticorps monoclonal et 1 test cutané, comme le document `02`. |
| SUG-6 | Cohortes calculables | Avec une date de naissance saisie, `ne_depuis_2019_06_01` et `ne_depuis_2009_04_01` sont calculables (point 17 du rapport des règles). Les déduire réduirait les « à préciser » du calendrier (HAHB à 18 mois, HA en 4e année). |

---

## 9. Profils testés (`profils.ts`, date de référence 2026-12-08)

| Profil | Lecture humaine du PIQ | Résultat de l’outil | Écart |
|---|---|---|---|
| 1 mois | Calendrier : naissance (Ac-VRS en saison); HB nourrissons | Naissance « Correspond »; HB L1/L3 G applicable; Ac-VRS à préciser | Conforme. Ac-VRS « en saison » non évalué (INX-5) |
| 2 mois | 2 mois : DCaT-HB-VPI-Hib, Pneu-C-20, Rota | Rota L1 applicable; Pneu-C L1 et Hib L1 applicables | Conforme |
| 20 semaines, sans historique | Rota : ne plus commencer (document `02`, cas 4) | Rota « à préciser » (dose antérieure ?) | Conforme |
| 9 mois | Rota hors indication | Rota « À consulter » (règle non applicable) | INX-5 |
| 1er anniversaire (date de naissance) | 1 an : DCaT-VPI-Hib, Pneu-C-20, RRO-Var, le jour même | Repère « 1 an » actuel; RRO-Var à préciser (L1 non encodée) | Conforme |
| 18 mois | HAHB, RRO-Var, Men-C-ACWY | Les trois « à préciser » (cohorte; antécédent d’IIM) | INX-9 |
| 5 ans | dcaT-VPI | « 4 à 6 ans » actuel; dcaT/dT L1 applicable | Conforme |
| 9 ans | 4e année : HA, VPH-9 | VPH L2 applicable (9–20 ans); HA à préciser (niveau scolaire) | Conforme |
| 15 ans | 3e secondaire : dT, Men-C-ACWY, HB | Repère actuel; Men-C-ACWY à préciser (IIM) | INX-9 |
| 30 ans, enceinte | dcaT à chaque grossesse; Inf ≥ 13 semaines; COVID-19; VRS 32–36 semaines (A) | dcaT L2 G applicable; COVID-19 L1 applicable; Inf et VRS à préciser | Conforme. Version courte trompeuse (ECP-5) |
| 50 ans | 50 ans : dT (mise à jour); Zona-SU R | dT; Zona-SU L3 R | Conforme |
| 64 ans | Pas encore 65 ans | Pneu-C L2 non applicable; 65 ans « à venir (9 déc. 2026–8 déc. 2027) » | Conforme |
| 65 ans | Pneu-C-21, Inf | Pneu-C L2 G; Inf L2 G | Inf intranasal « À consulter » (ECP-1) |
| 70 ans | Zona-SU R seulement | Zona-SU L3 R; 71 ans « à venir » | Conforme. Inf intranasal (ECP-1); Ac-VRS dans « autres » (INX-2) |
| 71 ans | Zona-SU G et R | L2 G et L3 R | Conforme |
| 46 ans, immunodépression | Zona-SU G; HB G; qualificatifs GCSH, CAR-T… | Conforme en mode d’essai | Synthèse : Ac-VRS, VPH et Inf intranasal (ECP-1, ECP-2) |
| 55 ans, dialyse | HB (si dialyse) ✓ | Qualificatif vrai; HB L4 applicable | Conforme |
| 40 ans, porteur HB | HB exclu | Carte « ✗ précision non remplie »; synthèse « HB … À consulter » | ECP-2 |
| 76 ans, RPA | VRS G RPA cat. 3–4 ou programme pilote, à préciser | Synthèse : seule la ligne VRS A | ECP-3, INX-3 |
| 80 ans, CHSLD | VRS L1 G | VRS L1 applicable (qualificatif ≥ 60 ans vrai) | Conforme |
| 35 ans, travailleur de la santé | Inf L3 G; COVID-19 L1 G; HB R à examiner | Inf et COVID-19 conformes; HB dans « autres » | INX-8 |
| 40 ans, cancer | Immunodépression à préciser | Zona-SU, HB et VPH G « applicables » | ECP-4 |
| 30 ans, immunodépression absente et VIH présent | Incohérent | Aucun signalement | INX-7 |

---

## 10. Répartition des corrections

- **Code seulement** : ECP-2, ECP-3, ECP-5, INX-1, INX-4, INX-7, IMP-1, IMP-2, IMP-6, IMP-7, IMP-9, SUG-1, SUG-2, SUG-3, SUG-5.
- **Code ou règles, avec validation clinique** : ECP-1, ECP-4, INX-2, INX-3, INX-5, INX-6, INX-8, INX-9, IMP-3, IMP-4, IMP-10, IMP-11.
- **Règles seulement (sans enjeu clinique)** : IMP-5, IMP-8, SUG-4, SUG-6.
