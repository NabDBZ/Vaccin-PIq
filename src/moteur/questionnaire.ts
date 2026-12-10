/**
 * Questionnaire adaptatif (plan v5, §3 et §7) : fonctions pures.
 *
 * Principe : une question n’est posée que si sa réponse change le résultat du moteur pour ce profil
 * (niveau d’un produit, état d’une ligne, qualificatif d’une piste, présence d’un produit). On le vérifie
 * en évaluant le moteur avec le concept Présent, puis Absent, en partant du profil courant.
 *
 * Garantie « aucun oubli » (tests/questionnaire.test.ts) : tout concept dont la réponse change le
 * résultat figure dans le questionnaire, en question ou en sous-question atteignable, sauf s’il est
 * déduit de l’âge (`deductions`, ex. « élève en 4e année du primaire » à 30 ans).
 *
 * Aucune donnée n’est conservée ici : tout est recalculé à partir du profil passé en argument.
 */
import type { Borne, Concept, Etat3, Expr, Fiche, Indication, Profil, RegleCompilee } from '../contrat/types';
import { intervalleNaissance, versJour } from './age';
import { conceptsDe, evaluer, Vocabulaire } from './logique';
import { evaluerRegle, type DonneesMoteur, type ResultatConsultation } from './moteur';

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

export type IdGroupeQuestions = 'sante' | 'milieux' | 'expositions' | 'antecedents' | 'autres';

export interface QuestionProfil {
  concept: string;
  /** Question en langage clair (« La personne a-t-elle… ? »). */
  libelle: string;
  /** Précision ou exemples, à afficher sous la question. */
  aide?: string;
  /** Réponse explicite, sinon état déduit d’une autre réponse (ex. « Oui » déduit d’une sous-question). */
  reponse: Etat3;
  /** Vrai si la personne a répondu (y compris « Je ne sais pas ») ou si la réponse est déduite d’une autre. */
  repondue: boolean;
  /** Vrai si la réponse est déduite d’une autre réponse (aucune réponse explicite à ce concept). */
  deduite?: boolean;
  /** Sous-questions, visibles seulement si la réponse est Oui. */
  sousQuestions: QuestionProfil[];
  /** Nombre de produits dont le résultat change selon la réponse (0 pour un parent nécessaire seulement). */
  impact: number;
  /** Concept parent dans le questionnaire (absent pour une question de premier niveau). */
  parent?: string;
  /**
   * « essentielle » : affichée d’emblée; « complementaire » : dans le groupe replié
   * « Autres situations (facultatif) », sans réponse le résultat reste « à préciser ».
   */
  niveau: NiveauQuestion;
  /**
   * Sous-question complémentaire détachée de son parent essentiel (groupe replié) : vraie tant que le
   * parent n’est pas répondu Oui. L’interface ne l’affiche pas (comme une sous-question d’un parent sans Oui).
   */
  masquee?: boolean;
}

export type NiveauQuestion = 'essentielle' | 'complementaire';

export interface GroupeQuestions {
  id: IdGroupeQuestions;
  titre: string;
  questions: QuestionProfil[];
}

export interface Questionnaire {
  /** Questions essentielles, par thème (affichées d’emblée). */
  groupes: GroupeQuestions[];
  /**
   * Questions complémentaires, par thème, à rendre dans un groupe replié `TITRE_COMPLEMENTAIRES`.
   * Une sous-question complémentaire d’une question essentielle répondue Oui y figure avec `parent`.
   */
  complementaires: GroupeQuestions[];
  /** Questions essentielles visibles (premier niveau et sous-questions d’un Oui). */
  total: number;
  /** Questions essentielles visibles répondues. */
  repondues: number;
  /** Questions complémentaires visibles. */
  totalComplementaires: number;
  reponduesComplementaires: number;
  /** Ordre d’affichage de toutes les questions (concepts), à repasser dans `opts.precedent`. */
  ordre: string[];
  /** Niveau de chaque question posée. */
  niveaux: Record<string, NiveauQuestion>;
  /** Parent de chaque sous-question (concept → concept parent). */
  parents: Record<string, string>;
  /**
   * Réponses déduites de l’âge, à appliquer au profil (`appliquerReponses(q.deductions, { deduites: true })`) :
   * ces concepts ne sont jamais posés. Seuls les concepts sans réponse explicite y figurent.
   */
  deductions: Record<string, Etat3>;
  /** Concepts dont la réponse change le résultat pour ce profil (après les déductions). */
  decisifs: ConceptDecisif[];
}

export interface OptionsQuestionnaire {
  /** Exerce les règles candidates (non validées), comme le mode d’essai du moteur. */
  inclureCandidates: boolean;
  /**
   * Ordre et niveaux du questionnaire affiché juste avant (`ordreQuestions(q)`) : les questions déjà
   * affichées gardent leur place et leur niveau, les nouvelles vont à la fin de leur groupe.
   */
  precedent?: OrdreQuestions;
}

export interface ConceptDecisif {
  concept: string;
  /** Nombre de produits (fiches) dont le résultat change. */
  impact: number;
  /** Fiches dont le résultat change. */
  fiches: string[];
  /** Vrai si la réponse change l’état d’une ligne d’indication de code G (produit gratuit). */
  gratuit?: boolean;
}

export const TITRES_GROUPES: Record<IdGroupeQuestions, string> = {
  sante: 'Santé',
  milieux: 'Milieu de vie et travail',
  expositions: 'Expositions et voyages',
  antecedents: 'Antécédents de vaccination',
  autres: 'Autres précisions',
};
const ORDRE_GROUPES: IdGroupeQuestions[] = ['sante', 'milieux', 'expositions', 'antecedents', 'autres'];

/* ------------------------------------------------------------------ */
/* Vocabulaire mémoïsé (descendants et ancêtres calculés une fois)      */
/* ------------------------------------------------------------------ */

class VocabulaireMemo extends Vocabulaire {
  private cacheDesc = new Map<string, string[]>();
  private cacheAnc = new Map<string, string[]>();
  override descendants(id: string, vus?: Set<string>): string[] {
    if (vus) return super.descendants(id, vus);
    let r = this.cacheDesc.get(id);
    if (!r) this.cacheDesc.set(id, (r = super.descendants(id)));
    return r;
  }
  override ancetres(id: string, vus?: Set<string>): string[] {
    if (vus) return super.ancetres(id, vus);
    let r = this.cacheAnc.get(id);
    if (!r) this.cacheAnc.set(id, (r = super.ancetres(id)));
    return r;
  }
}

const memoVoc = new WeakMap<Concept[], VocabulaireMemo>();
function vocMemo(voc: Vocabulaire): VocabulaireMemo {
  if (voc instanceof VocabulaireMemo) return voc;
  let v = memoVoc.get(voc.concepts);
  if (!v) memoVoc.set(voc.concepts, (v = new VocabulaireMemo(voc.concepts)));
  return v;
}

