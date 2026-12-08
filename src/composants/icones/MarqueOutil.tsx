/**
 * Marque de l'outil « Consultation du PIQ », dérivée de l'identité MDose.ai.
 *
 * Symbole : un « Q » en orbite (anneau glacier #b5d1d8, comme les lettres de l'icône ronde MDose)
 * dont le quart inférieur droit est fait de graduations radiales, en écho à l'éventail
 * qui termine le D du logo. La queue du Q est une graduation plus longue en dégradé sky.
 * Le tout est posé sur une tuile au dégradé « profond » (#084a91 → #001449).
 *
 * Mot-symbole : « PIQ » en lettres condensées navy ; le I est une échelle de seringue
 * en dégradé blue → sky (signature des graduations).
 *
 * Fichiers statiques équivalents : src/assets/marque-outil.svg ; src/assets/favicon-outil.svg et
 * public/favicon-outil.svg (variante optique simplifiée, identiques entre eux).
 */
import { useId, type SVGProps } from 'react';

export const COULEURS_MARQUE = {
  navy: '#001449',
  blue: '#084a91',
  sky: '#2291d1',
  skyClair: '#8cccf1',
  glacier: '#b5d1d8',
  pale: '#eef6fa',
  muted: '#536579',
} as const;

const C = COULEURS_MARQUE;

/** Graduations radiales du quart inférieur droit de l'anneau (grille 32) : 4 traits à 10°, 25°, 65° et 80°. */
const TICKS_ANNEAU = 'M20.92 16.46 23.87 16.98 M20.48 17.82 23.2 19.09 M17.82 20.48 19.09 23.2 M16.46 20.92 16.98 23.87';

/**
 * Variante optique pour 24 px et moins (onglet, favicon) : 2 traits plus épais à 15° et 75°.
 * Avec la queue du Q à 45°, l'éventail reste lisible (3 rayons) au lieu de se fondre en gris.
 */
const TICKS_ANNEAU_PETIT = 'M20.91 16.95 24 17.78 M16.95 20.91 17.78 24';

/** Hauteur (px) en dessous de laquelle la variante optique simplifiée est utilisée. */
export const SEUIL_MARQUE_SIMPLIFIEE = 24;

/** Symbole seul, grille 32 × 32 ; `id` préfixe les dégradés. */
function Symbole({ id, simplifie = false }: { id: string; simplifie?: boolean }) {
  return (
    <>
      <defs>
        <linearGradient id={`${id}-tuile`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={C.blue} />
          <stop offset="0.8" stopColor={C.navy} />
        </linearGradient>
        <linearGradient id={`${id}-queue`} x1="19.7" y1="19.7" x2="24.3" y2="24.3" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor={C.sky} />
          <stop offset="1" stopColor={C.skyClair} />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="7" fill={`url(#${id}-tuile)`} />
      <path d="M22.5 15.5A7 7 0 1 0 15.5 22.5" fill="none" stroke={C.glacier} strokeWidth={simplifie ? 3.4 : 3} />
      <path
        d={simplifie ? TICKS_ANNEAU_PETIT : TICKS_ANNEAU}
        fill="none"
        stroke={C.glacier}
        strokeWidth={simplifie ? 2.2 : 1.5}
      />
      <path d="M19.74 19.74 24.34 24.34" fill="none" stroke={`url(#${id}-queue)`} strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="15.5" cy="15.5" r={simplifie ? 2 : 1.7} fill={C.sky} />
    </>
  );
}

/** Barreaux du I gradué (mot-symbole). */
const BARREAUX_I = [21.4, 24.4, 27.4, 30.4, 33.4];

function MotSymbole({ id }: { id: string }) {
  return (
    <>
      <defs>
        <linearGradient id={`${id}-i`} x1="0" y1="9" x2="0" y2="39" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor={C.blue} />
          <stop offset="1" stopColor={C.sky} />
        </linearGradient>
      </defs>
      <g transform="scale(1.5)">
        <Symbole id={id} />
      </g>
      {/* P */}
      <path
        fill={C.navy}
        fillRule="evenodd"
        d="M58 9h11c5.8 0 9 3.3 9 9.6s-3.2 9.6-9 9.6h-4.4V39H58Z M64.6 14.6v8h3.9c2.2 0 3.1-1.3 3.1-4s-.9-4-3.1-4Z"
      />
      {/* I gradué */}
      <g fill={`url(#${id}-i)`}>
        <rect x="82" y="9" width="6.6" height="11" />
        {BARREAUX_I.map((y) => (
          <rect key={y} x="82" y={y} width="6.6" height="1.8" />
        ))}
        <rect x="82" y="36.4" width="6.6" height="2.6" />
      </g>
      {/* Q */}
      <path
        fill={C.navy}
        fillRule="evenodd"
        d="M102 9h3a9 9 0 0 1 9 9v12a9 9 0 0 1-9 9h-3a9 9 0 0 1-9-9V18a9 9 0 0 1 9-9Z M103.5 15a3.9 3.9 0 0 0-3.9 3.9v10.2a3.9 3.9 0 0 0 7.8 0V18.9a3.9 3.9 0 0 0-3.9-3.9Z"
      />
      <path d="M108.6 36.6 112.2 41.6 M111.2 34.6 116.4 38.4 M112.9 31.8 118.8 34" stroke={C.navy} strokeWidth="2.2" />
      {/* Libellés */}
      <text
        x="128"
        y="24"
        fill={C.navy}
        fontFamily="'Bricolage Grotesque Variable', 'Bricolage Grotesque', Roboto, Arial, sans-serif"
        fontSize="16"
        fontWeight="600"
        letterSpacing="-0.4"
      >
        Consultation
      </text>
      <text
        x="128.5"
        y="36"
        fill={C.blue}
        fontFamily="Roboto, Arial, sans-serif"
        fontSize="7.2"
        fontWeight="500"
        letterSpacing="0.9"
      >
        PROTOCOLE D’IMMUNISATION
      </text>
    </>
  );
}

export type MarqueOutilProps = Omit<SVGProps<SVGSVGElement>, 'children' | 'ref'> & {
  /** `complete` : symbole + « PIQ » + libellés (268 × 48). `compacte` : symbole seul (32 × 32). */
  variante?: 'complete' | 'compacte';
  /** Hauteur en px (défaut : 40 pour `complete`, 32 pour `compacte`). */
  hauteur?: number;
  /** Libellé accessible. Passer `null` pour une marque décorative (à côté d'un texte visible). */
  titre?: string | null;
};

export function MarqueOutil({ variante = 'complete', hauteur, titre = 'Consultation du PIQ', ...reste }: MarqueOutilProps) {
  const brut = useId();
  const id = `mq${brut.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const compacte = variante === 'compacte';
  const [l, h] = compacte ? [32, 32] : [268, 48];
  const hautPx = hauteur ?? (compacte ? 32 : 40);
  const accessible = titre ? { role: 'img' as const, 'aria-labelledby': `${id}-titre` } : { 'aria-hidden': true as const };
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${l} ${h}`}
      height={hautPx}
      width={(hautPx * l) / h}
      focusable="false"
      {...accessible}
      {...reste}
    >
      {titre && <title id={`${id}-titre`}>{titre}</title>}
      {compacte ? <Symbole id={id} simplifie={hautPx <= SEUIL_MARQUE_SIMPLIFIEE} /> : <MotSymbole id={id} />}
    </svg>
  );
}

export default MarqueOutil;
