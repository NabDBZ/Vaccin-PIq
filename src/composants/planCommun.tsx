/**
 * Données partagées du plan vaccinal (onglet Plan, Produits, Calendrier, Synthèse et PDF).
 *
 * - `usePlanCourant` calcule le résultat du moteur et le plan à partir de l’état de la consultation
 *   (profil, vaccins reçus, historique inconnu, règles candidates) et des ajouts manuels.
 * - Les ajouts manuels et les semaines de grossesse vivent dans un petit magasin EN MÉMOIRE
 *   (jamais dans l’URL ni le stockage), lié au numéro de consultation : « Nouveau profil » les efface.
 *   Provisoire : à déplacer dans `src/etat/consultation.tsx` (champs `ajoutsPlan` et `semainesGrossesse`).
 */
import { useCallback, useMemo, useSyncExternalStore } from 'react';
import type { ResultatProduit } from '../contrat/types';
import { useConsultation, aujourdhuiQuebec } from '../etat/consultation';
import { schemasDe, useDonnees } from '../etat/donnees';
import { Vocabulaire } from '../moteur/logique';
import { consulter, type ResultatConsultation } from '../moteur/moteur';
import { construirePlan, planEnTexte, LIBELLES_STATUT, type ElementPlan, type PlanVaccinal, type ProchaineDose } from '../moteur/plan';
import { dateLongue } from '../moteur/synthese';

/* ------------------------------------------------------------------ */
/* Magasin en mémoire : ajouts manuels et semaines de grossesse          */
/* ------------------------------------------------------------------ */

interface EtatLocal {
  cle: string;
  ajouts: string[];
  semaines: number | null;
}
const AUCUN: string[] = [];
let etatLocal: EtatLocal = { cle: '', ajouts: AUCUN, semaines: null };
const abonnes = new Set<() => void>();
const abonner = (f: () => void) => {
  abonnes.add(f);
  return () => abonnes.delete(f);
};
const lire = () => etatLocal;

export function useEtatLocalPlan() {
  const { numero, demo } = useConsultation();
  const cle = `${numero}|${demo ?? ''}`;
  const snap = useSyncExternalStore(abonner, lire, lire);
  const courant = snap.cle === cle ? snap : null;
  const maj = useCallback(
    (f: (e: EtatLocal) => Partial<EtatLocal>) => {
      const base = etatLocal.cle === cle ? etatLocal : { cle, ajouts: AUCUN, semaines: null };
      etatLocal = { ...base, ...f(base) };
      abonnes.forEach((x) => x());
    },
    [cle],
  );
  return {
    ajouts: courant?.ajouts ?? AUCUN,
    semaines: courant?.semaines ?? null,
    ajouter: useCallback((id: string) => maj((e) => ({ ajouts: e.ajouts.includes(id) ? e.ajouts : [...e.ajouts, id] })), [maj]),
    retirer: useCallback((id: string) => maj((e) => ({ ajouts: e.ajouts.filter((x) => x !== id) })), [maj]),
    setSemaines: useCallback((n: number | null) => maj(() => ({ semaines: n })), [maj]),
  };
}

/* ------------------------------------------------------------------ */
/* Résultat et plan                                                     */
/* ------------------------------------------------------------------ */

/** Secondaire : aucun lien avec le profil autre que l’âge (même définition que la page de consultation). */
export function estSecondaire(p: ResultatProduit, proches: Set<string>): boolean {
  if (p.pistes.length) return false;
  if (p.evaluations.some((e) => e.etat === 'applicable')) return false;
  if (p.evaluations.some((e) => e.manquants.some((m) => proches.has(m.cle)))) return false;
  return p.evaluations.every((e) => e.satisfaits.every((s) => s.cle === 'age'));
}

export interface PlanCourant {
  plan: PlanVaccinal | null;
  /** Identifiants des produits ajoutés à la main. */
  manuels: Set<string>;
  resultat: ResultatConsultation | null;
  /** Résultat sans les produits reliés au profil par l’âge seulement. */
  principaux: ResultatConsultation | null;
  voc: Vocabulaire;
  proches: Set<string>;
  /** Âge valide ou au moins une réponse : le plan a un sens. */
  saisi: boolean;
  /** Produit du moteur (ou produit synthétique pour un ajout manuel), par identifiant. */
  produit: (id: string) => ResultatProduit | null;
}

