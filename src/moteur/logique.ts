/**
 * Évaluation à trois valeurs (vrai, faux, inconnu) des expressions de règles.
 * ET : un faux suffit pour faux; tous vrais pour vrai; sinon inconnu.
 * OU : un vrai suffit pour vrai; tous faux pour faux; sinon inconnu.
 * NON : inverse vrai et faux, préserve inconnu.
 */
import type { Concept, Critere, Etat3, Expr, Profil, Valeur3 } from '../contrat/types';
import { evaluerMax, evaluerMin, intervalleNaissance, libelleBornes, versJour } from './age';

export class Vocabulaire {
  readonly parId: Map<string, Concept>;
  private enfants = new Map<string, string[]>();

  constructor(readonly concepts: Concept[]) {
    this.parId = new Map(concepts.map((c) => [c.id, c]));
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

  /**
   * État résolu d’un concept : réponse explicite, sinon déduit d’un descendant présent
   * (le concept est alors présent) ou d’un ancêtre absent (le concept est alors absent).
   */
  resoudre(id: string, reponses: Record<string, Etat3>): { etat: Etat3; par?: string } {
    const explicite = reponses[id];
    if (explicite === 'present' || explicite === 'absent') return { etat: explicite };
    const desc = this.descendants(id).find((d) => reponses[d] === 'present');
    if (desc) return { etat: 'present', par: desc };
    const anc = this.ancetres(id).find((a) => reponses[a] === 'absent');
    if (anc) return { etat: 'absent', par: anc };
    return { etat: 'inconnu' };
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
      feuilles: r.feuilles.map((f) => ({
        ...f,
        libelle: `Exclusion : ${f.libelle}`,
        valeur: non(f.valeur),
      })),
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
  const { etat, par } = voc.resoudre(expr.concept, profil.concepts);
  const valeur: Valeur3 = etat === 'present' ? 'vrai' : etat === 'absent' ? 'faux' : 'inconnu';
  const libelle = voc.libelle(expr.concept) + (par ? ` (déduit de : ${voc.libelle(par)})` : '');
  return {
    valeur,
    feuilles: [{ cle: expr.concept, libelle, valeur, question: valeur === 'inconnu' ? voc.question(expr.concept) : undefined }],
  };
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
