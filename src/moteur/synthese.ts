/**
 * Calendrier selon le profil et synthèse exportable (texte, impression PDF).
 *
 * Fonctions pures : aucune donnée n’est conservée ni transmise. La synthèse est produite
 * à la demande de l’utilisateur (copier, imprimer) à partir du résultat déjà calculé.
 */
import type { Borne, CodePIQ, EvaluationRegle, Expr, Fiche, Legende, LigneCalendrier, Piste, Profil, ResultatProduit } from '../contrat/types';
import { LIBELLES_EXCLUSION, type DonneesMoteur, type PisteMoteur, type ResultatConsultation } from './moteur';
import { ajouter, decrireAge, evaluerMax, evaluerMin, intervalleNaissance, versIso, versJour } from './age';
import { estCritereNie, evaluer, type Vocabulaire } from './logique';
import { normaliser } from './normaliser';

/* ------------------------------------------------------------------ */
/* Calendrier régulier situé par rapport au profil                     */
/* ------------------------------------------------------------------ */

export type StatutRepere =
  /** La fenêtre du repère correspond au profil (âge ou situation). */
  | 'actuel'
  /** L’âge du repère est dépassé : vérifier le statut vaccinal. */
  | 'passe'
  /** L’âge du repère n’est pas encore atteint. */
  | 'a_venir'
  /** Situation décrite (ex. grossesse) non précisée dans le profil. */
  | 'situation'
  /** Situation déclarée absente. */
  | 'non_concerne'
  /** Âge non saisi ou trop imprécis pour situer le repère. */
  | 'inconnu';

export interface RepereProfil {
  ligne: LigneCalendrier;
  statut: StatutRepere;
  /** Libellé de la fenêtre rédigée (candidate). */
  fenetre: string | null;
  /** Pour un repère à venir : dates (AAAA-MM-JJ) entre lesquelles l’âge du repère sera atteint. */
  echeance: { debut: string; fin: string } | null;
  /**
   * Repère dépassé dont des produits restent possibles selon leur fiche (ligne d’indication bornée par
   * l’âge, applicable ou à préciser). Si tous les produits du repère le sont, le statut devient
   * « situation » au lieu de « passe » (v5, ex. Ac-VRS chez un nourrisson de 2 mois : fiche Ac-VRS,
   * lignes L1 à L4 jusqu’à 2 ans); sinon le repère reste « passe » et ce champ informe.
   */
  prolongement?: { fiche: string; sigle: string; lignes: string[] }[];
}

function bornesAge(e: Expr): { min?: Borne; max?: Borne } | null {
  if ('age' in e) return e.age;
  if ('tous' in e) {
    for (const x of e.tous) {
      const b = bornesAge(x);
      if (b) return b;
    }
  }
  return null;
}

/**
 * Produits d’un repère dépassé que leur fiche prévoit encore pour l’âge du profil : le produit n’a pas
 * de repère plus tardif au calendrier, et une ligne de sa fiche bornée par un âge maximal (ex. Ac-VRS,
 * « au plus 2 ans ») est applicable ou à préciser. Règles candidates comprises (comme les fenêtres).
 */
function prolongementsFiche(d: DonneesMoteur, ligne: LigneCalendrier, profil: Profil, voc: Vocabulaire): NonNullable<RepereProfil['prolongement']> {
  const res: NonNullable<RepereProfil['prolongement']> = [];
  for (const p of ligne.produits)
    for (const fiche of p.fiches) {
      if (d.calendrier.some((l) => l.rang > ligne.rang && l.produits.some((x) => x.fiches.includes(fiche)))) continue;
      const lignes = d.regles.regles
        .filter((r) => r.indication.startsWith(`${fiche}#`) && !r.source_modifiee && r.validation.etat !== 'suspendue' && r.validation.etat !== 'retiree')
        .filter((r) => !!bornesAge(r.applicabilite)?.max && evaluer(r.applicabilite, profil, voc).valeur !== 'faux')
        .map((r) => r.indication.split('#')[1]);
      if (lignes.length) res.push({ fiche, sigle: p.sigle, lignes: [...new Set(lignes)].sort() });
    }
  return res;
}

