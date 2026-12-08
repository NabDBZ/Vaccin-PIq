/**
 * Âge civil à une date de référence, représenté par l’intervalle des dates de naissance possibles.
 *
 * Convention (à valider cliniquement) : une personne a atteint X unités le jour où
 * « date de naissance + X unités civiles » ≤ date de référence. Les mois et les années
 * sont civils; si le jour n’existe pas dans le mois d’arrivée (31, 29 février), on retient
 * le dernier jour du mois. Une semaine compte 7 jours.
 */
import type { Borne, SaisieAge, UniteAge } from '../contrat/types';

export type Jour = number; // nombre de jours depuis 1970-01-01 (UTC)

const MS = 86_400_000;

/** Plus petite année acceptée : une année plus courte (ex. « 0050 » tapée « 50 ») est incomplète. */
export const ANNEE_MIN = 1000;

/** Vrai si la date a la forme AAAA-MM-JJ mais une année incomplète (1 à 3 chiffres significatifs). */
export const anneeIncomplete = (iso: string) => /^0\d{3}-\d{2}-\d{2}$/.test(iso);

/**
 * Convertit une date AAAA-MM-JJ en jour. Retourne null si la date n’existe pas ou si l’année est
 * incomplète (< 1000) : une année à 1 ou 2 chiffres n’est jamais interprétée comme 19xx.
 */
export function versJour(iso: string): Jour | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const [a, mo, j] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (a < ANNEE_MIN) return null;
  // setUTCFullYear n’applique pas la correspondance 0–99 → 1900–1999 de Date.UTC.
  const date = new Date(0);
  date.setUTCFullYear(a, mo - 1, j);
  if (date.getUTCFullYear() !== a || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== j) return null;
  return Math.round(date.getTime() / MS);
}

export function versIso(j: Jour): string {
  return new Date(j * MS).toISOString().slice(0, 10);
}

/** Ajoute n unités civiles à une date. */
export function ajouter(j: Jour, n: number, unite: UniteAge): Jour {
  if (unite === 'jours') return j + n;
  if (unite === 'semaines') return j + 7 * n;
  const d = new Date(j * MS);
  const mois = d.getUTCMonth() + (unite === 'mois' ? n : 12 * n);
  const annee = d.getUTCFullYear() + Math.floor(mois / 12);
  const m = ((mois % 12) + 12) % 12;
  const dernier = new Date(Date.UTC(annee, m + 1, 0)).getUTCDate();
  return Math.round(Date.UTC(annee, m, Math.min(d.getUTCDate(), dernier)) / MS);
}

/** Vrai si la personne née le jour b a au moins n unités au jour r. */
export function aAtteint(b: Jour, r: Jour, n: number, unite: UniteAge): boolean {
  return ajouter(b, n, unite) <= r;
}

export interface IntervalleNaissance {
  /** Date de naissance la plus ancienne possible (personne la plus âgée). */
  min: Jour;
  /** Date de naissance la plus récente possible (personne la plus jeune). */
  max: Jour;
}

export type ErreurAge = { erreur: string };

/** Âge maximal accepté, quelle que soit l’unité ou le mode de saisie (en années révolues). */
export const AGE_MAX_ANS = 130;

/** Borne grossière par unité (un peu au-delà de AGE_MAX_ANS), avant le contrôle exact. */
const BORNE_GROSSIERE: Record<UniteAge, number> = {
  jours: (AGE_MAX_ANS + 1) * 366,
  semaines: Math.ceil(((AGE_MAX_ANS + 1) * 366) / 7),
  mois: (AGE_MAX_ANS + 1) * 12,
  ans: AGE_MAX_ANS + 1,
};
const MESSAGE_TROP_ELEVE = `Valeur trop élevée : l’âge ne peut dépasser ${AGE_MAX_ANS} ans.`;

