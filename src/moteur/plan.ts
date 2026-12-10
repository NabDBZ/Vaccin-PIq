/**
 * Schémas de doses structurés (extraits des fiches du PIQ) et plan vaccinal indicatif.
 *
 * Fonctions pures, sans état ni accès réseau. Les schémas proviennent de `schemas.json`
 * (produit par `scripts/extraire-schemas.ts`); chaque schéma cite son passage et son extrait d’origine.
 *
 * Règles du plan (voir aussi docs/audit/decisions-cliniques-en-attente.md, § schémas de doses) :
 * - les dates sont indicatives : date de la dernière dose + intervalle minimal du PIQ s’il existe,
 *   sinon intervalle recommandé; calcul en unités civiles (semaine = 7 jours; mois et années civils,
 *   jour inexistant ramené au dernier jour du mois, comme pour l’âge);
 * - une date déjà passée est ramenée à la date de référence (« à partir du » jour de la consultation);
 * - le plan ne conclut jamais qu’une dose est due : il présente des doses possibles « à partir du ».
 */
import type {
  CitationPIQ,
  CodePIQ,
  ConduiteStatutNonProuve,
  EvaluationRegle,
  Expr,
  PaquetRegles,
  ProduitAmorce,
  Profil,
  ReglesPlan,
  ResultatProduit,
} from '../contrat/types';
import { ajouter, intervalleNaissance, versIso, versJour, type Jour } from './age';
import { conceptsDe, estCritereNie, evaluer, type Vocabulaire } from './logique';
import { normaliser } from './normaliser';
import type { ResultatConsultation } from './moteur';

/* ------------------------------------------------------------------ */
/* Schémas de doses                                                    */
/* ------------------------------------------------------------------ */

export type UniteDuree = 'jours' | 'semaines' | 'mois' | 'ans';

/**
 * Règle de conversion en jours (champ `jours` des durées) : 1 semaine = 7 jours, 1 mois = 30 jours,
 * 1 an = 365 jours. Sert aux contrôles et aux comparaisons; les dates du plan sont calculées en
 * unités civiles à partir de la valeur et de l’unité d’origine.
 */
export const JOURS_PAR_UNITE: Record<UniteDuree, number> = { jours: 1, semaines: 7, mois: 30, ans: 365 };

export interface Duree {
  valeur: number;
  unite: UniteDuree;
  /** Conversion selon JOURS_PAR_UNITE. */
  jours: number;
  /** Libellé d’origine, ex. « 4 semaines ». */
  libelle: string;
}

/** Intervalle du PIQ : une durée (« 4 semaines »), une plage (« 2 à 12 mois ») ou un minimum (« 6 mois ou plus »). */
export interface Intervalle {
  min: Duree;
  max: Duree | null;
  /** Libellé d’origine de la valeur, ex. « 2 à 12 mois ». */
  libelle: string;
}

export interface IntervalleDoses {
  /** Numéro de la dose précédente (1 pour l’intervalle entre la 1re et la 2e dose). */
  de: number;
  a: number;
  recommande: Intervalle | null;
  minimal: Intervalle | null;
  /** Lignes d’origine dont l’intervalle est tiré. */
  libelles: string[];
}

export interface RappelSchema {
  libelle: string;
  intervalle: Intervalle | null;
  /** Vrai si le rappel se répète (« tous les 5 ans », « annuelle »). */
  recurrent: boolean;
}

export interface ContexteSchema {
  /** Libellé d’origine du contexte (cellule d’âge, légende du tableau, situation). */
  libelle: string;
  /** Condition encodée (mêmes expressions que les règles) : âge à la 1re dose, concepts. Null = aucune condition. */
  condition: Expr | null;
  /** Partie du contexte qui n’a pas pu être encodée : le schéma n’est alors jamais choisi d’office. */
  precision_non_encodee: string | null;
}

export interface FenetreGrossesse {
  debut_semaines: number | null;
  fin_semaines: number | null;
  libelle: string;
}

export interface SourceSchema {
  passage_id: string;
  ancre: string | null;
  url: string;
  /** Chemin de la rubrique, ex. « Administration ». */
  rubrique: string;
  /** Légende du tableau d’origine, s’il y en a un. */
  tableau: string | null;
  /** Extrait textuel d’origine (cellules séparées par « | »). Vide seulement si confiance « aucune ». */
  extrait: string;
}

export type Confiance = 'haute' | 'moyenne' | 'faible' | 'aucune';

export interface SchemaDoses {
  id: string;
  /** Identifiant de la fiche (ex. « zona-su »). */
  produit_id: string;
  sigle: string;
  /** Vaccin visé quand la fiche en regroupe plusieurs (ex. « dT » dans la fiche dcaT, dcaT-VPI et dT). */
  vaccin: string | null;
  contexte: ContexteSchema;
  /** Nombre de doses de la série; null si variable (« 0 ou 1 ») ou non extrait. */
  doses: number | null;
  /** Libellé d’origine du nombre de doses. */
  doses_libelle: string | null;
  intervalles: IntervalleDoses[];
  /** Intervalle depuis la dernière dose reçue antérieurement (ex. COVID-19, dcaT-VPI à 4–6 ans). */
  intervalle_depuis_derniere_dose: { recommande: Intervalle | null; minimal: Intervalle | null; libelles: string[] } | null;
  age_minimal: Duree | null;
  /** Âge minimal propre à une dose (index 0 = dose 1), ex. Pneu-C : 3e dose « à l’âge de 1 an ou plus ». */
  ages_minimaux_doses: (Duree | null)[] | null;
  rappels: RappelSchema[];
  /** Moment de la série, ex. « administration annuelle », « entre 26 et 32 semaines de gestation (de préférence) ». */
  moment: string | null;
  /** Moment prévu de chaque dose au calendrier régulier (index 0 = dose 1), ex. « 2 mois ». */
  moments_doses: (string | null)[] | null;
  fenetre_grossesse: FenetreGrossesse | null;
  /** Autres lignes d’origine (précisions non structurées). */
  notes: string[];
  source: SourceSchema;
  confiance: Confiance;
  motif_confiance: string;
  origine: 'extraction' | 'transcription';
  /** Transcription manuelle dont le passage a changé depuis la rédaction (empreinte différente). */
  source_modifiee?: boolean;
}

export interface FichierSchemas {
  edition: string;
  regle_conversion: string;
  /** Empreintes des entrées (passages utilisés, transcriptions de regles/schemas/). */
  empreintes: Record<string, string>;
  totaux: { produits: number; schemas: number; par_confiance: Record<Confiance, number>; produits_sans_schema: string[] };
  schemas: SchemaDoses[];
}

/* ------------------------------------------------------------------ */
/* Choix du schéma                                                     */
/* ------------------------------------------------------------------ */

export interface ChoixSchema {
  /** Schéma retenu, ou null si aucun ne correspond de façon univoque. */
  schema: SchemaDoses | null;
  /** Schémas possibles (correspondance vraie ou inconnue), du plus précis au plus général. */
  candidats: SchemaDoses[];
  /** Vrai si plusieurs schémas restent possibles sans que le profil permette de trancher. */
  ambigu: boolean;
  /** Schémas plus précis dont la condition reste inconnue (ex. « si immunodépression »). */
  alternatives: SchemaDoses[];
  /** Schéma « aucune » (posologie non extraite) : source à consulter. */
  sansSchema: SchemaDoses | null;
}

const specificite = (s: SchemaDoses) => (s.contexte.condition ? new Set(conceptsDe(s.contexte.condition)).size : 0);

function correspondance(s: SchemaDoses, profil: Profil, voc: Vocabulaire): 'vrai' | 'faux' | 'inconnu' {
  const v = s.contexte.condition ? evaluer(s.contexte.condition, profil, voc).valeur : 'vrai';
  if (v === 'faux') return 'faux';
  // Une précision non encodée empêche tout choix d’office.
  return s.contexte.precision_non_encodee ? 'inconnu' : v;
}

/**
 * Choisit le schéma d’un produit selon le profil : âge (âge à la 1re dose, évalué à la date de
 * référence) et concepts présents. Parmi les schémas dont la condition est vraie, le plus précis
 * (le plus de concepts) l’emporte; à précision égale, le choix est ambigu.
 */
