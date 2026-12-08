# Audit QA fonctionnel — Consultation du PIQ par profil

- Date de l’audit : 8 décembre 2026 (date de référence par défaut de l’application : 2026-12-08)
- Méthode : serveur `npx vite --port 5201 --strictPort --host 127.0.0.1`, parcours scriptés dans Chromium (Playwright), 1366×900, 1000 px, 320 px (mobile, tactile), 683 px × DPR 2 (zoom 200 %), émulation `print`. Scripts dans le scratchpad de la session (`audit-fonctionnel/t*.js`), aucun fichier du projet modifié.
- Captures : `captures/audit/fonctionnel/`
- **Seuls des problèmes reproduits sont listés.**

## Résumé

| Gravité | Nombre |
|---|---|
| Bloquant | 0 |
| Majeur | 5 |
| Mineur | 12 |
| Suggestion | 2 |

### Résultats des suites automatisées

| Commande | Résultat |
|---|---|
| `npm test` | **52/52 tests réussis** (4 fichiers, 2,96 s) |
| `npm run test:e2e` | **réussi** (code 0) : 57 vérifications ✓, 0 ✗, « Aucune erreur dans la console » ; port 5179 libre au moment de l’exécution |

### Ce qui a été vérifié sans anomalie

- 20 profils fictifs chargés un à un puis enchaînés (3 tours rapides) : pour chacun, compteur « En bref » = somme des compteurs par niveau = nombre de cartes affichées = nombre de l’onglet « Produits (n) » ; « Autres indications » (n produits) = cartes du repli ; nombre de produits de la synthèse = écran ; un seul « Mode d’essai. » ; aucun texte interdit (« aucun vaccin recommandé », « à administrer »).
- 40 fiches de `public/donnees/2026-12-07/fiches.json` : toutes listées, toutes s’ouvrent avec lignes et section HTML, aucune erreur console ; EJ : « Code à clarifier » présent.
- 67 chemins internes rendus (consultation avec tous les `<details>` ouverts, calendrier, synthèse, couverture, liste des fiches, fiches HB/Zona-SU/EJ/VRS) visités : aucun lien cassé. Les 14 ancres internes (`#q-…`, `#niveau-…`, `#lignes`, `#contexte`, `#rubriques`) ciblent un élément existant ; chaque « Voir la ligne » (20 profils) cible un élément visible contenant un champ.
- Console : **aucune erreur ni avertissement** (React, clés, `act`…) sur l’ensemble des parcours. **Aucune requête réseau externe.** Aucune donnée de profil dans l’URL lors des parcours normaux (voir m8 pour l’exception).
- Précisions demandées : réponse Présent/Absent, focus sur la précision suivante puis sur la recherche de conditions, « Voir la ligne » depuis Calendrier bascule sur Produits et place le focus dans la question.
- Onglets Produits/Calendrier/Synthèse au clavier (flèches, Origine, Fin, bouclage) ; frise (flèches, Origine/Fin, clic, défilement auto à 1000 px, bascule frise ⇄ liste au redimensionnement 900/899 px).
- Copier la synthèse (permission accordée) : `text/plain` + `text/html`, message « Synthèse copiée » ; version courte plus courte que la complète. PDF : en `print`, seule `.zone-impression` est visible, `#racine` masqué ; titre de document pendant l’impression `Synthese-PIQ-2026-12-08` (aucune donnée de profil).
- « Nouveau profil » depuis `/recherche`, `/fiches`, `/fiches/hb`, `/couverture`, `/passages/…`, page introuvable : retour à `/`, profil vidé, focus dans Âge, recherche vidée. Rechargement : profil effacé (normal).
- Retour/avancer du navigateur entre consultation et fiches : profil conservé. « Retour aux résultats (profil conservé) » depuis une fiche : profil et mode d’essai conservés.
- Robustesse : doubles clics (raccourci, profil fictif, Nouveau profil, Copier), 20 changements rapides d’onglet + âge, zoom 200 % sans débordement horizontal.

---

## Majeur

### M1 — Le profil peut devenir contradictoire (parent « Absent » et enfant « Présent »), y compris dans la synthèse

**Reproduction A (« Aucune des conditions de cette liste »)**
1. `/`, Âge = `46`.
2. « Parcourir les listes » › « Conditions médicales » › cocher « Asthme assez grave pour suivi médical régulier ou soins hospitaliers ».
   → « Asthme bronchique » apparaît coché « (déduit de : Asthme assez grave…) ».
3. Cliquer « Aucune des conditions de cette liste ».