/** Situe chaque repère du calendrier régulier par rapport au profil. */
export function calendrierPourProfil(d: DonneesMoteur, profil: Profil, voc: Vocabulaire): RepereProfil[] {
  const iv = intervalleNaissance(profil.age, profil.date_reference);
  const ivOk = iv && !('erreur' in iv) ? iv : null;
  const r = versJour(profil.date_reference);
  return [...d.calendrier]
    .sort((a, b) => a.rang - b.rang)
    .map((ligne) => {
      const f = d.regles.fenetres_calendrier.find((x) => x.ligne === ligne.id);
      if (!f) return { ligne, statut: 'inconnu' as const, fenetre: null, echeance: null };
      const bornes = bornesAge(f.condition);
      if (!bornes) {
        // Repère de situation (ex. grossesse).
        const v = evaluer(f.condition, profil, voc).valeur;
        const statut: StatutRepere = v === 'vrai' ? 'actuel' : v === 'faux' ? 'non_concerne' : 'situation';
        return { ligne, statut, fenetre: f.libelle, echeance: null };
      }
      if (!ivOk || r === null) return { ligne, statut: 'inconnu' as const, fenetre: f.libelle, echeance: null };
      const vMin = bornes.min ? evaluerMin(ivOk, r, bornes.min) : 'vrai';
      const vMax = bornes.max ? evaluerMax(ivOk, r, bornes.max) : 'vrai';
      let statut: StatutRepere;
      if (vMin === 'vrai' && vMax === 'vrai') statut = 'actuel';
      else if (vMin === 'faux') statut = 'a_venir';
      else if (vMax === 'faux') statut = 'passe';
      else statut = 'inconnu';
      if (statut === 'passe') {
        // Tous les produits du repère restent possibles selon leur fiche : « selon la situation »;
        // sinon le repère reste dépassé, avec les produits encore possibles en information.
        const prolongement = prolongementsFiche(d, ligne, profil, voc);
        const tous = ligne.produits.every((p) => p.fiches.some((fi) => prolongement.some((x) => x.fiche === fi)));
        if (prolongement.length && tous) return { ligne, statut: 'situation' as const, fenetre: f.libelle, echeance: null, prolongement };
        if (prolongement.length) return { ligne, statut, fenetre: f.libelle, echeance: null, prolongement };
      }
      let echeance: RepereProfil['echeance'] = null;
      if (statut === 'a_venir' && bornes.min) {
        const n = bornes.min.valeur;
        // Jour où l’âge minimal est atteint, pour la naissance la plus ancienne puis la plus récente possible.
        echeance = { debut: versIso(ajouter(ivOk.min, n, bornes.min.unite)), fin: versIso(ajouter(ivOk.max, n, bornes.min.unite)) };
      }
      return { ligne, statut, fenetre: f.libelle, echeance };
    });
}

export const LIBELLES_STATUT: Record<StatutRepere, string> = {
  actuel: 'Correspond au profil',
  passe: 'Âge dépassé — vérifier le statut vaccinal',
  a_venir: 'À venir',
  situation: 'Selon la situation',
  non_concerne: 'Situation déclarée absente',
  inconnu: 'Âge à préciser',
};

/* ------------------------------------------------------------------ */
/* Synthèse                                                            */
/* ------------------------------------------------------------------ */

export interface LigneSynthese {
  /**
   * Version courte, jamais tronquée au milieu d’une condition : la ligne entière, sauf liste d’alternatives
   * dont seuls les éléments liés au profil sont repris en entier (avec le nombre d’éléments non repris).
   * En cas de doute, texte complet.
   */
  resume: string;
  repere: string;
  code: CodePIQ;
  etat: 'applicable' | 'a_preciser' | 'piste';
  texte: string;
  source_url: string;
}

