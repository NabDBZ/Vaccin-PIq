/**
 * Moteur de correspondance déterministe : pistes (« À consulter pour ce profil ») et
 * indications (« Indication correspondant aux critères »). Aucune règle médicale dans l’interface.
 */
import type {
  Critere,
  EtatEffet,
  Expr,
  EvaluationRegle,
  Fiche,
  Indication,
  LigneCalendrier,
  LigneProfil,
  PaquetRegles,
  Piste,
  Profil,
  ProduitMentionne,
  Qualificatif,
  RegleCompilee,
  ResultatProduit,
  Valeur3,
} from '../contrat/types';
import { estCritereNie, et, evaluer, Vocabulaire, type Contradiction } from './logique';

export interface DonneesMoteur {
  fiches: Fiche[];
  lignesProfil: LigneProfil[];
  calendrier: LigneCalendrier[];
  regles: PaquetRegles;
}

export interface OptionsMoteur {
  /** Exerce les règles candidates (non validées). Toujours identifié dans l’interface. */
  modeEssai: boolean;
}

export function evaluerRegle(
  regle: RegleCompilee,
  indication: Indication,
  profil: Profil,
  voc: Vocabulaire,
): EvaluationRegle {
  const mode_essai = regle.validation.etat !== 'validee';
  const base = { regle, indication, mode_essai, source_modifiee: regle.source_modifiee };
  if (regle.source_modifiee || regle.validation.etat === 'suspendue' || regle.validation.etat === 'retiree') {
    return { ...base, etat: 'non_documente', satisfaits: [], manquants: [], contraires: [], exceptions: [] };
  }
  const app = evaluer(regle.applicabilite, profil, voc);
  const exc = (regle.exceptions ?? []).map((e) => ({ libelle: e.libelle, r: evaluer(e.expr, profil, voc) }));
  // Règle = applicabilité ET NON(une exception).
  const excVals = exc.map((e) => e.r.valeur);
  const uneException: Valeur3 = excVals.includes('vrai') ? 'vrai' : excVals.every((v) => v === 'faux') ? 'faux' : 'inconnu';
  const total: Valeur3 =
    app.valeur === 'faux' || uneException === 'vrai'
      ? 'faux'
      : app.valeur === 'vrai' && uneException === 'faux'
        ? 'vrai'
        : 'inconnu';
  const etat: EtatEffet = total === 'vrai' ? 'applicable' : total === 'faux' ? 'non_applicable' : 'a_preciser';
  const feuillesExc: Critere[] = exc.flatMap((e) =>
    e.r.feuilles.map((f) => ({ ...f, libelle: `Exception « ${e.libelle} » : ${f.libelle}` })),
  );
  const manquants =
    total === 'inconnu'
      ? [
          ...(app.valeur === 'inconnu' ? app.feuilles.filter((f) => f.valeur === 'inconnu') : []),
          ...(uneException === 'inconnu' ? feuillesExc.filter((f) => f.valeur === 'inconnu') : []),
        ]
      : [];
  return {
    ...base,
    etat,
    // Une exclusion non remplie (« non » vrai) ne relie le produit au profil que si la règle s’applique :
    // sinon elle ferait passer un produit pour relié au profil (ex. HB à 67 ans, v5, correction 6).
    satisfaits: app.feuilles.filter((f) => f.valeur === 'vrai' && (etat === 'applicable' || !estCritereNie(f))),
    manquants: dedoublonner(manquants),
    contraires: [
      ...app.feuilles.filter((f) => f.valeur === 'faux'),
      ...exc.filter((e) => e.r.valeur === 'vrai').map((e) => ({ cle: 'exception', libelle: `Exception : ${e.libelle}`, valeur: 'vrai' as Valeur3 })),
    ],
    exceptions: exc.map((e) => ({ libelle: e.libelle, valeur: e.r.valeur })),
  };
}

function dedoublonner(cs: Critere[]): Critere[] {
  const vus = new Set<string>();
  return cs.filter((c) => (vus.has(c.cle + c.libelle) ? false : (vus.add(c.cle + c.libelle), true)));
}

/**
 * Qualificatif rédigé (regles/pistes.json). Champs facultatifs propres au moteur :
 * - `fiche` : le qualificatif ne vise qu’une des fiches reliées au sigle (ex. « Inf » → Inf intranasal);
 * - `ligne` peut valoir « * » (toutes les lignes où le sigle figure) et viser une ligne du calendrier;
 * - `libelle` : texte lisible du qualificatif rédigé (affiché quand le tableau n’a pas de parenthèses).
 */
export type QualificatifMoteur = Qualificatif & { fiche?: string; libelle?: string };

