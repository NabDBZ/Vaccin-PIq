# Ergonomie, UX et accessibilité : principes appliqués à l'outil PIQ

*Recherche documentaire, décembre 2026. Public visé : professionnels de vaccination pressés (infirmières, pharmaciens, médecins), au poste ou sur tablette. L'outil doit aussi rester utilisable par une personne peu technophile, malvoyante, au clavier seulement ou sur un petit écran.*

---

## 1. Règles actionnables (16)

**R1. La vitesse passe avant tout.**
*Pourquoi :* dans les « Ten Commandments for Effective Clinical Decision Support » (Bates et coll., JAMIA 2003), la vitesse est le premier commandement et l'intégration au flux de travail le troisième. Une aide qui arrive trop tard, ou à contre-temps, est ignorée. <https://pmc.ncbi.nlm.nih.gov/articles/PMC264429/>
*Application :* les résultats se recalculent à chaque changement, sans bouton « Calculer ». Il n'y a ni écran de chargement ni assistant à étapes obligatoires. L'ordre de saisie suit l'entrevue : âge, puis conditions, puis précisions.

**R2. Divulgation progressive : l'essentiel d'abord, le détail sur demande.**
*Pourquoi :* NN/g montre que la divulgation progressive améliore l'apprentissage, l'efficacité et le taux d'erreur. Elle suppose toutefois un partage primaire/secondaire juste et un chemin évident vers le second niveau. <https://www.nngroup.com/articles/progressive-disclosure/>
*Application :* chaque produit affiche par défaut le verdict (code G/R/A), le libellé court du produit et une raison d'une ligne. Les lignes complètes du protocole, les références et les exceptions s'ouvrent au moyen d'un bouton « Détails » (patron *disclosure*). Un seul niveau de profondeur, jamais d'accordéon dans un accordéon.

**R3. Écrire des titres balayables (lecture « en gâteau étagé »).**
*Pourquoi :* le motif *layer-cake*, où l'œil saute de titre en titre, est le plus efficace pour balayer une page, à condition que les titres soient descriptifs. <https://www.nngroup.com/articles/layer-cake-pattern-scanning/> · <https://www.nngroup.com/articles/f-shaped-pattern-reading-web-content/>
*Application :* les groupes de résultats portent des titres-verdicts, par exemple « À administrer maintenant (3) », « À considérer (2) », « Non indiqué (14, replié) ». Le premier mot porte l'information. Rien d'important ne doit se trouver uniquement dans le corps du texte.

**R4. Au plus trois niveaux de hiérarchie typographique dans la zone de résultats.**
*Pourquoi :* la hiérarchie visuelle repose sur le contraste de taille, de graisse et de couleur. Si tout est mis en valeur, rien ne l'est (test du plissement d'yeux). <https://www.nngroup.com/articles/visual-hierarchy-ux-definition/> · <https://www.nngroup.com/videos/squint-test/>
*Application :* niveau 1 pour les titres de groupe (≈ 1,25 rem, gras), niveau 2 pour le nom du produit (1 rem, demi-gras), niveau 3 pour le texte et les métadonnées (0,875 à 1 rem, régulier, gris foncé ≥ 4,5:1). Pas de quatrième taille. Un seul gras par ligne.

**R5. Pas d'alerte sans action : éviter la fatigue d'alerte.**
*Pourquoi :* les alertes d'aide à la décision sont ignorées dans 46 à 96 % des cas. Les dérogations augmentent quand le volume croît et que la pertinence baisse. <https://medinform.jmir.org/2020/7/e15653/> · <https://pmc.ncbi.nlm.nih.gov/articles/PMC6748819/>
*Application :* il n'y a pas de bandeaux rouges permanents. Le rouge est réservé aux contre-indications du profil saisi, avec au plus une alerte en tête des résultats et le lien vers la ligne en cause. Les mises en garde génériques vont dans les détails. Pas de modale bloquante.