export interface ProduitSynthese {
  id: string;
  sigle: string;
  titre: string;
  nature: string;
  niveau: ResultatProduit['niveau'];
  motifs: string[];
  lignes: LigneSynthese[];
  /** Lignes de la fiche à préciser selon d’autres critères, non reprises. */
  lignes_omises: number;
  questions: string[];
  /** Questions sans lien avec le profil déclaré, non reprises (voir la fiche). */
  questions_omises: number;
  url_indications: string;
  /**
   * Rubrique officielle « Administration » (posologie et calendrier du produit). Sans ancre officielle,
   * adresse de la fiche (voir `administration_sans_ancre`).
   */
  url_administration: string | null;
  /** Vrai si `url_administration` mène à la fiche entière : repérer la rubrique « Administration ». */
  administration_sans_ancre?: boolean;
  mise_a_jour: string;
}

/** Produit relié au profil par un tableau ou le calendrier, mais écarté selon les réponses. */
export interface ProduitExcluSynthese {
  id: string;
  sigle: string;
  titre: string;
  /** Motif lisible (ex. « Selon les réponses, la précision du tableau n’est pas remplie »). */
  motif: string;
  /** Lignes des tableaux ou du calendrier, avec le qualificatif et son état. */
  details: string[];
  url_indications: string;
}

export interface Synthese {
  edition: string;
  date_corpus: string;
  date_reference: string;
  age: string | null;
  presents: string[];
  absents: string[];
  mode_essai: boolean;
  demo: string | null;
  produits: ProduitSynthese[];
  /** Sigles des produits qui ne ressortent que par des renseignements non fournis. */
  autres: string[];
  /** Produits des tableaux ou du calendrier écartés selon les réponses (jamais « À consulter »). */
  exclus?: ProduitExcluSynthese[];
  /** Renvoi « Vaccination de base » des tableaux transversaux (lignes du profil qui le portent). */
  vaccination_de_base?: string[];
  /** Réponses contradictoires du profil, à corriger avant de lire les résultats. */
  contradictions?: string[];
  calendrier: RepereProfil[];
  questions: string[];
  legende: Legende['codes'];
  note_financement: string;
}

export function urlAdministration(f: Fiche): string | null {
  const r = f.rubriques.find((x) => x.ancre && /^administration/i.test(x.titre));
  return r?.ancre ? `${f.url}#${r.ancre}` : null;
}

/** Rubrique « Administration » : ancre officielle, sinon la fiche entière (rubrique à repérer par son titre). */
function administrationDe(f: Fiche): { url: string | null; sansAncre: boolean } {
  const url = urlAdministration(f);
  if (url) return { url, sansAncre: false };
  return f.rubriques.some((x) => /^administration/i.test(x.titre)) ? { url: f.url, sansAncre: true } : { url: null, sansAncre: false };
}

/** « 02 novembre 2018, 09:26 » → « 2 novembre 2018 » (la valeur brute reste dans les données). */
export function dateAffichee(brute: string): string {
  const m = /^0?(\d{1,2})(er)? ([^\s,]+) (\d{4})/.exec(brute.trim());
  if (!m) return brute;
  return `${m[1] === '1' ? '1er' : m[1]} ${m[3]} ${m[4]}`;
}

const ETAT_QUALIFICATIF = {
  vrai: 'précision du tableau remplie selon les réponses',
  faux: 'selon les réponses, la précision du tableau n’est pas remplie',
  inconnu: 'précision du tableau à préciser',
} as const;

/**
 * Motif d’une piste, comme sur la carte du produit : tableau › ligne, qualificatif entre parenthèses
 * (texte source) ou rédigé, et son état selon les réponses.
 */