/** Convertit la saisie en intervalle de naissances possibles, ou null si l’âge n’est pas saisi. */
export function intervalleNaissance(saisie: SaisieAge, dateReference: string): IntervalleNaissance | ErreurAge | null {
  const r = versJour(dateReference);
  if (r === null) return { erreur: 'Date de référence invalide (format AAAA-MM-JJ).' };
  if (saisie.mode === 'naissance') {
    if (!saisie.date_naissance) return null;
    if (anneeIncomplete(saisie.date_naissance)) return { erreur: 'Date de naissance incomplète : saisir l’année sur 4 chiffres (AAAA).' };
    const b = versJour(saisie.date_naissance);
    if (b === null) return { erreur: 'Date de naissance invalide.' };
    if (b > r) return { erreur: 'La date de naissance est postérieure à la date de référence.' };
    if (aAtteint(b, r, AGE_MAX_ANS + 1, 'ans')) return { erreur: `Date de naissance trop ancienne : l’âge ne peut dépasser ${AGE_MAX_ANS} ans.` };
    return { min: b, max: b };
  }
  const n = saisie.valeur;
  if (n === null || Number.isNaN(n)) return null;
  if (!Number.isInteger(n) || n < 0) return { erreur: 'Entrer un nombre entier positif ou nul.' };
  if (n > BORNE_GROSSIERE[saisie.unite]) return { erreur: MESSAGE_TROP_ELEVE };
  // max : naissance la plus récente telle que l’âge atteint n unités.
  let max = ajouter(r, -n, saisie.unite);
  while (aAtteint(max + 1, r, n, saisie.unite)) max++;
  while (!aAtteint(max, r, n, saisie.unite)) max--;
  // Même plafond pour toutes les unités : la personne la plus jeune possible n’a pas atteint AGE_MAX_ANS + 1 ans.
  if (aAtteint(max, r, AGE_MAX_ANS + 1, 'ans')) return { erreur: MESSAGE_TROP_ELEVE };
  // min : naissance la plus ancienne telle que l’âge n’atteint pas n + 1 unités.
  let min = ajouter(r, -(n + 1), saisie.unite);
  while (aAtteint(min, r, n + 1, saisie.unite)) min++;
  // Dates avant 1970 permises (jours négatifs); la boucle reste courte car partie d’une estimation.
  for (let k = 0; k < 40 && !aAtteint(min - 1, r, n + 1, saisie.unite); k++) min--;
  return { min, max };
}

export type Valeur3 = 'vrai' | 'faux' | 'inconnu';

/** Évalue une borne minimale (« X et plus » si inclusive, « plus de X » sinon). */
export function evaluerMin(iv: IntervalleNaissance, r: Jour, b: Borne): Valeur3 {
  const ok = (naiss: Jour) =>
    b.inclusif ? ajouter(naiss, b.valeur, b.unite) <= r : ajouter(naiss, b.valeur, b.unite) < r;
  const jeune = ok(iv.max);
  const vieux = ok(iv.min);
  if (jeune && vieux) return 'vrai';
  if (!jeune && !vieux) return 'faux';
  return 'inconnu';
}

/**
 * Évalue une borne maximale. Inclusive : « jusqu’à X » au sens de l’âge en unités révolues ≤ X,
 * c.-à-d. n’a pas encore atteint X + 1. Exclusive : « moins de X », c.-à-d. n’a pas atteint X.
 */
export function evaluerMax(iv: IntervalleNaissance, r: Jour, b: Borne): Valeur3 {
  const seuil = b.inclusif ? b.valeur + 1 : b.valeur;
  const ok = (naiss: Jour) => !aAtteint(naiss, r, seuil, b.unite);
  const jeune = ok(iv.max);
  const vieux = ok(iv.min);
  if (jeune && vieux) return 'vrai';
  if (!jeune && !vieux) return 'faux';
  return 'inconnu';
}

const NOMS: Record<UniteAge, [string, string]> = {
  jours: ['jour', 'jours'],
  semaines: ['semaine', 'semaines'],
  mois: ['mois', 'mois'],
  ans: ['an', 'ans'],
};
export const formatDuree = (n: number, u: UniteAge) => `${n} ${NOMS[u][n > 1 ? 1 : 0]}`;

export function libelleBornes(min?: Borne, max?: Borne): string {
  const parties: string[] = [];
  if (min) parties.push(min.inclusif ? `${formatDuree(min.valeur, min.unite)} ou plus` : `plus de ${formatDuree(min.valeur, min.unite)}`);
  if (max) parties.push(max.inclusif ? `au plus ${formatDuree(max.valeur, max.unite)} révolus` : `moins de ${formatDuree(max.valeur, max.unite)}`);
  return `Âge : ${parties.join(' et ')}`;
}

/** Description lisible de l’âge saisi. */
export function decrireAge(saisie: SaisieAge, dateReference: string): string | null {
  const iv = intervalleNaissance(saisie, dateReference);
  if (!iv || 'erreur' in iv) return null;
  const r = versJour(dateReference)!;
  if (saisie.mode === 'naissance') {
    const b = iv.min;
    let ans = 0;
    while (aAtteint(b, r, ans + 1, 'ans')) ans++;
    let mois = 0;
    while (aAtteint(b, r, mois + 1, 'mois')) mois++;
    const jours = r - b;
    if (ans >= 2) return `${formatDuree(ans, 'ans')} (${mois} mois)`;
    return `${mois} mois (${jours} jours, ${Math.floor(jours / 7)} semaines)`;
  }
  return formatDuree(saisie.valeur!, saisie.unite);
}