export function choisirSchema(schemas: readonly SchemaDoses[], produitId: string, profil: Profil, voc: Vocabulaire): ChoixSchema {
  const duProduit = schemas.filter((s) => s.produit_id === produitId);
  const sansSchema = duProduit.find((s) => s.confiance === 'aucune') ?? null;
  const evalues = duProduit
    .filter((s) => s.confiance !== 'aucune' && !s.source_modifiee)
    .map((s) => ({ s, v: correspondance(s, profil, voc), k: specificite(s) }))
    .filter((x) => x.v !== 'faux');
  evalues.sort((a, b) => b.k - a.k || (a.v === b.v ? 0 : a.v === 'vrai' ? -1 : 1));
  const candidats = evalues.map((x) => x.s);
  const vrais = evalues.filter((x) => x.v === 'vrai');
  if (!vrais.length) {
    return { schema: null, candidats, ambigu: candidats.length > 0, alternatives: [], sansSchema };
  }
  const kMax = vrais[0].k;
  const meilleurs = vrais.filter((x) => x.k === kMax);
  const alternatives = evalues.filter((x) => x.v === 'inconnu' && x.k > kMax).map((x) => x.s);
  if (meilleurs.length > 1) return { schema: null, candidats, ambigu: true, alternatives, sansSchema };
  return { schema: meilleurs[0].s, candidats, ambigu: false, alternatives, sansSchema };
}

/* ------------------------------------------------------------------ */
/* Plan vaccinal                                                       */
/* ------------------------------------------------------------------ */

/**
 * Statuts du plan. Ajouts v5 :
 * - `reporte` : la fiche du produit demande d’attendre après la grossesse (Contre-indications, Précautions);
 * - `inclus` : produit monovalent couvert par un vaccin combiné du calendrier régulier (ex. HB dans DCaT-HB-VPI-Hib).
 */
export type StatutPlan = 'a_faire' | 'a_preciser' | 'reporte' | 'inclus' | 'recu_complet' | 'a_verifier';

export interface DosesRecues {
  /** Nombre de doses reçues; null si reçu mais nombre inconnu. */
  doses: number | null;
  /** Date de la dernière dose (AAAA-MM-JJ), si connue. */
  derniere: string | null;
  /** Série déclarée complète. */
  complet?: boolean;
}

export interface ProchaineDose {
  numero: number;
  /** Date indicative (AAAA-MM-JJ) à partir de laquelle la dose est possible selon le PIQ; null si non calculable. */
  aPartirDu: string | null;
  /** Moment selon le PIQ (calendrier, grossesse, saison), s’il y en a un. */
  moment: string | null;
  /** Ex. « intervalle minimal 4 semaines selon le PIQ ». */
  intervalleLibelle: string | null;
  /** Vaccin de cette dose quand la fiche en regroupe plusieurs (ex. « DCaT-VPI-Hib » à 1 an, « dT »). */
  vaccin?: string;
  /** Repère du calendrier régulier de cette dose (ex. « 1 an »). */
  repere?: string;
}

/* ------------------------------------------------------------------ */
/* Extensions v6 des règles du plan (agent H)                           */
/* ------------------------------------------------------------------ */

/** Repère du calendrier régulier, avec le vaccin nommé à ce repère (ex. « DCaT-VPI-Hib » à 1 an). */
export interface RepereCalendrierPlan {
  libelle: string;
  valeur: number;
  unite: 'mois' | 'ans';
  ligne: string;
  /** Sigle du vaccin au repère dans tableaux.json (rempli par l’import). */
  sigle?: string;
  /** Ligne du calendrier régulier dans le passage de la page (remplie et vérifiée par l’import). */
  citation?: CitationPIQ;
}

/** Motif clinique lisible pour un schéma (ex. dT à 50 ans), à la place d’une borne d’âge. */
export interface MotifSchema {
  schema: string;
  libelle: string;
  /** Remarque ajoutée à l’élément (ex. « aucune dose si une dose a été reçue à partir de 40 ans »). */
  remarque?: string;
  citations: CitationPIQ[];
}

/** Nom en langage courant d’une fiche (regles/noms-courants.json). */
export interface NomCourantFiche {
  fiche: string;
  nom: string;
  /** Extrait qui justifie un mot absent du titre (ex. « grippe »). */
  citation?: CitationPIQ;
  /** Nom propre au vaccin proposé quand la fiche en regroupe plusieurs. */
  par_vaccin?: { vaccin: string; nom: string; citation?: CitationPIQ }[];
}

/** Nom commercial d’un produit (regles/produits-commerciaux.json). */
export interface ProduitCommercial {
  fiche: string;
  nom: string;
  /** Sigle du vaccin (ex. « dcaT », « Pneu-C-20 ») quand la fiche en regroupe plusieurs. */
  vaccin?: string;
  /** Âge ou situation qui limite l’usage du produit selon le PIQ. */
  condition?: Expr;
  citations: CitationPIQ[];
}

export interface RestrictionSchemaProduits {
  schema: string;
  noms: string[];
  citation: CitationPIQ;
}

/** Règles du plan publiées par l’import, avec les ajouts v6 (tous facultatifs). */
export interface ReglesPlanEtendues extends Omit<ReglesPlan, 'reperes_calendrier'> {
  reperes_calendrier?: { fiche: string; reperes: RepereCalendrierPlan[] }[];
  motifs_schemas?: MotifSchema[];
  calendrier_nourrisson?: { rattrapage_moins_1_an: CitationPIQ; rattrapage_1_a_3_ans: CitationPIQ };
  noms_courants?: NomCourantFiche[];
  produits_commerciaux?: { produits: ProduitCommercial[]; restrictions_schemas: RestrictionSchemaProduits[] };
}

export interface ElementPlan {
  produitId: string;
  sigle: string;
  nom: string;
  /**
   * Nom en langage courant (ce que le produit protège), ex. « Zona », « Grippe »,
   * « Coqueluche, diphtérie, tétanos (dcaT) » : tiré de regles/noms-courants.json.
   */
  nomCourant?: string;
  /** Vaccin réellement proposé quand la fiche en regroupe plusieurs (ex. « dT », « DCaT-HB-VPI-Hib »). */
  vaccin?: string;
  /**
   * Noms commerciaux possibles pour ce produit et ce profil (ex. « Shingrix »), tirés de
   * regles/produits-commerciaux.json et filtrés selon le vaccin, le schéma, l’âge et la situation
   * quand le PIQ le précise.
   */
  produitsCommerciaux?: string[];
  /** Extraits du PIQ qui justifient les noms commerciaux. */
  citationsProduitsCommerciaux?: CitationPIQ[];
  /** Vrai si les doses suivent les repères du calendrier régulier du nourrisson (tableaux.json). */
  calendrierRegulier?: boolean;
  statut: StatutPlan;
  /** Motifs courts repris du moteur (ligne du calendrier, du tableau, critères de la règle). */
  pourquoi: string[];
  /** Codes G, R ou A des lignes d’indication correspondantes (ex. « G »), null si aucun. */
  code: string | null;
  /** Vrai si l’élément ne repose que sur des règles ou fenêtres candidates (non validées). */
  regleCandidate: boolean;
  schema: SchemaDoses | null;
  /** Doses restantes de la série selon le schéma; null si non calculable. */
  dosesRestantes: number | null;
  prochaines: ProchaineDose[];
  source: { url: string; libelle: string; extrait: string | null };
  /** Remarques courtes (schéma ambigu, intervalle recommandé dépassé, etc.). */
  remarques: string[];
  /** Ligne d’indication dont le code est repris (ex. « L1 »), si une ligne applicable le justifie. */
  ligneCode?: string;
  /** Motif du statut quand il vient d’une règle du plan (ex. « Après la grossesse », « Statut vaccinal non prouvé »). */
  motifStatut?: string;
  /** Extraits du PIQ qui justifient le statut (regles/plan.json). */
  citations?: CitationPIQ[];
  /** Extrait du PIQ qui justifie le report (statut `reporte`), pour affichage direct. */
  citationReport?: string;
  /** Vaccin combiné qui couvre ce produit (statut `inclus`), ex. « DCaT-HB-VPI-Hib ». */
  inclusDans?: string;
  /** Vrai si l’élément vient de la rubrique « Personnes qui ne peuvent pas prouver leur statut vaccinal ». */
  amorcer?: boolean;
}

export interface VisitePlan {
  numero: number;
  /** Date indicative commune (AAAA-MM-JJ). */
  date: string;
  doses: { produitId: string; sigle: string; numero: number }[];
}

export interface PlanVaccinal {
  dateReference: string;
  avertissement: string;
  elements: ElementPlan[];
  /** Doses des éléments « à faire » possibles le même jour, regroupées par date indicative. */
  visites: VisitePlan[];
  /** Doses sans date calculable (moment à préciser), hors visites. */
  sansDate: { produitId: string; sigle: string; numero: number; moment: string | null }[];
}

export interface EntreePlan {
  resultat: ResultatConsultation;
  schemas: readonly SchemaDoses[];
  recus: Record<string, DosesRecues>;
  profil: Profil;
  voc: Vocabulaire;
  /** Date de référence (AAAA-MM-JJ); par défaut celle du profil. */
  dateReference?: string;
  /** Inclure les éléments qui ne reposent que sur des règles candidates (défaut : vrai). */
  inclureCandidates?: boolean;
  /** « Je ne connais pas l’historique » : les produits sans information de doses passent « à vérifier ». */
  historiqueInconnu?: boolean;
  /** Semaines de grossesse révolues à la date de référence, si connues (nombre entier saisi, non arrondi). */
  semainesGrossesse?: number | null;
  /** Règles du plan (regles/plan.json, publié dans regles.json sous `plan`) : grossesse, combinés, statut non prouvé. */
  reglesPlan?: ReglesPlan | null;
}