**Observé** : « Asthme bronchique » passe explicitement à **Absent** alors que son enfant « Asthme assez grave… » reste **Présent** (puces : `Asthme assez grave…=present`, `Asthme bronchique=absent`). L’onglet Synthèse imprime à la fois « Présent : Asthme assez grave… » et « Absent : … · Asthme bronchique · … ». Capture : `captures/audit/fonctionnel/aucune-contradiction.png`.

**Reproduction B** : Âge 46 ; chercher « Immunodépression » + Entrée ; dans la puce, choisir « Absent » ; chercher « VIH » + Entrée → « Immunodépression = absent » et « Infection par le VIH = présent » coexistent, sans avertissement (statut « 1 présent · 1 absent »).

**Reproduction C (case non décochable)** : à l’étape 2 de A, cliquer la case cochée « Asthme bronchique (déduit de …) » → elle reste cochée, rien ne se passe (l’action appelle `retirerConcept` sur un concept absent du profil).

**Attendu** : un parent déduit « présent » ne doit pas être marqué « absent » par « Aucune… » ; marquer un parent « absent » alors qu’un enfant est « présent » (ou l’inverse) doit être empêché ou signalé et résolu ; une case déduite doit être non modifiable (désactivée avec explication) ou proposer de retirer l’enfant.

**Cause probable** : `src/composants/PanneauProfil.tsx:482-486` (`aucune()` teste seulement `c.profil.concepts[x.id]`, pas l’état résolu) ; `:507-510` (case `checked` sur l’état résolu mais `onChange` → `retirerConcept`) ; `src/etat/consultation.tsx` `setConcept` (aucune cohérence hiérarchique) ; `src/moteur/logique.ts:48-56` (`resoudre` donne priorité à l’explicite sans détecter le conflit).

**Correction proposée** : dans `aucune()`, ignorer les éléments dont `voc.resoudre(x.id, …).etat !== 'inconnu'` ; dans `setConcept(id,'present')`, retirer les ancêtres explicitement « absent » (ou demander confirmation) et dans `setConcept(id,'absent')`, retirer/annoncer les descendants « présent » ; désactiver la case d’un état déduit (`disabled` + texte « déduit de … — retirer … pour modifier »). Ajouter un test unitaire de cohérence.

### M2 — « asthme » + Entrée ajoute « Asthme assez grave… » au lieu de « Asthme bronchique »

**Reproduction** : `/`, Âge `46`, champ « Conditions et situations » : taper `asthme`, Entrée (parcours cible du DESIGN : « diab + Entrée = Présent »).

**Observé** : la 1re suggestion (active) est « Asthme assez grave pour suivi médical régulier ou soins hospitaliers » ; c’est elle qui est ajoutée comme présente. Résultat : 4 produits (COVID-19, Inf injectable, Inf intranasal, Pneu-C) alors que « Asthme bronchique » donne 0 produit. Une affirmation de gravité clinique est ajoutée sans que l’utilisateur l’ait choisie. Capture : `asthme-entree.png`.

**Attendu** : à pertinence égale, le terme général (« Asthme bronchique », parent) précède sa précision.

**Cause probable** : `src/moteur/recherche.ts:226-240` — le bonus « terme général » ne vaut que pour `type !== 'precision'` ; or `asthme_grave_suivi` est `"type": "condition"` (`regles/concepts.json:215-217`) ; les deux ont le score 2 (préfixe) et l’ordre alphabétique place « Asthme assez… » avant « Asthme bronchique ».

**Correction proposée** : départager d’abord par profondeur hiérarchique (un concept dont un ancêtre correspond aussi passe après), puis par longueur de libellé ; ou ajouter « asthme » comme synonyme exact (score 3) d’`asthme`. Ajouter un test « asthme » → `asthme` en tête.

### M3 — Les raccourcis « Asthme » et « Travailleur de la santé » de l’accueil mènent à « Aucun passage trouvé », sans précision demandée

**Reproduction** : `/` (profil vide), cliquer le raccourci « Asthme » (puis éventuellement Âge `46`). Idem avec « Travailleur de la santé ».

**Observé** : « 0 produit » et « Aucun passage trouvé avec ces critères. » (hors mode d’essai) ; aucune « Précision demandée ». Pour l’asthme, la ligne du tableau des conditions médicales est « Asthme assez grave pour suivi médical régulier ou soins hospitaliers » (`conditions-05`) : la précision qui débloquerait le résultat (« asthme assez grave… ? ») n’est jamais posée. Les 6 autres raccourcis donnent 1 à 12 produits. Capture : `raccourci-asthme-aucun-passage.png`.

