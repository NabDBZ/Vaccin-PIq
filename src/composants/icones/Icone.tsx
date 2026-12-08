/**
 * Jeu d'icônes sur mesure de l'outil PIQ, dans l'esprit MDose.ai.
 *
 * Règles de dessin :
 * - grille de 24, zone utile de 20 (marges de 2) ;
 * - trait `currentColor` de 1.75, extrémités et jonctions arrondies, coins de 1.5 à 2.5 ;
 * - monochrome ; de petits points pleins (`currentColor`) servent d'accent, et un seul aplat
 *   `currentColor` à 22 % (liquide du tube `test`) ;
 * - les icônes « de dose » (vaccin, immunoglobulines, calendrier-dose) et `intervalle`
 *   portent 2 ou 3 graduations, signature tirée du logo MDose. Les icônes anatomiques et
 *   biologiques (anticorps, test, organes) n'en portent pas : la lisibilité clinique prime ;
 * - contrôle au pixel à 16, 20 et 24 px : planche `apercu.html?zoom` (captures/v4/assets/planche-zoom.png).
 *
 * Accessibilité : `aria-hidden` par défaut ; passer `titre` pour un libellé accessible
 * (l'icône devient alors `role="img"` avec un `<title>`). Ne jamais porter un sens par l'icône seule.
 */
import { useId, type ReactNode, type SVGProps } from 'react';

/** Petit point plein (accent, point du « i », pastille). */
const Point = ({ x, y, r = 1.1 }: { x: number; y: number; r?: number }) => (
  <circle cx={x} cy={y} r={r} fill="currentColor" stroke="none" />
);

/** Aplat d'accent (currentColor à 22 %), sans trait : liquide, remplissage discret. */
const Aplat = ({ d }: { d: string }) => <path d={d} fill="currentColor" fillOpacity={0.22} stroke="none" />;

/** Document à coin replié, base commune de plusieurs icônes. */
const DOCUMENT = 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z M14 3v5h5';

/** Boucle « retour » (réinitialiser, historique). */
const BOUCLE = 'M5 12.5A7.5 7.5 0 1 0 7.2 7.2 M7 3.2v4h4';

/** Bouclier. */
const BOUCLIER = 'M12 3l7.5 2.8v5.7c0 4.6-3.2 8-7.5 9.5-4.3-1.5-7.5-4.9-7.5-9.5V5.8Z';

/** Cadran d'âge : piste en pointillés (trame de points) + arc de progression. */
const cadran = (arc: string, centre: ReactNode) => (
  <>
    <circle cx="12" cy="12" r="8" strokeDasharray="0.01 3.14" />
    <path d={arc} />
    <path d="M12 1.8v2.4" />
    {centre}
  </>
);