/* ------------------------------------------------------------------ */
/* Unités d’évaluation du moteur                                       */
/* ------------------------------------------------------------------ */

/**
 * Une unité est une partie du résultat du moteur qui dépend des réponses : état d’une règle,
 * fenêtre du calendrier, ligne d’un tableau transversal (piste), qualificatif d’une piste.
 * Le résultat de `consulter` est entièrement déterminé par les valeurs de ses unités : deux profils
 * dont toutes les unités ont la même valeur donnent les mêmes produits, niveaux, états et qualificatifs.
 */
interface Unite {
  fiches: string[];
  /** Vrai si l’unité est une ligne d’indication de code G (produit gratuit). */
  gratuit?: boolean;
  /** Concepts dont la réponse peut changer la valeur de l’unité. */
  deps: Set<string>;
  valeur: (p: Profil) => string;
  /** Vrai si l’unité peut encore changer selon les réponses à cet âge (sinon : fixée par l’âge seul). */
  ouverte: (p: Profil) => boolean;
}

interface Index {
  voc: VocabulaireMemo;
  unites: Unite[];
  parConcept: Map<string, number[]>;
}

const memoIndex = new WeakMap<DonneesMoteur, Map<string, Index>>();

/** Concepts dont la réponse peut modifier la résolution d’un concept (ou la précision qu’il demande). */
function fermeture(voc: VocabulaireMemo, id: string, acc: Set<string>) {
  const ajouter = (x: string) => {
    acc.add(x);
    for (const a of voc.ancetres(x)) acc.add(a);
    for (const d of voc.descendants(x)) acc.add(d);
  };
  ajouter(id);
  for (const d of voc.descendants(id)) {
    const c = voc.parId.get(d);
    if (!c?.demande_si?.length) continue;
    ajouter(d);
    for (const p of c.demande_si) ajouter(p);
  }
}

function depsDe(voc: VocabulaireMemo, exprs: Expr[]): Set<string> {
  const acc = new Set<string>();
  for (const e of exprs) for (const c of conceptsDe(e)) fermeture(voc, c, acc);
  return acc;
}

const VIDE = (p: Profil): Profil => ({ ...p, concepts: {} });

function construireIndex(d: DonneesMoteur, voc: VocabulaireMemo, inclureCandidates: boolean): Index {
  const unites: Unite[] = [];
  const indParId = new Map<string, Indication>(d.fiches.flatMap((f: Fiche) => f.indications.map((i) => [i.id, i] as const)));

  // 1. Règles exercées (validées, ou candidates si demandé).
  for (const regle of d.regles.regles as RegleCompilee[]) {
    if (regle.validation.etat !== 'validee' && !inclureCandidates) continue;
    const ind = indParId.get(regle.indication);
    if (!ind) continue;
    // Règle suspendue (source modifiée, suspendue ou retirée) : « non documentée », quelles que soient les réponses.
    if (regle.source_modifiee || regle.validation.etat === 'suspendue' || regle.validation.etat === 'retiree') continue;
    const valeur = (p: Profil) => evaluerRegle(regle, ind, p, voc).etat;
    unites.push({
      fiches: [ind.fiche_id],
      gratuit: ind.code_piq === 'G',
      deps: depsDe(voc, [regle.applicabilite, ...(regle.exceptions ?? []).map((e) => e.expr)]),
      valeur,
      ouverte: (p) => valeur(VIDE(p)) === 'a_preciser',
    });
  }

  // 2. Fenêtres du calendrier régulier (même règle de présentation que calculerPistes).
  const valeurFenetre = (cond: Expr) => (p: Profil) => {
    const r = evaluer(cond, p, voc);
    const ageSaisi = r.feuilles.some((x) => x.cle === 'age' && x.question !== 'Saisir l’âge.');
    if (r.valeur === 'faux' || (r.valeur === 'inconnu' && !ageSaisi)) return 'hors';
    return r.valeur;
  };
  const activiteLigne = new Map<string, { valeur: (p: Profil) => string; deps: Set<string> }[]>();
  const ajouterActivite = (ligne: string, a: { valeur: (p: Profil) => string; deps: Set<string> }) => {
    if (!activiteLigne.has(ligne)) activiteLigne.set(ligne, []);
    activiteLigne.get(ligne)!.push(a);
  };
  for (const f of d.regles.fenetres_calendrier) {
    const ligne = d.calendrier.find((l) => l.id === f.ligne);
    if (!ligne) continue;
    const valeur = valeurFenetre(f.condition);
    const deps = depsDe(voc, [f.condition]);
    ajouterActivite(ligne.id, { valeur, deps });
    unites.push({
      fiches: ligne.produits.flatMap((x) => x.fiches),
      deps,
      valeur,
      ouverte: (p) => deps.size > 0 && evaluer(f.condition, VIDE(p), voc).valeur === 'inconnu',
    });
  }

  // 3. Lignes des tableaux transversaux, sélectionnées par un concept (présent, ou précision demandée).
  for (const c of d.regles.concepts) {
    if (!c.ligne_profil) continue;
    const ligne = d.lignesProfil.find((l) => l.id === c.ligne_profil);
    if (!ligne) continue;
    const valeur = (p: Profil) => {
      const r = voc.resoudre(c.id, p.concepts);
      if (r.etat === 'present') return 'P';
      if (r.etat === 'inconnu' && !r.conflit) {
        const dem = voc.precisionDemandee(c.id, p.concepts);
        if (dem) return `D:${dem}`;
      }
      return 'N';
    };
    const deps = new Set<string>();
    fermeture(voc, c.id, deps);
    ajouterActivite(ligne.id, { valeur: (p) => (valeur(p) === 'N' ? 'hors' : 'actif'), deps });
    unites.push({ fiches: ligne.produits.flatMap((x) => x.fiches), deps, valeur, ouverte: () => true });
  }

  // 4. Qualificatifs des pistes (parenthèses des tableaux, qualificatifs propres à une fiche).
  const qualifs = d.regles.qualificatifs as (typeof d.regles.qualificatifs[number] & { fiche?: string })[];
  for (const ligne of [...d.calendrier, ...d.lignesProfil]) {
    const activite = activiteLigne.get(ligne.id);
    if (!activite?.length) continue;
    for (const produit of ligne.produits) {
      const qs = qualifs.filter(
        (q) => (q.ligne === ligne.id || q.ligne === '*') && q.sigle === produit.sigle && (!q.fiche || produit.fiches.includes(q.fiche)),
      );
      if (!qs.length) continue;
      const deps = depsDe(voc, qs.map((q) => q.condition));
      for (const a of activite) for (const x of a.deps) deps.add(x);
      const actif = (p: Profil) => activite.some((a) => a.valeur(p) !== 'hors');
      unites.push({
        fiches: produit.fiches,
        deps,
        valeur: (p) => (actif(p) ? qs.map((q) => evaluer(q.condition, p, voc).valeur).join(',') : 'hors'),
        ouverte: (p) => qs.some((q) => evaluer(q.condition, VIDE(p), voc).valeur === 'inconnu'),
      });
    }
  }

  const parConcept = new Map<string, number[]>();
  unites.forEach((u, i) => {
    for (const c of u.deps) {
      if (!parConcept.has(c)) parConcept.set(c, []);
      parConcept.get(c)!.push(i);
    }
  });
  return { voc, unites, parConcept };
}

