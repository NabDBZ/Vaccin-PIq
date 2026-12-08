/**
 * Validation des fichiers rédigés de regles/ (exécutée par l’import et les tests) :
 * références existantes, empreintes de la source, cas d’essai rejoués.
 */
import type {
  Concept,
  Expr,
  FenetreCalendrier,
  Indication,
  LigneCalendrier,
  LigneProfil,
  Profil,
  Qualificatif,
  Regle,
  RegleCompilee,
} from '../contrat/types';
import { conceptsDe, Vocabulaire } from './logique';
import { evaluerRegle } from './moteur';

/** Date de référence fixe pour rejouer les cas d’essai (âges exprimés en unités révolues). */
export const DATE_CAS_ESSAI = '2026-12-07';

export function validerRegles(e: {
  concepts: Concept[];
  regles: Regle[];
  fenetres: FenetreCalendrier[];
  qualificatifs: Qualificatif[];
  indications: Map<string, Indication>;
  lignesProfil: LigneProfil[];
  calendrier: LigneCalendrier[];
}): { erreurs: string[]; avertissements: string[]; regles: RegleCompilee[] } {
  const erreurs: string[] = [];
  const avertissements: string[] = [];
  const ids = new Set<string>();
  for (const c of e.concepts) {
    if (ids.has(c.id)) erreurs.push(`Concept en double : ${c.id}`);
    ids.add(c.id);
  }
  for (const c of e.concepts as (Concept & { demande_si?: string[] })[]) {
    for (const p of c.parents ?? []) if (!ids.has(p)) erreurs.push(`Concept ${c.id} : parent inconnu ${p}`);
    for (const p of c.demande_si ?? []) if (!ids.has(p)) erreurs.push(`Concept ${c.id} : demande_si inconnu ${p}`);
    if (c.ligne_profil && !e.lignesProfil.some((l) => l.id === c.ligne_profil))
      erreurs.push(`Concept ${c.id} : ligne de tableau inconnue ${c.ligne_profil}`);
  }
  const verifierExpr = (ou: string, x: Expr) => {
    for (const c of conceptsDe(x)) if (!ids.has(c)) erreurs.push(`${ou} : concept inconnu « ${c} »`);
  };
  for (const f of e.fenetres) {
    if (!e.calendrier.some((l) => l.id === f.ligne)) erreurs.push(`Fenêtre de calendrier : ligne inconnue ${f.ligne}`);
    verifierExpr(`Fenêtre ${f.ligne}`, f.condition);
  }
  for (const q of e.qualificatifs as (Qualificatif & { fiche?: string })[]) {
    // Ligne d’un tableau transversal ou du calendrier régulier; « * » : toutes les lignes où figure le sigle.
    const lignes = q.ligne === '*' ? [...e.lignesProfil, ...e.calendrier] : [...e.lignesProfil, ...e.calendrier].filter((x) => x.id === q.ligne);
    const produits = lignes.flatMap((l) => l.produits).filter((p) => p.sigle === q.sigle);
    if (!lignes.length) erreurs.push(`Qualificatif : ligne inconnue ${q.ligne}`);
    else if (!produits.length) erreurs.push(`Qualificatif : sigle ${q.sigle} absent de la ligne ${q.ligne}`);
    else if (q.fiche && !produits.some((p) => p.fiches.includes(q.fiche!)))
      erreurs.push(`Qualificatif ${q.ligne}/${q.sigle} : la fiche ${q.fiche} n’est pas reliée à ce sigle`);
    verifierExpr(`Qualificatif ${q.ligne}/${q.sigle}`, q.condition);
  }
  const voc = new Vocabulaire(e.concepts);
  const compilees: RegleCompilee[] = [];
  const idsRegles = new Set<string>();
  for (const r of e.regles) {
    if (idsRegles.has(r.id)) erreurs.push(`Règle en double : ${r.id}`);
    idsRegles.add(r.id);
    const ind = e.indications.get(r.indication);
    if (!ind) {
      erreurs.push(`Règle ${r.id} : indication inconnue ${r.indication}`);
      continue;
    }
    if (ind.code_piq === 'À clarifier') erreurs.push(`Règle ${r.id} : la ligne ${r.indication} a un code à clarifier; aucune règle ne doit la viser.`);
    verifierExpr(`Règle ${r.id}`, r.applicabilite);
    for (const x of r.exceptions ?? []) verifierExpr(`Règle ${r.id} (exception)`, x.expr);
    const source_modifiee = r.empreinte_source !== ind.empreinte;
    if (source_modifiee)
      avertissements.push(`Règle ${r.id} : le texte source de ${r.indication} a changé depuis la rédaction — règle suspendue.`);
    const compilee: RegleCompilee = { ...r, source_modifiee };
    compilees.push(compilee);
    if (source_modifiee) continue;
    if (!r.cas_essai?.length) erreurs.push(`Règle ${r.id} : au moins un cas d’essai est requis.`);
    for (const cas of r.cas_essai ?? []) {
      const profil: Profil = {
        date_reference: DATE_CAS_ESSAI,
        age: { mode: 'age', valeur: cas.age?.valeur ?? null, unite: cas.age?.unite ?? 'ans', date_naissance: null },
        concepts: cas.concepts ?? {},
      };
      const ev = evaluerRegle(compilee, ind, profil, voc);
      if (ev.etat !== cas.attendu)
        erreurs.push(`Règle ${r.id} : cas « ${cas.description} » — obtenu ${ev.etat}, attendu ${cas.attendu}`);
    }
  }
  return { erreurs, avertissements, regles: compilees };
}