export function motifDePiste(pi: Piste, d: DonneesMoteur): string {
  const lp = d.lignesProfil.find((l) => l.id === pi.ligne_id);
  const tableau = lp ? (lp.tableau === 'conditions' ? 'Conditions médicales' : 'Milieux et habitudes de vie') : 'Calendrier régulier';
  let t = `${tableau} › ${(lp?.libelle ?? pi.libelle_ligne).replace(/\s*:\s*$/, '')}`;
  if (pi.produit.precision) t += ` : « ${pi.produit.texte_source} »`;
  const libelle = (pi as PisteMoteur).qualificatif_libelle;
  const q = pi.qualificatif;
  if (q && (pi.produit.precision || libelle)) {
    if (libelle) t += ` — ${libelle}`;
    t += ` — ${ETAT_QUALIFICATIF[q.valeur]}`;
  }
  return t;
}

function motifsDe(p: ResultatProduit, d: DonneesMoteur): string[] {
  const motifs = new Set<string>();
  for (const pi of p.pistes) motifs.add(motifDePiste(pi, d));
  // Critères remplis des lignes concordantes, sans l’âge, sans les exclusions écartées
  // et sans répéter le concept qui a fait ressortir la ligne du tableau.
  const lignesPistes = new Set(p.pistes.map((x) => x.ligne_id));
  const vus = new Set<string>();
  for (const e of p.evaluations) {
    if (e.etat !== 'applicable') continue;
    for (const s of e.satisfaits) {
      if (s.cle === 'age' || estCritereNie(s) || vus.has(s.cle)) continue;
      vus.add(s.cle);
      const ligneConcept = d.regles.concepts.find((c) => c.id === s.cle)?.ligne_profil;
      if (ligneConcept && lignesPistes.has(ligneConcept)) continue;
      motifs.add(s.libelle);
    }
  }
  return [...motifs];
}

/**
 * Lien d’une évaluation avec le profil : critère rempli autre que l’âge (exclusions écartées non comprises),
 * ou donnée manquante liée à une condition déclarée.
 */
export function lieeAuProfil(e: EvaluationRegle, proches: Set<string> | null): boolean {
  if (!proches) return true;
  return e.satisfaits.some((c) => c.cle !== 'age' && !estCritereNie(c)) || e.manquants.some((c) => proches.has(c.cle));
}

function questionsDe(
  p: ResultatProduit,
  voc: Vocabulaire,
  proches: Set<string> | null,
  retenues: Set<string>,
): { questions: string[]; omises: number } {
  const q = new Set<string>();
  const omises = new Set<string>();
  for (const pi of p.pistes) {
    if (pi.qualificatif?.valeur !== 'inconnu') continue;
    for (const m of pi.qualificatif.manquants) {
      q.add(m.cle === 'texte' ? `Précision du tableau à vérifier : « ${pi.produit.texte_source} »` : m.question ?? voc.question(m.cle));
    }
  }
  for (const e of p.evaluations) {
    if (e.etat !== 'a_preciser') continue;
    for (const m of e.manquants) {
      const texte = m.question ?? (voc.parId.has(m.cle) ? voc.question(m.cle) : `Préciser : ${m.libelle}`);
      // Questions des lignes reprises seulement : liées au profil (ou l’âge à préciser).
      if (retenues.has(e.indication.id) && (!proches || proches.has(m.cle) || m.cle === 'age')) q.add(texte);
      else omises.add(texte);
    }
  }
  for (const x of q) omises.delete(x);
  return { questions: [...q], omises: omises.size };
}