**R6. Codes G/R/A : la couleur ne doit jamais porter seule l'information.**
*Pourquoi :* WCAG 1.4.1 (usage de la couleur) et 1.4.11 (contraste non textuel ≥ 3:1). La couleur est un trait préattentif puissant, mais elle n'est pas perçue par tout le monde. <https://www.w3.org/WAI/WCAG22/Understanding/use-of-color> · <https://www.nngroup.com/articles/dashboards-preattentive/>
*Application :* chaque code est une pastille qui combine une icône de forme distincte, la lettre et un libellé visible au premier usage (« G – Gratuit », etc.). La légende reste accessible au même endroit sur tous les écrans (voir R13).

**R7. Garder le profil saisi visible au-dessus des résultats.**
*Pourquoi :* selon Baymard, un récapitulatif des filtres appliqués accélère la tâche et oriente l'utilisateur, et chaque élément doit pouvoir être retiré directement. <https://baymard.com/blog/how-to-design-applied-filters>
*Application :* une ligne de résumé fixe (*sticky*) en haut des résultats, du type « 65 ans · Diabète (présent) · Asplénie (inconnu) ✕ ». Chaque puce se retire d'un clic. Sur mobile, la ligne est repliable mais toujours présente.

**R8. Sélectionner une condition en au plus deux actions.**
*Pourquoi :* la loi de Hick veut que le temps de décision croisse avec le nombre de choix. Le patron *combobox* de l'APG permet de filtrer une longue liste au clavier. <https://lawsofux.com/hicks-law/> · <https://www.w3.org/WAI/ARIA/apg/patterns/combobox/>
*Application :* champ de recherche avec filtrage tolérant (accents, synonymes : « diabète », « DB2 »). **Entrée** coche « Présent », qui est l'état le plus fréquent. Présent, Absent et Inconnu sont des boutons segmentés modifiables ensuite. Les 8 à 10 conditions les plus fréquentes sont proposées en raccourcis sous le champ. Comportement APG : flèches, Entrée, Échap, `aria-expanded`, `aria-activedescendant`.

**R9. Ne jamais redemander une information connue.**
*Pourquoi :* WCAG 2.2 a introduit le critère 3.3.7 *Redundant Entry*. <https://www.w3.org/WAI/standards-guidelines/wcag/new-in-22/>
*Application :* les précisions sont demandées seulement si elles changent le résultat, et en contexte, juste sous la condition concernée. L'âge saisi est réutilisé partout (calendrier, synthèse). Le profil persiste pendant la session, en local, jusqu'à « Nouveau patient ».

**R10. Étiquettes au-dessus des champs et validation en ligne non prématurée.**
*Pourquoi :* NN/g recommande l'étiquette au-dessus du champ et déconseille le texte indicatif comme étiquette. Baymard recommande la validation en ligne, mais pas avant que l'utilisateur ait terminé sa saisie. <https://www.nngroup.com/articles/form-design-white-space/> · <https://baymard.com/blog/inline-form-validation>
*Application :* « Âge » et son unité (ans, mois, semaines) sont toujours visibles. Le message d'erreur s'affiche à la sortie du champ. Il est relié par `aria-describedby` et disparaît dès que la valeur est corrigée.

**R11. Proximité et regroupement plutôt que bordures partout.**
*Pourquoi :* la loi de proximité dit que des éléments proches sont perçus comme un groupe. Selon Material, des composants denses dans une grille aérée restent balayables. <https://lawsofux.com/law-of-proximity/> · <https://material.io/design/layout/applying-density.html>
*Application :* les produits d'un même groupe sont des lignes de liste séparées par un filet, sans cartes encadrées. On compte environ 8 px entre les lignes d'un groupe et 24 à 32 px entre les groupes. Les cartes sont réservées à de rares objets hétérogènes. NN/g les juge adaptées à la navigation exploratoire, pas à la recherche ciblée. <https://www.nngroup.com/articles/cards-component/>