/** Piste du moteur : le qualificatif peut porter un libellé rédigé (qualificatif propre à une fiche). */
export type PisteMoteur = Piste & {
  /** Libellé du qualificatif rédigé propre à une fiche (ex. bornes d’âge et contre-indications d’Inf intranasal). */
  qualificatif_libelle?: string;
};

function qualificatifsPour(d: DonneesMoteur, ligne: string, sigle: string): QualificatifMoteur[] {
  return (d.regles.qualificatifs as QualificatifMoteur[]).filter((x) => (x.ligne === ligne || x.ligne === '*') && x.sigle === sigle);
}

type ValeurQualif = NonNullable<Piste['qualificatif']>;

function combiner(a: ValeurQualif | null, b: ValeurQualif | null): ValeurQualif | null {
  if (!a) return b;
  if (!b) return a;
  const valeur = et([a.valeur, b.valeur]);
  return { valeur, manquants: valeur === 'inconnu' ? [...a.manquants, ...b.manquants] : [] };
}

function evaluerQualif(expr: Expr, profil: Profil, voc: Vocabulaire): ValeurQualif {
  const r = evaluer(expr, profil, voc);
  return { valeur: r.valeur, manquants: r.valeur === 'inconnu' ? r.feuilles.filter((x) => x.valeur === 'inconnu') : [] };
}

/**
 * Pistes d’un produit mentionné : qualificatif du sigle (parenthèses du tableau), puis qualificatifs
 * propres à une fiche. Un produit relié à plusieurs fiches est scindé quand une fiche a son propre qualificatif.
 */
function pistesDuProduit(
  d: DonneesMoteur,
  profil: Profil,
  voc: Vocabulaire,
  base: Omit<PisteMoteur, 'produit' | 'qualificatif'>,
  produit: ProduitMentionne,
  qualifFenetre: ValeurQualif | null,
): PisteMoteur[] {
  const qs = qualificatifsPour(d, base.ligne_id, produit.sigle);
  const general = qs.filter((q) => !q.fiche);
  let qualif = qualifFenetre;
  const libellesGeneraux = general.map((q) => q.libelle).filter((x): x is string => !!x);
  if (general.length) for (const q of general) qualif = combiner(qualif, evaluerQualif(q.condition, profil, voc));
  else if (produit.precision) {
    // Qualificatif non encodé : la précision reste à lire, sans conclusion automatique.
    qualif = combiner(qualif, { valeur: 'inconnu', manquants: [{ cle: 'texte', libelle: produit.precision, valeur: 'inconnu' }] });
  }
  const propres = qs.filter((q) => q.fiche && produit.fiches.includes(q.fiche));
  const autresFiches = produit.fiches.filter((f) => !propres.some((q) => q.fiche === f));
  const pistes: PisteMoteur[] = [];
  if (autresFiches.length || !produit.fiches.length) {
    pistes.push({
      ...base,
      produit: autresFiches.length === produit.fiches.length ? produit : { ...produit, fiches: autresFiches },
      qualificatif: qualif,
      ...(libellesGeneraux.length ? { qualificatif_libelle: libellesGeneraux.join(' ; ') } : {}),
    });
  }
  for (const fiche of new Set(propres.map((q) => q.fiche!))) {
    let q2 = qualif;
    const libelles: string[] = [...libellesGeneraux];
    for (const q of propres.filter((x) => x.fiche === fiche)) {
      q2 = combiner(q2, evaluerQualif(q.condition, profil, voc));
      if (q.libelle) libelles.push(q.libelle);
    }
    pistes.push({
      ...base,
      produit: { ...produit, fiches: [fiche] },
      qualificatif: q2,
      ...(libelles.length ? { qualificatif_libelle: libelles.join(' ; ') } : {}),
    });
  }
  return pistes;
}