/** Règles du plan du paquet chargé (absentes des paquets antérieurs à la v5). */
export function reglesPlanDe(regles: PaquetRegles | null | undefined): ReglesPlan | null {
  return regles?.plan ?? null;
}

export const AVERTISSEMENT_PLAN =
  'Plan indicatif selon le PIQ : vérifier l’historique vaccinal, les contre-indications et les intervalles avant d’administrer.';

const ORDRE_STATUT: Record<StatutPlan, number> = { a_faire: 0, a_preciser: 1, reporte: 2, a_verifier: 3, inclus: 4, recu_complet: 5 };

export const LIBELLES_STATUT: Record<StatutPlan, string> = {
  a_faire: 'À faire',
  a_preciser: 'À préciser',
  reporte: 'Après la grossesse',
  inclus: 'Inclus dans un vaccin combiné',
  a_verifier: 'À vérifier',
  recu_complet: 'Déjà reçu / complet',
};

/** Ajoute un intervalle (borne basse) à une date, en unités civiles. */
export function ajouterDuree(j: Jour, d: Duree): Jour {
  return ajouter(j, d.valeur, d.unite);
}

/** Intervalle retenu pour la date : minimal s’il existe, sinon recommandé (borne basse). */
function intervalleRetenu(i: { recommande: Intervalle | null; minimal: Intervalle | null }): { duree: Duree; libelle: string } | null {
  if (i.minimal) return { duree: i.minimal.min, libelle: `intervalle minimal ${i.minimal.libelle} selon le PIQ` };
  if (i.recommande) return { duree: i.recommande.min, libelle: `intervalle recommandé ${i.recommande.libelle} selon le PIQ` };
  return null;
}

/** Priorité entre lignes applicables de codes différents : gratuit d’abord (décision en attente, § 12). */
const PRIORITE_CODE: Record<string, number> = { G: 0, R: 1, A: 2 };

/**
 * Code de la ligne qui justifie l’élément : une seule ligne applicable (G avant R avant A), jamais un
 * mélange. Null si aucune ligne n’est applicable (élément à préciser ou relié par le calendrier seulement).
 */
function codeJustifiant(r: ResultatProduit, inclureCandidates: boolean): { code: CodePIQ; ligne: string } | null {
  const applicables = r.evaluations.filter(
    (e) => (inclureCandidates || !e.mode_essai) && e.etat === 'applicable' && e.indication.code_piq !== 'À clarifier',
  );
  const tri = [...applicables].sort(
    (a, b) => (PRIORITE_CODE[a.indication.code_piq] ?? 9) - (PRIORITE_CODE[b.indication.code_piq] ?? 9) || (a.mode_essai === b.mode_essai ? 0 : a.mode_essai ? 1 : -1),
  );
  const e = tri[0];
  return e ? { code: e.indication.code_piq, ligne: e.indication.repere } : null;
}

/**
 * Motifs courts : lignes du calendrier et des tableaux, motif clinique du schéma (regles/plan.json),
 * repères du calendrier régulier, puis critères remplis des règles (concepts). Une borne d’âge
 * (« Âge : 4 ans ou plus ») n’est jamais affichée telle quelle : à défaut d’autre motif, « Selon l’âge
 * (ligne Ln de la fiche) ».
 */
function motifs(r: ResultatProduit, inclureCandidates: boolean, extra: { motifSchema?: string; calendrier?: string } = {}): string[] {
  const res: string[] = [];
  for (const p of r.pistes) res.push(p.origine === 'calendrier' ? `Calendrier : ${p.libelle_ligne}` : p.motif);
  if (extra.motifSchema) res.push(extra.motifSchema);
  if (extra.calendrier && !r.pistes.some((p) => p.origine === 'calendrier')) res.push(extra.calendrier);
  const evs = r.evaluations.filter((e) => (inclureCandidates || !e.mode_essai) && (e.etat === 'applicable' || e.etat === 'a_preciser'));
  const tri = [...evs].sort((a, b) => (a.etat === b.etat ? 0 : a.etat === 'applicable' ? -1 : 1));
  // Les exclusions non remplies (« Exclusion non remplie : … ») ne relient pas le produit au profil.
  for (const e of tri) for (const c of e.satisfaits) if (c.cle !== 'age' && !estCritereNie(c) && !estBorneAge(c.libelle)) res.push(c.libelle);
  if (!res.length) {
    // Seule une borne d’âge relie le produit au profil : renvoi à la ligne de la fiche, jamais la borne seule.
    const etat = tri.find((e) => e.satisfaits.some((c) => c.cle === 'age'))?.etat;
    const lignes = [...new Set(tri.filter((e) => e.etat === etat && e.satisfaits.some((c) => c.cle === 'age')).map((e) => e.indication.repere))];
    if (lignes.length) res.push(`Selon l’âge (ligne${lignes.length > 1 ? 's' : ''} ${lignes.join(', ')} de la fiche)`);
  }
  return [...new Set(res.map((x) => x.trim()).filter(Boolean))].slice(0, 3);
}

/**
 * Vrai si le libellé n’est qu’une borne d’âge (« Âge : 4 ans ou plus », « 21 ans ou plus et au plus
 * 45 ans révolus », « moins de 2 ans ») : critère technique de la règle, jamais affiché seul comme motif.
 */
export function estBorneAge(libelle: string): boolean {
  const t = libelle.trim();
  return (
    /^âge\b/i.test(t) ||
    /révolus?\b/i.test(t) ||
    /^(au plus|au moins|moins de|plus de|de)?\s*\d+\s*(jours?|semaines?|mois|ans?)\b(\s*(ou plus|et plus|ou moins))?(\s*et\s*(au plus|moins de)\s*\d+\s*(jours?|semaines?|mois|ans?))?\.?$/i.test(t)
  );
}

/** Vrai si rien, hors règles et fenêtres candidates, ne relie le produit au profil. */
function seulementCandidat(r: ResultatProduit): boolean {
  const pisteTableau = r.pistes.some((p) => p.origine !== 'calendrier');
  const regleValidee = r.evaluations.some((e) => !e.mode_essai && (e.etat === 'applicable' || e.etat === 'a_preciser'));
  return !pisteTableau && !regleValidee;
}

function niveauSansCandidates(r: ResultatProduit): ResultatProduit['niveau'] | null {
  const evs = r.evaluations.filter((e) => !e.mode_essai);
  if (evs.some((e) => e.etat === 'applicable')) return 'indication';
  if (evs.some((e) => e.etat === 'a_preciser') || r.pistes.some((p) => p.qualificatif?.valeur === 'inconnu')) return 'a_preciser';
  return r.pistes.length ? 'piste' : null;
}

/** Date à laquelle l’âge minimal est atteint à coup sûr (naissance la plus récente possible). */
function dateAgeMinimal(profil: Profil, age: Duree | null): Jour | null {
  if (!age) return null;
  const iv = intervalleNaissance(profil.age, profil.date_reference);
  if (!iv || 'erreur' in iv) return null;
  return ajouterDuree(iv.max, age);
}

/** Repère d’âge d’une dose au calendrier régulier (ex. « 4 mois »). */
export interface RepereDose {
  libelle: string;
  valeur: number;
  unite: 'mois' | 'ans';
}

/**
 * Repères d’âge lus dans le contexte d’un schéma qui énumère les âges des doses
 * (ex. « Personnes en bonne santé : 2, 4 mois et 1 an », « 2, 4, 6 mois »). Null si le contexte
 * n’énumère pas d’âges (plage « 6 à 19 semaines », « ≥ 1 an »…).
 */
export function reperesDuContexte(libelle: string): RepereDose[] | null {
  const t = libelle.replace(/(\d+)\s*mois\s*(,|et)\s*(?=\d+\s*mois)/g, '$1 $2 ');
  const m = /((?:\d+\s*(?:,|et)\s*)+\d+)\s*mois(?:\s*(?:,|et)\s*(\d+)\s*ans?\b)?/.exec(t);
  if (!m) return null;
  const res: RepereDose[] = m[1].split(/\s*(?:,|et)\s*/).map((n) => ({ libelle: `${n} mois`, valeur: Number(n), unite: 'mois' }));
  if (m[2]) res.push({ libelle: `${m[2]} an${Number(m[2]) > 1 ? 's' : ''}`, valeur: Number(m[2]), unite: 'ans' });
  return res.length >= 2 ? res : null;
}

