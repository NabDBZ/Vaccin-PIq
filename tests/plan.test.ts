import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { donnees, fiches, lignesTermesInterdits, profil, RACINE } from './aide';
import { consulter, type ResultatConsultation } from '../src/moteur/moteur';
import { Vocabulaire } from '../src/moteur/logique';
import {
  choisirSchema,
  construirePlan,
  planEnTexte,
  reglesPlanDe,
  type DosesRecues,
  type FichierSchemas,
  type PlanVaccinal,
} from '../src/moteur/plan';
import type { Profil, ReglesPlan } from '../src/contrat/types';

const actif = JSON.parse(readFileSync(join(RACINE, 'public/donnees/index.json'), 'utf-8')).active as string;
const schemas = (JSON.parse(readFileSync(join(RACINE, 'public/donnees', actif, 'schemas.json'), 'utf-8')) as FichierSchemas).schemas;
const voc = new Vocabulaire(donnees.regles.concepts);
const REF = '2026-12-10';

/** Résultat minimal (un produit relié au profil par le calendrier) pour isoler le calcul des dates. */
function resultatPour(...ids: string[]): ResultatConsultation {
  return {
    produits: ids.map((id) => ({ fiche: fiches.find((f) => f.id === id)!, pistes: [], evaluations: [], niveau: 'piste' as const })),
    vaccinationDeBase: [],
    reglesExercees: 0,
    reglesCandidatesNonExercees: 0,
  };
}

const reglesPlan = reglesPlanDe(donnees.regles);
type OptionsPlan = { resultat?: ResultatConsultation; semainesGrossesse?: number | null; historiqueInconnu?: boolean; inclureCandidates?: boolean; reglesPlan?: ReglesPlan | null };
function plan(p: Profil, recus: Record<string, DosesRecues> = {}, options: OptionsPlan = {}) {
  const resultat = options.resultat ?? consulter(donnees, p, { modeEssai: true });
  return construirePlan({ resultat, schemas, recus, profil: p, voc, dateReference: p.date_reference, reglesPlan, ...options });
}
const element = (pl: PlanVaccinal, id: string) => {
  const e = pl.elements.find((x) => x.produitId === id);
  if (!e) throw new Error(`élément absent : ${id}`);
  return e;
};
const naissance = (date: string, ref = REF): Profil => ({ date_reference: ref, age: { mode: 'naissance', valeur: null, unite: 'ans', date_naissance: date }, concepts: {} });

