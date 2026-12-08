/**
 * Illustrations légères de l'outil PIQ : navy et sky sur fond pale (#eef6fa),
 * orbites concentriques, trame de points et graduations (signature MDose).
 *
 * - <Illustration nom="accueil" | "aucun-resultat" | "calendrier-vide" | "synthese-prete" />
 * - <MotifFond motif="points" | "graduations" /> : motif de fond réutilisable (SVG absolu, à poser
 *   dans un parent `position: relative`), ou MOTIF_POINTS_URI / MOTIF_GRADUATIONS_URI en CSS.
 *
 * Décoratives par défaut (`aria-hidden`) ; passer `titre` pour les rendre porteuses de sens.
 */
import { useId, type ReactNode, type SVGProps } from 'react';

const NAVY = '#001449';
const SKY = '#2291d1';
const PALE = '#eef6fa';
const BLANC = '#ffffff';

/* ── Utilitaires géométriques ──────────────────────────────────────────── */

const rad = (deg: number) => (deg * Math.PI) / 180;
const r2 = (n: number) => Math.round(n * 100) / 100;

/** Graduations radiales le long d'un arc (angles en degrés, 0 = droite, sens horaire). */
function graduationsArc(cx: number, cy: number, r: number, a0: number, a1: number, n: number, court = 4, long = 8): string {
  const segments: string[] = [];
  for (let i = 0; i < n; i++) {
    const a = rad(a0 + ((a1 - a0) * i) / (n - 1));
    const l = i % 3 === 0 ? long : court;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    segments.push(`M${r2(cx + r * c)} ${r2(cy + r * s)}L${r2(cx + (r + l) * c)} ${r2(cy + (r + l) * s)}`);
  }
  return segments.join('');
}

/** Graduations le long d'un segment horizontal. */
function graduationsLigne(x0: number, x1: number, y: number, n: number, court = 4, long = 9): string {
  const segments: string[] = [];
  for (let i = 0; i < n; i++) {
    const x = r2(x0 + ((x1 - x0) * i) / (n - 1));
    segments.push(`M${x} ${y}V${y - (i % 4 === 0 ? long : court)}`);
  }
  return segments.join('');
}

/* ── Cadre commun : fond pale, trame de points, orbites, axes ──────────── */

function Cadre({ id, cx, cy, children }: { id: string; cx: number; cy: number; children: ReactNode }) {
  return (
    <>
      <defs>
        <pattern id={`${id}-pts`} width="12" height="12" patternUnits="userSpaceOnUse">
          <circle cx="6" cy="6" r="0.8" fill={NAVY} fillOpacity="0.16" />
        </pattern>
        <radialGradient id={`${id}-fondu`} cx={cx / 240} cy={cy / 160} r="0.62">
          <stop offset="0" stopColor={BLANC} stopOpacity="1" />
          <stop offset="1" stopColor={BLANC} stopOpacity="0" />
        </radialGradient>
        <mask id={`${id}-masque`}>
          <rect width="240" height="160" fill={`url(#${id}-fondu)`} />
        </mask>
        <clipPath id={`${id}-clip`}>
          <rect width="240" height="160" rx="12" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${id}-clip)`}>
        <rect width="240" height="160" fill={PALE} />
        <rect width="240" height="160" fill={`url(#${id}-pts)`} mask={`url(#${id}-masque)`} />
        <g fill="none" stroke={NAVY}>
          <path d={`M${cx} 0V160M0 ${cy}H240`} strokeOpacity="0.07" />
          <circle cx={cx} cy={cy} r="34" strokeOpacity="0.14" />
          <circle cx={cx} cy={cy} r="54" strokeOpacity="0.12" />
          <circle cx={cx} cy={cy} r="76" strokeOpacity="0.14" strokeDasharray="3 5" />
        </g>
        {children}
      </g>
    </>
  );
}

/* ── Scènes ────────────────────────────────────────────────────────────── */