function prochainesDoses(
  schema: SchemaDoses,
  recu: DosesRecues | undefined,
  ref: Jour,
  profil: Profil,
  semainesGrossesse: number | null | undefined,
  remarques: string[],
  reperes: RepereDose[] | null = null,
): ProchaineDose[] {
  const recues = recu?.doses ?? 0;
  const derniere = recu?.derniere ? versJour(recu.derniere) : null;
  const res: ProchaineDose[] = [];
  const momentSerie = momentLisible(schema, semainesGrossesse);
  const naissance = intervalleNaissance(profil.age, profil.date_reference);
  // Naissance la plus récente possible : le repère d’âge est atteint à coup sûr.
  const naissanceMax = naissance && !('erreur' in naissance) ? naissance.max : null;

  // Série d’une dose à répéter depuis la dernière dose reçue (ex. COVID-19, dcaT-VPI).
  const total = schema.doses;
  if (total === null) return res;
  const debutSerie = schema.intervalle_depuis_derniere_dose && recues > 0 ? 0 : recues;
  // Dates (indicatives) de chaque dose de la série : seule la date de la dernière dose reçue est connue.
  const dates = new Map<number, Jour | null>();
  if (!schema.intervalle_depuis_derniere_dose && recues > 0) dates.set(recues, derniere);
  let precedente: Jour | null = derniere;
  for (let n = debutSerie + 1; n <= total; n++) {
    const numero = schema.intervalle_depuis_derniere_dose ? recues + n - debutSerie : n;
    let date: Jour | null = null;
    let intervalleLibelle: string | null = null;
    let moment: string | null = schema.moments_doses?.[n - 1] ? `${schema.moments_doses[n - 1]} (calendrier régulier)` : n === debutSerie + 1 ? momentSerie : null;
    if (n === 1) {
      if (schema.intervalle_depuis_derniere_dose && recues > 0) {
        const r = intervalleRetenu(schema.intervalle_depuis_derniere_dose);
        if (r && precedente !== null) {
          date = ajouterDuree(precedente, r.duree);
          intervalleLibelle = `${r.libelle}, depuis la dernière dose`;
        } else if (r) {
          intervalleLibelle = `${r.libelle}, depuis la dernière dose (date de la dernière dose inconnue)`;
        }
      } else {
        date = ref;
      }
      const ageMin = dateAgeMinimal(profil, schema.age_minimal);
      if (date !== null && ageMin !== null && ageMin > date) {
        date = ageMin;
        intervalleLibelle = `âge minimal ${schema.age_minimal!.libelle} selon le PIQ`;
      }
      if (schema.fenetre_grossesse) {
        const debut = schema.fenetre_grossesse.debut_semaines;
        if (debut === null) {
          /* moment seul */
        } else if (semainesGrossesse === null || semainesGrossesse === undefined) {
          date = null;
        } else if (semainesGrossesse < debut) {
          date = ajouter(ref, debut - semainesGrossesse, 'semaines');
          intervalleLibelle = `à ${debut} semaines de grossesse selon le PIQ`;
        } else if (schema.fenetre_grossesse.fin_semaines !== null && semainesGrossesse > schema.fenetre_grossesse.fin_semaines) {
          remarques.push(`Grossesse au-delà de la période indiquée (${schema.fenetre_grossesse.libelle}) : voir la posologie PIQ.`);
        }
      }
    } else {
      // Tous les intervalles minimaux qui aboutissent à cette dose, consécutifs (n-1 → n) ou non
      // (ex. 1re → 3e dose) : la date retenue respecte le plus contraignant.
      const ivs = schema.intervalles.filter((i) => i.a === n && i.de < n);
      const consecutif = ivs.find((i) => i.de === n - 1);
      const libelles: string[] = [];
      let manque = false;
      for (const iv of ivs) {
        const r = intervalleRetenu(iv);
        if (!r) continue;
        const base = dates.get(iv.de) ?? (iv.de === n - 1 ? precedente : null);
        if (base === null || base === undefined) {
          manque = true;
          continue;
        }
        const d = ajouterDuree(base, r.duree);
        const lib = iv.de === n - 1 ? r.libelle : `${r.libelle} depuis la dose ${iv.de}`;
        if (date === null || d > date) {
          date = d;
          libelles.unshift(lib);
        } else libelles.push(lib);
      }
      if (libelles.length) intervalleLibelle = libelles.join(' ; ');
      if (date === null && manque) {
        const r = consecutif ? intervalleRetenu(consecutif) : null;
        intervalleLibelle = `${r?.libelle ?? 'intervalle selon le PIQ'} (date de la dose précédente inconnue)`;
      }
      if (!ivs.some((i) => intervalleRetenu(i))) remarques.push(`Intervalle avant la dose ${n} non extrait : voir la posologie PIQ.`);
      if (consecutif?.recommande?.max && derniere !== null && n === recues + 1) {
        const limite = ajouterDuree(derniere, consecutif.recommande.max);
        if (limite < ref) remarques.push(`Intervalle recommandé (${consecutif.recommande.libelle}) dépassé depuis la dose ${n - 1} : voir la posologie PIQ.`);
      }
    }
    const ageDose = dateAgeMinimal(profil, schema.ages_minimaux_doses?.[n - 1] ?? null);
    if (date !== null && ageDose !== null && ageDose > date) {
      date = ageDose;
      intervalleLibelle = [intervalleLibelle, `âge minimal ${schema.ages_minimaux_doses![n - 1]!.libelle} pour cette dose selon le PIQ`].filter(Boolean).join(' ; ');
    }
    // Calendrier régulier du nourrisson : la dose suit le repère d’âge (2, 4 mois, 1 an…); l’intervalle
    // minimal ne sert de borne qu’en rattrapage (repère dépassé).
    const repere = reperes?.[n - 1];
    if (repere && naissanceMax !== null) {
      const jalon = ajouter(naissanceMax, repere.valeur, repere.unite);
      moment = `${repere.libelle} (calendrier régulier)`;
      if (date !== null && jalon > date) {
        date = jalon;
        intervalleLibelle = `repère du calendrier régulier : ${repere.libelle}`;
      }
    }
    if (date !== null && date < ref) date = ref;
    res.push({ numero, aPartirDu: date === null ? null : versIso(date), moment, intervalleLibelle });
    dates.set(n, date);
    precedente = date;
  }
  return res;
}

function momentLisible(schema: SchemaDoses, semaines: number | null | undefined): string | null {
  const f = schema.fenetre_grossesse;
  if (f) {
    const base = f.libelle;
    return semaines !== null && semaines !== undefined ? `${base} (actuellement ${semaines} semaines)` : base;
  }
  return schema.moment;
}

function resumeSchema(s: SchemaDoses): string {
  const doses = s.doses !== null ? `${s.doses} dose${s.doses > 1 ? 's' : ''}` : `doses : ${s.doses_libelle ?? 'voir la posologie PIQ'}`;
  return `${doses} (${s.vaccin ? `${s.vaccin}, ` : ''}${s.contexte.libelle})`;
}

/* ------------------------------------------------------------------ */
/* Règles du plan : statut non prouvé, combinés, grossesse              */
/* ------------------------------------------------------------------ */

const DUREE_TEXTE = /^(\d+)\s*(jours?|semaines?|mois|ans?)$/;

/** Durée écrite (« 4 semaines », « 6 mois »), null si illisible. */
export function lireDuree(t: string | null | undefined): Duree | null {
  const m = t ? DUREE_TEXTE.exec(t.trim()) : null;
  if (!m) return null;
  const unite: UniteDuree = m[2].startsWith('jour') ? 'jours' : m[2].startsWith('semaine') ? 'semaines' : m[2] === 'mois' ? 'mois' : 'ans';
  const valeur = Number(m[1]);
  return { valeur, unite, jours: valeur * JOURS_PAR_UNITE[unite], libelle: t!.trim() };
}

const ans = (valeur: number, inclusif: boolean) => ({ valeur, unite: 'ans' as const, inclusif });

function ageEntre(profil: Profil, voc: Vocabulaire, min?: number, maxExclu?: number): 'vrai' | 'faux' | 'inconnu' {
  if (min === undefined && maxExclu === undefined) return 'vrai';
  const borne: { min?: ReturnType<typeof ans>; max?: ReturnType<typeof ans> } = {};
  if (min !== undefined) borne.min = ans(min, true);
  if (maxExclu !== undefined) borne.max = ans(maxExclu, false);
  return evaluer({ age: borne }, profil, voc).valeur;
}

const valeurConcept = (c: string, profil: Profil, voc: Vocabulaire) => evaluer({ concept: c }, profil, voc).valeur;

/**
 * Conduite de la rubrique « Personnes qui ne peuvent pas prouver leur statut vaccinal » qui s’applique
 * au profil (âge, travail dans le milieu de la santé), ou null si l’âge ne permet pas de la choisir.
 */