export function usePlanCourant(): PlanCourant {
  const { donnees } = useDonnees();
  const c = useConsultation();
  const { ajouts, semaines } = useEtatLocalPlan();
  const voc = useMemo(() => new Vocabulaire(donnees?.regles.concepts ?? []), [donnees]);
  const resultat = useMemo(() => (donnees ? consulter(donnees, c.profil, { modeEssai: c.modeEssai }) : null), [donnees, c.profil, c.modeEssai]);
  const proches = useMemo(() => {
    const s = new Set<string>();
    for (const [id, e] of Object.entries(c.profil.concepts)) {
      if (e !== 'present') continue;
      s.add(id);
      voc.descendants(id).forEach((x) => s.add(x));
      voc.ancetres(id).forEach((x) => s.add(x));
    }
    return s;
  }, [c.profil.concepts, voc]);
  const principaux = useMemo(
    () => (resultat ? { ...resultat, produits: resultat.produits.filter((p) => !estSecondaire(p, proches)) } : null),
    [resultat, proches],
  );
  const saisi = c.profil.age.valeur !== null || !!c.profil.age.date_naissance || Object.keys(c.profil.concepts).length > 0;
  const grossesse = c.profil.concepts.grossesse === 'present';

  const calcul = useMemo(() => {
    const manuels = new Set<string>();
    const synthetiques = new Map<string, ResultatProduit>();
    if (!donnees || !principaux) return { plan: null, manuels, synthetiques };
    const presents = new Set(principaux.produits.map((p) => p.fiche.id));
    for (const id of ajouts) {
      const f = donnees.ficheParId.get(id);
      if (!f || presents.has(id)) continue;
      manuels.add(id);
      synthetiques.set(id, { fiche: f, pistes: [], evaluations: [], niveau: 'piste' });
    }
    try {
      const plan = construirePlan({
        resultat: { ...principaux, produits: [...principaux.produits, ...synthetiques.values()] },
        schemas: schemasDe(donnees),
        recus: c.recus,
        profil: c.profil,
        voc,
        // Le résultat du moteur ne contient déjà les règles candidates que si elles sont activées.
        inclureCandidates: true,
        historiqueInconnu: c.historiqueInconnu,
        semainesGrossesse: grossesse ? semaines : null,
      });
      plan.elements = plan.elements.map((e) => (manuels.has(e.produitId) ? { ...e, pourquoi: ['Ajouté manuellement'], regleCandidate: false } : e));
      return { plan, manuels, synthetiques };
    } catch {
      return { plan: null, manuels, synthetiques };
    }
  }, [donnees, principaux, ajouts, c.recus, c.profil, voc, c.historiqueInconnu, grossesse, semaines]);

  const produit = useCallback(
    (id: string) => resultat?.produits.find((p) => p.fiche.id === id) ?? calcul.synthetiques.get(id) ?? null,
    [resultat, calcul.synthetiques],
  );
  return { plan: saisi ? calcul.plan : null, manuels: calcul.manuels, resultat, principaux, voc, proches, saisi, produit };
}

/* ------------------------------------------------------------------ */
/* Textes                                                               */
/* ------------------------------------------------------------------ */

const pluriel = (n: number, s: string, p = `${s}s`) => `${n} ${n > 1 ? p : s}`;

/** Motifs du plan lisibles par la personne : sans les exclusions écartées (« Exclusion non remplie : … »),
 *  qui restent visibles dans le tiroir de détails. */
export function pourquoiEnClair(e: ElementPlan): string {
  const motifs = e.pourquoi.filter((m) => !/^Exclusion non remplie/i.test(m));
  return motifs.length ? motifs.join(' · ') : 'Relié au profil par le PIQ';
}

/** « 7 janvier 2027 » */
export const dateFr = (iso: string) => dateLongue(iso);

/** « aujourd’hui » si la date de référence est la date du jour, sinon « le 10 décembre 2026 ». */
export function quandReference(dateReference: string): string {
  return dateReference === aujourdhuiQuebec() ? 'aujourd’hui' : `le ${dateFr(dateReference)}`;
}