function index(d: DonneesMoteur, voc: Vocabulaire, inclureCandidates: boolean): Index {
  const vm = vocMemo(voc);
  let parOpt = memoIndex.get(d);
  if (!parOpt) memoIndex.set(d, (parOpt = new Map()));
  const cle = `${inclureCandidates ? 1 : 0}`;
  let ix = parOpt.get(cle);
  if (!ix || ix.voc !== vm) parOpt.set(cle, (ix = construireIndex(d, vm, inclureCandidates)));
  return ix;
}

/* ------------------------------------------------------------------ */
/* Concepts décisifs                                                   */
/* ------------------------------------------------------------------ */

const cleAge = (p: Profil) => `${p.date_reference}|${p.age.mode}|${p.age.valeur}|${p.age.unite}|${p.age.date_naissance}`;
const cleProfil = (p: Profil) =>
  `${cleAge(p)}|${Object.entries(p.concepts)
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([k, v]) => `${k}=${v}`)
    .join(',')}`;

const memoOuvertes = new WeakMap<Index, Map<string, Set<number>>>();
const memoDecisifs = new WeakMap<Index, Map<string, ConceptDecisif[]>>();
const TAILLE_MEMO = 64;

function memoriser<T>(m: Map<string, T>, cle: string, v: T): T {
  if (m.size >= TAILLE_MEMO) m.delete(m.keys().next().value as string);
  m.set(cle, v);
  return v;
}

function unitesOuvertes(ix: Index, p: Profil): Set<number> {
  let m = memoOuvertes.get(ix);
  if (!m) memoOuvertes.set(ix, (m = new Map()));
  const cle = cleAge(p);
  const connu = m.get(cle);
  if (connu) return connu;
  const s = new Set<number>();
  ix.unites.forEach((u, i) => {
    if (u.ouverte(p)) s.add(i);
  });
  return memoriser(m, cle, s);
}

/**
 * Concepts dont la réponse change le résultat d’au moins une ligne ou d’un produit pour ce profil :
 * on compare le résultat avec le concept Présent, Absent et sans réponse, en partant du profil courant.
 * Seuls les concepts cités par les règles, fenêtres, lignes et qualificatifs encore ouverts à cet âge
 * sont testés (avec leurs ancêtres et descendants). Un concept dont l’état est déjà déduit d’une autre
 * réponse (ancêtre absent, descendant présent) n’est pas décisif : le basculer créerait une contradiction.
 * Résultat trié par impact décroissant.
 */
export function conceptsDecisifs(d: DonneesMoteur, profil: Profil, voc: Vocabulaire, opts: OptionsQuestionnaire): ConceptDecisif[] {
  const ix = index(d, voc, opts.inclureCandidates);
  let memo = memoDecisifs.get(ix);
  if (!memo) memoDecisifs.set(ix, (memo = new Map()));
  const cle = cleProfil(profil);
  const connu = memo.get(cle);
  if (connu) return connu;

  const ouvertes = unitesOuvertes(ix, profil);
  const base = new Map<number, string>();
  const valeurBase = (i: number) => {
    let v = base.get(i);
    if (v === undefined) base.set(i, (v = ix.unites[i].valeur(profil)));
    return v;
  };
  const candidats = new Set<string>();
  for (const i of ouvertes) for (const c of ix.unites[i].deps) candidats.add(c);

  const res: ConceptDecisif[] = [];
  for (const c of candidats) {
    if (!ix.voc.parId.has(c)) continue;
    const explicite = profil.concepts[c];
    const r = ix.voc.resoudre(c, profil.concepts);
    if ((explicite === undefined || explicite === 'inconnu') && (r.par || r.conflit)) continue;
    const unites = (ix.parConcept.get(c) ?? []).filter((i) => ouvertes.has(i));
    if (!unites.length) continue;
    const variantes: Profil[] = (['present', 'absent'] as const).map((e) => ({ ...profil, concepts: { ...profil.concepts, [c]: e } }));
    if (explicite === 'present' || explicite === 'absent') {
      const sans = { ...profil.concepts };
      delete sans[c];
      variantes.push({ ...profil, concepts: sans });
    }
    const fiches = new Set<string>();
    let gratuit = false;
    for (const i of unites) {
      const u = ix.unites[i];
      const vb = valeurBase(i);
      if (variantes.some((v) => u.valeur(v) !== vb)) {
        for (const f of u.fiches) fiches.add(f);
        if (u.gratuit) gratuit = true;
      }
    }
    if (fiches.size) res.push({ concept: c, impact: fiches.size, fiches: [...fiches].sort(), ...(gratuit ? { gratuit: true } : {}) });
  }
  res.sort((a, b) => b.impact - a.impact || rangFrequence(a.concept) - rangFrequence(b.concept));
  return memoriser(memo, cle, res);
}

/* ------------------------------------------------------------------ */
/* Déductions selon l’âge                                              */
/* ------------------------------------------------------------------ */

const ans = (valeur: number, inclusif = true): Borne => ({ valeur, unite: 'ans', inclusif });

/**
 * Concepts impossibles hors d’une plage d’âge (rédigé pour le questionnaire, à réviser cliniquement).
 * Hors de la plage, la réponse est « Absent » sans poser la question. Les descendants d’un concept
 * de cette liste sont tous propres au même âge (ex. grossesse → semaines de grossesse).
 */
