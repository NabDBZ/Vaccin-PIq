# Assets sur mesure (v4)

Composants : `src/composants/icones/Icone.tsx`, `MarqueOutil.tsx`, `Illustrations.tsx` ; fichiers
`src/assets/marque-outil.svg`, `src/assets/favicon-outil.svg` et `public/favicon-outil.svg` (copie identique).
Planche : `captures/v4/assets/planche.png` (servie par `npx vite --port 5195` à `/src/composants/icones/apercu.html`,
capture à DSF 2). Zoom au pixel : `captures/v4/assets/planche-zoom.png` (`apercu.html?zoom` rendu à DSF 1,
agrandi 4× sans lissage).

API : `<Icone nom={NomIcone} taille?=20 epaisseur?=1.75 titre? />` (aria-hidden sans titre) ·
`<MarqueOutil variante?="complete"|"compacte" hauteur? titre? />` (compacte à `hauteur` ≤ 24 : variante optique
simplifiée, voir plus bas ; constante `SEUIL_MARQUE_SIMPLIFIEE`) ·
`<Illustration nom="accueil"|"aucun-resultat"|"calendrier-vide"|"synthese-prete" largeur?=240 />` ·
`<MotifFond motif?="points"|"graduations" intensite? fondu? />` (parent en position: relative) ·
`MOTIF_POINTS_URI`, `MOTIF_GRADUATIONS_URI` (valeurs `url(...)` pour background-image).

## Correspondance Lucide → icône sur mesure

| Lucide | Sur mesure |
|---|---|
| ShieldPlus (monogramme d’en-tête) | `<MarqueOutil variante="compacte">` |
| UserRound | profil |
| Search | recherche |
| BookOpen | fiches |
| Database | donnees |
| RotateCcw | reinitialiser |
| CalendarClock | calendrier-dose |
| History | historique |
| CircleCheck | ok |
| Clock | horloge |
| ArrowRight | fleche-droite (niveau « piste » : piste) |
| ArrowLeft | fleche-gauche |
| FlaskConical (mode d’essai) | essai |
| Info | info |
| SearchX | aucun-resultat |
| ClipboardList | liste |
| SlidersHorizontal | filtres |
| ChevronDown / ChevronRight | chevron-bas / chevron-droite |
| Check | coche (état encerclé : ok) |
| QuestionMark / CircleQuestionMark | question / a-preciser |
| ExternalLink | lien-externe |
| X | fermer |
| Minus | moins |
| CornerDownLeft | entree |
| Lock | cadenas |
| Copy | copier |
| FileDown | pdf |
| Pencil | modifier |
| Plus | ajouter |
| FileText | fiche |
| FileQuestion | fiche-introuvable |
| TriangleAlert | alerte |

Types de produit : vaccin, immunoglobulines, anticorps, test. États : ok, a-preciser, piste, alerte.
Catégories : grossesse, maladie-chronique, immunosuppression, rein, foie, coeur-poumon, diabete, voyage,
milieu-travail, milieu-vie, exposition. Jalons : nouveau-ne, nourrisson, enfant, ecole, adolescent, grossesse,
adulte, age-50, age-65, age-71-plus.

Ajouts v4.1 (groupe Interface) : intervalle, contre-indication, note, raccourci-clavier, profil-fictif.

## Révision v4.1 : lisibilité à 16 px

Chaque icône est vérifiée au pixel à 16, 20 et 24 px (`planche-zoom.png`). Principes : formes fermées et
silhouettes simples, au plus 2 ou 3 sous-éléments, détails internes ≥ 2 unités de la grille, mêmes trait (1.75)
et emprise (zone utile de 20) que le reste du jeu.

| Icône | Avant | Après |
|---|---|---|
| rein | haricot étroit + tige horizontale (lu comme un « G ») | haricot plus large, hile marqué, uretère qui descend en courbe |
| foie | triangle plat (lu comme un drapeau) | grand lobe droit arrondi, lobe gauche effilé, ligament falciforme |
| grossesse (catégorie et jalon) | traits ouverts ambigus | silhouette de profil, ventre arrondi, point au centre du ventre |
| coeur-poumon | cœur + tracé ECG (cardiaque seulement, trop chargé) | trachée, bronches, deux poumons et petit cœur plein entre les lobes |
| diabete | glucomètre minuscule + goutte de 3 px | glucomètre avec bandelette, goutte agrandie |
| exposition | cible + flèche (lu « objectif ») | agent infectieux à spicules + flèche de contact |
| anticorps | Y filiforme, graduations et point parasites | Y d'immunoglobuline, chaînes lourdes et légères parallèles |
| immunoglobulines | flacon générique | fiole (capsule, col, corps), 2 graduations et petit Y d'anticorps : « Ig » |
| test | tube avec graduations internes (lu « E ») | tube de prélèvement, niveau de liquide en aplat à 22 % |
| nouveau-ne | rectangle + tête (lu « biberon ») | bébé emmailloté : nacelle, visage dans le capuchon, pan replié |
| nourrisson | visage aux traits trop petits | visage agrandi, yeux plus gros, mèche nette, sourire plus large |
| adolescent | téléphone flottant illisible | silhouette, bras et téléphone tenu (écran + bouton) |

Nouvelles icônes : `intervalle` (double flèche au-dessus d'une réglette graduée), `contre-indication`
(cercle barré, distinct de `alerte`), `note` (feuillet à coin replié), `raccourci-clavier` (touches + barre
d'espace), `profil-fictif` (profil dans un anneau pointillé : profil d'exemple, jamais un vrai patient).

## Marque compacte et favicon

Le symbole est un « Q » en anneau glacier (#b5d1d8) sur tuile navy, dont le quart inférieur droit porte des
graduations radiales : c'est l'**éventail** qui termine le D du logo MDose, réinterprété autour de la queue du Q.
Aucun élément du lettrage MD n'est repris.

À 16 px, les 4 graduations de la version normale (1.5 de trait, 15° d'écart) se fondent en gris. Une **variante
optique** est donc utilisée à 24 px et moins (`MarqueOutil variante="compacte"` avec `hauteur` ≤ 24) et dans le
favicon : 2 graduations à 15° et 75° (trait 2.2), anneau de 3.4, pastille de 2. Avec la queue du Q à 45°,
l'éventail garde 3 rayons distincts dans un onglet.

Favicon : `public/favicon-outil.svg` est copié tel quel par Vite à la racine du build ; `index.html` le lie par
`<link rel="icon" href="/favicon-outil.svg" type="image/svg+xml">`, avec `<meta name="theme-color" content="#ffffff">`
(valeur de la marque). `src/assets/favicon-outil.svg` reste la source importable (planche) ; garder les deux
fichiers identiques.
