/**
 * Évaluation à trois valeurs (vrai, faux, inconnu) des expressions de règles.
 * ET : un faux suffit pour faux; tous vrais pour vrai; sinon inconnu.
 * OU : un vrai suffit pour vrai; tous faux pour faux; sinon inconnu.
 * NON : inverse vrai et faux, préserve inconnu.
 */
import type { Concept, Critere, Etat3, Expr, Profil, Valeur3 } from '../contrat/types';
import { evaluerMax, evaluerMin, intervalleNaissance, libelleBornes, versJour } from './age';

/**
 * Concept tel que lu dans regles/concepts.json. Champ facultatif propre au moteur :
 * `demande_si` — cette précision est demandée (question posée à la place de celle du parent)
 * quand l’un de ces concepts est présent. Ex. : « tumeur solide entraînant une immunodépression »
 * est demandée quand « tumeur solide maligne » est présente.
 */
export type ConceptMoteur = Concept & { demande_si?: string[] };

/** Réponses contradictoires : un concept général déclaré absent, un concept plus précis déclaré présent. */
export interface Contradiction {
  /** Concept général déclaré absent. */
  ancetre: string;
  /** Concept plus précis déclaré présent. */
  descendant: string;
  message: string;
}

export interface Resolution {
  etat: Etat3;
  par?: string;
  /** Réponses contradictoires : l’état est ramené à « inconnu » (à préciser). */
  conflit?: Contradiction;
}

export class Vocabulaire {
  readonly parId: Map<string, ConceptMoteur>;
  private enfants = new Map<string, string[]>();

  constructor(readonly concepts: Concept[]) {
    this.parId = new Map(concepts.map((c) => [c.id, c as ConceptMoteur]));
    for (const c of concepts) for (const p of c.parents ?? []) {
      if (!this.enfants.has(p)) this.enfants.set(p, []);
      this.enfants.get(p)!.push(c.id);
    }
  }

  descendants(id: string, vus = new Set<string>()): string[] {
    for (const e of this.enfants.get(id) ?? []) {
      if (vus.has(e)) continue;
      vus.add(e);
      this.descendants(e, vus);
    }
    return [...vus];
  }

  ancetres(id: string, vus = new Set<string>()): string[] {
    for (const p of this.parId.get(id)?.parents ?? []) {
      if (vus.has(p)) continue;
      vus.add(p);
      this.ancetres(p, vus);
    }
    return [...vus];
  }

  enfantsDirects(id: string): string[] {
    return this.enfants.get(id) ?? [];
  }

  private contradiction(ancetre: string, descendant: string): Contradiction {
    return {
      ancetre,
      descendant,
      message: `Réponses contradictoires : « ${this.libelle(ancetre)} » est déclaré absent, mais « ${this.libelle(descendant)} », qui en fait partie, est déclaré présent. Corriger l’une des deux réponses.`,
    };
  }

  /**
   * État résolu d’un concept : réponse explicite, sinon déduit d’un descendant présent
   * (le concept est alors présent) ou d’un ancêtre absent (le concept est alors absent).
   * Réponses contradictoires (ancêtre déclaré absent et descendant déclaré présent) : « inconnu »,
   * avec le conflit, pour que rien ne soit conclu sur une base incohérente.
   */
  resoudre(id: string, reponses: Record<string, Etat3>): Resolution {
    const explicite = reponses[id];
    const desc = this.descendants(id).find((d) => reponses[d] === 'present');
    const anc = this.ancetres(id).find((a) => reponses[a] === 'absent');
    if (explicite === 'present') {
      if (anc) return { etat: 'inconnu', conflit: this.contradiction(anc, id) };
      return { etat: explicite };
    }
    if (explicite === 'absent') {
      if (desc) return { etat: 'inconnu', conflit: this.contradiction(id, desc) };
      return { etat: explicite };
    }
    if (desc && anc) return { etat: 'inconnu', conflit: this.contradiction(anc, desc) };
    if (desc) return { etat: 'present', par: desc };
    if (anc) return { etat: 'absent', par: anc };
    return { etat: 'inconnu' };
  }

  /** Toutes les contradictions entre réponses explicites (ancêtre absent, descendant présent). */
  contradictions(reponses: Record<string, Etat3>): Contradiction[] {
    const r: Contradiction[] = [];
    for (const [id, e] of Object.entries(reponses)) {
      if (e !== 'absent') continue;
      for (const d of this.descendants(id)) if (reponses[d] === 'present') r.push(this.contradiction(id, d));
    }
    return r;
  }

  /**
   * Précision à demander à la place d’un concept inconnu : un descendant encore inconnu dont
   * le champ `demande_si` vise un concept présent (ex. tumeur solide → « entraîne-t-elle une immunodépression? »).
   */
  precisionDemandee(id: string, reponses: Record<string, Etat3>): string | null {
    for (const d of this.descendants(id)) {
      const c = this.parId.get(d);
      if (!c?.demande_si?.length) continue;
      if (this.resoudre(d, reponses).etat !== 'inconnu') continue;
      if (c.demande_si.some((p) => this.resoudre(p, reponses).etat === 'present')) return d;
    }
    return null;
  }

  libelle(id: string): string {
    return this.parId.get(id)?.libelle ?? id;
  }