**Attendu** : un raccourci mis en avant ne mène pas à une impasse ; avec « Asthme » présent, la question « L’asthme est-il assez grave pour… ? » doit apparaître (À préciser) pour les produits de la ligne `conditions-05`.

**Cause probable** : `src/pages/PageProfil.tsx:35-44` (liste `RACCOURCIS`) ; moteur des pistes (`src/moteur/moteur.ts`) qui n’émet pas de piste « à préciser » quand seul l’ancêtre d’un concept de ligne est présent ; `questions` (`PageProfil.tsx:127-146`) ne retient que les manquants des pistes/évaluations existantes.

**Correction proposée** : dans le moteur, quand un concept présent est l’ancêtre du concept d’une ligne de tableau, produire une piste « À préciser » avec la question du concept de ligne ; à défaut, faire pointer le raccourci « Asthme » sur `asthme_grave_suivi` avec un libellé explicite. Retirer « Travailleur de la santé » des raccourcis tant qu’aucune ligne ne l’exploite (ou ajouter une règle/piste).

### M4 — Âge invalide (ou bascule vers la date de naissance) : « Aucun passage trouvé avec ces critères » et synthèse « Âge non précisé » exportable

**Reproduction** : `/`, Âge = `-5` (ou `2.5`, `131` ans, `1601` mois) ; ou Âge `65` puis « Saisir la date de naissance » sans saisir de date.

**Observé** : message d’erreur sous le champ, mais la colonne de résultats affiche « En bref — 0 produit », l’état vide « **Aucun passage trouvé avec ces critères.** » et le lien « Élargir : rechercher ces termes dans le texte du PIQ » (qui mène à `/recherche` avec une requête vide et « recherche élargie » cochée). La barre de contexte dit « Aucun critère saisi » tandis que l’onglet affiche « Produits 0 » et que « Copier la synthèse » / « Exporter en PDF » restent proposés (synthèse « Âge : non précisé »). Capture : `age-negatif.png`.

**Attendu** : tant que l’âge est invalide (et sans condition), afficher l’accueil ou un état « Corriger l’âge pour afficher les résultats » avec lien vers le champ ; ne pas afficher « Aucun passage trouvé » ni l’action « Élargir » vide ; ne pas proposer l’export d’un profil vide.

**Cause probable** : `src/pages/PageProfil.tsx:157` et `src/composants/Resultats.tsx:148` — `saisi` est vrai dès que `age.valeur !== null`, même si l’âge est en erreur ou si le mode est « naissance » ; `Resultats.tsx:275` affiche l’état vide.

**Correction proposée** : calculer `saisi` à partir d’un âge **valide** (`intervalleNaissance` sans erreur, selon le mode actif) ou d’au moins un concept ; afficher un état dédié quand l’âge est en erreur ; masquer « Élargir » quand il n’y a aucun terme.

### M5 — Décocher le dernier filtre de lecture referme le panneau et perd le focus

**Reproduction** : Âge `46` ; « Filtres de lecture » (ouvrir) ; cocher une case, puis la décocher (ou cliquer « Effacer les filtres de lecture »).

**Observé** : le `<details>` se referme dès que le nombre de filtres actifs revient à 0 ; le focus clavier tombe sur `BODY` (l’utilisateur au clavier est renvoyé en haut de la page). Capture : `filtres-refermes.png`.

**Attendu** : le panneau reste ouvert tant que l’utilisateur ne le referme pas ; le focus reste sur la case (ou passe au résumé après « Effacer »).

**Cause probable** : `src/composants/Resultats.tsx:370` — `<details … open={actifs > 0}>` contrôlé par React : passer de `true` à `false` force la fermeture.

**Correction proposée** : `open` initial seulement (état local `useState(actifs > 0)` + `onToggle`), ou ne jamais forcer `false` ; après « Effacer », placer le focus sur le `summary`.

---

## Mineur

### m1 — Année à 1–2 chiffres interprétée comme 19xx
Mode date de naissance, saisir `0050-06-01` (année tapée « 50 » dans le champ date de Chromium) → « 76 ans (918 mois) » ; `0024-…` donnerait 1924. **Attendu** : « Date de naissance invalide » (ou année < 1900 refusée). **Cause** : `src/moteur/age.ts:16-22` — `Date.UTC(y, …)` mappe 0–99 vers 1900–1999 et la vérification mois/jour ne contrôle pas l’année. **Correction** : vérifier `date.getUTCFullYear() === Number(m[1])` (ou utiliser `setUTCFullYear`) et borner l’année (≥ 1880).