export function conduiteStatutNonProuve(rp: ReglesPlan | null | undefined, profil: Profil, voc: Vocabulaire): ConduiteStatutNonProuve | null {
  if (!rp) return null;
  const possibles = rp.statut_non_prouve.conduites.filter(
    (c) => ageEntre(profil, voc, c.age_min, c.age_max_exclu) === 'vrai' && (!c.concept || valeurConcept(c.concept, profil, voc) === 'vrai'),
  );
  return possibles.find((c) => c.concept) ?? possibles[0] ?? null;
}

interface Amorce {
  produit: ProduitAmorce;
  /** Doses retenues (null : nombre à préciser). */
  doses: ProduitAmorce['doses'] | null;
  remarques: string[];
}

/** Doses du calendrier des adultes pour amorcer la vaccination, selon l’âge et l’année de naissance. */
function amorcesAdultes(rp: ReglesPlan, profil: Profil, voc: Vocabulaire): Amorce[] {
  const res: Amorce[] = [];
  const naissance = intervalleNaissance(profil.age, profil.date_reference);
  const iv = naissance && !('erreur' in naissance) ? naissance : null;
  for (const p of rp.statut_non_prouve.calendrier_adultes.produits) {
    const remarques = [...(p.remarques ?? [])];
    const age = ageEntre(profil, voc, p.age_min, p.age_max === undefined ? undefined : p.age_max + 1);
    if (age === 'faux') continue;
    if (age === 'inconnu') remarques.push('Âge à préciser pour cette dose du calendrier des adultes.');
    if (p.sauf_si) {
      const v = valeurConcept(p.sauf_si, profil, voc);
      if (v === 'vrai') continue;
      if (v === 'inconnu') remarques.push('Sauf si la personne est protégée selon les critères du PIQ (question sans réponse).');
    }
    let doses: ProduitAmorce['doses'] | null = p.doses ?? [];
    if (p.selon_naissance) {
      const tranche = (j: Jour) =>
        p.selon_naissance!.find((t) => (!t.nes_depuis || j >= versJour(t.nes_depuis)!) && (!t.nes_avant || j < versJour(t.nes_avant)!)) ?? null;
      const a = iv ? tranche(iv.min) : null;
      const b = iv ? tranche(iv.max) : null;
      if (!a || a !== b) {
        doses = null;
        remarques.push(`Nombre de doses selon l’année de naissance, à préciser : ${p.selon_naissance.map((t) => t.libelle).join(' ; ')}.`);
      } else {
        let n = a.doses;
        if (a.doses_si) {
          const vals = a.doses_si.concepts.map((c) => valeurConcept(c, profil, voc));
          if (vals.includes('vrai')) n = a.doses_si.doses;
          else if (vals.includes('inconnu')) remarques.push(`${a.libelle} : situation à préciser.`);
        }
        if (n === null) {
          doses = null;
          remarques.push(a.libelle);
        } else doses = (p.doses ?? []).slice(0, n);
      }
    }
    res.push({ produit: p, doses, remarques });
  }
  return res;
}

function prochainesAmorce(doses: NonNullable<ProduitAmorce['doses']>, ref: Jour): ProchaineDose[] {
  const res: ProchaineDose[] = [];
  let precedente = ref;
  doses.forEach((d, i) => {
    const delai = lireDuree(d.apres_precedente);
    const date = i === 0 || !delai ? precedente : ajouterDuree(precedente, delai);
    res.push({
      numero: i + 1,
      aPartirDu: i === 0 || delai ? versIso(date) : null,
      moment: `${d.vaccin} : ${d.moment} (calendrier des adultes)`,
      vaccin: d.vaccin,
      intervalleLibelle: i === 0 ? null : delai ? `${d.moment} selon le PIQ` : null,
    });
    precedente = date;
  });
  return res;
}

/** Vrai si toutes les lignes applicables du produit sont couvertes par le combiné, et rien d’autre ne le relie au profil. */
function couvertParCombine(r: ResultatProduit, lignes: string[], inclureCandidates: boolean): { couvert: boolean; autres: EvaluationRegle[] } {
  const evs = r.evaluations.filter((e) => inclureCandidates || !e.mode_essai);
  const applicables = evs.filter((e) => e.etat === 'applicable');
  const autres = evs.filter((e) => e.etat === 'a_preciser' && !lignes.includes(e.indication.repere));
  const couvert =
    applicables.length > 0 && applicables.every((e) => lignes.includes(e.indication.repere)) && !r.pistes.some((p) => p.origine !== 'calendrier');
  return { couvert, autres };
}

/* ------------------------------------------------------------------ */
/* Calendrier régulier du nourrisson (v6)                               */
/* ------------------------------------------------------------------ */

interface SerieCalendrier {
  prochaines: ProchaineDose[];
  /** Toutes les doses des repères sont déclarées reçues. */
  complet: boolean;
  /** Schémas des doses listées, dans l’ordre (sans doublon). */
  schemas: SchemaDoses[];
  remarques: string[];
  /** Lignes du calendrier régulier des doses listées (passage de la page, vérifiées à l’import). */
  citations: CitationPIQ[];
}

const moisDe = (r: { valeur: number; unite: 'mois' | 'ans' }) => (r.unite === 'mois' ? r.valeur : r.valeur * 12);

/**
 * Doses d’un produit aux repères du calendrier régulier importé (tableaux.json), à partir du repère en cours.
 *
 * - Dose k = k-ième repère où figure le produit (ex. DCaT-HB-VPI-Hib : 2 mois, 4 mois, puis DCaT-VPI-Hib à
 *   1 an). Les doses déclarées reçues couvrent les premiers repères.
 * - Date : jour du repère, jamais avant la date de référence ni avant l’intervalle minimal du schéma du vaccin
 *   (schéma de la même fiche dont le vaccin est celui du repère, ou dont la condition d’âge est remplie).
 * - Le schéma doit rester valide à l’âge de la dose (ex. Rota : jamais après 19 semaines pour la 1re dose).
 * - Doses de repères dépassés non déclarées : avant 1 an, le calendrier pour amorcer la vaccination des 3 mois
 *   à moins de 1 an suit les mêmes vaccins (« poursuivre la vaccination avec le calendrier régulier ») : les
 *   doses sont listées depuis la 1re. À 1 an ou plus, ce calendrier diffère : seules les doses des repères en
 *   cours et à venir sont listées, avec un renvoi au calendrier des 1 à 3 ans (prudence, § 13).
 */
