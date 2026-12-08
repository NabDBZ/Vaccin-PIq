# 03 — Direction artistique et système visuel

*Recherche du 8 décembre 2026. Objectif : donner à l’outil de consultation du PIQ une identité graphique propre, sobre, crédible en santé et très lisible, sans imiter une organisation réelle ni faire de requête externe à l’exécution.*

Diagnostic du rendu actuel (`src/styles/tokens.css`) : la palette est correcte mais **sans parti pris**. Le gris-bleu froid est partout, il n’y a pas de couleur signature et la police est celle du système. « À consulter » (`--piste`) et le code R reprennent la couleur des liens (`--accent`), et le vert de G est celui de « correspond ». Il en résulte une impression à la fois **vide** (pas de point d’ancrage visuel) et **surchargée** (beaucoup de pastilles de même poids, qui se ressemblent).

---

## 1. Références et ce qu’on en retient

| # | Référence | Ce qu’on retient |
|---|---|---|
| 1 | **Linear**, « How we redesigned the Linear UI » — https://linear.app/now/how-we-redesigned-the-linear-ui | Le thème se dérive de trois paramètres (base, accent, contraste) en **LCH**, un espace perceptuellement uniforme, au lieu de 98 variables. Inter Display sert aux titres et Inter au reste. Un thème « contraste élevé » est généré automatiquement. |
| 2 | **Stripe**, « Designing accessible color systems » — https://stripe.com/blog/accessible-color-systems | Les teintes sont construites dans un espace perceptuel (CIELAB) pour que chaque palier ait **le même contraste d’une teinte à l’autre**. Les états sémantiques deviennent alors interchangeables sans surprise de lisibilité. |
| 3 | **Radix Colors**, « Understanding the scale » — https://www.radix-ui.com/colors/docs/palette-composition/understanding-the-scale | Échelle en 12 paliers, chacun avec un usage : 1–2 fonds, 3–5 composants, 6–8 bordures, 9–10 aplats, 11 texte secondaire, 12 texte principal. C’est le modèle à suivre pour nommer nos jetons. |
| 4 | **Material 3 / HCT** — https://developer.android.com/design/ui/mobile/guides/styles/color | Palettes tonales : le primaire est au ton 40 en thème clair, et chaque rôle a son pendant « on- » (conteneur / texte sur conteneur). Ce couplage est utile pour nos tags. |
| 5 | **Tailwind v4, palette OKLCH** — https://tailwindcss.com/docs/colors | Palette de 50 à 950 en OKLCH. C’est un bon répertoire de départ, à transcrire en hex pour notre CSS. |
| 6 | **Adobe Leonardo** — https://github.com/adobe/leonardo | Génère des couleurs à partir d’un **ratio de contraste cible** sur un fond donné. On peut s’en servir hors ligne pour régénérer la palette si le fond change. |
| 7 | **APCA / ARC (Readtech)** — https://a11yreadtech.github.io/ARC/ | Lc 75 minimum pour le texte courant (Lc 90 préféré), Lc 60 pour le texte non courant. Ce critère complète WCAG 2 (4,5:1), qui juge mal les gris moyens. |
| 8 | **NHS Service Manual, couleur** — https://service-manual.nhs.uk/design-system/styles/colour | Référence santé publique : peu de couleurs, chacune avec un rôle strict, un focus jaune très visible et des liens soulignés. C’est crédible parce que c’est prévisible. |
| 9 | **One Medical, charte** — https://www.onemedical.com/brand-guidelines/ | Une **sarcelle signature** distingue la marque dans un univers santé saturé de bleu. Palette volontairement restreinte, typographie humaniste. |
| 10 | **Vercel Geist** — https://vercel.com/geist | Neutres très maîtrisés, contraste élevé, une seule famille typographique déclinée, chiffres à chasse fixe pour les données. |
| 11 | **Doctolib, système Oxygen** — https://medium.com/doctolib/design/home | Composants « atomes » sans logique métier et modules métier construits par-dessus. La crédibilité tient à une cohérence rigoureuse plus qu’à l’ornement. |
| 12 | **Smashing, « Designing for colorblindness »** — https://www.smashingmagazine.com/2024/02/designing-for-colorblindness/ | Ne jamais coder l’information par la couleur seule : ajouter forme, icône et libellé. Éviter les paires vert/rouge qui ne diffèrent que par la teinte. |

