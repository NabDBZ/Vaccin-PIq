# Assets sur mesure (v4)

Composants : `src/composants/icones/Icone.tsx`, `MarqueOutil.tsx`, `Illustrations.tsx` ; fichiers
`src/assets/marque-outil.svg`, `src/assets/favicon-outil.svg`. Planche : `captures/v4/assets/planche.png`
(servie par `npx vite --port 5210` à `/src/composants/icones/apercu.html`).

API : `<Icone nom={NomIcone} taille?=20 epaisseur?=1.75 titre? />` (aria-hidden sans titre) ·
`<MarqueOutil variante?="complete"|"compacte" hauteur? titre? />` ·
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