function serieCalendrier(a: {
  reperes: RepereCalendrierPlan[];
  schemas: SchemaDoses[];
  recu: DosesRecues | undefined;
  ref: Jour;
  profil: Profil;
  voc: Vocabulaire;
  ficheSigle: string;
  rp: ReglesPlanEtendues | null;
}): SerieCalendrier | null {
  const iv = intervalleNaissance(a.profil.age, a.profil.date_reference);
  if (!iv || 'erreur' in iv) return null;
  const reperes = [...a.reperes].sort((x, y) => moisDe(x) - moisDe(y));
  const m = reperes.length;
  const n = a.recu?.doses ?? 0;
  const remarques: string[] = [];
  if (n >= m) return { prochaines: [], complet: true, schemas: [], remarques, citations: [] };
  const naissance = versIso(iv.max);
  const jalon = (k: number) => ajouter(iv.max, reperes[k].valeur, reperes[k].unite);
  // Schémas utilisables d’office : sans concept ni précision non encodée.
  const generaux = a.schemas.filter((s) => s.confiance !== 'aucune' && !s.source_modifiee && specificite(s) === 0 && !s.contexte.precision_non_encodee && s.doses !== null);
  const schemaA = (k: number, date: Jour): SchemaDoses | null => {
    const sigle = reperes[k].sigle;
    const parVaccin = generaux.filter((s) => s.vaccin && s.vaccin === sigle);
    const pool = parVaccin.length ? parVaccin : generaux.filter((s) => !s.vaccin || s.vaccin === sigle);
    const p: Profil = { date_reference: versIso(date), age: { mode: 'naissance', valeur: null, unite: 'ans', date_naissance: naissance }, concepts: a.profil.concepts };
    return pool.find((s) => !s.contexte.condition || evaluer(s.contexte.condition, p, a.voc).valeur === 'vrai') ?? null;
  };
  const atteints = reperes.filter((_, k) => jalon(k) <= a.ref).length;
  const depasses = Math.max(0, atteints - 1);
  const moinsDe1An = ajouter(iv.min, 12, 'mois') > a.ref;
  let debut = n;
  if (n < depasses) {
    const manquants = reperes.slice(n, depasses).map((r) => r.libelle).join(', ');
    if (moinsDe1An) {
      remarques.push(`Doses des repères dépassés (${manquants}) non déclarées : dates selon les intervalles minimaux, puis le calendrier régulier (voir le PIQ, calendrier pour amorcer la vaccination des enfants âgés de 3 mois à moins de 1 an).`);
    } else {
      debut = depasses;
      remarques.push(
        `Doses prévues au calendrier régulier à ${manquants} non déclarées : vérifier le carnet. Si elles n’ont pas été reçues, voir le PIQ (« ${a.rp?.calendrier_nourrisson?.rattrapage_1_a_3_ans.extrait ?? 'Calendrier pour amorcer la vaccination des enfants âgés de 1 à 3 ans'} »).`,
      );
    }
  }
  const prochaines: ProchaineDose[] = [];
  const utilises: SchemaDoses[] = [];
  let precedente: Jour | null = debut === n && n > 0 && a.recu?.derniere ? versJour(a.recu.derniere) : null;
  let schemaPrec: SchemaDoses | null = debut === n && n > 0 ? schemaA(n - 1, jalon(n - 1)) : null;
  for (let k = debut; k < m; k++) {
    const r = reperes[k];
    const j = jalon(k);
    let date: Jour = j > a.ref ? j : a.ref;
    if (precedente !== null && precedente > date) date = precedente;
    const s = schemaA(k, date);
    if (!s) {
      if (!prochaines.length && k === debut) return null;
      remarques.push(`Dose du repère ${r.libelle} : aucun schéma de la fiche ne correspond à l’âge à cette date, voir la posologie PIQ.`);
      break;
    }
    let intervalleLibelle: string | null = j > a.ref ? `repère du calendrier régulier : ${r.libelle}` : null;
    // Rang de la dose dans le schéma de son vaccin (ex. 2e dose de DCaT-HB-VPI-Hib).
    let rang = 0;
    for (let x = 0; x <= k; x++) if (schemaA(x, jalon(x))?.id === s.id) rang++;
    const iv2 = schemaPrec && schemaPrec.id === s.id ? (s.intervalles.find((i) => i.a === rang && i.de === rang - 1) ?? null) : s.intervalle_depuis_derniere_dose;
    const retenu = iv2 ? intervalleRetenu(iv2) : null;
    if (retenu && (precedente !== null || k > debut || n > 0)) {
      if (precedente !== null) {
        const d = ajouterDuree(precedente, retenu.duree);
        if (d > date) {
          date = d;
          intervalleLibelle = schemaPrec && schemaPrec.id !== s.id ? `${retenu.libelle}, depuis la dernière dose` : retenu.libelle;
        }
      } else intervalleLibelle = `${retenu.libelle} (date de la dose précédente inconnue)`;
    }
    const ageMin = rang === 1 ? s.age_minimal : (s.ages_minimaux_doses?.[rang - 1] ?? null);
    if (ageMin) {
      const d = ajouterDuree(iv.max, ageMin);
      if (d > date) {
        date = d;
        intervalleLibelle = `âge minimal ${ageMin.libelle} selon le PIQ`;
      }
    }
    // Le schéma doit rester valide à l’âge réel de la dose (rattrapage).
    if (schemaA(k, date)?.id !== s.id) {
      if (!prochaines.length) return null;
      remarques.push(`Dose du repère ${r.libelle} : âge dépassé pour le schéma du PIQ, voir la posologie PIQ.`);
      break;
    }
    const avecSigle = r.sigle && normaliser(r.sigle) !== normaliser(a.ficheSigle);
    prochaines.push({
      numero: k + 1,
      aPartirDu: versIso(date),
      moment: `${r.libelle} (calendrier régulier)${avecSigle ? ` : ${r.sigle}` : ''}`,
      intervalleLibelle,
      ...(r.sigle ? { vaccin: r.sigle } : {}),
      repere: r.libelle,
    });
    if (!utilises.some((x) => x.id === s.id)) utilises.push(s);
    precedente = date;
    schemaPrec = s;
  }
  const citations = reperes.filter((r) => r.citation && prochaines.some((d) => d.repere === r.libelle)).map((r) => r.citation!);
  return { prochaines, complet: false, schemas: utilises, remarques, citations };
}

/* ------------------------------------------------------------------ */
/* Noms courants et noms commerciaux (v6)                               */
/* ------------------------------------------------------------------ */

const motEntier = (texte: string, nom: string) =>
  new RegExp(`(^|[^\\p{L}\\p{N}-])${normaliser(nom).replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}(?![\\p{L}\\p{N}-])`, 'u').test(normaliser(texte));

/**
 * Nom en langage courant, vaccin proposé et noms commerciaux de l’élément.
 * - Vaccin : celui des doses listées, sinon celui du schéma, sinon celui du repère du calendrier relié.
 * - Noms commerciaux : ceux de la fiche, limités au vaccin proposé, au tableau du schéma retenu (légende
 *   « Calendrier de … »), à la restriction écrite pour ce schéma (ex. grossesse : Abrysvo) et aux conditions
 *   d’âge ou de situation citées (ex. Fluzone Haute dose : 65 ans et plus). Sans précision du texte, tous.
 */
function completerNoms(e: ElementPlan, r: ResultatProduit | null, rp: ReglesPlanEtendues | null, profil: Profil, voc: Vocabulaire): void {
  if (!rp) return;
  const vaccinsDoses = [...new Set(e.prochaines.map((d) => d.vaccin).filter((x): x is string => !!x))];
  const vaccinsPistes = [...new Set((r?.pistes ?? []).filter((p) => p.origine === 'calendrier').map((p) => p.produit.sigle))];
  const sources = [vaccinsDoses, e.schema?.vaccin ? [e.schema.vaccin] : [], vaccinsPistes];
  const nc = rp.noms_courants?.find((x) => x.fiche === e.produitId);
  const connus = new Set([...(nc?.par_vaccin ?? []).map((v) => v.vaccin), ...(rp.produits_commerciaux?.produits ?? []).filter((p) => p.fiche === e.produitId && p.vaccin).map((p) => p.vaccin!)]);
  const vaccins = sources.map((l) => l.filter((v) => connus.has(v))).find((l) => l.length) ?? [];
  if (vaccins.length) e.vaccin = vaccins[0];
  if (nc) {
    const pv = vaccins.length ? nc.par_vaccin?.find((v) => v.vaccin === vaccins[0]) : undefined;
    e.nomCourant = pv ? `${pv.nom} (${pv.vaccin})` : nc.nom;
  }
  if (e.statut === 'inclus' || !rp.produits_commerciaux) return;
  let produits = rp.produits_commerciaux.produits.filter((p) => p.fiche === e.produitId);
  if (!produits.length) return;
  const citations: CitationPIQ[] = [];
  if (vaccins.length && produits.some((p) => p.vaccin && vaccins.includes(p.vaccin))) produits = produits.filter((p) => !p.vaccin || vaccins.includes(p.vaccin));
  const legende = e.schema?.source.tableau ?? null;
  if (legende) {
    const dansLegende = produits.filter((p) => motEntier(legende, p.nom));
    if (dansLegende.length) produits = dansLegende;
  }
  const restriction = e.schema ? rp.produits_commerciaux.restrictions_schemas.find((x) => x.schema === e.schema!.id) : undefined;
  if (restriction) {
    produits = produits.filter((p) => restriction.noms.includes(p.nom));
    citations.push(restriction.citation);
  }
  produits = produits.filter((p) => !p.condition || evaluer(p.condition, profil, voc).valeur !== 'faux');
  if (!produits.length) return;
  for (const p of produits) citations.push(...p.citations);
  const vus = new Set<string>();
  e.produitsCommerciaux = produits.map((p) => p.nom);
  e.citationsProduitsCommerciaux = citations.filter((c) => !vus.has(`${c.passage_id}|${c.extrait}`) && !!vus.add(`${c.passage_id}|${c.extrait}`));
}

/**
 * Construit le plan vaccinal indicatif à partir du résultat du moteur, des schémas et des doses reçues.
 * Ordre : à faire, à préciser, après la grossesse, à vérifier, inclus dans un combiné, puis reçus.
 */
