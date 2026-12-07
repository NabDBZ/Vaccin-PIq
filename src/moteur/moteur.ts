/**
 * Moteur de correspondance déterministe : pistes (« À consulter pour ce profil ») et
 * indications (« Indication correspondant aux critères »). Aucune règle médicale dans l’interface.
 */
import type {
  Critere,
  EtatEffet,
  EvaluationRegle,
  Fiche,
  Indication,
  LigneCalendrier,
  LigneProfil,
  PaquetRegles,
  Piste,
  Profil,
  RegleCompilee,
  ResultatProduit,
  Valeur3,
} from '../contrat/types';
import { evaluer, Vocabulaire } from './logique';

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
    satisfaits: app.feuilles.filter((f) => f.valeur === 'vrai'),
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

export function calculerPistes(d: DonneesMoteur, profil: Profil, voc: Vocabulaire): Piste[] {
  const pistes: Piste[] = [];
  // 1. Calendrier régulier : fenêtres rédigées (candidates) autour de chaque repère.
  for (const f of d.regles.fenetres_calendrier) {
    const ligne = d.calendrier.find((l) => l.id === f.ligne);
    if (!ligne) continue;
    const r = evaluer(f.condition, profil, voc);
    const ageSaisi = r.feuilles.some((x) => x.cle === 'age' && x.question !== 'Saisir l’âge.');
    if (r.valeur === 'faux') continue;
    if (r.valeur === 'inconnu' && !ageSaisi) continue;
    for (const produit of ligne.produits) {
      pistes.push({
        origine: 'calendrier',
        ligne_id: ligne.id,
        libelle_ligne: ligne.age_ou_moment,
        motif: f.libelle,
        produit,
        qualificatif: r.valeur === 'inconnu' ? { valeur: 'inconnu', manquants: r.feuilles.filter((x) => x.valeur === 'inconnu') } : null,
        source_url: ligne.source_url,
        mise_a_jour_affichee: ligne.mise_a_jour_affichee,
      });
    }
  }
  // 2. Tableaux des conditions médicales et des milieux ou habitudes de vie.
  for (const concept of d.regles.concepts) {
    if (!concept.ligne_profil) continue;
    const res = voc.resoudre(concept.id, profil.concepts);
    if (res.etat !== 'present') continue;
    const ligne = d.lignesProfil.find((l) => l.id === concept.ligne_profil);
    if (!ligne) continue;
    if (pistes.some((p) => p.ligne_id === ligne.id)) continue;
    const motif = res.par ? `${voc.libelle(res.par)} (rattaché à : ${concept.libelle})` : concept.libelle;
    for (const produit of ligne.produits) {
      const q = d.regles.qualificatifs.find((x) => x.ligne === ligne.id && x.sigle === produit.sigle);
      let qualificatif: Piste['qualificatif'] = null;
      if (q) {
        const r = evaluer(q.condition, profil, voc);
        qualificatif = { valeur: r.valeur, manquants: r.valeur === 'inconnu' ? r.feuilles.filter((x) => x.valeur === 'inconnu') : [] };
      } else if (produit.precision) {
        // Qualificatif non encodé : la précision reste à lire, sans conclusion automatique.
        qualificatif = { valeur: 'inconnu', manquants: [{ cle: 'texte', libelle: produit.precision, valeur: 'inconnu' }] };
      }
      pistes.push({
        origine: ligne.tableau,
        ligne_id: ligne.id,
        libelle_ligne: ligne.libelle,
        motif,
        produit,
        qualificatif,
        source_url: ligne.source_url,
        mise_a_jour_affichee: ligne.mise_a_jour_affichee,
      });
    }
  }
  return pistes;
}

export interface ResultatConsultation {
  produits: ResultatProduit[];
  /** Pistes « Vaccination de base » (renvoi au calendrier), regroupées. */
  vaccinationDeBase: Piste[];
  /** Nombre de règles exercées (validées, ou candidates en mode d’essai). */
  reglesExercees: number;
  reglesCandidatesNonExercees: number;
}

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
  for (const r of parFiche.values()) {
    r.evaluations.sort((a, b) => ordreRepere(a.indication.repere) - ordreRepere(b.indication.repere));
    if (r.evaluations.some((e) => e.etat === 'applicable')) r.niveau = 'indication';
    else if (r.evaluations.some((e) => e.etat === 'a_preciser') || r.pistes.some((p) => p.qualificatif?.valeur === 'inconnu'))
      r.niveau = 'a_preciser';
    else r.niveau = 'piste';
  }
  const ordreNiveau = { indication: 0, a_preciser: 1, piste: 2 } as const;
  const produits = [...parFiche.values()].sort(
    (a, b) => ordreNiveau[a.niveau] - ordreNiveau[b.niveau] || a.fiche.sigle.localeCompare(b.fiche.sigle, 'fr'),
  );
  return { produits, vaccinationDeBase, reglesExercees: exercees, reglesCandidatesNonExercees: nonExercees };
}

const ordreRepere = (r: string) => Number(r.replace(/\D/g, '')) || 0;