/** Schéma en clair : « 2 doses · intervalle minimal 4 semaines ». Null si le schéma n’est pas utilisable. */
export function schemaEnClair(e: ElementPlan, avecRecu = false): string | null {
  const s = e.schema;
  if (!s || s.confiance === 'aucune') return null;
  if (s.doses === null) return s.doses_libelle ? `Doses : ${s.doses_libelle} selon la situation` : null;
  const morceaux = [pluriel(s.doses, 'dose')];
  const iv = s.intervalles[0];
  if (iv?.minimal) morceaux.push(`intervalle minimal ${iv.minimal.libelle}`);
  else if (iv?.recommande) morceaux.push(`intervalle recommandé ${iv.recommande.libelle}`);
  else if (s.intervalle_depuis_derniere_dose && avecRecu) {
    const d = s.intervalle_depuis_derniere_dose;
    const lib = d.minimal?.libelle ?? d.recommande?.libelle;
    if (lib) morceaux.push(`${lib} après la dernière dose`);
  }
  return morceaux.join(' · ');
}

/** Moment d’une dose, repris du PIQ (calendrier, grossesse, saison), première lettre en majuscule. */
const majuscule = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** « Dose 2 à partir du 7 janvier 2027 », « Dose 1 dès aujourd’hui », ou le moment selon le PIQ. */
export function doseEnClair(p: ProchaineDose, dateReference: string): string {
  if (p.aPartirDu === null) return p.moment ? `Dose ${p.numero} : ${p.moment}` : `Dose ${p.numero} : date à préciser`;
  if (p.aPartirDu === dateReference) return `Dose ${p.numero} dès ${quandReference(dateReference)}`;
  return `Dose ${p.numero} à partir du ${dateFr(p.aPartirDu)}`;
}

/** Moment selon le PIQ à afficher sous la date (sauf s’il est déjà la phrase principale). */
export function momentEnClair(p: ProchaineDose): string | null {
  return p.aPartirDu !== null && p.moment ? majuscule(p.moment) : null;
}

const GRATUITE: Record<string, string> = { G: 'Gratuit', R: 'Recommandé, non gratuit', A: 'Autorisé, non gratuit' };

/** Codes G/R/A et gratuité en clair : « Gratuit » ; « G ou R selon la ligne ». */
export function gratuiteEnClair(code: string | null): string | null {
  if (!code) return null;
  const codes = code.split('/');
  if (codes.length === 1) return GRATUITE[codes[0]] ?? null;
  return `${codes.join(' ou ')} selon la ligne du PIQ`;
}

/** Doses reçues en clair : « 1 dose reçue le 1er décembre 2025 », « Série complète ». */
export function recuEnClair(r: { doses: number | null; derniere: string | null; complet?: boolean } | undefined): string | null {
  if (!r) return null;
  const morceaux: string[] = [];
  if (r.doses === null) morceaux.push('Reçu (nombre de doses inconnu)');
  else morceaux.push(`${pluriel(r.doses, 'dose')} reçue${r.doses > 1 ? 's' : ''}`);
  if (r.derniere) morceaux.push(`${r.doses !== null && r.doses > 1 ? 'dernière le' : 'le'} ${dateFr(r.derniere)}`);
  if (r.complet) morceaux.push('série complète');
  return morceaux.join(' · ');
}

/** Un mot pour le statut, en minuscules dans les phrases. */
export const STATUTS_COURTS = LIBELLES_STATUT;

/**
 * Texte du plan pour la synthèse copiée : `planEnTexte` du moteur, avec des libellés en langage clair,
 * puis les vaccins déjà reçus déclarés. Ne dit jamais qu’une dose est due.
 */
export function planEnTexteClair(plan: PlanVaccinal, recus: Record<string, { doses: number | null; derniere: string | null; complet?: boolean }>): string {
  const texte = planEnTexte(plan)
    .replace(/règle candidate, à vérifier/g, 'à vérifier : lien non validé par un clinicien')
    .replace(/voir la posologie PIQ/g, 'voir la posologie du PIQ')
    .replace(/Vaccinologie pratique\./g, 'la section Vaccinologie pratique du PIQ.')
    .replace(/\b(\d{4}-\d{2}-\d{2})\b/g, (iso) => dateFr(iso));
  const ids = Object.keys(recus);
  if (!ids.length) return texte;
  const lignes = ids.map((id) => {
    const e = plan.elements.find((x) => x.produitId === id);
    return `- ${e?.sigle ?? id} : ${recuEnClair(recus[id])}`;
  });
  return `${texte}\n\nVaccins déjà reçus (déclarés)\n${lignes.join('\n')}`;
}