export function construirePlan(entree: EntreePlan): PlanVaccinal {
  const { resultat, schemas, recus, profil, voc } = entree;
  const inclureCandidates = entree.inclureCandidates ?? true;
  const dateReference = entree.dateReference ?? profil.date_reference;
  const ref = versJour(dateReference);
  if (ref === null) throw new Error(`Date de référence invalide : ${dateReference}`);
  const profilRef: Profil = { ...profil, date_reference: dateReference };
  const rp = entree.reglesPlan ?? null;
  const rpx = rp as ReglesPlanEtendues | null;
  // Historique inconnu : la rubrique « Personnes qui ne peuvent pas prouver leur statut vaccinal »
  // demande d’amorcer la vaccination; sans conduite applicable (âge inconnu), les produits restent à vérifier.
  const conduite = entree.historiqueInconnu ? conduiteStatutNonProuve(rp, profilRef, voc) : null;
  const amorcer = conduite?.conduite === 'amorcer';
  const ageMoisMax = (() => {
    const iv = intervalleNaissance(profilRef.age, dateReference);
    return iv && !('erreur' in iv) ? (ref - iv.min) / 30.4 : null;
  })();
  const reperesFiche = new Map((rpx?.reperes_calendrier ?? []).map((x) => [x.fiche, x.reperes] as const));
  const motifsSchemas = new Map((rpx?.motifs_schemas ?? []).map((m) => [m.schema, m] as const));

  const elements: ElementPlan[] = [];
  for (const r of resultat.produits) {
    const candidat = seulementCandidat(r);
    let niveau: ResultatProduit['niveau'] | null = r.niveau;
    if (!inclureCandidates) {
      if (candidat && !r.pistes.length) continue;
      niveau = niveauSansCandidates(r);
      if (!niveau) continue;
    }
    const produitId = r.fiche.id;
    const choix = choisirSchema(schemas, produitId, profilRef, voc);
    const schema = choix.schema;
    const remarques: string[] = [];
    if (!schema) {
      if (choix.candidats.length > 1)
        remarques.push(`Plusieurs schémas possibles selon le profil : ${choix.candidats.map(resumeSchema).join(' ; ')}. Voir la posologie PIQ.`);
      else if (choix.candidats.length === 1)
        remarques.push(`Schéma possible si le profil s’y prête (à préciser) : ${resumeSchema(choix.candidats[0])}. Voir la posologie PIQ.`);
      else remarques.push('Schéma : voir la posologie PIQ.');
    } else {
      if (schema.confiance === 'faible') remarques.push('Schéma lu dans le texte (confiance faible) : vérifier la posologie PIQ.');
      if (schema.doses === null) remarques.push(`Nombre de doses selon la situation (${schema.doses_libelle ?? 'non précisé'}) : voir la posologie PIQ.`);
      for (const a of choix.alternatives.slice(0, 2)) remarques.push(`Autre schéma possible : ${resumeSchema(a)}.`);
    }
    const recu = recus[produitId];
    // Série à reprendre (à chaque grossesse, chaque année, depuis la dernière dose) : une dose reçue
    // ne suffit pas à conclure que la série est complète.
    const aChaqueFois = !!schema && schema.rappels.some((x) => x.recurrent && !x.intervalle);
    const recurrent = !!schema && (!!schema.intervalle_depuis_derniere_dose || aChaqueFois);
    const inconnu = !recu && entree.historiqueInconnu && !amorcer;

    let statut: StatutPlan;
    if (recu?.complet) statut = 'recu_complet';
    else if (niveau === 'a_preciser') statut = 'a_preciser';
    else if (inconnu) statut = 'a_verifier';
    else if (recu && recu.doses === null) statut = 'a_verifier';
    else if (schema && schema.doses !== null && recu && (recu.doses ?? 0) >= schema.doses && !recurrent) statut = 'recu_complet';
    else statut = 'a_faire';

    let dosesRestantes: number | null = null;
    if (schema && schema.doses !== null) {
      if (statut === 'recu_complet') dosesRestantes = 0;
      else if (schema.intervalle_depuis_derniere_dose) dosesRestantes = schema.doses;
      else if (!recu) dosesRestantes = inconnu ? null : schema.doses;
      else if (recu.doses !== null) dosesRestantes = Math.max(0, schema.doses - recu.doses);
    }

    // Repères d’âge du calendrier régulier : ceux que le schéma énumère, sinon ceux du calendrier
    // (nourrisson de moins de 2 ans relié par le calendrier, série pas plus longue que les repères).
    let reperes = schema ? reperesDuContexte(schema.contexte.libelle) : null;
    if (reperes && schema?.doses !== null && schema && reperes.length !== schema.doses) reperes = null;
    if (!reperes && schema && schema.doses !== null && ageMoisMax !== null && ageMoisMax < 24 && r.pistes.some((p) => p.origine === 'calendrier')) {
      const rc = reperesFiche.get(produitId);
      if (rc && rc.length >= schema.doses) reperes = rc.map(({ libelle, valeur, unite }) => ({ libelle, valeur, unite }));
    }

    let prochaines: ProchaineDose[] = [];
    // Vaccination régulière du nourrisson : les doses suivent tous les repères du calendrier régulier importé
    // où figure le produit (ex. DCaT-HB-VPI-Hib à 2 et 4 mois, puis DCaT-VPI-Hib à 1 an), et non le seul
    // nombre de doses du schéma. Un schéma propre à une situation (concept) garde la main.
    const rc = reperesFiche.get(produitId);
    const serie =
      rc && ageMoisMax !== null && ageMoisMax < 24 && !(schema && specificite(schema) > 0) && !recu?.complet && !inconnu && !(recu && recu.doses === null)
        ? serieCalendrier({ reperes: rc, schemas: schemas.filter((x) => x.produit_id === produitId), recu, ref, profil: profilRef, voc, ficheSigle: r.fiche.sigle, rp: rpx })
        : null;
    let schemaElement = schema;
    let calendrierRegulier = false;
    if (serie && (serie.prochaines.length || serie.complet)) {
      calendrierRegulier = true;
      if (serie.complet) {
        statut = 'recu_complet';
        dosesRestantes = 0;
      } else {
        // Produit prévu au calendrier régulier à un repère en cours ou à venir : « à faire » à ce repère. Ce statut
        // l’emporte sur les questions de situation des règles du produit (ex. HAHB, RRO-Var chez le nourrisson).
        if (statut === 'recu_complet' || statut === 'a_preciser') statut = 'a_faire';
        prochaines = serie.prochaines;
        dosesRestantes = serie.prochaines.length;
        schemaElement = serie.schemas[0] ?? schema;
      }
      // Le calendrier régulier tranche : les remarques d’ambiguïté de schéma ne s’appliquent plus.
      remarques.length = 0;
      remarques.push(...serie.remarques);
      if (schema && !serie.schemas.some((x) => x.id === schema.id))
        remarques.push(`Schéma selon l’âge actuel, si une indication particulière s’applique : ${resumeSchema(schema)}. Voir la posologie PIQ.`);
      for (const a of choix.alternatives.slice(0, 2)) remarques.push(`Autre schéma possible : ${resumeSchema(a)}.`);
    } else if (schema && (statut === 'a_faire' || statut === 'a_preciser')) {
      prochaines = prochainesDoses(schema, recu, ref, profilRef, entree.semainesGrossesse, remarques, reperes);
      if (aChaqueFois && recu && (recu.doses ?? 0) > 0)
        remarques.push(
          `Dose à reprendre selon le PIQ (« ${schema.rappels.find((x) => x.recurrent && !x.intervalle)!.libelle} ») : vérifier si la dose reçue vise la période en cours.`,
        );
    }
    if (amorcer && !recu && conduite) remarques.push(`Statut vaccinal non prouvé : ${conduite.libelle} (voir la rubrique du PIQ).`);
    const motifSchema = schemaElement ? motifsSchemas.get(schemaElement.id) : undefined;
    if (motifSchema?.remarque && statut !== 'recu_complet') remarques.push(motifSchema.remarque);
    const reperesListes = [...new Set(prochaines.map((d) => d.repere).filter((x): x is string => !!x))];

    const src = schemaElement?.source ?? choix.candidats[0]?.source ?? choix.sansSchema?.source ?? null;
    const code = codeJustifiant(r, inclureCandidates);
    elements.push({
      produitId,
      sigle: r.fiche.sigle,
      nom: r.fiche.titre,
      statut,
      pourquoi: motifs(r, inclureCandidates, {
        motifSchema: motifSchema?.libelle,
        calendrier: calendrierRegulier && reperesListes.length ? `Calendrier régulier : ${reperesListes.join(', ')}` : undefined,
      }),
      code: code?.code ?? null,
      ...(code ? { ligneCode: code.ligne } : {}),
      regleCandidate: candidat,
      schema: schemaElement,
      dosesRestantes,
      prochaines,
      ...(calendrierRegulier ? { calendrierRegulier: true } : {}),
      ...(motifSchema && statut !== 'recu_complet' ? { citations: [...motifSchema.citations] } : {}),
      ...(calendrierRegulier && serie?.citations.length ? { citations: serie.citations } : {}),
      source: src
        ? { url: src.url, libelle: `${r.fiche.sigle} › ${src.rubrique}${src.tableau ? ` › ${src.tableau}` : ''}`, extrait: src.extrait || null }
        : { url: r.fiche.url, libelle: `${r.fiche.sigle} (fiche)`, extrait: null },
      remarques,
      ...(amorcer && !recu && conduite ? { citations: [conduite.citation] } : {}),
    });
  }

  // Statut vaccinal non prouvé, 18 ans et plus : produits du calendrier des adultes, « à faire ».
  if (rp && amorcer && conduite && conduite.age_min !== undefined && conduite.age_min >= 18) {
    const cal = rp.statut_non_prouve.calendrier_adultes;
    for (const a of amorcesAdultes(rp, profilRef, voc)) {
      const p = a.produit;
      if (recus[p.fiche]) continue;
      const prochaines = a.doses ? prochainesAmorce(a.doses, ref) : [];
      const citations = [conduite.citation, cal.citation, ...p.citations];
      const existant = elements.find((e) => e.produitId === p.fiche);
      const motif = 'Statut vaccinal non prouvé';
      if (existant) {
        if (existant.statut === 'recu_complet') continue;
        existant.statut = a.doses ? 'a_faire' : 'a_preciser';
        existant.prochaines = prochaines;
        existant.dosesRestantes = a.doses ? a.doses.length : null;
        // Le calendrier des adultes remplace un renvoi à l’âge (« Selon l’âge (ligne …) »).
        existant.pourquoi = [motif, 'Calendrier des adultes (18 ans et plus)', ...existant.pourquoi.filter((x) => x !== motif && !x.startsWith('Selon l’âge'))].slice(0, 3);
        existant.motifStatut = motif;
        existant.amorcer = true;
        existant.citations = citations;
        existant.remarques = [...a.remarques, ...existant.remarques.filter((x) => !x.startsWith('Statut vaccinal non prouvé'))];
        if (!existant.code && p.code) {
          existant.code = p.code;
          existant.ligneCode = p.ligne;
        }
        continue;
      }
      elements.push({
        produitId: p.fiche,
        sigle: p.sigle ?? p.fiche,
        nom: p.titre ?? p.fiche,
        statut: a.doses ? 'a_faire' : 'a_preciser',
        pourquoi: [motif, 'Calendrier des adultes (18 ans et plus)'],
        code: p.code ?? null,
        ligneCode: p.ligne,
        regleCandidate: false,
        schema: null,
        dosesRestantes: a.doses ? a.doses.length : null,
        prochaines,
        source: { url: cal.citation.url ?? p.url ?? '', libelle: `${p.sigle ?? p.fiche} › Calendrier des adultes de 18 ans ou plus`, extrait: p.citations[0]?.extrait ?? null },
        remarques: a.remarques,
        motifStatut: motif,
        amorcer: true,
        citations,
      });
    }
  } else if (rp && amorcer && conduite) {
    // Moins de 18 ans : calendrier adapté à l’âge (non encodé) — renvoi au PIQ.
    for (const e of elements) if (e.amorcer === undefined && e.citations?.length) e.citations.push(rp.statut_non_prouve.renvoi_enfants);
  }

  if (rp) {
    // Vaccins combinés du calendrier régulier : un monovalent dont toutes les lignes applicables sont couvertes.
    for (const c of rp.combines) {
      const combine = resultat.produits.find((p) => p.fiche.id === c.combine);
      if (!combine || !(combine.niveau === 'indication' || combine.pistes.length)) continue;
      for (const m of c.couvre) {
        const e = elements.find((x) => x.produitId === m.fiche);
        const r = resultat.produits.find((p) => p.fiche.id === m.fiche);
        if (!e || !r || e.statut === 'recu_complet' || e.amorcer) continue;
        const { couvert, autres } = couvertParCombine(r, m.lignes, inclureCandidates);
        if (!couvert) continue;
        e.statut = 'inclus';
        e.inclusDans = c.vaccin;
        e.motifStatut = `Inclus dans ${c.vaccin}`;
        e.prochaines = [];
        e.dosesRestantes = null;
        e.citations = [...(e.citations ?? []), m.citation];
        e.remarques = [`Inclus dans ${c.vaccin} (calendrier régulier).`];
        if (autres.length)
          e.remarques.push(`Autre indication possible, à préciser (${[...new Set(autres.map((x) => x.indication.repere))].join(', ')}) : voir la fiche.`);
      }
    }

    // Grossesse : conduite écrite dans la fiche (Contre-indications, Précautions).
    if (valeurConcept('grossesse', profilRef, voc) === 'vrai') {
      for (const g of rp.grossesse) {
        const e = elements.find((x) => x.produitId === g.fiche);
        if (!e || e.statut === 'recu_complet' || e.statut === 'inclus') continue;
        e.citations = [...(e.citations ?? []), g.citation];
        if (g.conduite === 'reporte') {
          e.statut = 'reporte';
          e.motifStatut = 'Après la grossesse';
          e.citationReport = g.citation.extrait;
          e.prochaines = [];
          e.remarques = [`Après la grossesse selon la fiche ${e.sigle} : « ${g.citation.extrait} »`, ...e.remarques];
        } else {
          if (e.statut === 'a_faire') e.statut = 'a_preciser';
          e.remarques = [`Grossesse : précaution selon la fiche ${e.sigle} (« ${g.citation.extrait} »), évaluer avant de vacciner.`, ...e.remarques];
        }
      }
    }
  }

  // Nom en langage courant, vaccin proposé et noms commerciaux (regles/noms-courants.json, produits-commerciaux.json).
  for (const e of elements) completerNoms(e, resultat.produits.find((p) => p.fiche.id === e.produitId) ?? null, rpx, profilRef, voc);

  elements.sort((a, b) => ORDRE_STATUT[a.statut] - ORDRE_STATUT[b.statut] || a.sigle.localeCompare(b.sigle, 'fr'));

  const parDate = new Map<string, VisitePlan['doses']>();
  const sansDate: PlanVaccinal['sansDate'] = [];
  for (const e of elements) {
    // Seuls les éléments « à faire » sont regroupés : un élément « à préciser » dépend d’une réponse manquante.
    if (e.statut !== 'a_faire') continue;
    for (const p of e.prochaines) {
      const d = { produitId: e.produitId, sigle: e.sigle, numero: p.numero };
      if (p.aPartirDu === null) sansDate.push({ ...d, moment: p.moment });
      else parDate.set(p.aPartirDu, [...(parDate.get(p.aPartirDu) ?? []), d]);
    }
  }
  const visites = [...parDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, doses], i) => ({ numero: i + 1, date, doses }));

  return { dateReference, avertissement: AVERTISSEMENT_PLAN, elements, visites, sansDate };
}