**Ce qui rend ces interfaces attrayantes** :

- **Une couleur signature** utilisée avec parcimonie (environ 5 % de la surface), sur des neutres légèrement teintés plutôt que gris purs.
- **Une seule police**, déclinée en 3 graisses, avec une vraie hiérarchie de tailles (rapport ≥ 1,25 entre niveaux).
- **Des surfaces à deux ou trois niveaux** au maximum, séparées par la valeur (fond/surface) plus que par des bordures.
- **Des chiffres tabulaires** dans les données.
- **Des icônes au trait**, homogènes.
- **Des micro-interactions discrètes** (120–180 ms, survol et dépliage).

L’attrait vient de la **retenue cohérente**, pas de la décoration.

**Iconographie libre (versions vérifiées sur le registre npm)** :

| Paquet | Version | Licence | Caractéristiques |
|---|---|---|---|
| `lucide-react` | 1.89.0 | ISC | Arborescence élaguée à l’import, trait réglable (`strokeWidth`) |
| `@tabler/icons-react` | 3.56.0 | MIT | Plus de 5 000 icônes, trait de 2 px |
| `@phosphor-icons/react` | 2.1.10 | MIT | 6 graisses, plus expressif |

Recommandation : **Lucide**, avec un trait de 1,75 et des tailles de 16 ou 20 px, `aria-hidden` systématique quand un libellé accompagne l’icône. Usage limité à quatre cas : états, actions (copier, imprimer, ouvrir la source), navigation, et repères de la frise. Aucune icône décorative dans le texte clinique.

**Polices (registre npm, toutes sous OFL-1.1, version 5.3.x)** : `@fontsource-variable/inter`, `@fontsource-variable/source-sans-3`, `@fontsource-variable/public-sans`, `@fontsource-variable/ibm-plex-sans`, `@fontsource-variable/atkinson-hyperlegible-next`, `@fontsource-variable/figtree`. Les fichiers woff2 sont copiés dans le bundle par Vite, donc aucune requête externe. Importer uniquement les sous-ensembles `latin` et `latin-ext` (accents français, « œ », « É »).

---

## 2. Trois directions artistiques

Les ratios ont été calculés par script (luminance relative WCAG 2.x et APCA 0.0.98G). Format : **WCAG / Lc APCA**.

### Direction A — « Registre »

**Intention** : l’instrument de précision, façon Linear ou Stripe. Neutres froids, indigo profond, bordures fines, densité élevée. Le ressenti visé est celui d’un outil pro, net et rapide.

| Rôle | Hex | Contraste |
|---|---|---|
| Fond | `#F6F7F9` | — |
| Surface / surface 2 | `#FFFFFF` / `#F0F2F5` | — |
| Ligne / bordure de contrôle | `#E3E6EB` / `#8A93A0` | contrôle 3,11:1 |
| Texte / doux / pâle | `#111827` / `#4B5563` / `#5F6773` | 17,7:1 · 7,6:1 · 5,3:1 sur fond |
| Primaire (liens, actions) | `#3A45C4` | 7,4:1 / Lc 85 (blanc dessus : 7,4:1) |
| Focus | `#C2410C` (anneau 2 px) | 5,2:1 |
| ✓ Correspond | `#0F6E4B` sur `#E6F4EE` | 5,5:1 / Lc 72 |
| ? À préciser | `#8A4B00` sur `#FDF1DC` | 6,1:1 / Lc 75 |
| → À consulter | `#6339B0` sur `#F1ECFB` | 6,6:1 / Lc 76 |
| ! Alerte, code à clarifier | `#B4232F` sur `#FDECEE` | 5,7:1 / Lc 72 |
| G / R / A (lettre blanche sur aplat) | `#0F6E4B` / `#1F5FAD` / `#5B5F66` | 6,3 · 6,4 · 6,4:1 |