export const PLAUSIBILITE_AGE: { concept: string; min?: Borne; max?: Borne; motif: string }[] = [
  { concept: 'grossesse', min: ans(9), max: ans(60), motif: 'âge incompatible avec une grossesse' },
  { concept: 'vrs_recu_grossesse_anterieure', min: ans(9), motif: 'âge incompatible avec une grossesse antérieure' },
  { concept: 'eleve_4e_primaire', min: ans(7), max: ans(12), motif: 'âge scolaire du primaire' },
  { concept: 'eleve_3e_secondaire', min: ans(12), max: ans(17), motif: 'âge scolaire du secondaire' },
  { concept: 'mere_hepatite_b', max: ans(2, false), motif: 'vise le nouveau-né' },
  { concept: 'mere_aghbs_positive', max: ans(2, false), motif: 'vise le nouveau-né' },
  { concept: 'mere_hb_aigue_3e_trimestre', max: ans(2, false), motif: 'vise le nouveau-né' },
  { concept: 'mere_hb_aigue_post_partum', max: ans(2, false), motif: 'vise le nouveau-né' },
  { concept: 'mere_statut_aghbs_inconnu', max: ans(2, false), motif: 'vise le nouveau-né' },
  { concept: 'poids_naissance_moins_2000g', max: ans(2, false), motif: 'vise le nouveau-né' },
  { concept: 'naissance_pendant_saison_vrs', max: ans(1, false), motif: 'vise le nouveau-né' },
  { concept: 'rota_dose_anterieure', max: ans(1, false), motif: 'vise le nourrisson' },
  { concept: 'naissance_moins_37_semaines', max: ans(2), motif: 'vise le nourrisson (saison du VRS)' },
  { concept: 'debut_saison_vrs_moins_19_mois', max: ans(2), motif: 'vise le nourrisson (saison du VRS)' },
  { concept: 'dose_ac_vrs_anterieure', max: ans(2), motif: 'vise le nourrisson (saison du VRS)' },
  { concept: 'enfant_menage_vih_vhc_udi', max: ans(18, false), motif: 'vise l’enfant' },
  { concept: 'famille_elargie_hb', max: ans(18, false), motif: 'vise l’enfant' },
  { concept: 'garderie_vhb', max: ans(13, false), motif: 'vise l’enfant en service de garde' },
  { concept: 'travail_milieu_risque', min: ans(12), motif: 'travail, études professionnelles ou bénévolat' },
  { concept: 'travailleur_sante', min: ans(12), motif: 'travail' },
  { concept: 'detenu_provincial', min: ans(12), motif: 'détention : adolescents et adultes seulement' },
  { concept: 'detenu_federal', min: ans(12), motif: 'détention : adolescents et adultes seulement' },
  { concept: 'habitudes_risque_its', min: ans(10), motif: 'habitudes sexuelles ou consommation de drogues' },
];

/** Concepts déterminés par la date de naissance (date ISO à partir de laquelle la naissance compte). */
export const NAISSANCE_DEPUIS: Record<string, string> = {
  ne_depuis_2019_06_01: '2019-06-01',
  ne_depuis_2009_04_01: '2009-04-01',
};

/**
 * Réponses déduites de l’âge seul (indépendamment des réponses données). Rien n’est déduit si l’âge
 * n’est pas saisi, ni pour un concept dont un descendant est déclaré présent.
 */
export function deductionsAge(profil: Profil, voc: Vocabulaire): Record<string, Etat3> {
  const r: Record<string, Etat3> = {};
  const iv = intervalleNaissance(profil.age, profil.date_reference);
  if (!iv || 'erreur' in iv) return r;
  const descendantPresent = (id: string) => voc.descendants(id).some((x) => profil.concepts[x] === 'present');
  for (const p of PLAUSIBILITE_AGE) {
    if (!voc.parId.has(p.concept) || descendantPresent(p.concept)) continue;
    const v = evaluer({ age: { ...(p.min ? { min: p.min } : {}), ...(p.max ? { max: p.max } : {}) } }, profil, voc).valeur;
    if (v === 'faux') r[p.concept] = 'absent';
  }
  for (const [id, date] of Object.entries(NAISSANCE_DEPUIS)) {
    const j = versJour(date);
    if (!voc.parId.has(id) || j === null || descendantPresent(id)) continue;
    if (iv.min >= j) r[id] = 'present';
    else if (iv.max < j) r[id] = 'absent';
  }
  return r;
}

/**
 * Réponses déduites du nombre de semaines de grossesse révolues (fonction pure, appelée par l’interface
 * avec `appliquerReponses(deductionsSemaines(n), { deduites: true })`).
 *
 * - Fiche Inf injectable, Indications (passage piq-vaccins__inf-injectable-vaccin-injectable-contre-l-influenza~2) : « Femmes enceintes en bonne santé qui sont au 2e ou au 3e trimestre
 *   de la grossesse (13 semaines et plus) » → `grossesse_13_semaines_plus` présent dès 13 semaines.
 * - Fiche VRS, Administration (passage piq-vaccins__vrs-vaccin-contre-virus-respiratoire-syncytial~14) :
 *   « De 32 à 36 semaines de grossesse […] De préférence, le vaccin sera administré avant la fin de la
 *   36e semaine de grossesse, mais peut être donné jusqu’à la fin de la grossesse » → `grossesse_32_36_semaines`
 *   présent de 32 à 36 semaines révolues, absent avant 32. Après 36 semaines, rien n’est déduit (le texte
 *   permet la dose jusqu’à la fin de la grossesse) : la question reste posée (decisions-cliniques-en-attente, E4).
 *
 * Un nombre invalide (non entier, négatif ou au-delà de 45) ne déduit rien.
 */
export function deductionsSemaines(semaines: number | null | undefined): Record<string, Etat3> {
  if (semaines === null || semaines === undefined || !Number.isInteger(semaines) || semaines < 0 || semaines > 45) return {};
  const r: Record<string, Etat3> = { grossesse: 'present', grossesse_13_semaines_plus: semaines >= 13 ? 'present' : 'absent' };
  if (semaines < 32) r.grossesse_32_36_semaines = 'absent';
  else if (semaines <= 36) r.grossesse_32_36_semaines = 'present';
  return r;
}

/* ------------------------------------------------------------------ */
/* Formulation, groupes et fréquence                                   */
/* ------------------------------------------------------------------ */

/** Question en langage clair : question rédigée (scindée en question et aide), sinon formulation générée. */
export function formulation(voc: Vocabulaire, id: string): { libelle: string; aide?: string } {
  const c = voc.parId.get(id);
  const q = c?.question?.trim();
  if (q) {
    const i = q.indexOf('?');
    if (i >= 0 && i < q.length - 1) {
      const aide = q
        .slice(i + 1)
        .trim()
        .replace(/^\((.*)\)$/s, '$1')
        .trim();
      return { libelle: q.slice(0, i + 1).replace(/\s+\?$/, '?'), ...(aide ? { aide: aide.charAt(0).toUpperCase() + aide.slice(1) } : {}) };
    }
    return { libelle: q };
  }
  const libelle = c?.libelle ?? id;
  return { libelle: `Cette situation s’applique-t-elle à la personne : « ${libelle} »?` };
}