describe('Plan : doses reçues et dates indicatives', () => {
  it('1 dose sur 2 reçue le 2026-10-01 : dose 2 à partir du 2026-10-29 (intervalle minimal 4 semaines)', () => {
    const p = profil({ ans: 71, date_reference: '2026-10-10' });
    const pl = plan(p, { 'zona-su': { doses: 1, derniere: '2026-10-01' } }, { resultat: resultatPour('zona-su') });
    const z = element(pl, 'zona-su');
    expect(z.statut).toBe('a_faire');
    expect(z.schema?.id).toBe('zona-su/t1/18-ans-ou-plus');
    expect(z.dosesRestantes).toBe(1);
    expect(z.prochaines).toEqual([
      { numero: 2, aPartirDu: '2026-10-29', moment: null, intervalleLibelle: 'intervalle minimal 4 semaines selon le PIQ' },
    ]);
    expect(planEnTexte(pl)).toContain('Dose 2 à partir du 2026-10-29 (intervalle minimal 4 semaines selon le PIQ)');
  });

  it('dose reçue un 29 février : + 5 mois civils → 29 juillet; + 4 semaines → 28 mars', () => {
    const ha = plan(profil({ ans: 30, date_reference: '2024-03-01' }), { ha: { doses: 1, derniere: '2024-02-29' } }, { resultat: resultatPour('ha') });
    expect(element(ha, 'ha').prochaines[0]).toMatchObject({ numero: 2, aPartirDu: '2024-07-29' });
    const zona = plan(profil({ ans: 71, date_reference: '2024-03-01' }), { 'zona-su': { doses: 1, derniere: '2024-02-29' } }, { resultat: resultatPour('zona-su') });
    expect(element(zona, 'zona-su').prochaines[0].aPartirDu).toBe('2024-03-28');
  });

  it('arrivée sur un jour inexistant : 30 septembre + 5 mois → dernier jour de février (convention de l’âge civil)', () => {
    const p = profil({ ans: 15, date_reference: '2025-10-01' });
    const hb = plan(p, { hb: { doses: 1, derniere: '2025-09-30' } }, { resultat: resultatPour('hb') });
    expect(element(hb, 'hb').schema?.id).toBe('hb/t1/1-a-19-ans');
    expect(element(hb, 'hb').prochaines[0]).toMatchObject({ numero: 2, aPartirDu: '2026-02-28', intervalleLibelle: 'intervalle minimal 5 mois selon le PIQ' });
    const bissextile = plan({ ...p, date_reference: '2023-10-01' }, { hb: { doses: 1, derniere: '2023-09-30' } }, { resultat: resultatPour('hb') });
    expect(element(bissextile, 'hb').prochaines[0].aPartirDu).toBe('2024-02-29');
  });

  it('changement de mois et d’année : 20 décembre + 4 semaines → 17 janvier', () => {
    const pl = plan(profil({ ans: 71, date_reference: '2026-12-21' }), { 'zona-su': { doses: 1, derniere: '2026-12-20' } }, { resultat: resultatPour('zona-su') });
    expect(element(pl, 'zona-su').prochaines[0].aPartirDu).toBe('2027-01-17');
  });

  it('série de 3 doses sans dose reçue : dates enchaînées sur les intervalles minimaux (HB adulte)', () => {
    const pl = plan(profil({ ans: 30, date_reference: REF }), {}, { resultat: resultatPour('hb') });
    expect(element(pl, 'hb').prochaines.map((d) => d.aPartirDu)).toEqual(['2026-12-10', '2027-01-07', '2027-02-04']);
  });

  it('série complète → « reçu », placée après les autres; historique inconnu sans règles du plan → « à vérifier »', () => {
    const p = profil({ ans: 71, date_reference: REF });
    const pl = plan(p, { 'zona-su': { doses: 2, derniere: '2026-01-10' } }, { resultat: resultatPour('zona-su', 'pneu-p', 'hb'), historiqueInconnu: true, reglesPlan: null });
    expect(element(pl, 'zona-su')).toMatchObject({ statut: 'recu_complet', dosesRestantes: 0, prochaines: [] });
    expect(element(pl, 'hb').statut).toBe('a_verifier');
    expect(pl.elements.map((e) => e.statut)).toEqual(['a_verifier', 'a_verifier', 'recu_complet']);
    // Reçu, nombre de doses inconnu → à vérifier.
    expect(element(plan(p, { 'zona-su': { doses: null, derniere: null } }, { resultat: resultatPour('zona-su') }), 'zona-su').statut).toBe('a_verifier');
    // Déclaré complet.
    expect(element(plan(p, { hb: { doses: 1, derniere: null, complet: true } }, { resultat: resultatPour('hb') }), 'hb').statut).toBe('recu_complet');
  });

  it('produit sans schéma extrait : « voir la posologie PIQ » avec la source', () => {
    const pl = plan(profil({ ans: 30, date_reference: REF }), {}, { resultat: resultatPour('tig') });
    const e = element(pl, 'tig');
    expect(e.schema).toBeNull();
    expect(e.prochaines).toEqual([]);
    expect(e.remarques.join(' ')).toContain('Schéma : voir la posologie PIQ');
    expect(e.source.url).toContain('#administration');
  });
});