const ICONES = {
  /* ── Interface (équivalents des icônes Lucide) ─────────────────────────── */
  recherche: (
    <>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="M15.3 15.3 20.5 20.5" />
    </>
  ),
  'aucun-resultat': (
    <>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="M15.3 15.3 20.5 20.5 M8.4 8.4l4.2 4.2 M12.6 8.4l-4.2 4.2" />
    </>
  ),
  fermer: <path d="M6 6l12 12 M18 6 6 18" />,
  coche: <path d="M5 12.5 10 17.5 19 7" />,
  moins: <path d="M6 12h12" />,
  ajouter: <path d="M12 5v14 M5 12h14" />,
  question: (
    <>
      <path d="M8.5 8.6a3.5 3.5 0 1 1 5 3.2c-1 .5-1.5 1.2-1.5 2.2v1" />
      <Point x={12} y={19} r={1.2} />
    </>
  ),
  'fleche-droite': <path d="M4.5 12H19 M13.5 6.5 19 12l-5.5 5.5" />,
  'fleche-gauche': <path d="M19.5 12H5 M10.5 6.5 5 12l5.5 5.5" />,
  'chevron-bas': <path d="M6 9.5l6 6 6-6" />,
  'chevron-haut': <path d="M6 14.5l6-6 6 6" />,
  'chevron-droite': <path d="M9.5 6l6 6-6 6" />,
  'chevron-gauche': <path d="M14.5 6l-6 6 6 6" />,
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5.5" />
      <Point x={12} y={7.7} />
    </>
  ),
  'lien-externe': (
    <path d="M14 4h6v6 M20 4l-9 9 M18 14v4.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10" />
  ),
  copier: (
    <>
      <rect x="8.5" y="8.5" width="11.5" height="11.5" rx="2" />
      <path d="M15.5 8.5V5.5A1.5 1.5 0 0 0 14 4H5.5A1.5 1.5 0 0 0 4 5.5V14a1.5 1.5 0 0 0 1.5 1.5h3" />
    </>
  ),
  imprimer: (
    <>
      <path d="M7 9V4h10v5 M7 17H5.5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H17" />
      <path d="M7 14h10v6.5H7Z" />
      <Point x={17} y={12} r={0.9} />
    </>
  ),
  pdf: (
    <>
      <path d={DOCUMENT} />
      <path d="M12 11v6 M9.5 14.5 12 17l2.5-2.5" />
    </>
  ),
  fiche: (
    <>
      <path d={DOCUMENT} />
      <path d="M9 13h6 M9 16.5h4" />
    </>
  ),
  'fiche-introuvable': (
    <>
      <path d={DOCUMENT} />
      <path d="M10 12.6a2 2 0 1 1 2.8 1.8c-.5.3-.8.6-.8 1.2" />
      <Point x={12} y={18.2} r={1} />
    </>
  ),
  liste: (
    <>
      <rect x="5" y="4.5" width="14" height="16.5" rx="2" />
      <rect x="9" y="3" width="6" height="3" rx="1" />
      <path d="M11 11h5 M11 15h5" />
      <Point x={8.4} y={11} r={0.9} />
      <Point x={8.4} y={15} r={0.9} />
    </>
  ),
  filtres: (
    <>
      <path d="M4 7h7 M15 7h5 M4 17h3 M11 17h9" />
      <circle cx="13" cy="7" r="2" />
      <circle cx="9" cy="17" r="2" />
    </>
  ),
  modifier: <path d="M15.5 4.5l4 4L9 19l-5 1 1-5Z M13.3 6.7l4 4" />,
  entree: <path d="M19 5v7a2 2 0 0 1-2 2H5 M9 10l-4 4 4 4" />,
  cadenas: (
    <>
      <rect x="5" y="10.5" width="14" height="10" rx="2" />
      <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5 M12 14.5v2" />
    </>
  ),
  reinitialiser: <path d={BOUCLE} />,
  historique: (
    <>
      <path d={BOUCLE} />
      <path d="M12.5 9v3.5l2.5 2" />
    </>
  ),
  horloge: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  profil: (
    <>
      <circle cx="12" cy="8.5" r="4" />
      <path d="M4.5 20.5a7.5 7.5 0 0 1 15 0" />
    </>
  ),
  fiches: (
    <path d="M12 6.5C10 5 7.5 4.5 3.5 4.8v13.7c4-.3 6.5.3 8.5 1.8 2-1.5 4.5-2.1 8.5-1.8V4.8c-4-.3-6.5.2-8.5 1.7Z M12 6.5v13.8" />
  ),
  donnees: (
    <>
      <ellipse cx="12" cy="6" rx="7.5" ry="2.8" />
      <path d="M4.5 6v12c0 1.55 3.36 2.8 7.5 2.8s7.5-1.25 7.5-2.8V6 M4.5 12c0 1.55 3.36 2.8 7.5 2.8s7.5-1.25 7.5-2.8" />
    </>
  ),
  calendrier: (
    <>
      <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
      <path d="M3.5 10h17 M8 3v4 M16 3v4" />
    </>
  ),
  'calendrier-dose': (
    <>
      <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
      <path d="M3.5 10h17 M8 3v4 M16 3v4" />
      {/* graduations */}
      <path d="M7.5 13.5H12 M7.5 17h2.5" />
      <Point x={16} y={15.2} r={1.4} />
    </>
  ),
  essai: (
    <path d="M9.5 3.5h5 M10 3.5V9l-5.2 9.3a1.5 1.5 0 0 0 1.3 2.2h11.8a1.5 1.5 0 0 0 1.3-2.2L14 9V3.5 M7.6 15h8.8" />
  ),
  bouclier: <path d={BOUCLIER} />,

  /* ── Types de produit ────────────────────────────────────────────────── */
  vaccin: (
    <g transform="rotate(45 12 12)">
      <rect x="9" y="6.5" width="6" height="10.5" rx="1.2" />
      <path d="M12 6.5V2.8 M9.6 2.8h4.8 M7.5 6.5h9 M12 17v4.5" />
      {/* graduations */}
      <path d="M9 9.5h2.5 M9 13h1.6" />
    </g>
  ),
  immunoglobulines: (
    <>
      {/* fiole : capsule, col, corps ; un petit anticorps en Y dit « Ig » */}
      <rect x="8.5" y="2.5" width="7" height="3" rx="1" />
      <path d="M10 5.5v2 M14 5.5v2" />
      <rect x="6" y="7.5" width="12" height="13.5" rx="2.5" />
      {/* graduations */}
      <path d="M6 11.5h2.5 M6 14.5h1.5" />
      <path d="M13 19v-3 M13 16l-2.3-2.3 M13 16l2.3-2.3" />
    </>
  ),
  anticorps: (
    <>
      {/* immunoglobuline en Y : chaînes lourdes et chaînes légères parallèles */}
      <path d="M12 21v-8.5 M12 12.5 6.5 7 M12 12.5 17.5 7" />
      <path d="M9.5 15 4 9.5 M14.5 15 20 9.5" />
    </>
  ),
  test: (
    <>
      {/* tube de prélèvement, niveau du liquide */}
      <Aplat d="M8.5 12h7v5a3.5 3.5 0 0 1-7 0Z" />
      <path d="M6.5 3h11 M8.5 3v14a3.5 3.5 0 0 0 7 0V3 M8.5 12h7" />
    </>
  ),

  /* ── États ───────────────────────────────────────────────────────────── */
  ok: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M8 12.3l2.8 2.8L16 9.5" />
    </>
  ),
  'a-preciser': (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.6 9.6a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1.1.9-1.1 1.6v.5" />
      <Point x={12} y={16.8} r={1.05} />
    </>
  ),
  piste: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M8 12h8 M12.5 8.5 16 12l-3.5 3.5" />
    </>
  ),
  alerte: (
    <>
      <path d="M10.3 4.2a2 2 0 0 1 3.4 0l7.3 13a2 2 0 0 1-1.7 3H4.7a2 2 0 0 1-1.7-3Z" />
      <path d="M12 9.5v4" />
      <Point x={12} y={16.8} r={1.05} />
    </>
  ),

  /* ── Catégories de condition ─────────────────────────────────────────── */
  grossesse: (
    <>
      {/* silhouette de profil, ventre arrondi */}
      <circle cx="11" cy="4.8" r="2.3" />
      <path d="M9.6 9.2c-1.2 1.6-1.6 4-1.3 6.3L8.5 21 M12.3 9.2c.3 1.2.9 2 1.9 2.6 3.1 1.8 3.1 6.4-.5 7l-1.8.3V21" />
      <Point x={13.6} y={15.3} r={1.15} />
    </>
  ),
  'maladie-chronique': (
    <g transform="rotate(-45 12 12)">
      <rect x="4" y="8.5" width="16" height="7" rx="3.5" />
      <path d="M12 8.5v7" />
      <Point x={8} y={12} r={0.9} />
    </g>
  ),
  immunosuppression: (
    <>
      <path d={BOUCLIER} />
      <path d="M9 12h6" />
    </>
  ),
  rein: (
    <>
      {/* rein en haricot ; l'uretère descend du hile */}
      <path d="M11 3.5C6.8 3.5 4 7.3 4 12s2.8 8.5 7 8.5c2.6 0 4.5-1.6 4.5-3.6 0-1.6-1.8-2.6-1.8-4.9s1.8-3.3 1.8-4.9c0-2-1.9-3.6-4.5-3.6Z" />
      <path d="M13.8 12.6c2.4.4 4.2 2.2 4.2 4.9V21" />
    </>
  ),
  foie: (
    <>
      {/* foie : grand lobe droit (à gauche de l'image), lobe gauche effilé, ligament falciforme */}
      <path d="M3.5 9.5c0-3 2.2-5 5.3-5 2.4 0 3.8.9 5.8.9 2 0 3.1-.8 4.6-.8 1.5 0 2 1.4 1 2.7-2.7 3.4-6.6 7-10.6 9.9-2.6 1.9-5 1.2-5.6-1.6-.3-1.9-.5-4-.5-6.1Z" />
      <path d="M13.6 5.4c-.3 1.9-1.1 3.4-2.6 4.6" />
    </>
  ),
  'coeur-poumon': (
    <>
      {/* trachée, bronches, deux poumons ; cœur plein entre les lobes */}
      <path d="M12 3v6.5 M12 9.5 9.8 11.7 M12 9.5l2.2 2.2" />
      <path d="M8.3 6C5.4 6.6 3.5 11 3.5 16.4c0 2.5 1.4 3.6 3.4 3l1.9-.6c.8-.3 1.2-.9 1.2-1.7V7.5c0-1-.7-1.7-1.7-1.5Z" />
      <path d="M15.7 6c2.9.6 4.8 5 4.8 10.4 0 2.5-1.4 3.6-3.4 3l-1.9-.6c-.8-.3-1.2-.9-1.2-1.7V7.5c0-1 .7-1.7 1.7-1.5Z" />
      <path d="M12 20.3c-.7-.5-1.6-1.2-1.6-2.1a.9.9 0 0 1 1.6-.6.9.9 0 0 1 1.6.6c0 .9-.9 1.6-1.6 2.1Z" fill="currentColor" strokeWidth={1} />
    </>
  ),
  diabete: (
    <>
      {/* glucomètre avec bandelette, goutte de sang */}
      <rect x="3.5" y="8" width="11" height="13" rx="2.5" />
      <rect x="6" y="10.5" width="6" height="4" rx="1" />
      <path d="M7.5 8V4.5h3V8" />
      <Point x={9} y={17.8} r={1.1} />
      <path d="M18.5 9c-2 2.4-3 3.9-3 5.3a3 3 0 0 0 6 0c0-1.4-1-2.9-3-5.3Z" />
    </>
  ),
  voyage: (
    <path
      transform="rotate(45 12 12)"
      d="M12 2.5c1 0 1.3 1 1.3 2.5v4.5l7.2 4v2l-7.2-2V18l2.2 1.8V21L12 20l-3.5 1v-1.2l2.2-1.8v-4.5l-7.2 2v-2l7.2-4V5c0-1.5.3-2.5 1.3-2.5Z"
    />
  ),
  'milieu-travail': (
    <>
      <rect x="3.5" y="7.5" width="17" height="12.5" rx="2" />
      <path d="M9 7.5v-2A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5v2 M3.5 12.5h17 M12 11.5v2" />
    </>
  ),
  'milieu-vie': <path d="M3.5 11 12 4l8.5 7 M6 9v10.5a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V9 M10 20.5V15h4v5.5" />,
  exposition: (
    <>
      {/* agent infectieux (spicules) et flèche de contact */}
      <circle cx="9" cy="9" r="3.6" />
      <path d="M9 2.6v2.8 M9 12.6v2.8 M2.6 9h2.8 M12.6 9h2.8 M4.5 4.5l1.9 1.9 M11.6 11.6l1.9 1.9 M13.5 4.5l-1.9 1.9 M4.5 13.5l1.9-1.9" />
      <path d="M15 15l5 5 M20.5 15.5V20.5H15.5" />
    </>
  ),

  /* ── Jalons du calendrier ────────────────────────────────────────────── */
  'nouveau-ne': (
    <>
      {/* bébé emmailloté : couverture en nacelle, visage dans le capuchon, pan replié */}
      <path d="M6.5 10.5a5.5 5.5 0 0 1 11 0c0 5.5-2.7 10-5.5 10s-5.5-4.5-5.5-10Z" />
      <circle cx="12" cy="9.8" r="2.3" />
      <path d="M7.2 15.2 16.8 13" />
    </>
  ),
  nourrisson: (
    <>
      {/* visage de bébé, mèche */}
      <circle cx="12" cy="13" r="8" />
      <path d="M12 5c0-1.9 1.9-2.5 2.9-1.3 M9.3 16.3c1.5 1.3 3.9 1.3 5.4 0" />
      <Point x={9} y={12.3} r={1.15} />
      <Point x={15} y={12.3} r={1.15} />
    </>
  ),
  enfant: (
    <>
      <circle cx="12" cy="8.5" r="3" />
      <path d="M8.5 20.5v-3.5a3.5 3.5 0 0 1 7 0v3.5" />
    </>
  ),
  ecole: (
    <path d="M3.5 20.5h17 M5 20.5V11l7-4 7 4v9.5 M12 7V3l3 1-3 1 M10.5 20.5V16h3v4.5" />
  ),
  adolescent: (
    <>
      {/* silhouette et téléphone tenu à la main */}
      <circle cx="9.5" cy="5.5" r="2.8" />
      <path d="M5 21v-7a4.5 4.5 0 0 1 9 0v7 M14 15.5h1.5" />
      <rect x="15.5" y="10.5" width="5" height="8.5" rx="1.2" />
      <path d="M17.3 16.8h1.4" />
    </>
  ),
  adulte: (
    <>
      <circle cx="12" cy="5.2" r="2.8" />
      <path d="M7.5 21v-7.5a4.5 4.5 0 0 1 9 0V21" />
    </>
  ),
  'age-50': cadran('M12 4a8 8 0 0 1 0 16', <Point x={12} y={12} r={1.4} />),
  'age-65': cadran('M12 4a8 8 0 1 1-6.47 12.7', <path d="M10 12h4" />),
  'age-71-plus': cadran('M12 4a8 8 0 1 1-8 8', <path d="M12 10v4 M10 12h4" />),

  /* ── Ajouts v4.1 ─────────────────────────────────────────────────────── */
  intervalle: (
    <>
      {/* écart mesuré entre deux doses : double flèche au-dessus d'une réglette graduée */}
      <path d="M6.5 8.5h11 M9 6l-2.5 2.5L9 11 M15 6l2.5 2.5L15 11" />
      <path d="M3.5 18h17 M3.5 18v-4 M20.5 18v-4 M8 18v-2 M12 18v-2.5 M16 18v-2" />
    </>
  ),
  'contre-indication': (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M5.6 5.6l12.8 12.8" />
    </>
  ),
  note: (
    <>
      <path d="M20 14V5.5A1.5 1.5 0 0 0 18.5 4h-13A1.5 1.5 0 0 0 4 5.5v13A1.5 1.5 0 0 0 5.5 20H14Z M14 20v-4.5a1.5 1.5 0 0 1 1.5-1.5H20" />
      <path d="M8 9h8 M8 12.5h4.5" />
    </>
  ),
  'raccourci-clavier': (
    <>
      <rect x="2.5" y="6" width="19" height="12" rx="2" />
      <path d="M8 14.5h8" />
      <Point x={6.5} y={10} r={1} />
      <Point x={10.2} y={10} r={1} />
      <Point x={13.8} y={10} r={1} />
      <Point x={17.5} y={10} r={1} />
    </>
  ),
  'profil-fictif': (
    <>
      {/* profil dans un anneau pointillé (trame de points) : exemple, pas un vrai patient */}
      <circle cx="12" cy="12" r="9.5" strokeDasharray="0.01 3.3" />
      <circle cx="12" cy="9.6" r="2.9" />
      <path d="M7 18a5.6 5.6 0 0 1 10 0" />
    </>
  ),
} satisfies Record<string, ReactNode>;