/** Groupe des questions de premier niveau (les sous-questions suivent leur parent). */
const GROUPE_CONCEPT: Record<string, IdGroupeQuestions> = {
  grossesse: 'sante',
  maladie_chronique: 'sante',
  immunodepression: 'sante',
  condition_vulnerabilite_vrs: 'sante',
  naissance_moins_37_semaines: 'sante',
  poids_naissance_moins_2000g: 'sante',
  risque_tres_eleve_iip: 'sante',
  risque_eleve_iip: 'sante',
  risque_accru_complications_vrs: 'sante',
  trisomie_21: 'sante',
  tumeur_solide: 'sante',
  attente_transplantation_organe: 'sante',
  prevision_gcsh_car_t_greffe_pulmonaire: 'sante',
  maladie_chronique_vrs: 'sante',
  prise_eculizumab: 'sante',
  travail_milieu_risque: 'milieux',
  milieu_vie_collectif: 'milieux',
  communaute_particuliere: 'milieux',
  vit_dans_communaute: 'milieux',
  eleve_4e_primaire: 'milieux',
  eleve_3e_secondaire: 'milieux',
  population_risque_iim: 'milieux',
  voyage_prevu: 'expositions',
  exposition_recente: 'expositions',
  entourage_a_risque: 'expositions',
  habitudes_risque_its: 'expositions',
  mere_hepatite_b: 'expositions',
  souhait_reduire_risque: 'expositions',
  hb_serie_commencee_avant_18_ans: 'antecedents',
  pneu_primovaccination_adequate: 'antecedents',
  rota_dose_anterieure: 'antecedents',
  ha_vaccine_4e_primaire: 'antecedents',
  protege_ha: 'antecedents',
  hib_vaccine_anterieurement: 'antecedents',
  protege_varicelle: 'antecedents',
  protege_rro: 'antecedents',
  var_2_doses_recues: 'antecedents',
  dose_ac_vrs_anterieure: 'antecedents',
  vrs_recu_grossesse_anterieure: 'antecedents',
  antecedent_iim: 'antecedents',
};

function groupeDe(voc: Vocabulaire, id: string): IdGroupeQuestions {
  const g = GROUPE_CONCEPT[id];
  if (g) return g;
  const c = voc.parId.get(id);
  if (/^voyage_/.test(id) || /^(contact|exposition|agression|mere_)/.test(id)) return 'expositions';
  if (/^(travail|etudiant|benevole|recherche_|labo_|services_)/.test(id)) return 'milieux';
  switch (c?.type) {
    case 'condition':
      return 'sante';
    case 'milieu':
      return 'milieux';
    case 'situation':
      return 'expositions';
    default:
      return 'autres';
  }
}

/** Ordre de fréquence clinique (départage à impact égal; les autres suivent l’ordre du vocabulaire). */
const FREQUENCE = [
  'grossesse',
  'grossesse_13_semaines_plus',
  'naissance_moins_37_semaines',
  'mere_hepatite_b',
  'maladie_chronique',
  'immunodepression',
  'vih',
  'traitement_immunodepresseur',
  'hemato_malin',
  'transplantation_organe',
  'autre_maladie_immunodepression',
  'travail_milieu_risque',
  'travailleur_sante',
  'travailleur_sante_risque_sang',
  'milieu_vie_collectif',
  'chsld',
  'rpa',
  'naissance_pendant_saison_vrs',
  'debut_saison_vrs_moins_19_mois',
  'dose_ac_vrs_anterieure',
  'diabete',
  'cardiaque_chronique',
  'pulmonaire_chronique',
  'renale_chronique',
  'hepatique_chronique',
  'ligne_asplenie',
  'tumeur_solide',
  'asthme',
  'protege_rro',
  'protege_varicelle',
  'voyage_prevu',
  'habitudes_risque_its',
  'exposition_recente',
  'entourage_a_risque',
  'souhait_reduire_risque',
  'hb_serie_commencee_avant_18_ans',
];
const RANG = new Map(FREQUENCE.map((id, i) => [id, i]));
function rangFrequence(id: string): number {
  return RANG.get(id) ?? FREQUENCE.length;
}

/* ------------------------------------------------------------------ */
/* Construction du questionnaire                                       */
/* ------------------------------------------------------------------ */

/** Profil auquel on a ajouté les déductions de l’âge pour les concepts sans réponse explicite. */
export function avecDeductions(profil: Profil, voc: Vocabulaire): { profil: Profil; deductions: Record<string, Etat3>; masques: Set<string> } {
  const tout = deductionsAge(profil, voc);
  const deductions: Record<string, Etat3> = {};
  const masques = new Set<string>();
  for (const [id, e] of Object.entries(tout)) {
    const x = profil.concepts[id];
    if (x === undefined) deductions[id] = e;
    if (x === undefined || x === e) masques.add(id);
  }
  return { profil: { ...profil, concepts: { ...profil.concepts, ...deductions } }, deductions, masques };
}

/* ------------------------------------------------------------------ */
/* Niveaux : questions essentielles et complémentaires                  */
/* ------------------------------------------------------------------ */

/** Au plus ce nombre de questions essentielles visibles d’emblée (premier niveau et sous-questions d’un Oui). */
export const MAX_ESSENTIELLES = 10;
/** Au plus ce nombre de sous-questions essentielles sous une même question. */
export const MAX_SOUS_ESSENTIELLES = 6;
/** Titre du groupe replié des questions complémentaires (rendu par l’interface). */
export const TITRE_COMPLEMENTAIRES = 'Autres situations (facultatif)';

/**
 * Questions toujours complémentaires : détails de traitement ou de produit, précisions de ligne,
 * préférences (lignes de code A « souhaite réduire son risque ») et métiers rares. Elles restent posées
 * (garantie « aucun oubli ») dans le groupe replié, et le résultat les laisse « à préciser » sans réponse.
 * Choix d’ergonomie, sans effet clinique : seule la place de la question change.
 */
export const QUESTIONS_COMPLEMENTAIRES: Record<string, string> = {
  prise_eculizumab: 'détail de traitement',
  car_t: 'détail de traitement',
  car_t_moins_2_ans: 'détail de traitement',
  gcsh: 'détail de traitement',
  gcsh_moins_2_ans: 'détail de traitement',
  greffe_pulmonaire: 'détail de traitement',
  prevision_gcsh_car_t_greffe_pulmonaire: 'détail de traitement',
  attente_transplantation_organe: 'détail de traitement',
  implant_cochleaire: 'détail de produit',
  ecoulement_lcr: 'condition rare',
  asthme_grave_ci: 'contre-indication propre à une fiche',
  detenu_federal_ligne_confirmee: 'précision de ligne',
  rpa_criteres_vrs: 'précision de ligne',
  souhait_reduire_risque: 'préférence de la personne (lignes « souhaite réduire son risque »)',
  recherche_vhb: 'métier rare',
  recherche_vha_production: 'métier rare',
  travail_primates: 'métier rare',
  travail_eaux_usees: 'métier rare',
  services_essentiels: 'métier rare',
  etudiant_risque_sang: 'situation moins fréquente (le travail en santé est posé à part)',
  benevole_risque_sang: 'situation moins fréquente (le travail en santé est posé à part)',
  travailleur_communautaire_risque_sang: 'situation moins fréquente (le travail en santé est posé à part)',
};

/**
 * Plausibilité d’une question selon l’âge, sans déduction : hors de la plage, la question n’est jamais
 * essentielle (elle reste complémentaire, donc « à préciser » sans réponse). Sert aux antécédents qu’un
 * nourrisson ne peut pas encore avoir (doses prévues à partir de 1 an au calendrier régulier).
 */