describe('Plan : profils de référence', () => {
  it('grossesse de 28 semaines (30 ans) : dcaT dès maintenant (26 à 32 semaines), VRS à partir de 32 semaines', () => {
    const p = profil({ ans: 30, date_reference: REF, concepts: { grossesse: 'present' } });
    const pl = plan(p, {}, { semainesGrossesse: 28 });
    const dcat = element(pl, 'dcat-dt');
    expect(dcat.schema?.id).toBe('dcat-dt/dcat-grossesse');
    expect(dcat.statut).toBe('a_faire');
    expect(dcat.pourquoi).toContain('Calendrier : Femme enceinte');
    expect(dcat.prochaines[0]).toMatchObject({ numero: 1, aPartirDu: REF });
    expect(dcat.prochaines[0].moment).toContain('entre 26 et 32 semaines');
    const vrs = element(pl, 'vrs');
    expect(vrs.schema?.id).toBe('vrs/t1/de-32-a-36-semaines-de-grossesse');
    expect(vrs.prochaines[0]).toMatchObject({ numero: 1, aPartirDu: '2027-01-07' }); // + 4 semaines
    expect(element(pl, 'inf-injectable').schema?.id).toBe('inf-injectable/t1/9-ans-ou-plus');
    expect(element(pl, 'covid-19').schema?.id).toBe('covid-19/t2/12-ans-et-plus');
    // Semaine de grossesse inconnue : la dose VRS reste sans date (hors visites).
    const sansSemaine = plan(p);
    expect(element(sansSemaine, 'vrs').prochaines[0].aPartirDu).toBeNull();
    // dcaT reçu antérieurement : à reprendre à chaque grossesse, jamais « complet » d’office.
    const dejaRecu = plan(p, { 'dcat-dt': { doses: 1, derniere: '2022-05-01' } }, { semainesGrossesse: 28 });
    expect(element(dejaRecu, 'dcat-dt').statut).not.toBe('recu_complet');
    expect(element(dejaRecu, 'dcat-dt').remarques.join(' ')).toContain('à chaque grossesse');
  });

  it('67 ans, Zona-SU : 1 dose reçue l’an dernier → dose 2 dès la date de référence, intervalle recommandé dépassé signalé', () => {
    const p = profil({ ans: 67, date_reference: REF });
    const pl = plan(p, { 'zona-su': { doses: 1, derniere: '2025-11-15' } });
    const z = element(pl, 'zona-su');
    expect(z.statut).toBe('a_faire');
    expect(z.dosesRestantes).toBe(1);
    expect(z.prochaines).toEqual([{ numero: 2, aPartirDu: REF, moment: null, intervalleLibelle: 'intervalle minimal 4 semaines selon le PIQ' }]);
    expect(z.remarques.some((r) => r.includes('2 à 12 mois') && r.includes('dépassé'))).toBe(true);
  });

  it('nourrisson de 2 mois : calendrier régulier, doses regroupées par visite', () => {
    const p = naissance('2026-10-10');
    const pl = plan(p);
    const hexa = element(pl, 'dcat-hb-vpi-hib');
    expect(hexa.schema?.id).toBe('dcat-hb-vpi-hib/hexavalent-2-et-4-mois');
    // v5 : les doses suivent les repères du calendrier régulier (2 mois, 4 mois, 1 an), pas les intervalles minimaux.
    expect(hexa.prochaines.map((d) => d.aPartirDu)).toEqual([REF, '2027-02-10', '2027-10-10']);
    expect(hexa.prochaines.map((d) => d.repere)).toEqual(['2 mois', '4 mois', '1 an']);
    expect(hexa.prochaines.map((d) => d.vaccin)).toEqual(['DCaT-HB-VPI-Hib', 'DCaT-HB-VPI-Hib', 'DCaT-VPI-Hib']);
    const pneu = element(pl, 'pneu-c');
    expect(pneu.schema?.id).toBe('pneu-c/bonne-sante-2-4-mois-et-1-an');
    expect(pneu.prochaines.map((d) => d.aPartirDu)).toEqual([REF, '2027-02-10', '2027-10-10']);
    expect(element(pl, 'rota').prochaines.map((d) => d.aPartirDu)).toEqual([REF, '2027-02-10']);
    for (const id of ['dcat-hb-vpi-hib', 'pneu-c', 'rota']) {
      expect(element(pl, id).statut).toBe('a_faire');
      expect(element(pl, id).pourquoi).toContain('Calendrier : 2 mois');
    }
    const v1 = pl.visites[0];
    expect(v1.date).toBe(REF);
    expect(v1.doses.map((d) => d.produitId)).toEqual(expect.arrayContaining(['dcat-hb-vpi-hib', 'pneu-c', 'rota']));
    expect(pl.visites.find((v) => v.date === '2027-02-10')?.doses.map((d) => d.produitId)).toEqual(expect.arrayContaining(['dcat-hb-vpi-hib', 'pneu-c', 'rota']));
    // Visites triées par date, numérotées.
    expect(pl.visites.map((v) => v.date)).toEqual([...pl.visites.map((v) => v.date)].sort());
    expect(pl.visites.map((v) => v.numero)).toEqual(pl.visites.map((_, i) => i + 1));
  });

  it('âge minimal : la 1re dose n’est jamais placée avant l’âge minimal (DCaT-HB-VPI-Hib, nourrisson de 3 semaines)', () => {
    const p = naissance('2026-11-19');
    const pl = plan(p, {}, { resultat: resultatPour('dcat-hb-vpi-hib') });
    // Repère du calendrier (2 mois, 4 mois), qui suit l’âge minimal de 6 semaines.
    expect(element(pl, 'dcat-hb-vpi-hib').prochaines.map((d) => d.aPartirDu)).toEqual(['2027-01-19', '2027-03-19', '2027-11-19']);
    expect(element(pl, 'dcat-hb-vpi-hib').prochaines[0].intervalleLibelle).toBe('repère du calendrier régulier : 2 mois');
  });

  it('ordre : à faire, à préciser, après la grossesse, à vérifier, inclus, reçus', () => {
    const pl = plan(profil({ ans: 30, date_reference: REF, concepts: { grossesse: 'present' } }), { 'covid-19': { doses: 2, derniere: '2026-11-01', complet: true } }, { semainesGrossesse: 28 });
    const ordre = { a_faire: 0, a_preciser: 1, reporte: 2, a_verifier: 3, inclus: 4, recu_complet: 5 } as const;
    const rangs = pl.elements.map((e) => ordre[e.statut]);
    expect(rangs).toEqual([...rangs].sort((a, b) => a - b));
    expect(pl.elements.at(-1)?.produitId).toBe('covid-19');
  });

  it('sans les règles candidates : seuls les éléments reliés autrement restent (calendrier, tableaux)', () => {
    const p = profil({ ans: 30, date_reference: REF, concepts: { grossesse: 'present' } });
    const pl = plan(p, {}, { inclureCandidates: false, semainesGrossesse: 28 });
    expect(pl.elements.map((e) => e.produitId)).toContain('dcat-dt');
    for (const e of pl.elements) expect(e.pourquoi.length + (e.regleCandidate ? 0 : 1)).toBeGreaterThan(0);
    expect(pl.elements.length).toBeLessThan(plan(p, {}, { semainesGrossesse: 28 }).elements.length);
  });
});