export function calculerPistes(d: DonneesMoteur, profil: Profil, voc: Vocabulaire): PisteMoteur[] {
  const pistes: PisteMoteur[] = [];
  // 1. Calendrier régulier : fenêtres rédigées (candidates) autour de chaque repère.
  for (const f of d.regles.fenetres_calendrier) {
    const ligne = d.calendrier.find((l) => l.id === f.ligne);
    if (!ligne) continue;
    const r = evaluer(f.condition, profil, voc);
    const ageSaisi = r.feuilles.some((x) => x.cle === 'age' && x.question !== 'Saisir l’âge.');
    if (r.valeur === 'faux') continue;
    if (r.valeur === 'inconnu' && !ageSaisi) continue;
    const fenetre: ValeurQualif | null = r.valeur === 'inconnu' ? { valeur: 'inconnu', manquants: r.feuilles.filter((x) => x.valeur === 'inconnu') } : null;
    for (const produit of ligne.produits) {
      const base = {
        origine: 'calendrier' as const,
        ligne_id: ligne.id,
        libelle_ligne: ligne.age_ou_moment,
        motif: f.libelle,
        source_url: ligne.source_url,
        mise_a_jour_affichee: ligne.mise_a_jour_affichee,
      };
      pistes.push(...pistesDuProduit(d, profil, voc, base, produit, fenetre));
    }
  }
  // 2. Tableaux des conditions médicales et des milieux ou habitudes de vie.
  for (const concept of d.regles.concepts) {
    if (!concept.ligne_profil) continue;
    const res = voc.resoudre(concept.id, profil.concepts);
    // Concept inconnu, mais précision demandée par un concept présent (ex. tumeur solide maligne →
    // « entraîne-t-elle une immunodépression? ») : la ligne du tableau ressort « à préciser ».
    const demandee = res.etat === 'inconnu' && !res.conflit ? voc.precisionDemandee(concept.id, profil.concepts) : null;
    if (res.etat !== 'present' && !demandee) continue;
    const ligne = d.lignesProfil.find((l) => l.id === concept.ligne_profil);
    if (!ligne) continue;
    if (pistes.some((p) => p.ligne_id === ligne.id)) continue;
    const declencheur = demandee ? (voc.parId.get(demandee)?.demande_si ?? []).find((x) => voc.resoudre(x, profil.concepts).etat === 'present') : null;
    const motif = demandee
      ? `${voc.libelle(declencheur ?? demandee)} (à préciser : ${concept.libelle})`
      : res.par
        ? `${voc.libelle(res.par)} (rattaché à : ${concept.libelle})`
        : concept.libelle;
    const aPreciser: ValeurQualif | null = demandee
      ? { valeur: 'inconnu', manquants: [{ cle: demandee, libelle: voc.libelle(demandee), valeur: 'inconnu', question: voc.question(demandee) }] }
      : null;
    for (const produit of ligne.produits) {
      const base = {
        origine: ligne.tableau,
        ligne_id: ligne.id,
        libelle_ligne: ligne.libelle,
        motif,
        source_url: ligne.source_url,
        mise_a_jour_affichee: ligne.mise_a_jour_affichee,
      };
      pistes.push(...pistesDuProduit(d, profil, voc, base, produit, aPreciser));
    }
  }
  return pistes;
}

/** Raison pour laquelle un produit relié au profil n’est pas présenté parmi les résultats. */
export type MotifExclusion =
  /** Toutes les pistes ont un qualificatif (précision du tableau) non rempli selon les réponses. */
  | 'precision_non_remplie'
  /** Toutes les lignes de la fiche ont une règle exercée et toutes sont « non applicable ». */
  | 'lignes_non_applicables';

export interface ProduitExclu {
  produit: ResultatProduit;
  motif: MotifExclusion;
}

export interface ResultatConsultation {
  produits: ResultatProduit[];
  /** Pistes « Vaccination de base » (renvoi au calendrier), regroupées. */
  vaccinationDeBase: Piste[];
  /** Nombre de règles exercées (validées, ou candidates en mode d’essai). */
  reglesExercees: number;
  reglesCandidatesNonExercees: number;
  /**
   * Produits reliés au profil par un tableau ou le calendrier, mais écartés : précision du tableau
   * non remplie selon les réponses, ou toutes les lignes de la fiche non applicables. Jamais présentés
   * « À consulter pour ce profil »; à afficher à part, avec leur motif.
   */
  exclus?: ProduitExclu[];
  /** Réponses contradictoires du profil (concept général absent, concept plus précis présent). */
  contradictions?: Contradiction[];
}

/** Libellé lisible du motif d’exclusion. */
export const LIBELLES_EXCLUSION: Record<MotifExclusion, string> = {
  precision_non_remplie: 'Selon les réponses, la précision du tableau n’est pas remplie',
  lignes_non_applicables: 'Selon les réponses, aucune ligne de la fiche ne correspond (règles candidates)',
};