export const PLAUSIBILITE_ESSENTIELLE: { concept: string; min?: Borne; max?: Borne; motif: string }[] = [
  { concept: 'protege_rro', min: { valeur: 12, unite: 'mois', inclusif: true }, motif: 'antécédent improbable avant 1 an' },
  { concept: 'protege_varicelle', min: { valeur: 12, unite: 'mois', inclusif: true }, motif: 'antécédent improbable avant 1 an' },
  { concept: 'var_2_doses_recues', min: { valeur: 12, unite: 'mois', inclusif: true }, motif: 'antécédent improbable avant 1 an' },
  { concept: 'protege_ha', min: { valeur: 12, unite: 'mois', inclusif: true }, motif: 'antécédent improbable avant 1 an' },
  { concept: 'hib_vaccine_anterieurement', min: { valeur: 5, unite: 'ans', inclusif: true }, motif: 'vise les 5 ans et plus' },
];

/** Concepts propres à un sexe : non essentiels quand le sexe connu les rend invraisemblables (grossesse déclarée). */
const PROPRES_HOMMES = new Set(['harsah']);

export interface OrdreQuestions {
  /** Concepts dans l’ordre d’affichage du questionnaire précédent. */
  ordre: string[];
  /** Niveau de chaque concept dans le questionnaire précédent. */
  niveaux: Record<string, NiveauQuestion>;
  /** Parent de chaque sous-question dans le questionnaire précédent (gardé tant qu’il reste possible). */
  parents?: Record<string, string>;
}

const memoBase = new WeakMap<DonneesMoteur, Map<string, Map<string, ConceptDecisif>>>();

/**
 * Concepts décisifs du profil « de base » (âge, date de référence et déductions de l’âge, sans aucune
 * réponse) : leur impact sert au niveau et à l’ordre des questions, qui ne bougent donc pas quand on répond.
 */
function decisifsDeBase(d: DonneesMoteur, profil: Profil, vm: VocabulaireMemo, opts: OptionsQuestionnaire): Map<string, ConceptDecisif> {
  let m = memoBase.get(d);
  if (!m) memoBase.set(d, (m = new Map()));
  const cle = `${opts.inclureCandidates ? 1 : 0}|${cleAge(profil)}`;
  const connu = m.get(cle);
  if (connu) return connu;
  const base = avecDeductions({ ...profil, concepts: {} }, vm).profil;
  return memoriser(m, cle, new Map(conceptsDecisifs(d, base, vm, opts).map((x) => [x.concept, x])));
}

/** Clé d’ordre stable (indépendante des réponses) : fréquence clinique, poids de base, ordre du vocabulaire. */
function cleOrdre(vm: VocabulaireMemo, base: Map<string, ConceptDecisif>) {
  const poids = new Map<string, number>();
  const poidsDe = (id: string) => {
    let v = poids.get(id);
    if (v === undefined) {
      v = Math.max(base.get(id)?.impact ?? 0, ...vm.descendants(id).map((x) => base.get(x)?.impact ?? 0));
      poids.set(id, v);
    }
    return v;
  };
  return (a: string, b: string) => rangFrequence(a) - rangFrequence(b) || poidsDe(b) - poidsDe(a) || ordreVoc(vm, a) - ordreVoc(vm, b);
}

/* ------------------------------------------------------------------ */
/* Construction du questionnaire                                       */
/* ------------------------------------------------------------------ */

/**
 * Questionnaire du profil. Fonction pure et déterministe.
 *
 * - `groupes` : questions essentielles (au plus `MAX_ESSENTIELLES` visibles d’emblée), par thème;
 * - `complementaires` : questions complémentaires, à rendre dans un groupe replié `TITRE_COMPLEMENTAIRES`;
 * - ordre stable : sans `opts.precedent`, ordre fixe indépendant des réponses (fréquence, poids de base,
 *   vocabulaire). Avec `opts.precedent` (ordre et niveaux du questionnaire affiché juste avant), les
 *   questions déjà affichées gardent leur place et leur niveau; les nouvelles vont à la fin de leur groupe
 *   ou de la liste des sous-questions de leur parent.
 */