- **Police** : `@fontsource-variable/inter` (`font-feature-settings: "tnum", "cv11"` dans les données).
- **Formes** : rayons de 6 px pour les contrôles et 8 px pour les cartes. Ombre `0 1px 2px rgb(17 24 39 / .06)` seulement sur les éléments flottants.
- **Icônes** : Lucide, trait de 1,5.

### Direction B — « Sarcelle clinique »

**Intention** : la santé humaine et posée, dans l’esprit de One Medical ou d’une bonne application de soins. Fond papier légèrement chaud, sarcelle signature qui se distingue du « bleu institutionnel », typographie humaniste. Le ressenti visé est d’être **rassurant, clair et soigné**.

| Rôle | Hex | Contraste |
|---|---|---|
| Fond (papier) | `#F6F5F1` | — |
| Surface / surface 2 | `#FFFFFF` / `#EDEBE5` | texte sur surface 2 : 13,5:1 |
| Ligne / bordure de contrôle | `#E2E0D9` / `#7A878D` | contrôle 3,7:1 |
| Texte / doux / pâle | `#14232B` / `#46555E` / `#5B6870` | 14,8:1 · 7,1:1 · 5,3:1 sur fond |
| Primaire | `#0B6B6F` (survol `#075357`, pâle `#E3F2F1`) | 6,3:1 / Lc 81 ; sur fond 5,8:1 |
| Focus | `#B4530A` (anneau 2 px, décalé de 2 px) | 5,0:1 |
| ✓ Correspond | `#1C6B33` sur `#E7F3E8` | 5,7:1 / Lc 73 |
| ? À préciser | `#8F4A00` sur `#FDF0DB` | 5,9:1 / Lc 74 |
| → À consulter | `#4B48B0` sur `#EEEDFA` | 6,4:1 / Lc 75 |
| ! Alerte, code à clarifier | `#B0262C` sur `#FCEBEA` | 5,8:1 / Lc 72 |
| G / R / A (lettre blanche sur aplat) | `#1C6B33` / `#1E5A9E` / `#6A5A3E` | 6,6 · 7,0 · 6,7:1 |
| G / R / A (version pâle) | sur `#E7F3E8` / `#E6EFF9` / `#F1EDE4` | 5,7 · 6,0 · 5,7:1 |

- **Police** : `@fontsource-variable/source-sans-3`. Humaniste, excellents accents, chiffres tabulaires (`tnum`), graisses de 200 à 900. Sa hauteur d’x étant modeste, le corps passe à **17 px**.
- **Formes** : rayons de 8 px pour les contrôles, 12 px pour les cartes et la pilule pour les tags. Ombres « papier » : `0 1px 0 rgb(20 35 43 / .04), 0 1px 3px rgb(20 35 43 / .06)` au repos et `0 8px 24px rgb(20 35 43 / .10)` pour le flottant.
- **Icônes** : Lucide, trait de 1,75. Un seul motif graphique propre à l’outil : un **filet sarcelle de 3 px** en haut de l’en-tête et à gauche du produit sélectionné.

### Direction C — « Hyperlisible »

**Intention** : l’accessibilité d’abord, dans la lignée du NHS ou d’un service public numérique, mais sans aucune charte réelle. Blanc pur, noir quasi pur, bleu franc, bordures de 2 px, focus jaune. Le ressenti visé est d’être **robuste, sans ambiguïté et utilisable par tous**.