### m2 — Combobox des conditions : comportements clavier incohérents
Reproduction (`#recherche-concept`) :
1. Taper `diab`, Échap (liste fermée), ↓ → la liste se rouvre sur la **2e** suggestion (« Diabète insulinodépendant ») ; la 1re est sautée.
2. Taper `xyzxyz`, ↓ → `actif` devient −1 (aucune option active, `aria-activedescendant` absent) ; il faut retaper pour revenir à 0.
3. Taper `rein`, Tab puis revenir dans le champ, Entrée → rien n’est ajouté (liste fermée, aucun retour).
4. Taper un seul espace → liste ouverte avec « Aucun terme du vocabulaire ne correspond ».
**Cause** : `src/composants/PanneauProfil.tsx:388-403` (↓ incrémente même quand la liste était fermée ; `Math.min(a+1, length-1)` = −1 si liste vide ; Entrée exige `ouvert`), `:429` (`texte` non rogné). **Correction** : à l’ouverture par ↓, garder `actif = 0` ; borner `actif` à `max(0, …)` ; Entrée avec texte et liste fermée = choisir la 1re suggestion (ou rouvrir) ; utiliser `texte.trim()` pour ouvrir la liste.

### m3 — Libellé du profil fictif conservé après modification du profil
Charger « 46 ans, maladie rénale chronique », mettre Âge `80`, ajouter « Grossesse en cours » → bandeau et synthèse : « Profil fictif : 46 ans, maladie rénale chronique (type non précisé) » à côté de « Âge : 80 ans » ; le sélecteur affiche toujours ce profil et son « À observer ». Capture : `demo-modifie-synthese.png`. **Cause** : `src/etat/consultation.tsx` (`demo` n’est remis à `null` que par `nouveauProfil`). **Correction** : à la première modification après chargement, remplacer par « Profil fictif modifié (à partir de : … ) » ou vider `demo` (en gardant la mention « fictif » si voulu) et remettre le sélecteur à vide.

### m4 — « ← Retour » de la page Passage quitte l’application sur un lien direct
Ouvrir `/passages/<id>` dans un nouvel onglet (lien direct ou favori) et cliquer « ← Retour » → `about:blank`. Après « Passage suivant » ×2, « ← Retour » ramène au passage précédent et non aux résultats. Capture : `retour-lien-direct.png`. **Cause** : `src/pages/PagePassage.tsx:30` (`naviguer(-1)` inconditionnel). **Correction** : si `window.history.state?.idx === 0` (pas d’historique interne), naviguer vers `/recherche` ; envisager `replace` pour précédent/suivant ou un lien explicite « Retour aux résultats ».

### m5 — Recherche composée uniquement d’espaces : page vide
`/recherche`, taper 3 espaces, Entrée → ni résultats, ni message, ni accueil (exemples et fiches disparaissent). **Cause** : `src/pages/PageRecherche.tsx` — `lancer` enregistre `saisie` non rognée ; `res` vaut `null` (texte vide après `trim`) et l’accueil n’est rendu que si `!recherche.texte`. **Correction** : `setRecherche({ texte: saisie.trim(), … })`.

### m6 — Retour navigateur sur la Recherche : pagination « Afficher plus » perdue
Chercher `vaccin`, « Afficher 20 passages de plus » (40 affichés), ouvrir un passage, Précédent du navigateur → 20 passages seulement ; la position de défilement restaurée (≈ 2 900 px) ne correspond plus au contenu. **Cause** : `PageRecherche.tsx` — `nombre` est un état local réinitialisé au montage. **Correction** : conserver `nombre` dans `EtatRecherche` (`src/etat/consultation.tsx`).

### m7 — 320 px : option « Inconnu » coupée et défilement horizontal de 8 px
1. 320 px, profil fictif « 46 ans, immunodépression documentée », carte COVID-19, ouvrir « Autres lignes de la fiche (2) » : la question à trois états déborde (« Inconnu » coupé à droite, `right = 344 px`). Capture : `mobile-320-question-coupee.png`. **Cause** : `src/styles/base.css:139` (`.options-3 { display:inline-flex; overflow:hidden }` sans retour à la ligne). **Correction** : `flex-wrap: wrap` ou options en colonne sous 360 px.
2. `/fiches`, `/fiches/:id`, `/couverture` : `scrollWidth = 328 px` > 320 (élément `.legende-apercu`, `right = 328`), contraire au DESIGN (« 320 px sans défilement horizontal »). Capture : `mobile-320-fiches-debord.png`. **Cause** : `src/styles/base.css:243` (`.legende-apercu` en `inline-flex` sans `flex-wrap`). **Correction** : `flex-wrap: wrap` / `min-width: 0`.