function lignesDe(p: ResultatProduit, proches: Set<string> | null, mots: string[]): { lignes: LigneSynthese[]; omises: number; retenues: Set<string> } {
  const lignes: LigneSynthese[] = [];
  const vues = new Set<string>();
  const ordre = { applicable: 0, a_preciser: 1 } as Record<string, number>;
  const evs = p.evaluations.filter((e) => e.etat === 'applicable' || e.etat === 'a_preciser').sort((a, b) => ordre[a.etat] - ordre[b.etat]);
  // Lignes concordantes, puis lignes à préciser liées au profil déclaré (ex. RPA de catégorie 3 ou 4, code G),
  // quel que soit le niveau du produit.
  let retenues = evs.filter((e) => e.etat === 'applicable' || lieeAuProfil(e, proches));
  // Aucune ligne liée au profil : garder les lignes à préciser plutôt que rien.
  if (!retenues.length) retenues = evs.slice(0, 3);
  const omises = new Set(evs.map((e) => e.indication.id));
  for (const e of retenues) omises.delete(e.indication.id);
  for (const e of retenues) {
    if (vues.has(e.indication.id)) continue;
    vues.add(e.indication.id);
    lignes.push({
      resume: resumeLigne(e.indication.texte, mots),
      repere: e.indication.repere,
      code: e.indication.code_piq,
      etat: e.etat as 'applicable' | 'a_preciser',
      texte: e.indication.texte,
      source_url: e.indication.source_url,
    });
  }
  return { lignes, omises: omises.size, retenues: new Set(retenues.map((e) => e.indication.id)) };
}

export function construireSynthese(
  d: DonneesMoteur & { edition: { id: string; date_collecte: string; legende: Legende } },
  resultat: ResultatConsultation,
  autres: ResultatProduit[],
  profil: Profil,
  voc: Vocabulaire,
  options: { modeEssai: boolean; demo: string | null; proches?: Set<string> },
): Synthese {
  const proches = options.proches ?? null;
  const presents: string[] = [];
  const absents: string[] = [];
  for (const [id, e] of Object.entries(profil.concepts)) {
    if (e === 'present') presents.push(voc.libelle(id));
    else if (e === 'absent') absents.push(voc.libelle(id));
  }
  const mots = motsCles([
    ...presents,
    ...Object.entries(profil.concepts)
      .filter(([, e]) => e === 'present')
      .flatMap(([id]) => voc.parId.get(id)?.synonymes ?? []),
  ]);
  const produits = resultat.produits.map<ProduitSynthese>((p) => {
    const l = lignesDe(p, proches, mots);
    const q = questionsDe(p, voc, proches, l.retenues);
    const adm = administrationDe(p.fiche);
    return {
    id: p.fiche.id,
    sigle: p.fiche.sigle,
    titre: p.fiche.titre,
    nature: p.fiche.nature,
    niveau: p.niveau,
    motifs: motifsDe(p, d),
    lignes: l.lignes,
    lignes_omises: l.omises,
    questions: q.questions,
    questions_omises: q.omises,
    url_indications: p.fiche.url_indications,
    url_administration: adm.url,
    ...(adm.sansAncre ? { administration_sans_ancre: true } : {}),
    mise_a_jour: dateAffichee(p.fiche.mise_a_jour_affichee),
    };
  });
  const exclus = (resultat.exclus ?? []).map<ProduitExcluSynthese>((x) => ({
    id: x.produit.fiche.id,
    sigle: x.produit.fiche.sigle,
    titre: x.produit.fiche.titre,
    motif: LIBELLES_EXCLUSION[x.motif],
    details: [...new Set(x.produit.pistes.map((pi) => motifDePiste(pi, d)))],
    url_indications: x.produit.fiche.url_indications,
  }));
  const vaccinationDeBase = [...new Set(resultat.vaccinationDeBase.map((pi) => motifDePiste(pi, d)))];
  const questions = [...new Set(produits.flatMap((p) => p.questions))];
  return {
    edition: d.edition.id,
    date_corpus: d.edition.date_collecte,
    date_reference: profil.date_reference,
    age: decrireAge(profil.age, profil.date_reference),
    presents,
    absents,
    mode_essai: options.modeEssai,
    demo: options.demo,
    produits,
    autres: autres.map((p) => p.fiche.sigle),
    exclus,
    vaccination_de_base: vaccinationDeBase,
    contradictions: (resultat.contradictions ?? []).map((c) => c.message),
    calendrier: calendrierPourProfil(d, profil, voc),
    questions,
    legende: d.edition.legende.codes,
    note_financement: d.edition.legende.note_financement,
  };
}