export function construireQuestionnaire(d: DonneesMoteur, profil: Profil, voc: Vocabulaire, opts: OptionsQuestionnaire): Questionnaire {
  const vm = vocMemo(voc);
  const { profil: p, deductions, masques } = avecDeductions(profil, vm);
  const decisifs = conceptsDecisifs(d, p, vm, opts);
  const impact = new Map(decisifs.map((x) => [x.concept, x.impact]));
  const courant = new Map(decisifs.map((x) => [x.concept, x]));
  const base = decisifsDeBase(d, profil, vm, opts);
  const comparer = cleOrdre(vm, base);
  const precedent = opts.precedent;
  const rangPrecedent = new Map((precedent?.ordre ?? []).map((id, i) => [id, i]));
  const trier = (ids: string[]) =>
    ids.sort((a, b) => (rangPrecedent.get(a) ?? Number.MAX_SAFE_INTEGER) - (rangPrecedent.get(b) ?? Number.MAX_SAFE_INTEGER) || comparer(a, b));

  // Concepts posés : décisifs et réponses explicites (sauf celles qui reprennent une déduction de l’âge).
  const poses = new Set<string>(decisifs.map((x) => x.concept).filter((id) => !masques.has(id)));
  for (const id of Object.keys(profil.concepts)) if (vm.parId.has(id) && !masques.has(id)) poses.add(id);

  const etat = (id: string) => vm.resoudre(id, p.concepts);
  // Parent dans le questionnaire : parent déjà Oui, sinon celui que la précision vise (demande_si),
  // sinon un parent lui-même posé, sinon le premier. Un parent absent rend l’enfant absent : jamais choisi.
  const parentDe = new Map<string, string>();
  const aTraiter = [...poses].sort();
  while (aTraiter.length) {
    const id = aTraiter.pop()!;
    if (parentDe.has(id)) continue;
    const parents = (vm.parId.get(id)?.parents ?? []).filter((x) => vm.parId.has(x) && !masques.has(x) && etat(x).etat !== 'absent');
    if (!parents.length) continue;
    const demande = vm.parId.get(id)?.demande_si ?? [];
    const avant = precedent?.parents?.[id];
    const choix =
      (avant && parents.includes(avant) ? avant : undefined) ??
      parents.find((x) => etat(x).etat === 'present' && demande.includes(x)) ??
      parents.find((x) => etat(x).etat === 'present') ??
      parents.find((x) => demande.includes(x)) ??
      parents.find((x) => poses.has(x)) ??
      parents[0];
    parentDe.set(id, choix);
    if (!poses.has(choix)) {
      poses.add(choix);
      aTraiter.push(choix);
    }
  }
  const enfants = new Map<string, string[]>();
  for (const [e, par] of parentDe) {
    if (!enfants.has(par)) enfants.set(par, []);
    enfants.get(par)!.push(e);
  }
  for (const l of enfants.values()) trier(l);

  // Niveau propre (sans plafond) : fort impact, plausible, pas un détail.
  const iv = intervalleNaissance(profil.age, profil.date_reference);
  const ageConnu = !!iv && !('erreur' in iv);
  const grossesseDeclaree = etat('grossesse').etat === 'present';
  const plausible = (id: string) => {
    if (grossesseDeclaree && PROPRES_HOMMES.has(id)) return false;
    const pl = PLAUSIBILITE_ESSENTIELLE.find((x) => x.concept === id);
    if (!pl || !ageConnu) return true;
    return evaluer({ age: { ...(pl.min ? { min: pl.min } : {}), ...(pl.max ? { max: pl.max } : {}) } }, profil, vm).valeur !== 'faux';
  };
  const memoPropre = new Map<string, boolean>();
  const essentiellePropre = (id: string): boolean => {
    let v = memoPropre.get(id);
    if (v !== undefined) return v;
    memoPropre.set(id, false);
    if (QUESTIONS_COMPLEMENTAIRES[id] || !plausible(id)) v = false;
    else {
      const info = base.get(id) ?? courant.get(id);
      v = (!!info && (info.impact >= 2 || !!info.gratuit)) || (enfants.get(id) ?? []).some(essentiellePropre);
    }
    memoPropre.set(id, v);
    return v;
  };

  const niveaux: Record<string, NiveauQuestion> = {};
  const reponse = (id: string): Etat3 => {
    const x = profil.concepts[id];
    return x === 'present' || x === 'absent' ? x : etat(id).etat;
  };
  // Sous-questions d’un parent essentiel : niveau propre, plafonné par parent.
  const classerSous = (id: string) => {
    let n = 0;
    for (const e of enfants.get(id) ?? []) {
      const prec = precedent?.niveaux[e];
      const ess = prec ? prec === 'essentielle' : essentiellePropre(e) && n < MAX_SOUS_ESSENTIELLES;
      niveaux[e] = ess ? 'essentielle' : 'complementaire';
      if (ess) {
        n++;
        classerSous(e);
      } else marquerComplementaire(e);
    }
  };
  const marquerComplementaire = (id: string) => {
    niveaux[id] = 'complementaire';
    for (const e of enfants.get(id) ?? []) marquerComplementaire(e);
  };
  const coutVisible = (id: string): number =>
    1 + (reponse(id) === 'present' ? (enfants.get(id) ?? []).filter((e) => niveaux[e] === 'essentielle').reduce((s, e) => s + coutVisible(e), 0) : 0);

  const racines = trier([...poses].filter((id) => !parentDe.has(id)));
  // Priorité du plafond : questions déjà affichées (précédent), puis réponses déjà données Oui (puces de
  // l’étape Profil), puis ordre stable.
  const priorite = [...racines].sort(
    (a, b) =>
      (rangPrecedent.has(a) ? 0 : 1) - (rangPrecedent.has(b) ? 0 : 1) ||
      (reponse(a) === 'present' ? 0 : 1) - (reponse(b) === 'present' ? 0 : 1) ||
      comparer(a, b),
  );
  let utilise = 0;
  for (const id of priorite) {
    const prec = precedent?.niveaux[id];
    // Une réponse Oui déjà donnée (puce de l’étape Profil, ou déduite d’une sous-question) reste en vue.
    const dejaOui = reponse(id) === 'present';
    let ess = prec ? prec === 'essentielle' : dejaOui || essentiellePropre(id);
    if (ess) {
      niveaux[id] = 'essentielle';
      classerSous(id);
      const cout = coutVisible(id);
      if (!prec && !dejaOui && utilise + cout > MAX_ESSENTIELLES) ess = false;
      else utilise += cout;
    }
    if (!ess) marquerComplementaire(id);
  }

  const construire = (id: string, garder: (x: string) => boolean): QuestionProfil => {
    const explicite = profil.concepts[id];
    const r = etat(id);
    const sous = (enfants.get(id) ?? []).filter(garder).map((e) => construire(e, garder));
    const deduite = explicite === undefined && r.etat !== 'inconnu';
    return {
      concept: id,
      ...formulation(vm, id),
      reponse: reponse(id),
      repondue: explicite !== undefined || deduite,
      ...(deduite ? { deduite: true } : {}),
      sousQuestions: sous,
      impact: impact.get(id) ?? Math.max(0, ...sous.map((s) => s.impact)),
      niveau: niveaux[id],
      ...(parentDe.has(id) ? { parent: parentDe.get(id) } : {}),
    };
  };

  // Questions essentielles : racines essentielles et leurs sous-questions essentielles.
  const essentiels = new Map<IdGroupeQuestions, QuestionProfil[]>();
  const complementaires = new Map<IdGroupeQuestions, QuestionProfil[]>();
  const ajouterA = (m: Map<IdGroupeQuestions, QuestionProfil[]>, g: IdGroupeQuestions, q: QuestionProfil) => {
    if (!m.has(g)) m.set(g, []);
    m.get(g)!.push(q);
  };
  const estEss = (x: string) => niveaux[x] === 'essentielle';
  // Sous-questions complémentaires d’un parent essentiel : dans le groupe replié, avec `parent`, et
  // masquées tant que le parent (et ses ancêtres) n’est pas répondu Oui, comme toute sous-question.
  const complementairesSous: [IdGroupeQuestions, string, boolean][] = [];
  const parcourirEss = (id: string, g: IdGroupeQuestions, visible: boolean) => {
    const ouvert = visible && reponse(id) === 'present';
    for (const e of enfants.get(id) ?? []) {
      if (estEss(e)) parcourirEss(e, g, ouvert);
      else complementairesSous.push([g, e, !ouvert]);
    }
  };
  for (const id of racines) {
    const g = groupeDe(vm, id);
    if (estEss(id)) {
      ajouterA(essentiels, g, construire(id, estEss));
      parcourirEss(id, g, true);
    } else ajouterA(complementaires, g, construire(id, () => true));
  }
  for (const [g, id, masquee] of complementairesSous) ajouterA(complementaires, g, { ...construire(id, () => true), ...(masquee ? { masquee: true } : {}) });

  const enGroupes = (m: Map<IdGroupeQuestions, QuestionProfil[]>): GroupeQuestions[] =>
    ORDRE_GROUPES.filter((g) => m.get(g)?.length).map((g) => {
      const qs = m.get(g)!;
      // Racines puis sous-questions détachées, chacune à sa place stable (précédent, puis clé d’ordre).
      const ordre = trier(qs.map((x) => x.concept));
      return { id: g, titre: TITRES_GROUPES[g], questions: ordre.map((c) => qs.find((x) => x.concept === c)!) };
    });
  const groupes = enGroupes(essentiels);
  const autres = enGroupes(complementaires);
  const visibles = groupes.flatMap((g) => questionsVisibles(g.questions));
  const visiblesComp = autres.flatMap((g) => questionsVisibles(g.questions));
  const ordre = [...groupes, ...autres].flatMap((g) => toutesQuestions(g.questions)).map((x) => x.concept);
  return {
    groupes,
    complementaires: autres,
    total: visibles.length,
    repondues: visibles.filter((q) => q.repondue).length,
    totalComplementaires: visiblesComp.length,
    reponduesComplementaires: visiblesComp.filter((q) => q.repondue).length,
    ordre,
    niveaux,
    parents: Object.fromEntries(parentDe),
    deductions,
    decisifs,
  };
}

