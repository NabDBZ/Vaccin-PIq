import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { edition, fiches, passages, RACINE } from './aide';
import { normaliser, normaliserBlancs } from '../src/moteur/normaliser';
import { JOURS_PAR_UNITE, type Duree, type FichierSchemas, type Intervalle, type SchemaDoses } from '../src/moteur/plan';
import { extraireSchemas, lireIntervalle } from '../scripts/extraire-schemas';

const actif = JSON.parse(readFileSync(join(RACINE, 'public/donnees/index.json'), 'utf-8')).active as string;
const brut = readFileSync(join(RACINE, 'public/donnees', actif, 'schemas.json'), 'utf-8');
const fichier = JSON.parse(brut) as FichierSchemas;
const schemas = fichier.schemas;
const parId = (id: string) => {
  const s = schemas.find((x) => x.id === id);
  if (!s) throw new Error(`schéma introuvable : ${id}`);
  return s;
};
const norm = (s: string) =>
  normaliserBlancs(normaliser(s))
    .replace(/\s*([:;,.])\s*/g, '$1 ')
    .replace(/\s+([)\]])/g, '$1')
    .replace(/([([])\s+/g, '$1')
    .trim();
const texteDuPassage = (id: string) => norm(passages().find((p) => p.id === id)!.texte);
/** La citation figure mot pour mot (à la casse, aux accents et aux blancs près) dans le passage. */
const cite = (s: SchemaDoses, citation: string) => expect(texteDuPassage(s.source.passage_id)).toContain(norm(citation));

const durees = (s: SchemaDoses): Duree[] => {
  const d: Duree[] = [];
  const ajout = (i: Intervalle | null) => i && d.push(i.min, ...(i.max ? [i.max] : []));
  for (const i of s.intervalles) (ajout(i.recommande), ajout(i.minimal));
  if (s.intervalle_depuis_derniere_dose) (ajout(s.intervalle_depuis_derniere_dose.recommande), ajout(s.intervalle_depuis_derniere_dose.minimal));
  for (const r of s.rappels) ajout(r.intervalle);
  if (s.age_minimal) d.push(s.age_minimal);
  for (const a of s.ages_minimaux_doses ?? []) if (a) d.push(a);
  return d;
};

describe('Schémas de doses : fichier et reproductibilité', () => {
  it('schemas.json est listé dans edition.json avec son empreinte', () => {
    const f = (edition as unknown as { fichiers: { nom: string; sha256: string }[] }).fichiers.find((x) => x.nom === 'schemas.json');
    expect(f?.sha256).toBe(createHash('sha256').update(brut).digest('hex'));
  });
  it('l’extraction est reproductible (même contenu que le fichier publié)', () => {
    expect(JSON.stringify(extraireSchemas(actif).fichier)).toBe(brut);
  });
  it('chaque fiche a au moins un schéma (au pire « aucune » avec la source à consulter)', () => {
    for (const f of fiches) expect(schemas.some((s) => s.produit_id === f.id), f.id).toBe(true);
    const aucune = schemas.filter((s) => s.confiance === 'aucune');
    for (const s of aucune) {
      expect(s.doses).toBeNull();
      expect(s.source.url).toMatch(/^https:\/\/msss\.gouv\.qc\.ca\//);
    }
    expect(fichier.totaux.produits_sans_schema).toEqual(aucune.map((s) => s.produit_id).sort());
  });
  it('les produits les plus fréquents ont un schéma exploitable', () => {
    const requis = [
      'inf-injectable', 'vrs', 'covid-19', 'dcat-dt', 'zona-su', 'pneu-c', 'pneu-p', 'hb', 'ha', 'hahb', 'vph', 'rro', 'var',
      'men-c-acwy', 'men-b', 'dcat-hb-vpi-hib', 'rota', 'rro-var', 'ac-vrs', 'hib', 'vpi',
    ];
    for (const id of requis) expect(schemas.some((s) => s.produit_id === id && s.confiance !== 'aucune'), id).toBe(true);
    // dcaT et dT (même fiche) sont distingués par le champ « vaccin ».
    expect(new Set(schemas.filter((s) => s.produit_id === 'dcat-dt').map((s) => s.vaccin))).toEqual(new Set(['dcaT-VPI', 'dT', 'dcaT']));
  });
  it('les totaux par confiance correspondent au contenu', () => {
    const n = { haute: 0, moyenne: 0, faible: 0, aucune: 0 };
    for (const s of schemas) n[s.confiance]++;
    expect(fichier.totaux.par_confiance).toEqual(n);
    expect(n.haute).toBeGreaterThan(30);
  });
});

describe('Schémas de doses : cohérence de chaque schéma', () => {
  const exploitables = schemas.filter((s) => s.confiance !== 'aucune');
  it('identifiants uniques', () => expect(new Set(schemas.map((s) => s.id)).size).toBe(schemas.length));
  for (const s of exploitables) {
    it(`${s.id}`, () => {
      // Doses ≥ 1 (ou null si variable, avec le libellé d’origine).
      if (s.doses !== null) expect(Number.isInteger(s.doses) && s.doses >= 1).toBe(true);
      else expect(s.doses_libelle).toBeTruthy();
      // Intervalles : paires consécutives, durées > 0, unité convertie selon la règle, minimal ≤ recommandé.
      for (const i of s.intervalles) {
        expect(i.a).toBe(i.de + 1);
        if (s.doses !== null) expect(i.a).toBeLessThanOrEqual(s.doses);
        if (i.minimal && i.recommande) expect(i.minimal.min.jours).toBeLessThanOrEqual(i.recommande.min.jours);
      }
      for (const d of durees(s)) {
        expect(d.valeur).toBeGreaterThan(0);
        expect(['jours', 'semaines', 'mois', 'ans']).toContain(d.unite);
        expect(d.jours).toBe(d.valeur * JOURS_PAR_UNITE[d.unite]);
        expect(d.libelle).toMatch(/\d/);
      }
      // Source : extrait non vide, cité mot pour mot dans le passage.
      expect(s.source.extrait.trim().length).toBeGreaterThan(0);
      expect(s.source.url).toMatch(/^https:\/\/msss\.gouv\.qc\.ca\//);
      for (const morceau of s.source.extrait.split(/\s*\|\|?\s*/).filter(Boolean)) cite(s, morceau);
      for (const i of s.intervalles) for (const l of i.libelles) if (!/^Jour \d/.test(l)) cite(s, l);
      if (s.moment) cite(s, s.moment);
      for (const r of s.rappels) cite(s, r.libelle);
      expect(s.motif_confiance.length).toBeGreaterThan(10);
    });
  }
});

describe('Conversion des durées', () => {
  it('semaines, mois, années et plages, avec libellé d’origine', () => {
    expect(lireIntervalle('Intervalle minimal : 4 semaines')).toMatchObject({ min: { valeur: 4, unite: 'semaines', jours: 28 }, max: null, libelle: '4 semaines' });
    expect(lireIntervalle('2 à 12 mois')).toMatchObject({ min: { jours: 60 }, max: { jours: 360 }, libelle: '2 à 12 mois' });
    expect(lireIntervalle('6 mois ou plus')).toMatchObject({ min: { valeur: 6, unite: 'mois', jours: 180 }, max: null, libelle: '6 mois ou plus' });
    expect(lireIntervalle('5 à 10 ans')).toMatchObject({ min: { jours: 1825 }, max: { jours: 3650 } });
    expect(lireIntervalle('21 jours')).toMatchObject({ min: { valeur: 21, unite: 'jours', jours: 21 } });
    expect(lireIntervalle('1 an')).toMatchObject({ min: { valeur: 1, unite: 'ans', jours: 365 } });
    expect(lireIntervalle('s. o.')).toBeNull();
  });
});

/** Vérification manuelle d’un échantillon de produits : valeurs lues dans le texte de la rubrique Administration. */
describe('Échantillon vérifié contre le texte du PIQ', () => {
  it('Zona-SU : 18 ans ou plus, 2 doses, recommandé 2 à 12 mois, minimal 4 semaines', () => {
    const s = parId('zona-su/t1/18-ans-ou-plus');
    cite(s, '18 ans ou plus 2 Intervalle recommandé : 2 à 12 mois Intervalle minimal : 4 semaines');
    expect(s.confiance).toBe('haute');
    expect(s.contexte.condition).toEqual({ age: { min: { valeur: 18, unite: 'ans', inclusif: true } } });
    expect(s.doses).toBe(2);
    expect(s.intervalles[0].recommande).toMatchObject({ min: { valeur: 2, unite: 'mois' }, max: { valeur: 12, unite: 'mois' } });
    expect(s.intervalles[0].minimal?.min).toMatchObject({ valeur: 4, unite: 'semaines', jours: 28 });
  });
  it('HB, 20 ans et plus : 3 doses; 4 semaines puis 5 mois ou plus; minimal 4 semaines', () => {
    const s = parId('hb/t1/20-ans-et-plus');
    cite(s, 'Intervalles recommandés : 4 semaines entre la 1re et la 2e dose; 5 mois ou plus entre la 2e et la 3e dose Intervalle minimal : 4 semaines');
    expect(s.doses).toBe(3);
    expect(s.intervalles.map((i) => [i.recommande?.libelle, i.minimal?.libelle])).toEqual([
      ['4 semaines', '4 semaines'],
      ['5 mois ou plus', '4 semaines'],
    ]);
  });
  it('HB, moins de 1 an : l’exception (8 semaines avant 1 an) devient l’intervalle minimal entre les doses 2 et 3 (v5)', () => {
    const s = parId('hb/t1/moins-de-1-an');
    cite(s, 'Intervalles minimaux : 4 semaines entre les doses; exception : 8 semaines entre la 2e et la 3e dose si cette dernière est donnée avant l’âge de 1 an');
    expect(s.confiance).toBe('moyenne');
    expect(s.intervalles[0].minimal?.libelle).toBe('4 semaines');
    // Avant la v5, l’exception écartait l’intervalle minimal (null) : la 3e dose tombait 4 semaines après la 2e.
    expect(s.intervalles[1].minimal?.min).toMatchObject({ valeur: 8, unite: 'semaines' });
    expect(s.intervalles[1].recommande?.libelle).toBe('5 mois');
  });
  it('HA, 20 ans et plus : 2 doses, recommandé 6 à 12 mois, minimal 5 mois', () => {
    const s = parId('ha/t1/20-ans');
    cite(s, 'Intervalle recommandé : de 6 à 12 mois Intervalle minimal : 5 mois');
    expect(s.doses).toBe(2);
    expect(s.intervalles[0].recommande).toMatchObject({ min: { valeur: 6, unite: 'mois' }, max: { valeur: 12, unite: 'mois' } });
    expect(s.intervalles[0].minimal?.min).toMatchObject({ valeur: 5, unite: 'mois', jours: 150 });
  });
  it('VRS, grossesse : 1 dose de 32 à 36 semaines de grossesse', () => {
    const s = parId('vrs/t1/de-32-a-36-semaines-de-grossesse');
    cite(s, 'De 32 à 36 semaines de grossesse 1 Utiliser le vaccin Abrysvo.');
    expect(s.doses).toBe(1);
    expect(s.contexte.condition).toEqual({ concept: 'grossesse' });
    expect(s.fenetre_grossesse).toMatchObject({ debut_semaines: 32, fin_semaines: 36 });
  });
  it('dcaT, grossesse : 1 dose à chaque grossesse, de préférence entre 26 et 32 semaines', () => {
    const s = parId('dcat-dt/dcat-grossesse');
    cite(s, 'Vacciner de préférence entre 26 et 32 semaines de gestation');
    expect(s.origine).toBe('transcription');
    expect(s.vaccin).toBe('dcaT');
    expect(s.doses).toBe(1);
    expect(s.fenetre_grossesse).toMatchObject({ debut_semaines: 26, fin_semaines: 32 });
    expect(s.rappels.some((r) => r.recurrent && /à chaque grossesse/.test(r.libelle))).toBe(true);
  });
  it('Inf injectable, 6 mois à 8 ans : 2 doses, intervalle recommandé et minimal 4 semaines; administration annuelle en note', () => {
    const s = parId('inf-injectable/t1/6-mois-a-8-ans');
    cite(s, '6 mois à 8 ans 2 Intervalle recommandé et minimal : 4 semaines');
    expect(s.doses).toBe(2);
    expect(s.intervalles[0].recommande?.min.jours).toBe(28);
    expect(s.intervalles[0].minimal?.min.jours).toBe(28);
    expect(s.rappels.some((r) => r.recurrent && /administration annuelle/.test(r.libelle))).toBe(true);
  });
  it('Rota : 2 doses, âge minimal 6 semaines, recommandé 8 semaines, minimal 4 semaines', () => {
    const s = parId('rota/t1/6-a-19-semaines');
    cite(s, 'Âge minimal : 6 semaines Intervalle recommandé : 8 semaines Intervalle minimal : 4 semaines');
    expect(s.age_minimal).toMatchObject({ valeur: 6, unite: 'semaines', jours: 42 });
    expect(s.intervalles[0].recommande?.min.jours).toBe(56);
    expect(s.intervalles[0].minimal?.min.jours).toBe(28);
  });
  it('Men-B (Bexsero), 1 an ou plus, calendrier régulier : 2 doses, recommandé 6 mois, minimal 4 semaines; rappel tous les 5 ans', () => {
    const s = parId('men-b/t1/1-an-calendrier-regulier');
    cite(s, 'Intervalle recommandé : 6 mois Intervalle minimal : 4 semaines');
    expect(s.doses).toBe(2);
    expect(s.intervalles[0].recommande?.libelle).toBe('6 mois');
    expect(s.rappels.find((r) => r.recurrent)?.intervalle?.min).toMatchObject({ valeur: 5, unite: 'ans' });
    // Colonne « Contexte d’éclosion » : contexte encodé par concept.
    expect(parId('men-b/t1/2-a-11-mois-contexte-d-eclosion').intervalles.map((i) => i.recommande?.libelle)).toEqual(['4 semaines', '5 mois']);
  });
  it('COVID-19, 12 ans et plus : 1 dose, 6 mois ou plus depuis la dernière dose (minimal 3 mois)', () => {
    const s = parId('covid-19/t2/12-ans-et-plus');
    cite(s, 'Intervalle depuis la dernière dose reçue chez les personnes vaccinées antérieurement : 6 mois ou plus (minimal 3 mois)');
    expect(s.doses).toBe(1);
    expect(s.intervalle_depuis_derniere_dose?.recommande?.libelle).toBe('6 mois ou plus');
    expect(s.intervalle_depuis_derniere_dose?.minimal?.min).toMatchObject({ valeur: 3, unite: 'mois', jours: 90 });
  });
  it('Var, 13 ans et plus : 2 doses, recommandé 8 semaines, minimal 4 semaines', () => {
    const s = parId('var/t1/13-ans-et-plus');
    cite(s, '13 ans et plus 2 Intervalle recommandé : 8 semaines Intervalle minimal : 4 semaines');
    expect(s.intervalles[0].recommande?.min.jours).toBe(56);
  });
  it('Men-C-ACWY, 3e année du secondaire : 1 dose (concept élève de 3e secondaire)', () => {
    const s = parId('men-c-acwy/t1/3e-annee-du-secondaire');
    cite(s, '3e année du secondaire 1 Dose indiquée jusqu’à l’âge de 17 ans dans le calendrier régulier');
    expect(s.doses).toBe(1);
    expect(s.contexte.condition).toEqual({ concept: 'eleve_3e_secondaire' });
  });
  it('Rage, postexposition, personnes non immunisées : jours 0, 3, 7, 14 (+ 28 si immunodépression)', () => {
    const s = parId('rage/t3/sequence');
    cite(s, 'Ces intervalles sont considérés comme des intervalles minimaux.');
    expect(s.doses).toBe(4);
    expect(s.intervalles.map((i) => i.minimal?.min.jours)).toEqual([3, 4, 7]);
    expect(s.contexte.precision_non_encodee).toMatch(/postexposition/);
    expect(parId('rage/t3/sequence-personnes-immunodeprimees').intervalles.map((i) => i.recommande?.min.jours)).toEqual([3, 4, 7, 14]);
  });
  it('Pneu-C-20, nourrisson en bonne santé : 3 doses (2, 4 mois et 1 an), 3e dose à 1 an ou plus', () => {
    const s = parId('pneu-c/bonne-sante-2-4-mois-et-1-an');
    cite(s, 'Administrer la 3e dose à l’âge de 1 an ou plus, en respectant un intervalle minimal de 8 semaines depuis la dernière dose');
    expect(s.doses).toBe(3);
    expect(s.ages_minimaux_doses?.[2]).toMatchObject({ valeur: 1, unite: 'ans' });
    expect(s.intervalles[1].minimal?.min.jours).toBe(56);
    // Ligne « 5 à 64 ans » : 0 dose (en bonne santé) n’est jamais un nombre de doses.
    expect(parId('pneu-c/t1/5-a-64-ans')).toMatchObject({ doses: null, doses_libelle: '0' });
  });
  it('les transcriptions manuelles citent un passage inchangé', () => {
    const manuels = schemas.filter((s) => s.origine === 'transcription');
    expect(manuels.length).toBeGreaterThanOrEqual(10);
    for (const s of manuels) expect(s.source_modifiee, s.id).toBeUndefined();
  });
});

/**
 * Non-régression (v5, correction 5) : intervalles minimaux des schémas comparés au tableau
 * « Intervalles minimaux selon les vaccins » (Calendriers de vaccination). Un schéma ne doit jamais
 * permettre une dose plus tôt que ce tableau.
 */
describe('Intervalles minimaux : comparaison au tableau du PIQ', () => {
  const ID = 'piq-calendriers-de-vaccination__intervalles-minimaux-entre-les-doses-d-un-vaccin~0';
  const tableau = () => norm(passages().find((p) => p.id === ID)!.texte);
  const min = (id: string, de: number, a: number) => schemas.find((s) => s.id === id)!.intervalles.find((i) => i.de === de && i.a === a)?.minimal?.min ?? null;
  const jours = (d: Duree | null) => (d ? d.jours : 0);

  it('le passage cité contient les intervalles vérifiés', () => {
    for (const extrait of [
      'Hépatite B Enfant de moins de 1 an : 4 semaines entre les 1re et 2e doses et 8 semaines entre les 2e et 3e doses',
      'Calendrier à 3 doses chez les personnes ≥ 1 an : 4 semaines',
      'Calendrier à 2 doses chez les 1-19 ans : 5 mois',
      'VPH Calendrier à 2 doses : 5 mois Calendrier à 3 doses : 4 semaines entre les 2 premières doses et 12 semaines entre les 2e et 3e doses',
      'Zona-SU 4 semaines',
      'Hépatite A Personne de 20 ans ou plus : 5 mois',
    ])
      expect(tableau()).toContain(norm(extrait));
  });

  it('HB : moins de 1 an 4 puis 8 semaines; 3 doses ≥ 1 an au moins 4 semaines; 2 doses 1-19 ans 5 mois', () => {
    expect(min('hb/t1/moins-de-1-an', 1, 2)).toMatchObject({ valeur: 4, unite: 'semaines' });
    expect(min('hb/t1/moins-de-1-an', 2, 3)).toMatchObject({ valeur: 8, unite: 'semaines' });
    expect(min('hb/t1/1-a-19-ans', 1, 2)).toMatchObject({ valeur: 5, unite: 'mois' });
    for (const id of ['hb/t1/20-ans-et-plus', 'hb/t3/20-ans-et-plus']) {
      expect(jours(min(id, 1, 2))).toBeGreaterThanOrEqual(28);
      expect(jours(min(id, 2, 3))).toBeGreaterThanOrEqual(28);
    }
    // Le texte ne prévoit pas d’intervalle minimal de 8 semaines (2e → 3e) ni de 16 semaines (1re → 3e) chez l’adulte.
    expect(min('hb/t1/20-ans-et-plus', 2, 3)).toMatchObject({ valeur: 4, unite: 'semaines' });
    expect(tableau()).not.toContain('16 semaines');
  });

  it('VPH à 3 doses : 4 semaines puis 12 semaines; VPH à 2 doses : 5 mois', () => {
    for (const id of ['vph/immunodeprimes-9-a-13-ans', 'vph/immunodeprimes-14-a-20-ans', 'vph/immunodeprimes-21-ans-et-plus']) {
      expect(min(id, 1, 2)).toMatchObject({ valeur: 4, unite: 'semaines' });
      expect(min(id, 2, 3)).toMatchObject({ valeur: 12, unite: 'semaines' });
    }
    expect(min('vph/t1/21-ans-et-plus', 1, 2)).toMatchObject({ valeur: 5, unite: 'mois' });
  });

  it('Zona-SU 4 semaines; HAHB et HA 20 ans ou plus : jamais moins que le tableau', () => {
    expect(min('zona-su/t1/18-ans-ou-plus', 1, 2)).toMatchObject({ valeur: 4, unite: 'semaines' });
    expect(min('ha/t1/20-ans', 1, 2)).toMatchObject({ valeur: 5, unite: 'mois' });
    expect(min('hahb/t1/20-ans', 1, 2)).toMatchObject({ valeur: 4, unite: 'semaines' });
    expect(min('hahb/t1/20-ans', 2, 3)).toMatchObject({ valeur: 5, unite: 'mois' });
  });

  it('Men-B : 4 semaines au moins entre les doses quand un minimum est écrit (aucun minimum dans le tableau général)', () => {
    for (const s of schemas.filter((x) => x.produit_id === 'men-b'))
      for (const i of s.intervalles) if (i.minimal) expect(i.minimal.min.jours).toBeGreaterThanOrEqual(28);
  });
});