**R12. Des cibles faciles à atteindre (Fitts, WCAG 2.5.8).**
*Pourquoi :* le critère 2.5.8 exige au moins 24 × 24 px CSS. Apple recommande 44 × 44 pt au toucher. <https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html> · <https://developer.apple.com/design/tips/> · <https://lawsofux.com/fitts-law/>
*Application :* 44 px minimum pour les boutons Présent/Absent/Inconnu, les puces du résumé et « Détails », en mode tablette comme sur poste. Les actions principales (« Exporter la synthèse », « Nouveau patient ») restent à portée de pouce, dans une barre fixe en bas sur tablette.

**R13. Aide et repères cohérents (WCAG 3.2.6, loi de Jakob).**
*Pourquoi :* l'aide doit être au même endroit d'une vue à l'autre. Les utilisateurs s'attendent à ce que l'outil fonctionne comme ceux qu'ils connaissent déjà. <https://www.w3.org/WAI/WCAG22/Understanding/consistent-help.html> · <https://lawsofux.com/jakobs-law/>
*Application :* le bouton « Légende et aide » se trouve toujours en haut à droite. La recherche fonctionne comme une recherche classique (loupe, ✕ pour effacer). Le logo ou le titre ramène à l'accueil.

**R14. Onglets pour les vues parallèles, divulgation pour les détails.**
*Pourquoi :* NN/g recommande les onglets pour quelques sections longues que l'on ne compare pas, et les accordéons pour de nombreuses sections courtes, surtout sur mobile. Sur ordinateur, des accordéons tous fermés donnent une page qui paraît vide. <https://www.nngroup.com/articles/tabs-used-right/> · <https://www.nngroup.com/videos/tabs-vs-accordions/> · <https://www.w3.org/WAI/ARIA/apg/patterns/tabs/>
*Application :* trois onglets au plus, « Produits », « Calendrier » et « Synthèse », selon le patron APG (flèches entre onglets, Tab vers le panneau). Le groupe « À administrer » est ouvert par défaut. Seul le groupe « Non indiqué » est replié.

**R15. Des tableaux seulement pour comparer, et lisibles sur petit écran.**
*Pourquoi :* sur mobile, seules deux colonnes verbeuses tiennent lisiblement. Fixer les en-têtes et laisser choisir un sous-ensemble rendent un grand tableau utilisable. <https://www.nngroup.com/articles/mobile-tables/> · <https://www.nngroup.com/articles/data-tables/>
*Application :* le calendrier est un vrai `<table>` (doses × âges) avec `<th scope>`. En dessous de 600 px, il se transforme en liste par dose. Les lignes du protocole sont du texte, pas des tableaux.

**R16. Une mesure de ligne et un interlignage confortables.**
*Pourquoi :* Baymard situe la longueur de ligne optimale entre 50 et 75 caractères. WCAG 1.4.12 exige que la page supporte un interlignage de 1,5 et un espacement de paragraphe de 2 fois la taille du texte. <https://baymard.com/blog/line-length-readability> · <https://www.w3.org/WAI/WCAG22/Understanding/text-spacing.html>
*Application :* texte de base à 16 px au minimum, interlignage de 1,5 et `max-width: 70ch` pour les textes du protocole. Sur grand écran, on remplit l'espace avec une seconde colonne (profil | résultats), pas avec des lignes de 150 caractères.

---

## 2. Parcours utilisateur cible

| # | Étape | Actions visées |
|---|-------|----------------|
| 1 | Arrivée : le curseur est déjà dans « Âge », et l'état vide explique en une phrase quoi faire | 0 |
| 2 | Saisir l'âge (« 65 » + Tab). Les résultats de base apparaissent tout de suite (R1) | 2 |
| 3 | Chercher une condition (« diab » + Entrée, qui coche Présent) | 2 par condition |
| 4 | Répondre aux précisions contextuelles s'il y en a (ex. « Insulinodépendant ? » Oui/Non) | 0 à 1 par précision |
| 5 | Lire « À administrer maintenant » : verdicts, codes G/R/A, prochaine dose | 0 (lecture) |
| 6 | Exporter ou copier la synthèse (bouton fixe) | 1 à 2 |