### m8 — Un identifiant de condition peut se retrouver dans l’URL
Profil « 46 ans, immunodépression », clic **milieu** (ou « Copier l’adresse du lien ») sur « Voir la ligne » → nouvel onglet `http://127.0.0.1:5201/#q-ac-vrs-L3-gcsh` (révèle « GCSH »). Contraire à « aucune donnée de profil dans l’URL ». **Cause** : `src/composants/PanneauProfil.tsx:138` (`href={#${q.ancre}}`), ancre construite par `ancreQuestion` (`src/composants/Resultats.tsx`). **Correction** : rendre un `<button>` (pas de `href`) ou une ancre opaque (index) sans identifiant de concept.

### m9 — Accords et typographie de l’âge et des dates
« 0 an révolus », « 1 an révolus », « 0 jour révolus », « 0 mois (0 jours, 0 semaines) », « révolus au 1 mars 2025 » (attendu « 1er mars »). **Cause** : `src/composants/PanneauProfil.tsx:268` (« révolus » fixe), `src/moteur/age.ts` `formatDuree`/`decrireAge` (pluriel seulement si n > 1 pour l’unité mais pas pour « révolus » ; « 0 jours »), `dateLisible` (`PanneauProfil.tsx:24-28`). **Correction** : accorder « révolu(s) » selon n ≥ 2 ; même règle pour jours/semaines ; remplacer `^1 ` par `1er `.

### m10 — Limites d’âge incohérentes selon l’unité
131 ans → « Valeur trop élevée », mais 50 000 jours (≈ 136 ans), 7 000 semaines (≈ 134 ans) et 1 600 mois (≈ 133 ans) sont acceptés ; en date de naissance, 1900-01-01 (126 ans) est accepté sans plafond. **Cause** : `src/moteur/age.ts` (`limites` par unité). **Correction** : dériver une seule borne (ex. 130 ans) et l’appliquer à toutes les unités et au mode date de naissance.

### m11 — Questions génériques « Préciser : … »
Profil « 46 ans, immunodépression documentée » : la précision affichée est « Préciser : Transplantation d’un organe plein » (les autres sont des questions). 44 concepts n’ont pas de `question` (ex. `transplantation_organe`, `vih`, `diabete`, `chsld`, `rpa`). **Cause** : `regles/concepts.json` ; repli `Vocabulaire.question` (`src/moteur/logique.ts:62-65`). **Correction** : rédiger les questions manquantes (au moins pour les concepts de type précision), ou un repli « La personne présente-t-elle : … ? ».

### m12 — Titre de document et bouton « +N autres »
1. Le `<title>` reste « Consultation du PIQ par profil » sur `/recherche`, `/fiches/hb`, page introuvable, etc. (historique, onglets et lecteurs d’écran ne distinguent pas les pages). **Cause** : `index.html:8`, aucun `document.title` par route. **Correction** : titre par page (« Fiche HB — Consultation du PIQ »…), sans donnée de profil.
2. Barre de contexte avec 7 éléments : « +2 autres » ne déplace pas le focus (il reste sur le bouton) car la cible `.selection` (`<ul>`) n’est pas focalisable. **Cause** : `src/pages/PageProfil.tsx:348-353,391`. **Correction** : viser le premier bouton/radio de `.selection` ou ajouter `tabIndex={-1}` à la liste.

---

## Suggestions

- **s1** — `/fiches/HB` (majuscules) → « Page introuvable » ; normaliser l’identifiant (`toLowerCase`) dans `src/pages/PageFiche.tsx` (`useParams`).
- **s2** — Après « Échap » dans la combobox, Entrée n’ajoute rien alors que l’aide indique « Entrée : ajouter comme présent » : préciser l’aide (« ↓ puis Entrée ») ou appliquer la correction m2.

---

## Top 5 à corriger en premier

1. **M1** — profil contradictoire (parent absent / enfant présent), repris tel quel dans la synthèse exportée.
2. **M2** — « asthme » + Entrée ajoute « Asthme assez grave… » (affirmation clinique non choisie, résultats modifiés).
3. **M4** — âge invalide présenté comme « Aucun passage trouvé avec ces critères », export d’une synthèse sans âge.
4. **M3** — raccourcis « Asthme » et « Travailleur de la santé » sans issue (aucune précision demandée).
5. **M5** — filtres de lecture qui se referment et perte de focus au clavier.
