# Identité visuelle MDose AI : relevé et traduction pour l'outil PIQ

> Relevé du 2026-12-08, fait directement sur https://www.mdose.ai (HTML, CSS compilées, images de marque, rendu Chromium).
> Toutes les valeurs ci-dessous viennent du code du site, sauf celles marquées **(proposé)**.

## 1. Sources consultées

| Source | Statut | Ce qui a été lu |
|---|---|---|
| `https://mdose.ai/` | 200, redirige vers `https://www.mdose.ai/` | HTML de l'accueil FR (`lang="fr-CA"`), métadonnées, JSON-LD |
| `/assets/index-Csck9bWB.css` (43 Ko, Tailwind v4.3.1 et CSS maison) | 200 | Variables `:root`, `@font-face`, composants |
| `/contact.css` | 200 | Boîte de dialogue de contact |
| `/fr/validation-logicielle/` et `/seo-pages.css` | 200 | Jetons des pages internes (mêmes couleurs, autres noms de variables) |
| `/mdai-icon.png` (1201², icône ronde), `/brand/wordmark-navy.png`, `/brand/wordmark-white.png` (3484×1302), `/og/mdose-fr.png` (1200×630), `/favicon.ico` | 200 | Logos raster. **Aucun logo SVG public** (`/brand/*.svg` renvoie 404) |
| `/favicon.svg` | 200 | **Ignoré** : c'est le logo Vite par défaut (violet `#863bff`), un reste du gabarit, non lié par le HTML |
| `site.webmanifest`, `manifest.webmanifest` | 404 | Pas de manifest. `manifest.json` : délai dépassé |
| `/robots.txt`, `/sitemap.xml` | 200 | Plan du site : accueil, services, réalisations, Biomed, validation, pages régionales FR/EN |
| `<meta name="theme-color">` | `#ffffff` | |
| Recherche web « MDose.ai » (avant l'ouverture du réseau) | Rien d'utile | Homonymes (MyDose.ai, Dosed AI…) **sans lien** avec MDose AI |

Raison sociale : **Solutions MDose inc.**, Montréal, entreprise québécoise détenue à 100 % par des pharmaciens. Le site est bilingue (fr-CA par défaut, en-CA).

Fichiers conservés dans `docs/marque/sources/` : `mdai-icon.png`, `wordmark-navy.png`, `wordmark-white.png`, `og-mdose-fr.png`, `favicon.ico`, `accueil-fr.html`, `index-Csck9bWB.css`, `contact.css`.
Captures (Chromium 1440×900, DSF 1) dans `docs/marque/captures/` : `01-accueil-hero.png`, `02-expertises-cartes.png`, `03-produits-illustrations.png`, `04-section-sombre.png`.

## 2. Identité relevée

### 2.1 Palette (valeurs exactes du CSS)

Variables déclarées dans `:root` de `index-*.css` :

| Variable | Hex | Rôle observé |
|---|---|---|
| `--navy` | **`#001449`** | Couleur de marque : texte principal, logo, bouton primaire, sections sombres. Fond de l'icône ronde |
| `--blue` | **`#084a91`** | Bleu secondaire : survol des boutons, surtitres (eyebrow), liens d'appui, début des dégradés |
| `--sky` | **`#2291d1`** | Accent : survol des liens, points d'état, anneau de focus, fin des dégradés |
| `--pale` | `#eef6fa` | Fond bleuté pâle (visuel du hero) |
| `--line` | `#dae4ed` | Bordures et filets |
| `--muted` | `#536579` | Texte secondaire |

Couleurs complémentaires en dur dans le CSS :
- Fonds de section : `#f7fafc` (bande des secteurs, survol des cartes), `#f1f6fa` (section produits, champs), `#ffffff` (page).
- Logo secondaire : **`#b5d1d8`** (bleu-gris glacier des lettres sur l'icône ronde, aussi utilisé pour `::selection`).
- Texte sur fond navy : `#8cccf1` / `#92cdef` (surtitres), `#b5c8e0`, `#c2d6e9`, `#aabed7` (paragraphes), filets `#ffffff24`.
- Teintes d'illustration produit : PharmaTEK `#e4eef9` et carrés `#94bce6` → `#2287bf` → `#084a91` ; Loi 67 `#e5f3f4` et sarcelle `#167887` ; IRMA `#eaedf9` et indigo `#4f63c9`.
- Gris tertiaires : `#8b9cae`, `#758399`, `#6c7a8c`. **Ils échouent en texte** (voir la section 3).
- Pages internes (`seo-pages.css`) : `--ink:#001449`, `--graphite:#084a91`, `--brass:#2291d1`, `--line: rgb(0 20 73 / .13)`, `--radius: .65rem`, `--shadow: 0 24px 70px rgb(0 20 73 / .08)`.

Mode : **clair uniquement**. Pas de `prefers-color-scheme`. Le « sombre » n'existe que par sections pleines navy. `prefers-reduced-motion` est géré.

### 2.2 Dégradés signature
- Titre h1, deuxième ligne (« Pour la pharmacie. ») : `linear-gradient(100deg, #084a91, #2291d1)` appliqué en texte détouré (`background-clip:text`).
- Bloc noyau du hero (le logo y est posé) : `linear-gradient(135deg, #084a91, #001449 80%)`, rayon 25 px, rotation de −7°.
- Bandeau d'appel à l'action : `linear-gradient(110deg, #001449 25%, #084a91 100%)`.
- Visuel du hero : `radial-gradient(at 65% 35%, #fff 0%, #eef6fa 48%, #ddebf3 100%)`.
- Panneau des pages internes : `radial-gradient(at 100% 0, #cbe7f8, transparent 80%), #f3f8fb`.
- Image OG : barre de 6 px en bas, dégradé horizontal navy → sky, et halo bleu pâle en haut à droite.

### 2.3 Typographie
| Usage | Police | Détails |
|---|---|---|
| Titres h1 à h4, grands chiffres, phrases-vitrines | **Bricolage Grotesque** (auto-hébergée `/fonts/bricolage-grotesque.woff2`, variable 200–800, nommée `Bricolage`) | Graisse **550**, `letter-spacing: -0.03em` (h1 : −0.04em), interligne 1.03 (h1) à 1.16. h1 `clamp(50px, 5.5vw, 78px)`, h2 `clamp(34px, 3.7vw, 52px)`, h3 de cartes 24–32 px |
| Texte courant, interface | **Roboto** (auto-hébergée, TTF 400/500/700) | Corps 13–17 px, interligne **1.75–1.85** (très aéré), boutons 14 px/500 |
| Surtitres (eyebrow) | Roboto | **10 px, majuscules, `letter-spacing: .13em`**, `#084a91`, souvent numérotés « 01 / NOS EXPERTISES » |
| Logo | Lettrage condensé très gras, sur mesure | Ce n'est pas Bricolage. Le logo se réutilise en image, il ne se recompose pas |

Équivalents Fontsource : les deux polices sont **libres** (Bricolage Grotesque en OFL, Roboto en Apache 2.0) et peuvent être embarquées localement :
`@fontsource-variable/bricolage-grotesque` et `@fontsource/roboto` (ou `@fontsource-variable/roboto`). Aucun substitut n'est nécessaire.

### 2.4 Formes, bordures, ombres
- Rayons : boutons **6 px** ; cartes produit **6 px** ; étiquettes **3 px** ; nœuds du hero 7 px ; visuel du hero 10 px ; panneaux 12 px ; boîte de dialogue 14 px ; objets illustrés 10–12 px ; noyau du hero 25 px ; puces et pastilles numérotées 50 %. Globalement, **des rayons petits et nets**, pas de pilule.
- Bordures : **1 px `#dae4ed`** partout. La grille des services est un **tableau de filets** : cellules bordées, sans espace ni ombre.
- Ombres très légères et teintées navy :
  - bouton au survol `0 8px 20px #00144915` ;
  - carte au survol `0 15px 25px #00144909` ;
  - nœuds `0 7px 20px #00144909` ;
  - objets illustrés `4px 9px 10px #084a9120` ;
  - boîte de dialogue `0 30px 100px #00144930`.
- Verre : en-tête collant `#ffffffed` avec `backdrop-filter: blur(18px)` ; fond de la boîte de dialogue `#00144980` avec flou de 5 px.
- Focus : `outline: 3px solid #2291d1; outline-offset: 5px`.

### 2.5 Composants
- **Bouton primaire** : fond navy, texte blanc, rayon 6 px, hauteur 54 px (petit : 44 px), padding 18×25. Au survol, fond `#084a91`, translation de −2 px et ombre douce. **Bouton clair** sur fond sombre : blanc, texte navy, survol `#e5f3fc`. **Lien texte** : 14 px/500, survol sky, sans soulignement.
- **Cartes services** : cellules d'une grille en 3 colonnes séparées par des filets. Chacune porte un numéro « 01 » (10 px, `#8b9cae`), un titre Bricolage de 24 px, un texte muted, des étiquettes de 9 px bordées et un `<details>` « Voir les livrables » avec un chevron Lucide. Au survol, fond `#f7fafc`.
- **Cartes produits** : carte blanche bordée (rayon 6 px). La zone d'illustration de 210 px a un fond teinté propre au produit. Au survol, la carte monte de −5 px.
- **Étapes et jalons** : filet supérieur, numéro, titre. Sur fond navy, pastilles rondes de 35 px avec bordure translucide et numéro.
- Mise en page : conteneur `min(1280px, 100% − 96px)`, sections de 106 px de padding vertical, hero en grille 1.18fr / 1fr, en-tête de 88 px.

### 2.6 Iconographie et illustrations
- Icônes d'interface : **Lucide** (trait de 2 px, extrémités rondes, grille de 24). Usage minimal : menu et chevron seulement.
- La signature visuelle passe par des **numéros plutôt que des icônes** (« 01 », « MD / 01 »).
- Les **illustrations sont construites en CSS**, sans image : petits objets abstraits inclinés de −7° à −10° (tuiles, fiche, barres de progression), dégradés à 135° du blanc vers le bleu, liseré intérieur blanc et ombre portée bleue. Elles s'animent doucement (flottement de 7 s, barres qui « respirent » au survol).
- Hero « système orbital » : orbites concentriques (la plus grande en tirets), axes en croix, trame de points (`radial-gradient` de 0,7 px tous les 18 px, masquée en fondu), nœuds étiquetés « IA / Plateformes / Données / Validation » et pastilles sky.

### 2.7 Motifs récurrents
1. **Graduations du logo** : dans le M et le D, des **hachures horizontales** évoquent l'échelle graduée d'une seringue. En bas du D, elles s'ouvrent **en éventail radial**. C'est le motif le plus propre à la marque (« dose »).
2. **Cercles concentriques** : orbites du hero, anneaux en `box-shadow` sur les sections navy et l'appel à l'action.
3. **Trame de points** fine et estompée.
4. **Numérotation éditoriale** « 01 / … » en petites capitales espacées.

### 2.8 Ton rédactionnel
Français québécois, phrases nominales courtes en paires rythmées (« Plateformes et IA. Pour la pharmacie. », « De la complexité à la clarté. »). Vouvoiement, registre professionnel et rassurant (rigueur, preuves, traçabilité). L'appel à l'action reste conversationnel (« Parlons-en »). Le site met en avant la légitimité clinique : pharmaciens, permis de l'OPQ.

## 3. Traduction en jetons pour l'outil PIQ

Le tableau garde les hex de la marque là où ils passent les seuils WCAG. Il propose une variante assombrie quand ils échouent.
Seuils AA : texte normal ≥ 4.5:1 ; grand texte (≥ 24 px, ou ≥ 18.66 px en gras) et composants d'interface ≥ 3:1.

```css
:root {
  /* Fonds et surfaces */
  --c-fond:            #ffffff;  /* theme-color de la marque */
  --c-fond-doux:       #f7fafc;  /* bandes, survol */
  --c-surface-2:       #f1f6fa;  /* zones regroupées, champs */
  --c-surface-pale:    #eef6fa;
  --c-bordure:         #dae4ed;  /* décoratif seulement */
  --c-bordure-ctrl:    #7a8ba0;  /* (proposé) contour de champ ≥ 3:1 */
  /* Texte */
  --c-texte:           #001449;
  --c-texte-doux:      #536579;
  --c-texte-tertiaire: #536579;  /* remplace #8b9cae / #758399 / #6c7a8c, qui échouent */
  /* Marque */
  --c-primaire:        #001449;  /* bouton plein, en-tête sombre */
  --c-primaire-survol: #084a91;
  --c-secondaire:      #084a91;  /* surtitres, liens */
  --c-accent:          #2291d1;  /* pastilles, filets, grands titres, focus */
  --c-accent-texte:    #1a77ad;  /* (proposé) accent pour texte de taille normale */
  --c-glacier:         #b5d1d8;  /* couleur secondaire du logo, sélection */
  --c-sur-sombre:      #c2d6e9;  /* paragraphes sur navy */
  --c-sur-sombre-accent: #8cccf1;
  /* Dégradés */
  --degrade-signature: linear-gradient(100deg, #084a91, #2291d1);
  --degrade-profond:   linear-gradient(135deg, #084a91, #001449 80%);
  --degrade-bandeau:   linear-gradient(110deg, #001449 25%, #084a91 100%);
  --degrade-halo:      radial-gradient(at 65% 35%, #fff 0%, #eef6fa 48%, #ddebf3 100%);
  /* Focus */
  --focus-anneau: 3px solid #2291d1; --focus-decalage: 5px;
  /* Formes */
  --rayon-xs: 3px; --rayon-s: 6px; --rayon-m: 10px; --rayon-l: 12px; --rayon-xl: 14px;
  --ombre-survol: 0 8px 20px #00144915;
  --ombre-carte:  0 15px 25px #00144909;
  --ombre-objet:  4px 9px 10px #084a9120;
  --ombre-modale: 0 30px 100px #00144930;
  /* Typo */
  --police-titres: "Bricolage Grotesque Variable", "Bricolage Grotesque", Arial, sans-serif; /* 550, -0.03em */
  --police-texte:  Roboto, Arial, sans-serif;
}
```

### Ratios de contraste calculés (luminance relative WCAG 2.x)

| Paire (texte / fond) | Ratio | AA texte normal |
|---|---|---|
| `#001449` / `#ffffff` | 17.55 | Réussi |
| `#001449` / `#f7fafc` | 16.75 | Réussi |
| `#001449` / `#f1f6fa` | 16.14 | Réussi |
| `#001449` / `#e4eef9` (teinte d'illustration) | 14.96 | Réussi |
| `#536579` (texte doux) / `#ffffff` | 5.99 | Réussi |
| `#536579` / `#f1f6fa` | 5.51 | Réussi |
| `#084a91` / `#ffffff` | 8.75 | Réussi |
| `#084a91` / `#f1f6fa` | 8.05 | Réussi |
| `#ffffff` / `#001449` (bouton primaire) | 17.55 | Réussi |
| `#ffffff` / `#084a91` (bouton au survol) | 8.75 | Réussi |
| `#c2d6e9` / `#001449` | 11.78 | Réussi |
| `#8cccf1` / `#001449` | 10.05 | Réussi |
| `#2291d1` / `#001449` | 5.05 | Réussi |
| **`#2291d1` (accent) / `#ffffff`** | **3.48** | **Échec** ; réussi en grand texte et pour l'interface (≥ 3) |
| `#2291d1` / `#f1f6fa` | 3.20 | Échec ; grand texte seulement |
| `#ffffff` / `#2291d1` (texte blanc sur accent) | 3.48 | Échec : ne pas faire de bouton plein en accent |
| **`#1a77ad` (accent-texte proposé) / `#ffffff`** | **4.90** | Réussi |
| `#1a77ad` / `#f7fafc` | 4.67 | Réussi |
| `#1a77ad` / `#f1f6fa` | 4.50 | Réussi, à la limite |
| `#8b9cae` (numéros de cartes) / `#ffffff` | 2.81 | Échec : utiliser `#536579`, ou `#63788e` (4.56) |
| `#758399` / `#f7fafc` | 3.67 | Échec : utiliser `#647187` (4.54) |
| `#6c7a8c` (pied de page) / `#ffffff` | 4.37 | Échec de peu : utiliser `#6a7789` (4.55) |
| `#dae4ed` (bordure) / `#ffffff` | 1.29 | Décoratif seulement ; contour de champ : `#7a8ba0` (3.48) |
| Focus `#2291d1` / `#ffffff` | 3.48 | Réussi (≥ 3, composant d'interface) |
| Focus `#2291d1` / `#001449` | 5.05 | Réussi |

Le dégradé de titre (`#084a91` → `#2291d1`) ne convient qu'au **grand texte** : son point le plus clair fait 3.48 sur blanc. Le réserver aux titres de 24 px et plus. Le titre doit rester lisible en `forced-colors` : prévoir `color: #001449` en repli.

## 4. Recommandations pour une signature moderne cohérente avec MDose AI

Ces recommandations sont dérivées de la marque, pas copiées du site. Elles adaptent les principes ci-dessus à un outil de consultation clinique.

1. **En-tête** : bande collante de 64–72 px en verre blanc (`#ffffffed`, flou de 18 px, filet inférieur `--c-bordure`). Logo `wordmark-navy` à gauche, puis la recherche du PIQ en champ large (rayon 6 px, contour `--c-bordure-ctrl`, focus sky). Un filet de 3 px en `--degrade-signature` sous l'en-tête rappelle la barre de l'image OG.
2. **Hero de l'accueil** : titre Bricolage 550 en deux temps, à la manière de la marque (« Protocole d'immunisation. *Au bon moment.* »), la deuxième ligne en dégradé. À droite, plutôt que l'orbite de la page d'accueil MDose, une **variante métier** : un **calendrier vaccinal en orbites** (anneaux = âges 2 mois / 4 mois / 12 mois / 18 mois / 4–6 ans…, nœuds = vaccins), sur `--degrade-halo` avec la trame de points.
3. **Motif propre : les graduations**. Le logo évoque la graduation d'une seringue. En faire le motif de l'outil :
   - des réglettes de hachures fines (1 px, `#b5d1d8` ou `#084a91` à 15 %) en séparateur de section ;
   - la jauge des intervalles entre doses, un éventail radial sur les états vides ;
   - un indicateur de progression du calendrier.
   Le réserver à la décoration et ne jamais le mettre derrière du texte.
4. **Cartes** : reprendre la **grille à filets** plutôt que des cartes ombrées (cellules bordées de 1 px, fond blanc, survol `#f7fafc`). Chaque fiche porte un numéro éditorial (« 01 », en `--c-texte-tertiaire`), un titre Bricolage de 22–24 px, des étiquettes de 3 px de rayon (voie, âge, type de vaccin) et un `<details>` pour les précisions. Pour les fiches « produit » (vaccins), ajouter une zone d'en-tête teintée par famille, inspirée des trois teintes produit :
   - bleu `#e4eef9` pour la vaccination de routine ;
   - sarcelle `#e5f3f4` pour les voyageurs ;
   - indigo `#eaedf9` pour les groupes à risque.
   Ces teintes servent de fonds seulement. Le texte reste navy (≥ 14.9:1).
5. **Codes d'état cliniques** (à créer, la marque n'en a pas) : définir des couleurs ≥ 4.5:1 à côté de la palette (par exemple un rouge et un ambre assombris) et toujours les doubler d'une forme ou d'une icône. Ne pas détourner l'accent sky pour signaler une alerte.
6. **Icônes sur mesure** : grille de 24 px, zone utile de 20 px, **trait de 1.75 px** (entre la finesse des filets de la marque et les 2 px de Lucide), extrémités et jonctions arrondies, coins de 2 px. Une seule couleur `currentColor` (navy ou `#084a91`), avec un aplat d'accent facultatif `#2291d1` à 15–20 %. Détail de signature : intégrer **2 ou 3 graduations** dans les icônes de dose (seringue, fiole, calendrier). Jeu de départ : seringue, fiole, calendrier, bouclier, nourrisson, enfant, adulte, grossesse, voyage, intervalle, contre-indication, note.
7. **Illustrations** : objets abstraits construits en CSS ou SVG, inclinés de −7° à −10°, dégradés à 135° du blanc vers `#94bce6`, ou de `#2287bf` vers `#084a91`, liseré blanc et ombre `--ombre-objet`. Animation de 6 px sur 7 s au maximum, coupée par `prefers-reduced-motion`.
8. **Typographie de l'outil** : texte courant en Roboto 15–16 px, interligne 1.6. Le site monte à 1.8, ce qui est trop aéré pour des tableaux cliniques denses. Surtitres en Roboto 11 px majuscules avec `.13em` d'espacement : le site descend à 8–10 px, ce qui est trop petit pour un outil de travail.
9. **Ton** : phrases courtes et factuelles, vouvoiement. Citer la section du PIQ. Reprendre la cadence en paires de la marque seulement pour les titres, jamais dans le contenu clinique.
10. **À demander à l'utilisateur** : le **logo en SVG** (seuls des PNG sont publics), confirmer que `#b5d1d8` est bien une couleur officielle du logo, et dire si une charte écrite existe (codes d'état, usage de l'icône ronde).