export function consulter(d: DonneesMoteur, profil: Profil, options: OptionsMoteur): ResultatConsultation {
  const voc = new Vocabulaire(d.regles.concepts);
  const pistes = calculerPistes(d, profil, voc);
  const ficheParId = new Map(d.fiches.map((f) => [f.id, f]));
  const indParId = new Map(d.fiches.flatMap((f) => f.indications.map((i) => [i.id, i] as const)));
  const parFiche = new Map<string, ResultatProduit>();
  const obtenir = (id: string) => {
    let r = parFiche.get(id);
    if (!r) {
      const fiche = ficheParId.get(id);
      if (!fiche) return null;
      r = { fiche, pistes: [], evaluations: [], niveau: 'piste' };
      parFiche.set(id, r);
    }
    return r;
  };
  const vaccinationDeBase: Piste[] = [];
  for (const p of pistes) {
    if (p.produit.vaccination_de_base) {
      vaccinationDeBase.push(p);
      continue;
    }
    for (const id of p.produit.fiches) obtenir(id)?.pistes.push(p);
  }
  let exercees = 0;
  let nonExercees = 0;
  for (const regle of d.regles.regles) {
    const validee = regle.validation.etat === 'validee';
    if (!validee && !options.modeEssai) {
      nonExercees++;
      continue;
    }
    const ind = indParId.get(regle.indication);
    if (!ind) continue;
    exercees++;
    const ev = evaluerRegle(regle, ind, profil, voc);
    const dejaPresent = parFiche.has(ind.fiche_id);
    // Une règle non applicable n’ajoute pas de produit; elle reste visible si le produit ressort autrement.
    if (ev.etat === 'non_applicable' && !dejaPresent) continue;
    if (ev.etat === 'non_documente' && !dejaPresent) continue;
    obtenir(ind.fiche_id)?.evaluations.push(ev);
  }
  // Les évaluations non applicables des produits ajoutés plus tard sont recalculées pour rester visibles.
  if (options.modeEssai || d.regles.regles.some((r) => r.validation.etat === 'validee')) {
    for (const r of parFiche.values()) {
      for (const regle of d.regles.regles) {
        if (!options.modeEssai && regle.validation.etat !== 'validee') continue;
        const ind = indParId.get(regle.indication);
        if (!ind || ind.fiche_id !== r.fiche.id) continue;
        if (r.evaluations.some((e) => e.regle.id === regle.id)) continue;
        r.evaluations.push(evaluerRegle(regle, ind, profil, voc));
      }
    }
  }
  const exclus: ProduitExclu[] = [];
  for (const r of parFiche.values()) {
    r.evaluations.sort((a, b) => ordreRepere(a.indication.repere) - ordreRepere(b.indication.repere));
    const motif = motifExclusion(r);
    if (motif) {
      exclus.push({ produit: r, motif });
      parFiche.delete(r.fiche.id);
      continue;
    }
    if (r.evaluations.some((e) => e.etat === 'applicable')) r.niveau = 'indication';
    else if (r.evaluations.some((e) => e.etat === 'a_preciser') || r.pistes.some((p) => p.qualificatif?.valeur === 'inconnu'))
      r.niveau = 'a_preciser';
    else r.niveau = 'piste';
  }
  const ordreNiveau = { indication: 0, a_preciser: 1, piste: 2 } as const;
  const produits = [...parFiche.values()].sort(
    (a, b) => ordreNiveau[a.niveau] - ordreNiveau[b.niveau] || a.fiche.sigle.localeCompare(b.fiche.sigle, 'fr'),
  );
  exclus.sort((a, b) => a.produit.fiche.sigle.localeCompare(b.produit.fiche.sigle, 'fr'));
  return {
    produits,
    vaccinationDeBase,
    reglesExercees: exercees,
    reglesCandidatesNonExercees: nonExercees,
    exclus,
    contradictions: voc.contradictions(profil.concepts),
  };
}

/**
 * Un produit n’est pas présenté (ni « À consulter » ni « À préciser ») quand :
 * - aucune règle ne le rend applicable ou à préciser, aucune ne signale d’alerte, et toutes ses pistes
 *   ont un qualificatif non rempli (« HB (sauf pour porteurs de l’hépatite B) » chez un porteur);
 * - ou chaque ligne de sa fiche a une règle exercée et toutes sont « non applicable » (ex. Inf intranasal à 65 ans).
 */
function motifExclusion(r: ResultatProduit): MotifExclusion | null {
  const evs = r.evaluations;
  if (evs.some((e) => e.etat === 'applicable' || e.etat === 'non_documente' || e.etat === 'conflit')) return null;
  const lignes = r.fiche.indications.filter((i) => i.code_piq !== 'À clarifier');
  const couvertes = new Set(evs.map((e) => e.indication.id));
  if (evs.length && evs.every((e) => e.etat === 'non_applicable') && lignes.length && lignes.every((i) => couvertes.has(i.id)))
    return 'lignes_non_applicables';
  if (evs.some((e) => e.etat === 'a_preciser')) return null;
  if (r.pistes.length && r.pistes.every((p) => p.qualificatif?.valeur === 'faux')) return 'precision_non_remplie';
  return null;
}

const ordreRepere = (r: string) => Number(r.replace(/\D/g, '')) || 0;