describe('Plan : choix du schéma', () => {
  it('le contexte le plus précis l’emporte; un contexte plus précis encore inconnu reste « autre schéma possible »', () => {
    const p30 = profil({ ans: 30, date_reference: REF });
    const vph = choisirSchema(schemas, 'vph', p30, voc);
    expect(vph.schema?.id).toBe('vph/t1/21-ans-et-plus');
    expect(vph.alternatives.map((s) => s.id)).toContain('vph/immunodeprimes-21-ans-et-plus');
    const vphImmuno = choisirSchema(schemas, 'vph', { ...p30, concepts: { immunodepression: 'present' } }, voc);
    expect(vphImmuno.schema?.id).toBe('vph/immunodeprimes-21-ans-et-plus');
    // VIH : rattaché à l’immunodépression par le vocabulaire.
    expect(choisirSchema(schemas, 'vph', { ...p30, concepts: { vih: 'present' } }, voc).schema?.id).toBe('vph/immunodeprimes-21-ans-et-plus');
  });
  it('deux schémas également précis → ambigu, aucun choix d’office (DCaT-HB-VPI-Hib à 13 mois)', () => {
    const c = choisirSchema(schemas, 'dcat-hb-vpi-hib', naissance('2025-11-10'), voc);
    expect(c.ambigu).toBe(true);
    expect(c.schema).toBeNull();
    expect(c.candidats.map((s) => s.id).sort()).toEqual(['dcat-hb-vpi-hib/hexavalent-2-et-4-mois', 'dcat-hb-vpi-hib/pentavalent-1-an']);
  });
  it('une précision non encodée empêche le choix d’office (COVID-19 immunodéprimé jamais vacciné)', () => {
    const c = choisirSchema(schemas, 'covid-19', profil({ ans: 40, date_reference: REF, concepts: { immunodepression: 'present' } }), voc);
    expect(c.schema?.id).toBe('covid-19/t2/12-ans-et-plus');
    expect(c.candidats.map((s) => s.id)).toContain('covid-19/12-ans-et-plus-immunodeprimes-jamais-vaccines');
  });
  it('âge hors de tous les contextes → aucun schéma', () => {
    expect(choisirSchema(schemas, 'zona-su', profil({ ans: 10, date_reference: REF }), voc).schema).toBeNull();
  });
});

describe('Plan en texte', () => {
  const textes = [
    planEnTexte(plan(profil({ ans: 30, date_reference: REF, concepts: { grossesse: 'present' } }), {}, { semainesGrossesse: 28 })),
    planEnTexte(plan(profil({ ans: 67, date_reference: REF }), { 'zona-su': { doses: 1, derniere: '2025-11-15' } })),
    planEnTexte(plan(naissance('2026-10-10'))),
    planEnTexte(plan(profil({ ans: 30, date_reference: REF }), {}, { resultat: resultatPour('tig', 'rage', 'ac-vrs', 'men-b', 'covid-19') })),
  ];
  it('« à administrer » seulement pour la lettre G d’un élément à faire (décision du client du 10 décembre 2026)', () => {
    for (const t of textes) expect(lignesTermesInterdits(t)).toEqual([]);
    expect(textes.some((t) => /Code G \(À administrer — gratuit\)/.test(t))).toBe(true);
  });
  it('porte l’avertissement, la source et le regroupement par visite', () => {
    const t = textes[2];
    expect(t).toContain('Plan indicatif selon le PIQ');
    expect(t).toMatch(/Source : .*https:\/\/msss\.gouv\.qc\.ca\//);
    expect(t).toContain('Visite 1 (à partir du 2026-12-10)');
    expect(t).toContain('Dose 3 à partir du 2027-10-10');
  });
});