/** Ordre et niveaux à repasser au calcul suivant (`opts.precedent`) pour garder les questions en place. */
export function ordreQuestions(q: Questionnaire): OrdreQuestions {
  return { ordre: q.ordre, niveaux: q.niveaux, parents: q.parents };
}

/** Toutes les questions posées (essentielles et complémentaires), visibles ou non. */
export function toutesLesQuestions(q: Questionnaire): QuestionProfil[] {
  return [...q.groupes, ...q.complementaires].flatMap((g) => toutesQuestions(g.questions));
}

/** Questions visibles, essentielles puis complémentaires (groupe replié compris). */
export function questionsAccessibles(q: Questionnaire): QuestionProfil[] {
  return [...q.groupes, ...q.complementaires].flatMap((g) => questionsVisibles(g.questions));
}

const memoOrdre = new WeakMap<Concept[], Map<string, number>>();
function ordreVoc(voc: Vocabulaire, id: string): number {
  let m = memoOrdre.get(voc.concepts);
  if (!m) memoOrdre.set(voc.concepts, (m = new Map(voc.concepts.map((c, i) => [c.id, i]))));
  return m.get(id) ?? Number.MAX_SAFE_INTEGER;
}

/** Questions visibles : premier niveau (sauf sous-question détachée masquée), puis sous-questions des questions répondues Oui. */
export function questionsVisibles(questions: QuestionProfil[]): QuestionProfil[] {
  return questions.flatMap((q) => (q.masquee ? [] : [q, ...(q.reponse === 'present' ? questionsVisibles(q.sousQuestions) : [])]));
}

/** Toutes les questions de l’arbre, visibles ou non. */
export function toutesQuestions(questions: QuestionProfil[]): QuestionProfil[] {
  return questions.flatMap((q) => [q, ...toutesQuestions(q.sousQuestions)]);
}

/**
 * « Non à tout » : met à Absent les questions visibles du groupe encore sans réponse, sans toucher aux
 * réponses déjà données (y compris « Je ne sais pas ») ni aux réponses déduites. Avec le vocabulaire,
 * ne met jamais à Absent un concept dont un élément plus précis est déclaré présent (contradiction).
 */
export function nonATout(profil: Profil, groupe: GroupeQuestions, voc?: Vocabulaire): Record<string, Etat3> {
  const changements: Record<string, Etat3> = {};
  for (const q of questionsVisibles(groupe.questions)) {
    if (q.repondue || q.reponse !== 'inconnu') continue;
    if (profil.concepts[q.concept] !== undefined) continue;
    if (voc) {
      if (voc.descendants(q.concept).some((x) => profil.concepts[x] === 'present')) continue;
      if (voc.resoudre(q.concept, profil.concepts).etat !== 'inconnu') continue;
    }
    changements[q.concept] = 'absent';
  }
  return changements;
}

/* ------------------------------------------------------------------ */
/* Puces rapides de l’étape Profil                                     */
/* ------------------------------------------------------------------ */

export interface PuceRapide {
  concept: string;
  libelle: string;
  /** Âge minimal et maximal où la puce est proposée. */
  min?: Borne;
  max?: Borne;
}

/** Facteurs proposés dès l’étape Profil, dans cet ordre; `pucesRapides` retient ceux qui conviennent à l’âge. */
export const PUCES_RAPIDES: PuceRapide[] = [
  { concept: 'grossesse', libelle: 'Enceinte', min: ans(12), max: ans(55) },
  { concept: 'naissance_moins_37_semaines', libelle: 'Né prématurément', max: ans(2) },
  { concept: 'travailleur_sante', libelle: 'Travailleur de la santé', min: ans(16) },
  { concept: 'voyage_prevu', libelle: 'Voyage prévu' },
  { concept: 'maladie_chronique', libelle: 'Maladie chronique' },
  { concept: 'immunodepression', libelle: 'Immunodépression' },
  { concept: 'eleve_4e_primaire', libelle: 'Élève de 4e année du primaire', min: ans(7), max: ans(12) },
  { concept: 'eleve_3e_secondaire', libelle: 'Élève de 3e secondaire', min: ans(12), max: ans(17) },
  { concept: 'milieu_vie_collectif', libelle: 'CHSLD, RPA ou autre milieu collectif', min: ans(18) },
];

/** Puces adaptées à l’âge (au plus 6). Sans âge saisi : les puces sans borne d’âge. */
export function pucesRapides(profil: Profil, voc: Vocabulaire, max = 6): PuceRapide[] {
  const iv = intervalleNaissance(profil.age, profil.date_reference);
  const ageConnu = !!iv && !('erreur' in iv);
  return PUCES_RAPIDES.filter((p) => {
    if (!voc.parId.has(p.concept)) return false;
    if (!p.min && !p.max) return true;
    if (!ageConnu) return false;
    return evaluer({ age: { ...(p.min ? { min: p.min } : {}), ...(p.max ? { max: p.max } : {}) } }, profil, voc).valeur !== 'faux';
  }).slice(0, max);
}

/* ------------------------------------------------------------------ */
/* Signature d’un résultat (tests et comparaison)                      */
/* ------------------------------------------------------------------ */

/**
 * Empreinte lisible d’un résultat du moteur : produits et niveaux, état de chaque ligne évaluée,
 * qualificatif de chaque piste, produits écartés, renvois à la vaccination de base.
 */
export function signatureResultat(r: ResultatConsultation): string {
  const s: string[] = [];
  for (const x of r.produits) {
    s.push(`produit ${x.fiche.id} ${x.niveau}`);
    for (const e of x.evaluations) s.push(`ligne ${e.indication.id} ${e.etat}`);
    for (const p of x.pistes) s.push(`piste ${x.fiche.id} ${p.ligne_id} ${p.produit.sigle} ${p.qualificatif?.valeur ?? '-'}`);
  }
  for (const x of r.exclus ?? []) s.push(`exclu ${x.produit.fiche.id} ${x.motif}`);
  for (const p of r.vaccinationDeBase) s.push(`base ${p.ligne_id} ${p.qualificatif?.valeur ?? '-'}`);
  return s.sort().join('\n');
}
