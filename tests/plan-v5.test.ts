/**
 * Corrections du moteur v5 (agent E) : grossesse, vaccins combinés, repères du calendrier,
 * statut vaccinal non prouvé, intervalles non consécutifs, code unique, recherche, semaines de grossesse.
 * Chaque comportement est vérifié contre l’extrait du PIQ qui le justifie.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { donnees, fiches, passages, profil, RACINE } from './aide';
import { consulter, type ResultatConsultation } from '../src/moteur/moteur';
import { estCritereNie, Vocabulaire } from '../src/moteur/logique';
import {
  construirePlan,
  conduiteStatutNonProuve,
  lireDuree,
  planEnTexte,
  reglesPlanDe,
  reperesDuContexte,
  type DosesRecues,
  type FichierSchemas,
  type PlanVaccinal,
  type SchemaDoses,
} from '../src/moteur/plan';
import { calendrierPourProfil } from '../src/moteur/synthese';
import { deductionsSemaines } from '../src/moteur/questionnaire';
import { fichesCorrespondantes, informationsConditions, INFORMATIONS_CONDITIONS, rechercherConcepts } from '../src/moteur/recherche';
import { normaliserBlancs } from '../src/moteur/normaliser';
import type { CitationPIQ, Profil } from '../src/contrat/types';

const actif = JSON.parse(readFileSync(join(RACINE, 'public/donnees/index.json'), 'utf-8')).active as string;
const schemas = (JSON.parse(readFileSync(join(RACINE, 'public/donnees', actif, 'schemas.json'), 'utf-8')) as FichierSchemas).schemas;
const voc = new Vocabulaire(donnees.regles.concepts);
const rp = reglesPlanDe(donnees.regles)!;
const REF = '2026-12-10';

function plan(p: Profil, recus: Record<string, DosesRecues> = {}, o: { resultat?: ResultatConsultation; semainesGrossesse?: number | null; historiqueInconnu?: boolean } = {}) {
  const resultat = o.resultat ?? consulter(donnees, p, { modeEssai: true });
  return construirePlan({ resultat, schemas, recus, profil: p, voc, dateReference: p.date_reference, reglesPlan: rp, ...o });
}
const el = (pl: PlanVaccinal, id: string) => {
  const e = pl.elements.find((x) => x.produitId === id);
  if (!e) throw new Error(`élément absent : ${id}`);
  return e;
};
const resultatPour = (...ids: string[]): ResultatConsultation => ({
  produits: ids.map((id) => ({ fiche: fiches.find((f) => f.id === id)!, pistes: [], evaluations: [], niveau: 'piste' as const })),
  vaccinationDeBase: [],
  reglesExercees: 0,
  reglesCandidatesNonExercees: 0,
});
const texte = (id: string) => normaliserBlancs(passages().find((p) => p.id === id)?.texte ?? '');
const citee = (c: CitationPIQ) => expect(texte(c.passage_id)).toContain(normaliserBlancs(c.extrait));
const naissance = (date: string): Profil => ({ date_reference: REF, age: { mode: 'naissance', valeur: null, unite: 'ans', date_naissance: date }, concepts: {} });

describe('Règles du plan (regles/plan.json) publiées dans regles.json', () => {
  it('présentes, avec chaque extrait mot pour mot dans son passage et l’adresse officielle', () => {
    expect(rp).toBeTruthy();
    const toutes: CitationPIQ[] = [
      ...rp.grossesse.map((g) => g.citation),
      ...rp.combines.flatMap((c) => c.couvre.map((m) => m.citation)),
      ...rp.statut_non_prouve.conduites.map((c) => c.citation),
      rp.statut_non_prouve.calendrier_adultes.citation,
      rp.statut_non_prouve.renvoi_enfants,
      ...rp.statut_non_prouve.calendrier_adultes.produits.flatMap((p) => p.citations),
    ];
    expect(toutes.length).toBeGreaterThan(25);
    for (const c of toutes) {
      citee(c);
      expect(c.url).toMatch(/^https:\/\/msss\.gouv\.qc\.ca\//);
    }
  });
  it('repères du calendrier du nourrisson tirés de tableaux.json (2 mois, 4 mois, 1 an…)', () => {
    const r = Object.fromEntries((rp.reperes_calendrier ?? []).map((x) => [x.fiche, x.reperes.map((y) => y.libelle)]));
    expect(r['dcat-hb-vpi-hib']).toEqual(['2 mois', '4 mois', '1 an']);
    expect(r['rota']).toEqual(['2 mois', '4 mois']);
    expect(r['rro-var']).toEqual(['1 an', '18 mois']);
  });
});

describe('Correction 2 — grossesse : conduite écrite dans chaque fiche', () => {
  const enceinte = (ans: number) => profil({ ans, date_reference: REF, concepts: { grossesse: 'present', grossesse_13_semaines_plus: 'present' } });

  it('VPH chez une femme enceinte de 20 ans : « Après la grossesse », sans dose, avec la citation de la fiche', () => {
    const pl = plan(enceinte(20), {}, { semainesGrossesse: 20 });
    const vph = el(pl, 'vph');
    expect(vph.statut).toBe('reporte');
    expect(vph.prochaines).toEqual([]);
    expect(vph.motifStatut).toBe('Après la grossesse');
    expect(vph.citationReport).toContain('les doses manquantes lui seront administrées après l’accouchement');
    expect(vph.citations?.[0].passage_id).toBe('piq-vaccins__vph-vaccin-contre-les-virus-du-papillome-humain~5');
    // Jamais dans les visites.
    expect(pl.visites.flatMap((v) => v.doses).some((d) => d.produitId === 'vph')).toBe(false);
    expect(planEnTexte(pl)).toContain('Après la grossesse (');
  });

  it('sans grossesse, le VPH n’est pas reporté', () => {
    const pl = plan(profil({ ans: 20, date_reference: REF }));
    expect(el(pl, 'vph').statut).not.toBe('reporte');
  });

  it('vaccins vivants (RRO, Var) et Zona-SU reportés; dcaT, grippe et COVID-19 inchangés (la fiche ne dit rien)', () => {
    const pl = plan(enceinte(30), {}, { semainesGrossesse: 28, resultat: resultatPour('rro', 'var', 'zona-su', 'dcat-dt', 'inf-injectable', 'covid-19') });
    for (const id of ['rro', 'var', 'zona-su']) expect(el(pl, id).statut).toBe('reporte');
    for (const id of ['dcat-dt', 'inf-injectable', 'covid-19']) {
      expect(el(pl, id).statut).toBe('a_faire');
      expect(el(pl, id).citations).toBeUndefined();
    }
  });

  it('précaution (Chik, Variole) : à préciser, avec l’extrait', () => {
    const pl = plan(enceinte(30), {}, { resultat: resultatPour('chik', 'variole') });
    for (const id of ['chik', 'variole']) {
      expect(el(pl, id).statut).toBe('a_preciser');
      expect(el(pl, id).remarques[0]).toMatch(/^Grossesse : précaution selon la fiche/);
    }
  });

  it('grossesse inconnue : rien n’est reporté', () => {
    const pl = plan(profil({ ans: 30, date_reference: REF }), {}, { resultat: resultatPour('rro') });
    expect(el(pl, 'rro').statut).toBe('a_faire');
  });
});

describe('Correction 3 — nourrisson de 2 mois : combinés et repères du calendrier', () => {
  const p = naissance('2026-10-10');

  it('HB et Hib « inclus dans DCaT-HB-VPI-Hib », avec la citation, hors visites', () => {
    const pl = plan(p);
    for (const id of ['hb', 'hib']) {
      const e = el(pl, id);
      expect(e.statut).toBe('inclus');
      expect(e.inclusDans).toBe('DCaT-HB-VPI-Hib');
      expect(e.prochaines).toEqual([]);
      expect(e.citations?.length).toBe(1);
    }
    const doses = pl.visites.flatMap((v) => v.doses.map((d) => d.produitId));
    expect(doses).not.toContain('hb');
    expect(doses).not.toContain('hib');
    expect(doses).toContain('dcat-hb-vpi-hib');
  });

  it('HB reste « à faire » si une indication propre s’applique (mère porteuse de l’hépatite B)', () => {
    const pl = plan({ ...p, concepts: { mere_aghbs_positive: 'present' } });
    expect(el(pl, 'hb').statut).not.toBe('inclus');
  });

  it('doses aux repères 2 mois, 4 mois et 1 an, pas aux intervalles minimaux', () => {
    const pl = plan(p);
    // v6 (agent H) : tous les repères du calendrier régulier importé, y compris DCaT-VPI-Hib à 1 an.
    expect(el(pl, 'dcat-hb-vpi-hib').prochaines.map((d) => [d.aPartirDu, d.moment])).toEqual([
      [REF, '2 mois (calendrier régulier) : DCaT-HB-VPI-Hib'],
      ['2027-02-10', '4 mois (calendrier régulier) : DCaT-HB-VPI-Hib'],
      ['2027-10-10', '1 an (calendrier régulier) : DCaT-VPI-Hib'],
    ]);
    expect(el(pl, 'pneu-c').prochaines.map((d) => d.aPartirDu)).toEqual([REF, '2027-02-10', '2027-10-10']);
    expect(el(pl, 'rota').prochaines.map((d) => d.moment)).toEqual(['2 mois (calendrier régulier)', '4 mois (calendrier régulier)']);
  });

  it('rattrapage (6 mois, aucune dose) : l’intervalle minimal reprend la main une fois le repère dépassé', () => {
    const pl = plan(naissance('2026-06-10'));
    const d = el(pl, 'dcat-hb-vpi-hib').prochaines;
    expect(d[0].aPartirDu).toBe(REF);
    expect(d[1].aPartirDu).toBe('2027-01-07'); // + 4 semaines (minimal), repère de 4 mois dépassé
  });

  it('repères lus dans le contexte du schéma', () => {
    expect(reperesDuContexte('Personnes en bonne santé : 2, 4 mois et 1 an (primovaccination)')?.map((r) => r.libelle)).toEqual(['2 mois', '4 mois', '1 an']);
    expect(reperesDuContexte('DCaT-HB-VPI-Hib : 2 mois et 4 mois')?.map((r) => r.libelle)).toEqual(['2 mois', '4 mois']);
    expect(reperesDuContexte('2, 4, 6 mois')?.map((r) => r.valeur)).toEqual([2, 4, 6]);
    expect(reperesDuContexte('6 à 19 semaines')).toBeNull();
    expect(reperesDuContexte('≥ 1 an')).toBeNull();
  });

  it('Ac-VRS : le calendrier ne dit plus « âge dépassé » quand la fiche le prévoit encore (même source que le plan)', () => {
    const r = calendrierPourProfil(donnees, p, voc).find((x) => x.ligne.id === 'calendrier-01')!;
    expect(r.statut).toBe('situation');
    expect(r.prolongement?.[0]).toMatchObject({ fiche: 'ac-vrs' });
    expect(el(plan(p), 'ac-vrs').statut).toBe('a_preciser');
    // À 3 ans, la fiche ne le prévoit plus : âge dépassé.
    const r3 = calendrierPourProfil(donnees, profil({ ans: 3, date_reference: REF }), voc).find((x) => x.ligne.id === 'calendrier-01')!;
    expect(r3.statut).toBe('passe');
  });
});

describe('Correction 4 — statut vaccinal non prouvé (préposée de 45 ans en CHSLD, sans carnet)', () => {
  const preposee = profil({ ans: 45, date_reference: REF, concepts: { travailleur_sante: 'present' } });

  it('conduite « amorcer » de la rubrique, selon l’âge et le travail en santé', () => {
    expect(conduiteStatutNonProuve(rp, preposee, voc)?.id).toBe('18-ans-et-plus-sante');
    expect(conduiteStatutNonProuve(rp, profil({ ans: 45, date_reference: REF }), voc)?.id).toBe('18-ans-et-plus-antecedents-inconnus');
    expect(conduiteStatutNonProuve(rp, profil({ ans: 8, date_reference: REF }), voc)?.id).toBe('moins-de-18-ans');
  });

  it('RRO (2 doses, née depuis 1980), Var (2 doses) et dcaT/dT (3 visites) « à faire », motif et citation', () => {
    const pl = plan(preposee, {}, { historiqueInconnu: true });
    const rro = el(pl, 'rro');
    expect(rro).toMatchObject({ statut: 'a_faire', amorcer: true, motifStatut: 'Statut vaccinal non prouvé', dosesRestantes: 2 });
    expect(rro.pourquoi[0]).toBe('Statut vaccinal non prouvé');
    expect(rro.prochaines.map((d) => d.aPartirDu)).toEqual([REF, '2027-01-07']);
    expect(rro.citations?.map((c) => c.passage_id)).toContain('piq-calendriers-de-vaccination__personnes-qui-ne-peuvent-pas-prouver-leur-statut-vaccinal~2');
    expect(el(pl, 'var')).toMatchObject({ statut: 'a_faire', amorcer: true, dosesRestantes: 2 });
    const dt = el(pl, 'dcat-dt');
    expect(dt.statut).toBe('a_faire');
    expect(dt.prochaines.map((d) => d.aPartirDu)).toEqual([REF, '2027-01-07', '2027-07-07']);
    expect(dt.prochaines[0].moment).toContain('dcaT');
    // Plus aucun « à vérifier » : la rubrique demande d’amorcer.
    expect(pl.elements.some((e) => e.statut === 'a_verifier')).toBe(false);
    expect(pl.visites[0].doses.map((d) => d.produitId)).toEqual(expect.arrayContaining(['rro', 'var', 'dcat-dt']));
  });

  it('protégée contre la rougeole ou la varicelle : RRO ou Var non ajoutés', () => {
    const pl = plan({ ...preposee, concepts: { ...preposee.concepts, protege_rro: 'present', protege_varicelle: 'present' } }, {}, { historiqueInconnu: true });
    expect(pl.elements.find((e) => e.produitId === 'rro' && e.amorcer)).toBeUndefined();
    expect(pl.elements.find((e) => e.produitId === 'var' && e.amorcer)).toBeUndefined();
  });

  it('née entre 1970 et 1979 : 1 dose de RRO, 2 si travail en santé', () => {
    const p = profil({ ans: 52, date_reference: REF });
    expect(el(plan(p, {}, { historiqueInconnu: true }), 'rro').dosesRestantes).toBe(1);
    expect(el(plan({ ...p, concepts: { travailleur_sante: 'present' } }, {}, { historiqueInconnu: true }), 'rro').dosesRestantes).toBe(2);
  });

  it('enceinte et sans preuve : RRO et Var après la grossesse', () => {
    const pl = plan({ ...preposee, concepts: { ...preposee.concepts, grossesse: 'present' } }, {}, { historiqueInconnu: true });
    expect(el(pl, 'rro').statut).toBe('reporte');
    expect(el(pl, 'var').statut).toBe('reporte');
  });

  it('sans historique inconnu : rien n’est ajouté', () => {
    const pl = plan(preposee);
    expect(pl.elements.some((e) => e.amorcer)).toBe(false);
  });
});

describe('Correction 5 — intervalles non consécutifs', () => {
  const base = schemas.find((s) => s.id === 'hb/t1/20-ans-et-plus')!;
  const schema: SchemaDoses = {
    ...base,
    id: 'essai/non-consecutif',
    produit_id: 'hb',
    intervalles: [
      ...base.intervalles,
      { de: 1, a: 3, recommande: null, minimal: { min: lireDuree('16 semaines')!, max: null, libelle: '16 semaines' }, libelles: ['essai'] },
    ],
  };
  it('la 3e dose respecte le plus contraignant : 2e + 4 semaines ou 1re + 16 semaines', () => {
    const p = profil({ ans: 30, date_reference: REF });
    const pl = construirePlan({ resultat: resultatPour('hb'), schemas: [schema], recus: {}, profil: p, voc, dateReference: REF });
    const d = el(pl, 'hb').prochaines;
    expect(d.map((x) => x.aPartirDu)).toEqual([REF, '2027-01-07', '2027-04-01']);
    expect(d[2].intervalleLibelle).toContain('depuis la dose 1');
  });
  it('HB adulte (texte du PIQ) : 4 semaines entre les doses, aucune règle 1re → 3e', () => {
    const pl = plan(profil({ ans: 30, date_reference: REF }), {}, { resultat: resultatPour('hb') });
    expect(el(pl, 'hb').prochaines.map((d) => d.aPartirDu)).toEqual([REF, '2027-01-07', '2027-02-04']);
  });
  it('HB nourrisson (texte du PIQ) : 8 semaines entre la 2e et la 3e dose', () => {
    const s = schemas.find((x) => x.id === 'hb/t1/moins-de-1-an')!;
    const pl = construirePlan({ resultat: resultatPour('hb'), schemas: [s], recus: {}, profil: naissance('2026-10-10'), voc, dateReference: REF });
    const d = el(pl, 'hb').prochaines;
    expect(d.map((x) => x.aPartirDu)).toEqual([REF, '2027-01-07', '2027-03-04']);
  });
});

describe('Correction 6 — code unique et HB sans facteur de risque', () => {
  const profils = [
    profil({ ans: 67, date_reference: REF, concepts: { diabete: 'present' } }),
    profil({ ans: 30, date_reference: REF, concepts: { grossesse: 'present' } }),
    naissance('2026-10-10'),
    profil({ ans: 45, date_reference: REF, concepts: { travailleur_sante: 'present', travailleur_sante_risque_sang: 'present' } }),
  ];
  it('jamais de code mélangé (« G/R/A ») : une seule lettre, celle d’une ligne applicable', () => {
    for (const p of profils) {
      const r = consulter(donnees, p, { modeEssai: true });
      for (const e of plan(p).elements) {
        if (e.code === null) continue;
        expect(e.code).toMatch(/^[GRA]$/);
        if (e.amorcer) continue;
        const ev = r.produits.find((x) => x.fiche.id === e.produitId)!.evaluations.find((x) => x.indication.repere === e.ligneCode)!;
        expect(ev.etat).toBe('applicable');
        expect(ev.indication.code_piq).toBe(e.code);
      }
    }
  });
  it('HB à 67 ans avec diabète : à préciser, sans code, sans motif tiré d’une exclusion non remplie', () => {
    const p = profils[0];
    const hb = el(plan(p), 'hb');
    expect(hb.statut).toBe('a_preciser');
    expect(hb.code).toBeNull();
    expect(hb.pourquoi.join(' ')).not.toMatch(/Exclusion/);
    const r = consulter(donnees, p, { modeEssai: true }).produits.find((x) => x.fiche.id === 'hb')!;
    for (const e of r.evaluations) if (e.etat !== 'applicable') expect(e.satisfaits.some(estCritereNie)).toBe(false);
  });
  it('travailleuse exposée au sang : HB code de la ligne applicable', () => {
    const hb = el(plan(profils[3]), 'hb');
    expect(hb.statut).toBe('a_faire');
    expect(hb.code).toMatch(/^[GRA]$/);
    expect(hb.ligneCode).toMatch(/^L\d+$/);
  });
});

describe('Correction 7 — recherche : tabac, zona, préposée, carnet', () => {
  it('« tabac », « fumeur », « tabagisme » : information citée, pas une condition cochable', () => {
    for (const t of ['tabac', 'fumeur', 'Tabagisme', 'il fume']) {
      const i = informationsConditions(t);
      expect(i.map((x) => x.id)).toEqual(['tabagisme']);
      expect(i[0].texte).toContain('Le tabagisme n’est pas, à lui seul, une indication de vaccination dans le PIQ');
    }
    expect(rechercherConcepts(donnees.regles.concepts, 'tabac')).toEqual([]);
  });
  it('les extraits cités figurent dans leur passage', () => {
    for (const i of INFORMATIONS_CONDITIONS) if (i.citation) citee(i.citation);
  });
  it('« zona » → Zona-SU (ajout au plan et accès direct)', () => {
    expect(informationsConditions('zona')[0].action).toEqual({ type: 'ajouter_vaccin', fiche: 'zona-su' });
    expect(fichesCorrespondantes(fiches, 'zona').map((f) => f.id)).toContain('zona-su');
  });
  it('« préposée » → Travailleur de la santé; « pas de carnet » → historique inconnu', () => {
    expect(rechercherConcepts(donnees.regles.concepts, 'préposée')[0]?.id).toBe('travailleur_sante');
    expect(informationsConditions('pas de carnet')[0].action).toEqual({ type: 'historique_inconnu' });
    expect(informationsConditions('carnet')[0].id).toBe('statut-non-prouve');
  });
});

describe('Correction 8 — semaines de grossesse', () => {
  it('deductionsSemaines : 13 semaines et plus, 32 à 36 semaines', () => {
    expect(deductionsSemaines(10)).toEqual({ grossesse: 'present', grossesse_13_semaines_plus: 'absent', grossesse_32_36_semaines: 'absent' });
    expect(deductionsSemaines(13)).toMatchObject({ grossesse_13_semaines_plus: 'present', grossesse_32_36_semaines: 'absent' });
    expect(deductionsSemaines(32)).toMatchObject({ grossesse_13_semaines_plus: 'present', grossesse_32_36_semaines: 'present' });
    expect(deductionsSemaines(36)).toMatchObject({ grossesse_32_36_semaines: 'present' });
    // Après 36 semaines : rien n’est déduit pour la période du VRS (décision en attente).
    expect(deductionsSemaines(37)).not.toHaveProperty('grossesse_32_36_semaines');
    for (const x of [null, undefined, -1, 46, 12.5, Number.NaN]) expect(deductionsSemaines(x as number)).toEqual({});
  });
  it('le plan utilise le nombre entier de semaines (VRS à 32 semaines : 31 → + 1 semaine)', () => {
    const p = profil({ ans: 30, date_reference: REF, concepts: { grossesse: 'present', ...deductionsSemaines(31) } });
    const vrs = el(plan(p, {}, { semainesGrossesse: 31 }), 'vrs');
    expect(vrs.prochaines[0].aPartirDu).toBe('2026-12-17');
  });
});