/* ------------------------------------------------------------------ */
/* Texte                                                               */
/* ------------------------------------------------------------------ */

function ligneDose(p: ProchaineDose, dateReference: string): string {
  const quand = p.aPartirDu === null ? 'date à préciser' : `à partir du ${p.aPartirDu}`;
  const details = [p.aPartirDu === dateReference ? 'dès la date de référence' : null, p.intervalleLibelle, p.moment].filter(Boolean).join(' ; ');
  return `Dose ${p.numero} ${quand}${details ? ` (${details})` : ''}`;
}

/** Texte lisible du plan, pour la synthèse copiée. Ne dit jamais qu’une dose est due. */
export function planEnTexte(plan: PlanVaccinal): string {
  const l: string[] = [];
  l.push(`PLAN VACCINAL INDICATIF (date de référence : ${plan.dateReference})`);
  l.push(plan.avertissement);
  if (!plan.elements.length) {
    l.push('', 'Aucun produit relié au profil.');
    return l.join('\n');
  }
  for (const statut of ['a_faire', 'a_preciser', 'reporte', 'a_verifier', 'inclus', 'recu_complet'] as StatutPlan[]) {
    const es = plan.elements.filter((e) => e.statut === statut);
    if (!es.length) continue;
    l.push('', `${LIBELLES_STATUT[statut]} (${es.length})`);
    for (const e of es) {
      const entete = [e.pourquoi.join(' · '), e.code ? `Code ${e.code}` : null, e.regleCandidate ? 'règle candidate, à vérifier' : null]
        .filter(Boolean)
        .join(' — ');
      l.push(`- ${e.sigle}${entete ? ` — ${entete}` : ''}`);
      if (e.schema) {
        const s = e.schema;
        const reste = e.dosesRestantes !== null && s.doses !== null && e.dosesRestantes !== s.doses ? `; ${e.dosesRestantes} restante(s)` : '';
        l.push(`  Schéma : ${resumeSchema(s)}${reste}`);
      }
      for (const p of e.prochaines) l.push(`  ${ligneDose(p, plan.dateReference)}`);
      if (e.inclusDans) l.push(`  Inclus dans ${e.inclusDans}`);
      for (const r of e.remarques) l.push(`  ${r}`);
      for (const c of e.citations ?? []) l.push(`  PIQ : « ${c.extrait} »${c.url ? ` — ${c.url}` : ''}`);
      l.push(`  Source : ${e.source.libelle} — ${e.source.url}`);
    }
  }
  if (plan.visites.length || plan.sansDate.length) {
    l.push('', 'Regroupement indicatif des doses possibles le même jour');
    for (const v of plan.visites) l.push(`- Visite ${v.numero} (à partir du ${v.date}) : ${v.doses.map((d) => `${d.sigle} dose ${d.numero}`).join(', ')}`);
    for (const d of plan.sansDate) l.push(`- Date à préciser : ${d.sigle} dose ${d.numero}${d.moment ? ` (${d.moment})` : ''}`);
    l.push('Le regroupement ne vérifie pas les intervalles entre vaccins différents (ex. vaccins vivants) : voir Vaccinologie pratique.');
  }
  return l.join('\n');
}