| Rôle | Hex | Contraste |
|---|---|---|
| Fond / surface / surface 2 | `#FFFFFF` / `#FFFFFF` / `#F3F4F6` | — |
| Bordure de contrôle | `#5E6672` | 5,8:1 |
| Texte / doux | `#0B0C0E` / `#3D4450` | 19,6:1 · 9,8:1 |
| Primaire | `#1648B5` | 8,0:1 / Lc 87 |
| Focus | fond `#FFD23F` + soulignement `#0B0C0E` | 13,6:1 |
| ✓ Correspond | `#00703C` sur `#E5F3EB` | 5,4:1 / Lc 71 |
| ? À préciser | `#8A4300` sur `#FFF1D6` | 6,5:1 / Lc 77 |
| → À consulter | `#5B2DA0` sur `#F0EAFA` | 7,7:1 / Lc 79 |
| ! Alerte | `#C0181F` sur `#FCE9EA` | 5,3:1 / Lc 68 |
| G / R / A | `#00703C` / `#1648B5` / `#3D4450` | sur pâle : 5,4 · 6,9 · 8,4:1 |

- **Police** : `@fontsource-variable/atkinson-hyperlegible-next`. Vérifier la présence de `tnum` ; sinon, utiliser `@fontsource/atkinson-hyperlegible-mono` pour les colonnes de chiffres.
- **Formes** : rayon de 4 px partout, aucune ombre (bordures uniquement).
- **Icônes** : Tabler, trait de 2.

**Daltonisme (les trois directions)** : les quatre états sont répartis sur vert, ambre, violet et rouge, avec des luminances proches. La distinction repose donc sur **l’icône et le mot**, jamais sur la teinte seule :

- ✓ coche dans un cercle pour « correspond » ;
- ? point d’interrogation pour « à préciser » ;
- → flèche pour « à consulter » ;
- triangle pour l’alerte.

« À consulter » quitte le bleu des liens pour un **violet** : on ne le confond plus avec un élément cliquable. Les codes G, R et A sont des **carrés-lettres pleins**, alors que les états sont des **tags pâles avec icône**. La forme sépare ainsi les deux familles, même en niveaux de gris.

---

## 3. Recommandation : direction B, « Sarcelle clinique »

1. **Elle répond au reproche « pas de graphisme défini »** : sarcelle + papier chaud + humaniste forme une identité reconnaissable dès la première seconde. A ressemble à n’importe quel SaaS ; C est irréprochable mais austère.
2. **Elle est crédible en santé sans évoquer d’institution** : elle n’emprunte ni le bleu gouvernemental ni le fleurdelisé, et le vert-bleu reste associé au soin.
3. **Ses contrastes sont tous AA**, et la plupart sont proches de Lc 75 en APCA pour le texte des tags.
4. **Elle libère le bleu** pour R et le violet pour « à consulter », ce qui règle les collisions actuelles.

On emprunte à C trois éléments : focus très épais (anneau de 2 px + décalage), soulignement permanent des liens et mode « contraste élevé » via `@media (prefers-contrast: more)` (texte `#0B0C0E`, bordures `#5E6672`). À A, on emprunte la densité des tableaux et les chiffres tabulaires.

---

## 4. Règles de composition (direction B)

**Grille et espacement**

- Unité de 4 px. Jetons d’espacement : 4, 8, 12, 16, 24, 32, 48.
- Gabarit de 1 200 px maximum : colonne profil de 340 px, collante, et colonne résultats fluide, avec une gouttière de 32 px.
- Sous 900 px, une seule colonne, avec le résumé du profil replié en tête.
- Le texte du PIQ est limité à 68 ch.

**Échelle typographique** (rapport ≈ 1,25, interligne 1,5 pour le corps et 1,2 pour les titres) :

| Usage | Taille | Graisse |
|---|---|---|
| Métadonnées | 14 px | — |
| Corps | 17 px | 400 |
| Titres de carte (h3) | 20 px | 600 |
| Titres de section (h2) | 25 px | 600 |
| Titre de page | 31 px | — |