/* ------------------------------------------------------------------ */
/* Mise en forme                                                       */
/* ------------------------------------------------------------------ */

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

/** « 2026-12-07 » → « 7 décembre 2026 ». */
export function dateLongue(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return iso;
  const j = Number(m[3]);
  return `${j === 1 ? '1er' : j} ${MOIS[Number(m[2]) - 1]} ${m[1]}`;
}

export function libelleEcheance(e: { debut: string; fin: string }): string {
  if (e.debut === e.fin) return `le ${dateLongue(e.debut)}`;
  return `entre le ${dateLongue(e.debut)} et le ${dateLongue(e.fin)}`;
}

export const LIBELLES_CODE: Record<CodePIQ, string> = {
  G: 'G — Gratuite',
  R: 'R — Recommandée',
  A: 'A — Autorisée',
  'À clarifier': 'Code à clarifier',
};

export const TITRES_NIVEAU: Record<ResultatProduit['niveau'], string> = {
  indication: 'Indication correspondant aux critères',
  a_preciser: 'À préciser',
  piste: 'À consulter pour ce profil',
};

export const RAPPEL =
  'Une indication documentée ne suffit pas à déterminer qu’une dose est due : vérifier le statut vaccinal, les contre-indications et le texte officiel du PIQ. Un code absent ne prouve ni la non-gratuité ni l’absence d’indication.';

export function avertissementRegles(s: Synthese): string {
  return s.mode_essai
    ? 'Mode d’essai : le niveau « Indication correspondant aux critères » repose sur des règles candidates, non validées cliniquement.'
    : 'Règles candidates non exercées : les produits sont présentés comme passages à préciser ou à consulter.';
}

