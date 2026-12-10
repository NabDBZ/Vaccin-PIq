/**
 * Données partagées du plan vaccinal (onglet Plan, Produits, Calendrier, Synthèse et PDF).
 *
 * - `usePlanCourant` calcule le résultat du moteur et le plan à partir de l’état de la consultation
 *   (profil, vaccins reçus, historique inconnu, semaines de grossesse, ajouts manuels, règles candidates)
 *   et des règles du plan (`reglesPlanDe(donnees.regles)` : grossesse, combinés, statut non prouvé).
 * - Tout l’état vit dans `src/etat/consultation.tsx`, en mémoire seulement : « Nouveau profil » l’efface.
 */
import { useCallback, useMemo } from 'react';
import type { Etat3, ResultatProduit } from '../contrat/types';
import { useConsultation, aujourdhuiQuebec } from '../etat/consultation';
import { schemasDe, useDonnees } from '../etat/donnees';
import { Vocabulaire } from '../moteur/logique';
import { consulter, type ResultatConsultation } from '../moteur/moteur';
import { deductionsSemaines as deductionsMoteur } from '../moteur/questionnaire';
import {
  construirePlan,
  planEnTexte,
  reglesPlanDe,
  LIBELLES_STATUT,
  type DosesRecues,
  type ElementPlan,
  type PlanVaccinal,
  type ProchaineDose,
  type StatutPlan,
} from '../moteur/plan';
import { dateLongue } from '../moteur/synthese';

/* ------------------------------------------------------------------ */
/* Semaines de grossesse                                                */
/* ------------------------------------------------------------------ */

/** Semaines de grossesse révolues (état de la consultation) : `[valeur, modifier]`. */
export function useSemainesGrossesse(): [number | null, (n: number | null) => void] {
  const c = useConsultation();
  return [c.semainesGrossesse, c.setSemainesGrossesse];
}

/** Concepts « trimestre » et « 32e à 36e semaine » remplacés par le champ des semaines dans le questionnaire. */
export const CONCEPTS_SEMAINES = ['grossesse_13_semaines_plus', 'grossesse_32_36_semaines'];

/**
 * Réponses déduites d’un nombre de semaines de grossesse (`deductionsSemaines` du moteur), à appliquer au
 * profil. « Enceinte » est déjà répondu (le champ n’apparaît que sous Oui) : seules les semaines sont
 * reprises. Un concept non déduit (ex. 32 à 36 semaines après la 36e) est remis à blanc plutôt que gardé périmé.
 */
export function deductionsSemaines(semaines: number): Record<string, Etat3 | null> {
  const { grossesse: _g, ...reste } = deductionsMoteur(semaines);
  void _g;
  return { ...Object.fromEntries(CONCEPTS_SEMAINES.map((x) => [x, null])), ...reste };
}

/* ------------------------------------------------------------------ */
/* Champs facultatifs des éléments du plan                              */
/* ------------------------------------------------------------------ */

/** Produit combiné qui contient cet élément (ex. HB inclus dans DCaT-HB-VPI-Hib), s’il y a lieu. */
export function inclusDans(e: ElementPlan): string | null {
  return e.inclusDans?.trim() || null;
}

/** Citation du PIQ qui justifie un report (« après la grossesse »). */
export function citationReport(e: ElementPlan): string | null {
  return e.citationReport?.trim() || null;
}

/** Vrai si l’élément vient de la rubrique « Personnes qui ne peuvent pas prouver leur statut vaccinal ». */
export function estAmorcage(e: ElementPlan): boolean {
  return !!e.amorcer;
}

/** Extraits du PIQ qui justifient le statut (règles du plan), s’il y en a. */
export function citationsStatut(e: ElementPlan): { motif: string | null; extraits: { texte: string; url?: string; rubrique?: string }[] } {
  const extraits = (e.citations ?? [])
    .filter((c) => c && typeof c.extrait === 'string' && c.extrait.trim())
    .map((c) => ({ texte: c.extrait, url: c.url ?? undefined, rubrique: c.rubrique ?? undefined }));
  // Un même extrait peut être cité deux fois (ex. conduite et calendrier) : une seule fois à l’écran.
  const vus = new Set<string>();
  return { motif: e.motifStatut?.trim() || null, extraits: extraits.filter((x) => !vus.has(x.texte) && vus.add(x.texte)) };
}