  question(id: string): string {
    const c = this.parId.get(id);
    return c?.question ?? `Préciser : ${c?.libelle ?? id}`;
  }
}

export interface ResultatExpr {
  valeur: Valeur3;
  feuilles: Critere[];
}

const et = (vs: Valeur3[]): Valeur3 => (vs.includes('faux') ? 'faux' : vs.every((v) => v === 'vrai') ? 'vrai' : 'inconnu');
const ou = (vs: Valeur3[]): Valeur3 => (vs.includes('vrai') ? 'vrai' : vs.every((v) => v === 'faux') ? 'faux' : 'inconnu');
const non = (v: Valeur3): Valeur3 => (v === 'vrai' ? 'faux' : v === 'faux' ? 'vrai' : 'inconnu');

export const QUESTION_AGE = 'Préciser l’âge : saisir une unité plus fine (mois, semaines, jours) ou la date de naissance.';

export function evaluer(expr: Expr, profil: Profil, voc: Vocabulaire): ResultatExpr {
  if ('tous' in expr || 'un_parmi' in expr) {
    const enfants = ('tous' in expr ? expr.tous : expr.un_parmi).map((e) => evaluer(e, profil, voc));
    const vs = enfants.map((e) => e.valeur);
    return { valeur: 'tous' in expr ? et(vs) : ou(vs), feuilles: enfants.flatMap((e) => e.feuilles) };
  }
  if ('non' in expr) {
    const r = evaluer(expr.non, profil, voc);
    return {
      valeur: non(r.valeur),
      feuilles: r.feuilles.map((f) => {
        const valeur = non(f.valeur);
        // Exclusion écartée (le critère exclu est absent) : jamais présentée comme un motif.
        const libelle =
          valeur === 'vrai'
            ? `${PREFIXE_EXCLUSION_NON_REMPLIE}${f.libelle}${f.cle === 'age' ? '' : ' (réponse : absent)'}`
            : `${PREFIXE_EXCLUSION}${f.libelle}`;
        return { ...f, libelle, valeur, nie: true } as CritereMoteur;
      }),
    };
  }
  if ('age' in expr) {
    const libelle = libelleBornes(expr.age.min, expr.age.max);
    const iv = intervalleNaissance(profil.age, profil.date_reference);
    const r = versJour(profil.date_reference);
    if (!iv || 'erreur' in iv || r === null) {
      return { valeur: 'inconnu', feuilles: [{ cle: 'age', libelle, valeur: 'inconnu', question: 'Saisir l’âge.' }] };
    }
    const vs: Valeur3[] = [];
    if (expr.age.min) vs.push(evaluerMin(iv, r, expr.age.min));
    if (expr.age.max) vs.push(evaluerMax(iv, r, expr.age.max));
    const valeur = et(vs);
    return { valeur, feuilles: [{ cle: 'age', libelle, valeur, question: valeur === 'inconnu' ? QUESTION_AGE : undefined }] };
  }
  const { etat, par, conflit } = voc.resoudre(expr.concept, profil.concepts);
  const valeur: Valeur3 = etat === 'present' ? 'vrai' : etat === 'absent' ? 'faux' : 'inconnu';
  if (conflit) {
    return {
      valeur,
      feuilles: [{ cle: expr.concept, libelle: `${voc.libelle(expr.concept)} (réponses contradictoires)`, valeur, question: conflit.message }],
    };
  }
  if (valeur === 'inconnu') {
    // Précision plus fine demandée par un concept présent (ex. tumeur solide → immunodépression?).
    const d = voc.precisionDemandee(expr.concept, profil.concepts);
    if (d) {
      return {
        valeur,
        feuilles: [{ cle: d, libelle: `${voc.libelle(expr.concept)} — à préciser : ${voc.libelle(d)}`, valeur, question: voc.question(d) }],
      };
    }
  }
  const libelle = voc.libelle(expr.concept) + (par ? ` (déduit de : ${voc.libelle(par)})` : '');
  return {
    valeur,
    feuilles: [{ cle: expr.concept, libelle, valeur, question: valeur === 'inconnu' ? voc.question(expr.concept) : undefined }],
  };
}

export const PREFIXE_EXCLUSION = 'Exclusion : ';
export const PREFIXE_EXCLUSION_NON_REMPLIE = 'Exclusion non remplie : ';

/** Critère du moteur : `nie` marque une feuille placée sous un « non » (exclusion). */
export type CritereMoteur = Critere & { nie?: boolean };

/**
 * Critère issu d’une exclusion (feuille sous un « non ») : ne compte ni comme motif
 * ni comme lien avec le profil, même quand l’exclusion est écartée.
 */
export function estCritereNie(c: Critere): boolean {
  return (c as CritereMoteur).nie === true || c.libelle.startsWith(PREFIXE_EXCLUSION) || c.libelle.startsWith(PREFIXE_EXCLUSION_NON_REMPLIE);
}

/** Concepts mentionnés dans une expression. */
export function conceptsDe(expr: Expr): string[] {
  if ('tous' in expr) return expr.tous.flatMap(conceptsDe);
  if ('un_parmi' in expr) return expr.un_parmi.flatMap(conceptsDe);
  if ('non' in expr) return conceptsDe(expr.non);
  if ('concept' in expr) return [expr.concept];
  return [];
}

export { et, ou, non };