/** Texte brut de la synthèse, pour le presse-papiers (dossier, courriel interne, note). */
export function syntheseEnTexte(s: Synthese, options: { complet?: boolean } = {}): string {
  const complet = options.complet ?? true;
  const L: string[] = [];
  L.push('SYNTHÈSE DE CONSULTATION — Protocole d’immunisation du Québec (PIQ)');
  L.push(`Corpus du ${dateLongue(s.date_corpus)} · date de référence : ${dateLongue(s.date_reference)}`);
  L.push('Outil de recherche documentaire : la décision revient au clinicien.');
  L.push('');
  L.push('PROFIL');
  L.push(`- Âge : ${s.age ?? 'non précisé'}`);
  L.push(`- Présent : ${s.presents.length ? s.presents.join('; ') : 'aucune condition déclarée'}`);
  if (s.absents.length) L.push(`- Absent : ${s.absents.join('; ')}`);
  if (s.demo) L.push(`- Profil fictif de démonstration : ${s.demo}`);
  if (s.contradictions?.length) {
    L.push('');
    L.push('RÉPONSES CONTRADICTOIRES — à corriger avant de lire les résultats');
    for (const c of s.contradictions) L.push(`- ${c}`);
  }
  L.push('');
  L.push(avertissementRegles(s));
  if (s.vaccination_de_base?.length) {
    L.push('');
    L.push(`Vaccination de base : voir le calendrier régulier (renvoi des tableaux — ${s.vaccination_de_base.join('; ')}).`);
  }
  for (const niveau of ['indication', 'a_preciser', 'piste'] as const) {
    const ps = s.produits.filter((p) => p.niveau === niveau);
    if (!ps.length) continue;
    L.push('');
    L.push(`${TITRES_NIVEAU[niveau].toUpperCase()} (${ps.length})`);
    for (const p of ps) {
      L.push('');
      L.push(`■ ${p.titre} (${p.nature}) — fiche mise à jour le ${p.mise_a_jour}`);
      if (p.motifs.length) L.push(`  Pourquoi : ${p.motifs.join('; ')}`);
      for (const l of p.lignes) {
        L.push(`  Ligne ${l.repere} [${LIBELLES_CODE[l.code]}]${l.etat === 'a_preciser' ? ' (à préciser)' : ''} :`);
        for (const t of (complet ? l.texte : l.resume).split('\n').map((x) => x.trim()).filter(Boolean)) L.push(`    ${t}`);
      }
      for (const q of p.questions) L.push(`  ? ${q}`);
      if (p.lignes_omises || p.questions_omises) L.push(`  ${omissions(p)}`);
      L.push(`  Indications : ${p.url_indications}`);
      if (p.url_administration)
        L.push(`  Posologie et calendrier du produit : ${p.url_administration}${p.administration_sans_ancre ? ' (rubrique « Administration » de la fiche)' : ''}`);
    }
  }
  if (s.exclus?.length) {
    L.push('');
    L.push(`NON RETENUS SELON LES RÉPONSES (${s.exclus.length})`);
    for (const x of s.exclus) {
      L.push(`- ${x.titre} — ${x.motif}.`);
      for (const m of x.details) L.push(`    ${m}`);
    }
  }
  if (s.autres.length) {
    L.push('');
    L.push(`Autres indications possibles selon des renseignements non fournis : ${s.autres.join(', ')}`);
  }
  L.push('');
  L.push('CALENDRIER RÉGULIER DU PIQ — repères selon l’âge et la situation');
  const passes = s.calendrier.filter((r) => r.statut === 'passe');
  if (passes.length >= 2) {
    L.push(`- ${passes.length} repères dépassés — ${LIBELLES_STATUT.passe} : ${passes.map((r) => `${r.ligne.age_ou_moment} (${r.ligne.produits.map((x) => x.sigle).join(', ')})`).join('; ')}`);
  }
  for (const r of s.calendrier) {
    if (r.statut === 'non_concerne' || (passes.length >= 2 && r.statut === 'passe')) continue;
    const produits = r.ligne.produits.map((x) => x.sigle).join(', ');
    let etat = LIBELLES_STATUT[r.statut];
    if (r.statut === 'a_venir' && r.echeance) etat += ` (${libelleEcheance(r.echeance)})`;
    L.push(`- ${r.ligne.age_ou_moment} : ${produits} — ${etat}`);
  }
  if (s.calendrier[0]) L.push(`  Source : ${s.calendrier[0].ligne.source_url}`);
  if (s.questions.length) {
    L.push('');
    L.push('PRÉCISIONS À APPORTER');
    for (const q of s.questions) L.push(`- ${q}`);
  }
  if (s.legende.length) {
    L.push('');
    L.push('LÉGENDE OFFICIELLE DES CODES');
    for (const c of s.legende) L.push(`- ${c.code} — ${c.libelle} : ${c.signification}. ${c.action}.`);
    if (s.note_financement) L.push(`  ${s.note_financement}`);
  }
  L.push('');
  L.push(`Rappel : ${RAPPEL}`);
  return L.join('\n');
}

/** Mention des lignes et critères non repris (sans lien avec le profil déclaré). */
export function omissions(p: ProduitSynthese): string {
  const parties: string[] = [];
  if (p.lignes_omises) parties.push(`${p.lignes_omises} autre${p.lignes_omises > 1 ? 's' : ''} ligne${p.lignes_omises > 1 ? 's' : ''} à préciser`);
  if (p.questions_omises) parties.push(`${p.questions_omises} autre${p.questions_omises > 1 ? 's' : ''} critère${p.questions_omises > 1 ? 's' : ''} non renseigné${p.questions_omises > 1 ? 's' : ''}`);
  return `Non repris ici (sans lien avec le profil déclaré) : ${parties.join(', ')} — voir la fiche.`;
}

/**
 * Mots significatifs (entiers, normalisés, 6 lettres et plus) des conditions déclarées,
 * ex. « Immunodépression » → « immunodepression ». Pas de racine tronquée : « régulier » ne doit pas
 * retrouver « régulièrement ».
 */
