/**
 * Calendrier selon le profil et synthèse exportable (texte, impression PDF).
 *
 * Fonctions pures : aucune donnée n’est conservée ni transmise. La synthèse est produite
 * à la demande de l’utilisateur (copier, imprimer) à partir du résultat déjà calculé.
 */
import type { Borne, CodePIQ, EvaluationRegle, Expr, Fiche, Legende, LigneCalendrier, Profil, ResultatProduit } from '../contrat/types';
import type { DonneesMoteur, ResultatConsultation } from './moteur';
import { ajouter, decrireAge, evaluerMax, evaluerMin, intervalleNaissance, versIso, versJour } from './age';
import { evaluer, type Vocabulaire } from './logique';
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
  /** Version courte : première ligne, et l’élément de liste qui rejoint le profil s’il y a lieu. */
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
  /** Rubrique officielle « Administration » (posologie et calendrier du produit), si connue. */
  url_administration: string | null;
  mise_a_jour: string;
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
  calendrier: RepereProfil[];
  questions: string[];
  legende: Legende['codes'];
  note_financement: string;
}

export function urlAdministration(f: Fiche): string | null {
  const r = f.rubriques.find((x) => x.ancre && /^administration/i.test(x.titre));
  return r?.ancre ? `${f.url}#${r.ancre}` : null;
}

function motifsDe(p: ResultatProduit, d: DonneesMoteur): string[] {
  const motifs = new Set<string>();
  for (const pi of p.pistes) {
    const lp = d.lignesProfil.find((l) => l.id === pi.ligne_id);
    if (lp) motifs.add(`${lp.tableau === 'conditions' ? 'Conditions médicales' : 'Milieux et habitudes de vie'} › ${lp.libelle}`);
    else motifs.add(`Calendrier régulier › ${pi.libelle_ligne}`);
  }
  for (const e of p.evaluations) {
    if (e.etat !== 'applicable') continue;
    for (const s of e.satisfaits) if (s.cle !== 'age') motifs.add(s.libelle);
  }
  return [...motifs];
}

/** Lien d’une évaluation avec le profil : critère rempli autre que l’âge, ou donnée manquante liée à une condition déclarée. */
function lieeAuProfil(e: EvaluationRegle, proches: Set<string> | null): boolean {
  if (!proches) return true;
  return e.satisfaits.some((c) => c.cle !== 'age') || e.manquants.some((c) => proches.has(c.cle));
}

function questionsDe(p: ResultatProduit, voc: Vocabulaire, proches: Set<string> | null): { questions: string[]; omises: number } {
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
      if (!proches || proches.has(m.cle) || m.cle === 'age') q.add(texte);
      else omises.add(texte);
    }
  }
  for (const x of q) omises.delete(x);
  return { questions: [...q], omises: omises.size };
}

function lignesDe(p: ResultatProduit, proches: Set<string> | null, mots: string[]): { lignes: LigneSynthese[]; omises: number } {
  const lignes: LigneSynthese[] = [];
  const vues = new Set<string>();
  const ordre = { applicable: 0, a_preciser: 1 } as Record<string, number>;
  const evs = p.evaluations.filter((e) => e.etat === 'applicable' || e.etat === 'a_preciser').sort((a, b) => ordre[a.etat] - ordre[b.etat]);
  // Niveau « indication » : seules les lignes concordantes; sinon les lignes à préciser.
  let retenues = p.niveau === 'indication' ? evs.filter((e) => e.etat === 'applicable') : evs.filter((e) => lieeAuProfil(e, proches));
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
  return { lignes, omises: omises.size };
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
  const produits = resultat.produits.map<ProduitSynthese>((p) => {
    const l = lignesDe(p, proches, motsCles(presents));
    const q = p.niveau === 'indication' ? { questions: [], omises: 0 } : questionsDe(p, voc, proches);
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
    url_administration: urlAdministration(p.fiche),
    mise_a_jour: p.fiche.mise_a_jour_affichee,
    };
  });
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
  L.push('');
  L.push(avertissementRegles(s));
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
        L.push(`  Ligne ${l.repere} [${LIBELLES_CODE[l.code]}]${l.etat === 'a_preciser' ? ' (à préciser)' : ''}${complet ? ' :' : ` : ${l.resume}`}`);
        if (complet) for (const t of l.texte.split('\n').map((x) => x.trim()).filter(Boolean)) L.push(`    ${t}`);
      }
      for (const q of p.questions) L.push(`  ? ${q}`);
      if (p.lignes_omises || p.questions_omises) L.push(`  ${omissions(p)}`);
      L.push(`  Indications : ${p.url_indications}`);
      if (p.url_administration) L.push(`  Posologie et calendrier du produit : ${p.url_administration}`);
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
    L.push(`- ${passes[0].ligne.age_ou_moment} à ${passes[passes.length - 1].ligne.age_ou_moment} (${passes.length} repères) — ${LIBELLES_STATUT.passe}`);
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

/** Racines des mots significatifs des conditions déclarées (ex. « rénale » → « rena »). */
export function motsCles(libelles: string[]): string[] {
  const mots = new Set<string>();
  for (const l of libelles) {
    for (const m of normaliser(l).split(/[^a-z0-9]+/)) if (m.length >= 5 && !VIDES.has(m)) mots.add(m.slice(0, 4));
  }
  return [...mots];
}
const VIDES = new Set(['maladie', 'maladies', 'chronique', 'chroniques', 'personne', 'personnes', 'condition', 'conditions', 'trouble', 'troubles']);

/**
 * Version courte du texte d’une ligne : sa première ligne; si elle annonce une liste (« : »),
 * on ajoute le premier élément qui rejoint le profil déclaré. Le texte complet reste dans la fiche.
 */
export function resumeLigne(texte: string, mots: string[] = [], max = 220): string {
  const lignes = texte.split('\n').map((x) => x.trim()).filter(Boolean);
  const couper = (t: string) => (t.length > max ? `${t.slice(0, max - 1).replace(/\s+\S*$/, '')}…` : t);
  const premiere = lignes[0] ?? '';
  if (!premiere.endsWith(':') || lignes.length < 2) return couper(premiere);
  const motif = mots.length ? new RegExp(`(^|[^a-z0-9])(${mots.join('|')})`) : null;
  let extrait = lignes[1];
  for (const l of lignes.slice(1)) {
    const m = motif?.exec(normaliser(l));
    if (!m) continue;
    // Position approximative dans le texte d’origine (seuls æ et œ changent de longueur à la normalisation).
    const pos = m.index + m[1].length;
    extrait = pos > 90 ? `…${l.slice(l.lastIndexOf(' ', pos - 60) + 1)}` : l;
    break;
  }
  const debut = `${premiere} `;
  const reste = max - debut.length;
  return `${debut}${extrait.length > reste ? `${extrait.slice(0, reste - 1).replace(/\s+\S*$/, '')}…` : extrait}`;
}