export type NomIcone = keyof typeof ICONES;

/** Tous les noms, dans l'ordre de déclaration. */
export const NOMS_ICONES = Object.keys(ICONES) as NomIcone[];

/** Regroupement documentaire (planche, sélecteurs). */
export const GROUPES_ICONES: { titre: string; noms: NomIcone[] }[] = [
  {
    titre: 'Interface',
    noms: [
      'recherche', 'aucun-resultat', 'fermer', 'coche', 'moins', 'ajouter', 'question', 'fleche-droite',
      'fleche-gauche', 'chevron-bas', 'chevron-haut', 'chevron-droite', 'chevron-gauche', 'info', 'lien-externe',
      'copier', 'imprimer', 'pdf', 'fiche', 'fiche-introuvable', 'liste', 'filtres', 'modifier', 'entree', 'cadenas',
      'reinitialiser', 'historique', 'horloge', 'profil', 'fiches', 'donnees', 'calendrier', 'calendrier-dose',
      'essai', 'bouclier', 'intervalle', 'contre-indication', 'note', 'raccourci-clavier', 'profil-fictif',
    ],
  },
  { titre: 'Types de produit', noms: ['vaccin', 'immunoglobulines', 'anticorps', 'test'] },
  { titre: 'États', noms: ['ok', 'a-preciser', 'piste', 'alerte'] },
  {
    titre: 'Catégories de condition',
    noms: [
      'grossesse', 'maladie-chronique', 'immunosuppression', 'rein', 'foie', 'coeur-poumon', 'diabete', 'voyage',
      'milieu-travail', 'milieu-vie', 'exposition',
    ],
  },
  {
    titre: 'Jalons du calendrier',
    noms: ['nouveau-ne', 'nourrisson', 'enfant', 'ecole', 'adolescent', 'grossesse', 'adulte', 'age-50', 'age-65', 'age-71-plus'],
  },
];

export type IconeProps = Omit<SVGProps<SVGSVGElement>, 'children' | 'ref'> & {
  /** Nom de l'icône. */
  nom: NomIcone;
  /** Côté en px (défaut 20). Lisible à 16 et 20. */
  taille?: number;
  /** Épaisseur du trait en unités de la grille 24 (défaut 1.75). */
  epaisseur?: number;
  /** Libellé accessible. Sans titre, l'icône est décorative (`aria-hidden`). */
  titre?: string;
};

export function Icone({ nom, taille = 20, epaisseur = 1.75, titre, className, ...reste }: IconeProps) {
  const idTitre = useId();
  const accessible = titre
    ? { role: 'img' as const, 'aria-labelledby': idTitre }
    : { 'aria-hidden': true as const };
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={taille}
      height={taille}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={epaisseur}
      strokeLinecap="round"
      strokeLinejoin="round"
      focusable="false"
      className={className ? `icone icone-${nom} ${className}` : `icone icone-${nom}`}
      data-icone={nom}
      {...accessible}
      {...reste}
    >
      {titre && <title id={idTitre}>{titre}</title>}
      {ICONES[nom]}
    </svg>
  );
}

export default Icone;