**En-tête**

- 56 px de haut, fond surface, filet sarcelle de 3 px en haut.
- À gauche : un monogramme abstrait (seringue ou goutte stylisée Lucide dans un carré sarcelle à rayon de 8 px), puis le nom de l’outil et la date d’édition en `tnum`.
- À droite : Recherche, Nouveau profil, Imprimer.
- Le bandeau « Mode d’essai » est pleine largeur sous l’en-tête, sur fond `#FDF0DB`, avec une bordure gauche de 4 px `#8F4A00`.

**Cartes produit**

- Surface blanche, rayon de 12 px, ombre papier, padding de 20/24 px, **un seul niveau de boîte**.
- Hiérarchie interne :
  1. ligne de titre (sigle en sarcelle 600, nom, type en texte doux) ;
  2. ligne d’état (un seul tag d’état et les carrés G/R/A) ;
  3. motif principal en une phrase ;
  4. lignes du PIQ séparées par des filets `#E2E0D9`, avec le détail dans un `<details>`.
- L’état est rappelé par une **bordure gauche de 3 px** à la couleur de l’état.

**Tags**

- Deux familles seulement :
  - les **états** : pilule pâle, icône de 14 px, libellé à 14 px en graisse 600 ;
  - les **codes PIQ** : carré de 22 px, lettre blanche sur aplat, suivi du mot en texte doux.
- « Code à clarifier » : carré à bordure pointillée `#B0262C` sur fond `#FCEBEA`.
- Au plus **3 tags** par ligne visible ; les autres passent dans le détail.

**Tableaux**

- En-tête collant sur fond `#EDEBE5`, texte de 14 px en graisse 600, sans majuscules forcées.
- Lignes de 44 px minimum, filets horizontaux uniquement, chiffres et âges en `tnum` alignés à droite.
- Zébrage léger `#FAF9F6` au-delà de 8 lignes.
- Défilement horizontal dans un conteneur `role="region"`, avec un libellé et une ombre de bord pour signaler le débordement.

**Frise de calendrier**

- Axe horizontal des âges (2 mois → adulte) : rail de 2 px `#E2E0D9`.
- Chaque visite est une pastille de 12 px (aplat sarcelle si la dose correspond au profil, contour seul sinon), avec l’étiquette d’âge en dessous (14 px, `tnum`).
- Les vaccins de chaque visite sont empilés sous forme de sigles compacts.
- Repère « âge actuel » : un trait vertical en pointillé `#B4530A` avec le libellé.
- En mobile, la frise devient une liste verticale. Elle est toujours doublée d’une liste lisible par les lecteurs d’écran.

**États vides**

- Une icône Lucide de 32 px en `#7A878D`, un titre neutre (« Aucun passage trouvé avec ces critères. »), une phrase d’aide et une action (« Modifier le profil »).
- Pas d’illustration, pas d’humour, jamais de formulation qui laisserait croire qu’aucun vaccin n’est requis.

**Mouvement**

- 150 ms `ease-out` sur le survol, le dépliage et l’apparition des résultats.
- Désactivé avec `prefers-reduced-motion`.

**Impression** (`@media print`)

- Fond blanc, texte `#000`, ombres et fonds pâles supprimés.
- Les états gardent l’icône et le mot, avec une bordure de 1 px au lieu du fond.
- Les carrés G/R/A deviennent une lettre en gras dans un contour.
- Tous les `<details>` sont ouverts ; les URL des liens sources sont affichées après le libellé (`a::after { content: " (" attr(href) ")" }`).
- En-tête réduit au nom de l’outil, à la date d’édition et à la date d’impression ; `break-inside: avoid` sur les cartes ; corps de 11 pt.

---

*Limite de la recherche : fontsource.org était inaccessible depuis cette session. Les noms et licences des paquets ont été vérifiés directement sur le registre npm (`npm view`). Ratios calculés localement ; à revérifier dans le navigateur après intégration.*