const SCENES = {
  /** Accueil, avant toute saisie : une fiche de profil en orbite. */
  accueil: (id: string) => (
    <Cadre id={id} cx={120} cy={80}>
      <path d={graduationsArc(120, 80, 54, 200, 300, 13)} stroke={NAVY} strokeOpacity="0.35" strokeWidth="1.5" />
      <g transform="rotate(-7 120 80)">
        <rect x="92" y="46" width="56" height="70" rx="8" fill={BLANC} stroke={NAVY} strokeWidth="2" />
        <circle cx="120" cy="66" r="8" fill="none" stroke={NAVY} strokeWidth="2" />
        <path d="M107 88a13 13 0 0 1 26 0" fill="none" stroke={NAVY} strokeWidth="2" strokeLinecap="round" />
        <path d="M102 98h36M102 106h22" stroke={NAVY} strokeOpacity="0.25" strokeWidth="3" strokeLinecap="round" />
        <path d="M128 102v8" stroke={SKY} strokeWidth="2" strokeLinecap="round" />
      </g>
      <circle cx="171" cy="62" r="4.5" fill={SKY} />
      <circle cx="171" cy="62" r="9" fill="none" stroke={SKY} strokeOpacity="0.35" />
      <circle cx="74" cy="104" r="3.5" fill={NAVY} />
      <circle cx="150" cy="127" r="3" fill={SKY} />
      <rect x="168" y="96" width="34" height="18" rx="5" fill={BLANC} stroke={NAVY} strokeOpacity="0.2" />
      <path d="M175 105h14" stroke={NAVY} strokeWidth="2" strokeLinecap="round" />
      <circle cx="195" cy="105" r="2" fill={SKY} />
    </Cadre>
  ),

  /** Aucun résultat : une loupe sur une orbite vide. */
  'aucun-resultat': (id: string) => (
    <Cadre id={id} cx={112} cy={76}>
      <circle cx="112" cy="76" r="24" fill={BLANC} stroke={NAVY} strokeWidth="3" />
      <path d={graduationsArc(112, 76, 26, -150, -30, 9, 3, 6)} stroke={NAVY} strokeOpacity="0.45" strokeWidth="1.5" />
      <path d="M129 93l20 20" stroke={NAVY} strokeWidth="6" strokeLinecap="round" />
      <path d="M102 76h20" stroke={NAVY} strokeOpacity="0.3" strokeWidth="3" strokeLinecap="round" strokeDasharray="0.1 7" />
      <circle cx="166" cy="40" r="4" fill="none" stroke={SKY} strokeWidth="2" strokeDasharray="2 2.6" />
      <circle cx="60" cy="58" r="3" fill={SKY} />
      <circle cx="178" cy="112" r="2.5" fill={NAVY} fillOpacity="0.4" />
    </Cadre>
  ),

  /** Calendrier vide : une frise graduée aux repères encore vides. */
  'calendrier-vide': (id: string) => (
    <Cadre id={id} cx={120} cy={66}>
      <g transform="rotate(-7 120 54)">
        <rect x="96" y="28" width="48" height="46" rx="7" fill={BLANC} stroke={NAVY} strokeWidth="2" />
        <path d="M96 42h48M108 22v10M132 22v10" stroke={NAVY} strokeWidth="2" strokeLinecap="round" />
        <path d="M106 54h28M106 63h16" stroke={NAVY} strokeOpacity="0.2" strokeWidth="3" strokeLinecap="round" strokeDasharray="0.1 7" />
      </g>
      <path d="M28 122H212" stroke={NAVY} strokeWidth="2" strokeLinecap="round" />
      <path d={graduationsLigne(28, 212, 122, 25)} stroke={NAVY} strokeOpacity="0.4" strokeWidth="1.5" />
      {[52, 98, 144, 190].map((x) => (
        <circle key={x} cx={x} cy="122" r="6" fill={PALE} stroke={SKY} strokeWidth="2" strokeDasharray="3 2.6" />
      ))}
      <circle cx="52" cy="122" r="2.5" fill={SKY} />
    </Cadre>
  ),

  /** Synthèse prête : un document complet, validé. */
  'synthese-prete': (id: string) => (
    <Cadre id={id} cx={118} cy={80}>
      <g transform="rotate(-7 118 80)">
        <rect x="88" y="36" width="60" height="82" rx="7" fill={BLANC} stroke={NAVY} strokeWidth="2" />
        <path d="M100 52h24" stroke={NAVY} strokeWidth="3" strokeLinecap="round" />
        <path d="M100 66h36M100 76h30M100 86h36M100 96h22" stroke={NAVY} strokeOpacity="0.25" strokeWidth="3" strokeLinecap="round" />
        <path d="M92 64h3M92 70h2M92 76h3M92 82h2M92 88h3" stroke={SKY} strokeWidth="1.5" strokeLinecap="round" />
      </g>
      <circle cx="152" cy="108" r="17" fill={NAVY} />
      <circle cx="152" cy="108" r="24" fill="none" stroke={SKY} strokeOpacity="0.4" />
      <path d={graduationsArc(152, 108, 25, -80, 10, 7, 3, 5)} stroke={SKY} strokeWidth="1.5" />
      <path d="M144.5 108.5l5 5 10-10.5" fill="none" stroke={BLANC} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="68" cy="52" r="3.5" fill={SKY} />
    </Cadre>
  ),
} satisfies Record<string, (id: string) => ReactNode>;