**Cibles mesurables :**
- Adulte de 65 ans sans condition : synthèse en ≤ 5 actions et **< 15 s**.
- Adulte de 65 ans avec diabète : ≤ 7 actions et **< 30 s**.
- Enfant de 18 mois avec calendrier : ≤ 6 actions et < 30 s, onglet « Calendrier » compris.
- Profil complexe (3 conditions + 2 précisions) : ≤ 14 actions et < 60 s.
- Patient suivant : « Nouveau patient » efface tout et ramène le focus dans « Âge » (1 action).

---

## 3. Check-list d'accessibilité spécifique

**Clavier**
- [ ] Tout le parcours de la section 2 se fait sans souris. L'ordre de tabulation suit l'ordre visuel : profil, résumé, résultats, actions.
- [ ] Un lien « Aller aux résultats » est le premier élément focalisable.
- [ ] Le focus est visible partout (contour ≥ 2 px, contraste ≥ 3:1) et n'est jamais caché par la barre fixe ou l'en-tête *sticky* (WCAG 2.4.11 ; `scroll-padding-top` égal à la hauteur de l'en-tête).
- [ ] La combobox, les onglets et les boutons « Détails » respectent l'APG (flèches, Entrée, Échap, Origine/Fin). Aucun piège au clavier.
- [ ] Présent/Absent/Inconnu forment un `radiogroup` (flèches à l'intérieur du groupe, Tab pour en sortir).

**Lecteur d'écran**
- [ ] Repères `header`, `main`, `aside` (profil) et `nav`. Hiérarchie h1 > h2 (groupes) > h3 (produits), sans saut.
- [ ] Une région `aria-live="polite"` annonce les changements de façon résumée (« 3 produits à administrer, 2 à considérer »), et non la liste complète.
- [ ] Les pastilles G/R/A ont un nom accessible complet (« Recommandé »), pas seulement la lettre.
- [ ] Les boutons de divulgation ont `aria-expanded` et `aria-controls`. Les tableaux ont `caption` et `th scope`.
- [ ] Les erreurs sont reliées par `aria-describedby` et ne s'appuient pas uniquement sur la couleur.

**Zoom et reflow**
- [ ] À 200 % de zoom, aucune perte d'information ni de fonction (WCAG 1.4.4).
- [ ] À 320 px CSS (400 %), une seule colonne sans défilement horizontal (1.4.10), sauf pour le tableau du calendrier, qui est alors converti en liste. <https://www.w3.org/WAI/WCAG22/Understanding/reflow>
- [ ] Les espacements de texte de WCAG 1.4.12 ne cassent pas la mise en page. Les unités sont en `rem` et `ch`, sans hauteur fixe sur les blocs de texte.
- [ ] Sur une petite hauteur d'écran (tablette en paysage), les éléments *sticky* occupent au plus 25 % de la hauteur visible.

**Contraste et couleurs**
- [ ] Texte ≥ 4,5:1 (gros texte ≥ 3:1). Bordures de champs, icônes G/R/A et focus ≥ 3:1.
- [ ] Mode sombre éventuel vérifié séparément.
- [ ] Le gris pâle est interdit pour le texte informatif, ce qui est une cause fréquente de l'effet « vide ».

**Mouvement et préférences système**
- [ ] `prefers-reduced-motion` : aucune animation de réordonnancement ni d'ouverture au-delà d'un fondu de moins de 150 ms (WCAG 2.3.3).
- [ ] Mode contraste élevé (`forced-colors: active`) : les pastilles et les états sélectionnés restent distinguables, ce qui exige des bordures réelles et pas seulement des fonds. Les icônes utilisent `currentColor`.
- [ ] `prefers-color-scheme` respecté si un thème sombre est proposé.

**Langue et contenu**
- [ ] `lang="fr-CA"`. Les abréviations sont expliquées au premier usage avec `<abbr title>` (ex. « VPH », « Pneu-C-20 »).
- [ ] Les libellés d'action sont des verbes (« Exporter la synthèse ») et non « OK » ou « Valider ».

---

## 4. Pourquoi l'outil paraît « vide et surchargé » à la fois, et comment corriger

Les deux impressions coexistent quand **l'espace et l'information sont mal répartis**. Il y a trop de blanc entre des éléments sans relation et trop d'éléments de même poids dans les zones actives.

| Symptôme | Cause probable | Correction |
|----------|----------------|------------|
| **Vide** : grandes zones blanches, état initial muet | État vide sans contenu. Accordéons fermés sur ordinateur (NN/g). Colonne étroite au centre d'un écran large | État initial utile : consigne en une phrase et raccourcis vers les conditions fréquentes. Mise en page en 2 colonnes à partir de 1024 px (profil 360 px, résultats flexibles). Groupe principal ouvert par défaut (R14) |
| **Surchargé** : tout est encadré, coloré ou en gras | Chaque produit dans une carte bordée avec ombre. Badges multiples. 4 ou 5 tailles de texte. Rouge et orange utilisés en décoration | Listes avec filets plutôt que cartes (R11). 3 niveaux typographiques (R4). Couleur réservée au sens G/R/A et à une seule alerte (R5, R6). Une seule action primaire colorée par écran |
| **Pas de rythme** : espacements arbitraires | Marges uniformes ou aléatoires, sans relation avec le regroupement | Échelle d'espacement de base 4 ou 8 (4, 8, 16, 24, 32, 48). Petit à l'intérieur d'un groupe, grand entre les groupes (règle « intérieur < extérieur ») |
| **Pas de hiérarchie** : l'œil ne sait pas où commencer | Les titres ont le même poids que le texte. Le verdict est enfoui | Titres-verdicts en tête (R3). Résumé du profil fixe (R7). Le niveau « À administrer » visuellement dominant, « Non indiqué » replié et en gris foncé |
| **Bruit** : lignes du protocole intégrales, avertissements répétés | Tout est affiché d'emblée | Divulgation progressive : verdict, puis raison, puis texte intégral (R2) |
| **« Pas intéressant »** | Interface générique sans repère de domaine | Densité « confortable » sur tablette et « compacte » sur poste (Material). Icônes de forme pour G/R/A. Synthèse soignée, prête à imprimer : c'est le livrable visible |

**Test de validation rapide :** plisser les yeux sur une capture (*squint test*). On doit distinguer en moins de 2 secondes 1) le profil, 2) le groupe « À administrer » et 3) le bouton d'export, et rien d'autre ne doit attirer l'œil. Pour un outil opérationnel, le but n'est pas l'exploration mais une information consommée vite, avec un minimum d'interaction (NN/g, dashboards). <https://www.nngroup.com/articles/dashboards-preattentive/>

---

### Sources principales
- NN/g : progressive disclosure, layer-cake, F-pattern, visual hierarchy, cards, tabs, mobile tables, data tables, forms, dashboards (liens dans le texte).
- Baymard : applied filters, inline validation, line length.
- W3C : What's new in WCAG 2.2 <https://www.w3.org/WAI/standards-guidelines/wcag/new-in-22/> ; APG combobox, tabs, disclosure <https://www.w3.org/WAI/ARIA/apg/patterns/>.
- Laws of UX <https://lawsofux.com/> ; Material density ; Apple design tips.
- Bates et coll. 2003 (JAMIA) ; revue systématique sur les dérogations aux alertes (JMIR Med Inform 2020) ; Hussain et coll. 2019 (JAMIA).