/** Libellé d’un statut du plan. */
export function libelleStatut(statut: StatutPlan): string {
  return LIBELLES_STATUT[statut] ?? statut;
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
  /**
   * Plan recalculé en comptant les vaccins cochés « Donner aujourd’hui » comme reçus aujourd’hui (une dose de plus,
   * dernière dose à la date de référence) : ses `visites` forment le calendrier suggéré. Égal à `plan` sans sélection.
   */
  planApres: PlanVaccinal | null;
  /** Vaccins cochés « Donner aujourd’hui » encore possibles aujourd’hui (identifiants de fiche). */
  donnes: string[];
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

/**
 * Vrai si une dose de l’élément est possible à la date de référence selon le plan : statut « à faire » (jamais
 * « après la grossesse », « inclus » ni « à préciser »), et prochaine dose datée au plus tard ce jour-là, ou sans
 * moment particulier (schéma non daté).
 */
export function possibleAujourdhui(e: ElementPlan, dateReference: string): boolean {
  if (e.statut !== 'a_faire') return false;
  const p = e.prochaines[0];
  if (!p) return true;
  return p.aPartirDu !== null && p.aPartirDu <= dateReference;
}

/**
 * Calendrier suggéré : visites après la date de référence du plan recalculé, sans les doses des vaccins encore
 * possibles aujourd’hui mais non cochés (ils sont « À prévoir dès que possible », leurs dates n’ont pas de base).
 */
export function visitesSuggerees(planApres: PlanVaccinal): PlanVaccinal['visites'] {
  const ref = planApres.dateReference;
  const enAttente = new Set(planApres.elements.filter((e) => possibleAujourdhui(e, ref)).map((e) => e.produitId));
  return planApres.visites
    .filter((v) => v.date > ref)
    .map((v) => ({ ...v, doses: v.doses.filter((d) => !enAttente.has(d.produitId)) }))
    .filter((v) => v.doses.length > 0);
}

/** Doses reçues complétées par les vaccins donnés aujourd’hui (une dose de plus, dernière dose à la date de référence). */
export function recusAvecDonnes(
  plan: PlanVaccinal,
  recus: Record<string, DosesRecues>,
  donnes: string[],
): Record<string, DosesRecues> {
  const x = { ...recus };
  for (const id of donnes) {
    const e = plan.elements.find((y) => y.produitId === id);
    if (!e) continue;
    const avant = recus[id]?.doses ?? 0;
    const numero = e.prochaines[0]?.numero ?? avant + 1;
    x[id] = { doses: Math.max(numero, avant + 1), derniere: plan.dateReference, complet: false };
  }
  return x;
}

export function usePlanCourant(): PlanCourant {
  const { donnees } = useDonnees();
  const c = useConsultation();
  const ajouts = c.ajoutsPlan;
  const semaines = c.semainesGrossesse;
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
  /* Produits prévus au calendrier régulier importé à un repère actuel ou à venir (moins de 2 ans, plan :
   * `calendrierRegulier`) : jamais secondaires, même si l’âge seul les relie au profil (ex. RRO-Var à 1 an,
   * Men-C-ACWY à 18 mois pour un bébé de 2 mois). */
  const duCalendrier = useMemo(() => {
    const s = new Set<string>();
    if (!donnees || !resultat) return s;
    try {
      const plan = construirePlan({
        resultat,
        schemas: schemasDe(donnees),
        recus: c.recus,
        profil: c.profil,
        voc,
        inclureCandidates: true,
        historiqueInconnu: c.historiqueInconnu,
        reglesPlan: reglesPlanDe(donnees.regles),
      });
      for (const e of plan.elements) if (e.calendrierRegulier) s.add(e.produitId);
    } catch {
      /* plan impossible : aucun produit du calendrier ajouté */
    }
    return s;
  }, [donnees, resultat, c.recus, c.profil, voc, c.historiqueInconnu]);
  const principaux = useMemo(
    () =>
      resultat
        ? { ...resultat, produits: resultat.produits.filter((p) => duCalendrier.has(p.fiche.id) || !estSecondaire(p, proches)) }
        : null,
    [resultat, proches, duCalendrier],
  );
  const saisi = c.profil.age.valeur !== null || !!c.profil.age.date_naissance || Object.keys(c.profil.concepts).length > 0;
  const grossesse = c.profil.concepts.grossesse === 'present';

  const calcul = useMemo(() => {
    const manuels = new Set<string>();
    const synthetiques = new Map<string, ResultatProduit>();
    const vide = { plan: null, planApres: null, donnes: [] as string[], manuels, synthetiques, horsResultat: new Map<string, ResultatProduit>() };
    if (!donnees || !principaux) return vide;
    const presents = new Set(principaux.produits.map((p) => p.fiche.id));
    for (const id of ajouts) {
      const f = donnees.ficheParId.get(id);
      if (!f || presents.has(id)) continue;
      manuels.add(id);
      synthetiques.set(id, { fiche: f, pistes: [], evaluations: [], niveau: 'piste' });
    }
    const calculer = (recus: Record<string, DosesRecues>) => {
      const plan = construirePlan({
        resultat: { ...principaux, produits: [...principaux.produits, ...synthetiques.values()] },
        schemas: schemasDe(donnees),
        recus,
        profil: c.profil,
        voc,
        // Le résultat du moteur ne contient déjà les règles candidates que si elles sont activées.
        inclureCandidates: true,
        historiqueInconnu: c.historiqueInconnu,
        semainesGrossesse: grossesse ? semaines : null,
        // Règles du plan : report après la grossesse (VPH, RRO, Var, RRO-Var), monovalents inclus dans un
        // combiné du calendrier régulier, conduite « statut vaccinal non prouvé ».
        reglesPlan: reglesPlanDe(donnees.regles),
      });
      plan.elements = plan.elements.map((e) => (manuels.has(e.produitId) ? { ...e, pourquoi: ['Ajouté manuellement'], regleCandidate: false } : e));
      return plan;
    };
    try {
      const plan = calculer(c.recus);
      // Éléments ajoutés par les règles du plan sans produit du moteur (ex. RRO pour amorcer la vaccination) :
      // produit synthétique pour le tiroir de détails.
      const horsResultat = new Map<string, ResultatProduit>();
      for (const e of plan.elements) {
        const f = donnees.ficheParId.get(e.produitId);
        if (f && !principaux.produits.some((p) => p.fiche.id === e.produitId) && !synthetiques.has(e.produitId))
          horsResultat.set(e.produitId, { fiche: f, pistes: [], evaluations: [], niveau: 'piste' });
      }
      // Calendrier suggéré : seuls les vaccins cochés encore possibles aujourd’hui comptent.
      const donnes = c.donnesAujourdhui.filter((id) => {
        const e = plan.elements.find((x) => x.produitId === id);
        return !!e && possibleAujourdhui(e, plan.dateReference);
      });
      const planApres = donnes.length ? calculer(recusAvecDonnes(plan, c.recus, donnes)) : plan;
      return { plan, planApres, donnes, manuels, synthetiques, horsResultat };
    } catch {
      return vide;
    }
  }, [donnees, principaux, ajouts, c.recus, c.profil, voc, c.historiqueInconnu, grossesse, semaines, c.donnesAujourdhui]);

  const produit = useCallback(
    (id: string) =>
      resultat?.produits.find((p) => p.fiche.id === id) ?? calcul.synthetiques.get(id) ?? calcul.horsResultat.get(id) ?? null,
    [resultat, calcul.synthetiques, calcul.horsResultat],
  );
  return {
    plan: saisi ? calcul.plan : null,
    planApres: saisi ? calcul.planApres : null,
    donnes: saisi ? calcul.donnes : [],
    manuels: calcul.manuels,
    resultat,
    principaux,
    voc,
    proches,
    saisi,
    produit,
  };
}

/* ------------------------------------------------------------------ */
/* Langage courant                                                      */
/* ------------------------------------------------------------------ */

/** Champs ajoutés au plan par le moteur (nom courant, noms commerciaux), lus seulement s’ils existent. */
type ElementEtendu = ElementPlan & { nomCourant?: string | null; produitsCommerciaux?: string[] | null };

/** Repli lisible quand le moteur ne fournit pas de nom courant. */
const NOMS_COURANTS: Record<string, string> = {
  'inf-injectable': 'Grippe',
  'inf-intranasal': 'Grippe (vaporisateur nasal)',
  'covid-19': 'COVID-19',
  'dcat-dt': 'Coqueluche (dcaT)',
  'zona-su': 'Zona',
  vrs: 'VRS',
  'ac-vrs': 'VRS du bébé (anticorps)',
  'pneu-c': 'Pneumocoque',
  'pneu-p': 'Pneumocoque (polysaccharidique)',
  hb: 'Hépatite B',
  ha: 'Hépatite A',
  hahb: 'Hépatites A et B',
  hib: 'Hib',
  'men-b': 'Méningocoque B',
  'men-c-acwy': 'Méningocoque ACWY',
  'men-c-c': 'Méningocoque C',
  vph: 'VPH',
  rro: 'Rougeole (RRO)',
  var: 'Varicelle',
  'rro-var': 'Rougeole et varicelle',
  rota: 'Rotavirus',
  'dcat-hb-vpi-hib': 'Hexavalent (DCaT-HB-VPI-Hib)',
  vpi: 'Polio (VPI)',
};

/** Nom du vaccin en langage courant : `nomCourant` du moteur s’il existe, sinon un repli lisible, sinon le sigle. */
export function nomCourant(e: ElementPlan): string {
  const x = (e as ElementEtendu).nomCourant?.trim();
  return x || NOMS_COURANTS[e.produitId] || e.sigle;
}

/** Sigle du vaccin réellement proposé (ex. « dT » plutôt que « dcaT, dT » de la fiche). */
export const sigleVaccin = (e: ElementPlan) => e.vaccin?.trim() || e.sigle;

/**
 * Nom court d’une dose dans le calendrier : le vaccin propre à cette dose quand la fiche en regroupe plusieurs
 * (ex. « DCaT-VPI-Hib » à 1 an), sinon le nom courant (ramené au sigle entre parenthèses s’il est très long).
 */
export function nomDose(e: ElementPlan | undefined, numero: number, sigleRepli: string): string {
  if (!e) return sigleRepli;
  const p = e.prochaines.find((x) => x.numero === numero);
  if (p?.vaccin && p.vaccin !== sigleVaccin(e)) return p.vaccin;
  return nomBref(e);
}

/** Nom courant, ramené au sigle entre parenthèses s’il est très long (listes : « DCaT-HB-VPI-Hib »). */
export function nomBref(e: ElementPlan): string {
  const nom = nomCourant(e);
  const m = nom.length > 34 ? /\(([^()]+)\)\s*$/.exec(nom) : null;
  return m ? m[1] : nom;
}

/** Noms commerciaux tirés du PIQ (« Shingrix », « Boostrix ou Adacel »), ou null : rien n’est inventé ici. */
export function produitsCommerciaux(e: ElementPlan): string | null {
  const l = ((e as ElementEtendu).produitsCommerciaux ?? []).map((x) => x.trim()).filter(Boolean);
  if (!l.length) return null;
  return l.length === 1 ? l[0] : `${l.slice(0, -1).join(', ')} ou ${l[l.length - 1]}`;
}

/** « 7 janv. 2027 » */
export function dateAbregee(iso: string): string {
  const d = new Date(`${iso}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('fr-CA', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
    .format(d)
    .replace(/^1 /, '1er ');
}

/** « 2e dose » (rien pour une 1re dose). */
export const rangDose = (n: number) => (n > 1 ? `${n}e dose` : '');

/** Quand, en quelques mots : « aujourd’hui », « à partir du 7 janv. 2027 », « entre 26 et 32 semaines ». */
export function quandCourt(p: ProchaineDose | undefined, dateReference: string): string {
  if (!p) return 'dès que possible';
  const moment = p.moment ? momentCourt(p.moment) : null;
  if (p.aPartirDu === null) return moment ?? 'moment à préciser';
  if (p.aPartirDu <= dateReference) return moment && /semaine/.test(moment) ? `aujourd’hui (${moment})` : 'aujourd’hui';
  return `à partir du ${dateAbregee(p.aPartirDu)}`;
}

/** « Vacciner de préférence entre 26 et 32 semaines de gestation (actuellement 28 semaines) » → « entre 26 et 32 semaines ». */
function momentCourt(m: string): string {
  const t = m
    .replace(/\s*\(actuellement [^)]*\)/, '')
    .replace(/^Vacciner de préférence\s+/i, '')
    .replace(/\s+de (gestation|grossesse)$/i, '')
    .replace(/\s*\(calendrier (régulier|des adultes)\)$/, '')
    .trim();
  return t.charAt(0).toLowerCase() + t.slice(1);
}

/** Pourquoi, court : au plus deux motifs, sans préfixe technique (« Calendrier : »). */
export function pourquoiCourt(e: ElementPlan): string {
  const motifs = e.pourquoi
    .filter((m) => !/^Exclusion non remplie/i.test(m))
    .map((m) =>
      m
        .replace(/^Calendrier\s*:\s*/i, '')
        .replace(/^Âge\s*:\s*/i, '')
        .replace(/\s*\(ligne [^)]*\)/gi, '')
        .trim(),
    )
    // Une phrase longue garde son début (« Vaccination des adultes : 1 dose… » → « Vaccination des adultes »).
    .map((m) => (m.length > 42 && m.includes(' : ') ? m.slice(0, m.indexOf(' : ')) : m))
    .map((m) => (m.length > 48 ? `${m.slice(0, 46).replace(/\s+\S*$/, '')}…` : m))
    .filter(Boolean)
    // Statut vaccinal non prouvé en premier : c’est le motif de la conduite.
    .sort((a, b) => Number(/statut vaccinal non prouvé/i.test(b)) - Number(/statut vaccinal non prouvé/i.test(a)));
  const uniques = [...new Set(motifs)];
  if (e.motifStatut && !uniques.length) return e.motifStatut;
  return uniques.slice(0, 2).join(' · ') || 'selon l’âge';
}

/* ------------------------------------------------------------------ */
/* Textes                                                               */
/* ------------------------------------------------------------------ */

const pluriel = (n: number, s: string, p = `${s}s`) => `${n} ${n > 1 ? p : s}`;

/** Motifs du plan lisibles par la personne : sans les exclusions écartées (« Exclusion non remplie : … »),
 *  qui restent visibles dans le tiroir de détails. */
export function pourquoiEnClair(e: ElementPlan): string {
  const motifs = e.pourquoi.filter((m) => !/^Exclusion non remplie/i.test(m));
  return motifs.length ? motifs.join(' · ') : 'Selon l’âge et la situation (voir Détails)';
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
  // Conduite « statut vaccinal non prouvé » : doses du calendrier des adultes (sans schéma de fiche).
  if (!s && e.amorcer && e.dosesRestantes) return `${pluriel(e.dosesRestantes, 'dose')} · calendrier des adultes`;
  // Calendrier régulier du nourrisson : les doses listées (2 mois, 4 mois, puis le vaccin d’un an) font foi.
  if (e.calendrierRegulier) {
    const n = e.prochaines.length || e.dosesRestantes;
    return n ? `${pluriel(n, 'dose')} · calendrier régulier` : null;
  }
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
    .replace(/ — règle candidate, à vérifier/g, ' (◦ lien en cours de validation clinique)')
    .replace(/règle candidate, à vérifier/g, '◦ lien en cours de validation clinique')
    .replace(/voir la posologie PIQ/g, 'voir la posologie du PIQ')
    .replace(/Vaccinologie pratique\./g, 'la section Vaccinologie pratique du PIQ.')
    .replace(/\b(\d{4}-\d{2}-\d{2})\b/g, (iso) => dateFr(iso));
  const ids = Object.keys(recus);
  if (!ids.length) return texte;
  const lignes = ids.map((id) => {
    const e = plan.elements.find((x) => x.produitId === id);
    return `- ${e ? sigleVaccin(e) : id} : ${recuEnClair(recus[id])}`;
  });
  return `${texte}\n\nVaccins déjà reçus (déclarés)\n${lignes.join('\n')}`;
}

/* ------------------------------------------------------------------ */
/* Note courte (bouton « Copier »)                                      */
/* ------------------------------------------------------------------ */

export interface EntreeNote {
  plan: PlanVaccinal;
  /** Plan après les vaccins donnés aujourd’hui (calendrier suggéré). */
  planApres: PlanVaccinal;
  donnes: string[];
  recus: Record<string, DosesRecues>;
  historiqueInconnu: boolean;
  /** « 30 ans » */
  age: string | null;
  /** Conditions en langage courant (`conditionsEnClair`). */
  conditions: string[];
  /** Sexe seulement s’il est déduit d’une réponse (grossesse) ; jamais inventé. */
  femme: boolean;
  /** Date de l’édition du PIQ (AAAA-MM-JJ). */
  edition: string | null;
}

const nomAvecProduit = (e: ElementPlan) => {
  const p = produitsCommerciaux(e);
  return p ? `${nomCourant(e)} (${p})` : nomCourant(e);
};

/** Intervalle lisible d’une dose suivante : « intervalle minimal 4 semaines ». */
const intervalleCourt = (p: ProchaineDose) => p.intervalleLibelle?.replace(/ selon le PIQ/g, '').trim() || null;

/** Doses suivantes d’un élément : « 2e dose à partir du 7 janv. 2027 (intervalle minimal 4 semaines) ». */
function suivantesEnClair(e: ElementPlan, ref: string): string[] {
  return e.prochaines.slice(1).map((p) => {
    const iv = intervalleCourt(p);
    return `${rangDose(p.numero) || `dose ${p.numero}`} ${quandCourt(p, ref)}${iv ? ` (${iv})` : ''}`;
  });
}

/**
 * Note brève à coller dans un dossier (10 à 20 lignes) : profil, vaccins reçus, vaccins recommandés et plan,
 * donnés aujourd’hui et prochaines doses, à préciser, source. Ni annexe, ni citation, ni code de ligne.
 * Formulations : « Possible aujourd’hui », « Donné aujourd’hui », « Prochaine dose à partir du … ».
 */
export function noteCourte(n: EntreeNote): string {
  const ref = n.plan.dateReference;
  const lignes: string[] = [];
  const profil = [n.age ?? 'âge non saisi', ...(n.femme ? ['femme'] : []), ...n.conditions].join(', ');
  lignes.push(`Vaccination — ${dateAbregee(ref)}`);
  lignes.push(`Profil : ${profil}`);

  const recus = Object.entries(n.recus)
    .map(([id, r]) => {
      const e = n.plan.elements.find((x) => x.produitId === id);
      return e ? `${nomCourant(e)} : ${recuEnClair(r)}` : null;
    })
    .filter((x): x is string => !!x);
  lignes.push(`Vaccins reçus : ${recus.length ? recus.join(' ; ') : n.historiqueInconnu ? 'historique inconnu (pas de carnet)' : 'aucun indiqué'}`);

  const aFaire = n.plan.elements.filter((e) => e.statut === 'a_faire');
  if (aFaire.length) {
    lignes.push('Vaccins recommandés :');
    for (const e of aFaire) {
      const p1 = e.prochaines[0];
      const rang = p1 ? rangDose(p1.numero) : '';
      const donne = n.donnes.includes(e.produitId);
      const quand = donne ? 'donné aujourd’hui' : possibleAujourdhui(e, ref) ? 'possible aujourd’hui' : quandCourt(p1, ref);
      const suite = donne ? [] : suivantesEnClair(e, ref);
      lignes.push(`- ${nomAvecProduit(e)}${rang ? ` — ${rang}` : ''} : ${[quand, ...suite].join(' ; ')}`);
    }
  } else lignes.push('Vaccins recommandés : aucun selon les tableaux du PIQ (voir le calendrier régulier)');

  if (n.donnes.length) {
    const donnes = n.donnes.map((id) => n.plan.elements.find((x) => x.produitId === id)).filter((x): x is ElementPlan => !!x);
    lignes.push(`Donnés aujourd’hui : ${donnes.map(nomBref).join(', ')}`);
    const visites = visitesSuggerees(n.planApres);
    if (visites.length) {
      lignes.push('Prochaines doses :');
      for (const v of visites.slice(0, 5)) {
        const doses = v.doses.map((d) => {
          const e = n.planApres.elements.find((x) => x.produitId === d.produitId);
          const nom = nomDose(e, d.numero, d.sigle);
          return d.numero > 1 ? `${nom} (${rangDose(d.numero)})` : nom;
        });
        lignes.push(`- à partir du ${dateAbregee(v.date)} : ${doses.join(', ')}`);
      }
    }
    const restants = n.planApres.elements.filter((e) => possibleAujourdhui(e, ref) && !n.donnes.includes(e.produitId));
    if (restants.length) lignes.push(`À prévoir dès que possible : ${restants.map(nomBref).join(', ')}`);
  }

  const apres = n.plan.elements.filter((e) => e.statut === 'reporte');
  if (apres.length) lignes.push(`Après la grossesse : ${apres.map(nomCourant).join(', ')}`);
  const verifier = n.plan.elements.filter((e) => e.statut === 'a_verifier');
  if (verifier.length) lignes.push(`À vérifier (carnet) : ${verifier.map(nomCourant).join(', ')}`);
  const preciser = n.plan.elements.filter((e) => e.statut === 'a_preciser');
  if (preciser.length) lignes.push(`À préciser : ${preciser.map(nomCourant).join(', ')}`);
  lignes.push(`Source : PIQ, version du ${n.edition ? dateAbregee(n.edition) : '—'} — outil d’aide, à valider cliniquement`);
  return lignes.join('\n');
}