export type NomIllustration = keyof typeof SCENES;
export const NOMS_ILLUSTRATIONS = Object.keys(SCENES) as NomIllustration[];

export type IllustrationProps = Omit<SVGProps<SVGSVGElement>, 'children' | 'ref'> & {
  nom: NomIllustration;
  /** Largeur en px (défaut 240 ; ratio 3:2). */
  largeur?: number;
  /** Libellé accessible ; sans titre, l'illustration est décorative. */
  titre?: string;
};

export function Illustration({ nom, largeur = 240, titre, ...reste }: IllustrationProps) {
  const id = `il${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const accessible = titre ? { role: 'img' as const, 'aria-labelledby': `${id}-titre` } : { 'aria-hidden': true as const };
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 240 160"
      width={largeur}
      height={(largeur * 2) / 3}
      focusable="false"
      {...accessible}
      {...reste}
    >
      {titre && <title id={`${id}-titre`}>{titre}</title>}
      {SCENES[nom](id)}
    </svg>
  );
}

type SansNom = Omit<IllustrationProps, 'nom'>;
export const IllustrationAccueil = (p: SansNom) => <Illustration nom="accueil" {...p} />;
export const IllustrationAucunResultat = (p: SansNom) => <Illustration nom="aucun-resultat" {...p} />;
export const IllustrationCalendrierVide = (p: SansNom) => <Illustration nom="calendrier-vide" {...p} />;
export const IllustrationSynthesePrete = (p: SansNom) => <Illustration nom="synthese-prete" {...p} />;

/* ── Motifs de fond ─────────────────────────────────────────────────────── */

const encoder = (svg: string) => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;

/** Trame de points (0.8 px tous les 18 px, navy à 16 %), pour `background-image`. */
export const MOTIF_POINTS_URI = encoder(
  `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18"><circle cx="9" cy="9" r="0.8" fill="${NAVY}" fill-opacity="0.16"/></svg>`,
);

/** Réglette de graduations (une longue, trois courtes, pas de 6 px), à répéter en `repeat-x`. */
export const MOTIF_GRADUATIONS_URI = encoder(
  `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="12"><path d="M0.5 0v12M6.5 0v5M12.5 0v7M18.5 0v5" stroke="${NAVY}" stroke-opacity="0.18"/></svg>`,
);

export type MotifFondProps = Omit<SVGProps<SVGSVGElement>, 'children' | 'ref'> & {
  motif?: 'points' | 'graduations';
  /** Opacité globale (défaut 1 ; les motifs sont déjà très doux). */
  intensite?: number;
  /** Estompe le motif vers les bords (fondu radial), comme le hero MDose. Défaut : true. */
  fondu?: boolean;
};

/** Motif de fond décoratif : SVG absolu qui remplit son parent (`position: relative`). */
export function MotifFond({ motif = 'points', intensite = 1, fondu = true, style, ...reste }: MotifFondProps) {
  const id = `mf${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  return (
    <svg
      aria-hidden
      focusable="false"
      width="100%"
      height="100%"
      style={{ position: 'absolute', inset: 0, pointerEvents: 'none', opacity: intensite, ...style }}
      {...reste}
    >
      <defs>
        {motif === 'points' ? (
          <pattern id={`${id}-p`} width="18" height="18" patternUnits="userSpaceOnUse">
            <circle cx="9" cy="9" r="0.8" fill={NAVY} fillOpacity="0.16" />
          </pattern>
        ) : (
          <pattern id={`${id}-p`} width="24" height="12" patternUnits="userSpaceOnUse">
            <path d="M0.5 0v12M6.5 0v5M12.5 0v7M18.5 0v5" stroke={NAVY} strokeOpacity="0.18" />
          </pattern>
        )}
        <radialGradient id={`${id}-g`}>
          <stop offset="0.3" stopColor={BLANC} />
          <stop offset="1" stopColor={BLANC} stopOpacity="0" />
        </radialGradient>
        <mask id={`${id}-m`}>
          <rect width="100%" height="100%" fill={fondu ? `url(#${id}-g)` : BLANC} />
        </mask>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id}-p)`} mask={`url(#${id}-m)`} />
    </svg>
  );
}