export function motsCles(libelles: string[]): string[] {
  const mots = new Set<string>();
  for (const l of libelles) {
    for (const m of normaliser(l).split(/[^a-z0-9]+/)) if (m.length >= 6 && !VIDES.has(m)) mots.add(m);
  }
  return [...mots];
}
const VIDES = new Set([
  'maladie', 'maladies', 'chronique', 'chroniques', 'personne', 'personnes', 'condition', 'conditions', 'trouble', 'troubles',
  'autres', 'elevee', 'elevees', 'eleves', 'risque', 'risques', 'proportion', 'milieu', 'milieux', 'actuelle', 'nombre',
  'certaines', 'certains', 'entrainant', 'amenant', 'associee', 'associees', 'graves', 'depuis', 'infection', 'infections',
  'regulier', 'reguliere', 'medical', 'medicale', 'medicaux', 'hospitaliers', 'vaccin', 'vaccins', 'enfant', 'enfants',
  'adulte', 'adultes', 'contact', 'contacts', 'region', 'regions', 'sejour', 'exposition', 'travail', 'travailleur',
  'resident', 'residents', 'agee', 'agees', 'anterieure', 'traitement', 'presente', 'present', 'reponse',
]);

/** Renvois à d’autres éléments de la ligne : un extrait ne peut pas être isolé sans en changer le sens. */
const RENVOIS = /susmentionn|ci-dessus|ci-dessous|suivant|precedent|plus haut|cette liste|ces conditions|l'une des|l'un des|celles-ci|ceux-ci|ces personnes|voir la liste/;
const NOTE = /^notes?\s*:/i;
/** Élément qui complète le précédent plutôt qu’une alternative autonome. */
const DEPENDANT = /^(\p{Ll}|(Pour|Voir|Si|Dans|Selon|Cette|Ce|Ces|Cet|Le|La|Les|Il|Elle|Ils|Elles|On)\b|L[’'])/u;

/**
 * Version courte du texte d’une ligne. Elle ne coupe jamais un élément : la ligne est reprise en entier,
 * sauf une liste d’alternatives (première ligne terminée par « : », éléments indépendants) dont on
 * ne garde que les éléments qui rejoignent le profil déclaré, en entier, avec le nombre d’éléments non repris
 * et les notes. Au moindre doute (renvoi entre éléments, sous-liste, aucun élément repéré), texte complet.
 * Mieux vaut plus long que faux.
 */
export function resumeLigne(texte: string, mots: string[] = [], _max = 220): string {
  const lignes = texte.split('\n').map((x) => x.trim()).filter(Boolean);
  const complet = lignes.join('\n');
  const premiere = lignes[0] ?? '';
  if (lignes.length < 3 || !premiere.endsWith(':') || !mots.length) return complet;
  const elements = lignes.slice(1);
  const notes = elements.filter((l) => NOTE.test(l));
  const items = elements.filter((l) => !NOTE.test(l));
  // Sous-liste (élément qui annonce d’autres éléments), paragraphe rattaché à l’élément précédent
  // ou renvoi entre éléments : rien n’est isolé.
  if (items.some((l) => l.endsWith(':') || DEPENDANT.test(l))) return complet;
  if (lignes.some((l) => RENVOIS.test(normaliser(l)))) return complet;
  const motif = new RegExp(`(^|[^a-z0-9])(${mots.map((m) => m.replace(/[^a-z0-9]/g, '')).filter(Boolean).join('|')})(s|x)?($|[^a-z0-9])`);
  const choisis = items.filter((l) => motif.test(normaliser(l)));
  const nonRepris = items.length - choisis.length;
  if (!choisis.length || !nonRepris) return complet;
  return [
    premiere,
    ...choisis,
    `[${nonRepris} autre${nonRepris > 1 ? 's' : ''} élément${nonRepris > 1 ? 's' : ''} de la liste non repris — voir le texte complet]`,
    ...notes,
  ].join('\n');
}
