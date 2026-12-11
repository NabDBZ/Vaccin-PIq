/**
 * Corrections du plan v6 (agent H) :
 * 1. doses du nourrisson aux repères du calendrier régulier importé (DCaT-VPI-Hib à 1 an, etc.);
 * 2. motifs cliniques lisibles (jamais une simple borne d’âge), dT à 50 ans chez l’adulte;
 * 3. nom en langage courant (regles/noms-courants.json);
 * 4. noms commerciaux (regles/produits-commerciaux.json).
 * Chaque comportement est vérifié contre l’extrait du PIQ qui le justifie ou contre tableaux.json.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { donnees, fiches, lignesTermesInterdits, passages, profil, RACINE } from './aide';
import { consulter } from '../src/moteur/moteur';
import { Vocabulaire } from '../src/moteur/logique';
import {
  construirePlan,
  estBorneAge,
  planEnTexte,
  reglesPlanDe,
  type DosesRecues,
  type FichierSchemas,
  type PlanVaccinal,
  type ReglesPlanEtendues,
} from '../src/moteur/plan';
import { calendrierPourProfil } from '../src/moteur/synthese';
import { normaliser, normaliserBlancs } from '../src/moteur/normaliser';
import { PROFILS_DEMO } from '../src/demo/profils';
import type { CitationPIQ, Profil } from '../src/contrat/types';

const actif = JSON.parse(readFileSync(join(RACINE, 'public/donnees/index.json'), 'utf-8')).active as string;
const schemas = (JSON.parse(readFileSync(join(RACINE, 'public/donnees', actif, 'schemas.json'), 'utf-8')) as FichierSchemas).schemas;
const voc = new Vocabulaire(donnees.regles.concepts);
const rp = reglesPlanDe(donnees.regles)! as ReglesPlanEtendues;
const REF = '2026-12-10';

function plan(p: Profil, recus: Record<string, DosesRecues> = {}, o: { semainesGrossesse?: number | null; historiqueInconnu?: boolean } = {}) {
  const resultat = consulter(donnees, p, { modeEssai: true });
  return construirePlan({ resultat, schemas, recus, profil: p, voc, dateReference: p.date_reference, reglesPlan: rp, ...o });
}
const el = (pl: PlanVaccinal, id: string) => {
  const e = pl.elements.find((x) => x.produitId === id);
  if (!e) throw new Error(`élément absent : ${id}`);
  return e;
};
const texte = (id: string) => normaliserBlancs(passages().find((p) => p.id === id)?.texte ?? '');
const citee = (c: CitationPIQ) => expect(texte(c.passage_id), c.extrait).toContain(normaliserBlancs(c.extrait));
const naissance = (date: string): Profil => ({ date_reference: REF, age: { mode: 'naissance', valeur: null, unite: 'ans', date_naissance: date }, concepts: {} });
const doses = (pl: PlanVaccinal, id: string) => el(pl, id).prochaines.map((d) => [d.numero, d.aPartirDu, d.vaccin ?? null]);

/** Les 4 cas de référence. */
const CAS = {
  enceinte: { p: profil({ ans: 30, date_reference: REF, concepts: { grossesse: 'present', grossesse_13_semaines_plus: 'present' } }), recus: {}, o: { semainesGrossesse: 28 } },
  diabete67: { p: profil({ ans: 67, date_reference: REF, concepts: { diabete: 'present' } }), recus: { 'zona-su': { doses: 1, derniere: '2026-06-01' } }, o: {} },
  bebe2mois: { p: naissance('2026-10-10'), recus: {}, o: {} },
  sante45: { p: profil({ ans: 45, date_reference: REF, concepts: { travailleur_sante: 'present' } }), recus: {}, o: { historiqueInconnu: true } },
} as const;
const planCas = (k: keyof typeof CAS) => plan(CAS[k].p, CAS[k].recus as Record<string, DosesRecues>, CAS[k].o);

describe('Point 1 — nourrisson : doses aux repères du calendrier régulier importé', () => {
  it('repères publiés avec le vaccin nommé au repère (tableaux.json)', () => {
    const dcat = rp.reperes_calendrier!.find((x) => x.fiche === 'dcat-hb-vpi-hib')!.reperes;
    expect(dcat.map((r) => [r.libelle, r.sigle])).toEqual([
      ['2 mois', 'DCaT-HB-VPI-Hib'],
      ['4 mois', 'DCaT-HB-VPI-Hib'],
      ['1 an', 'DCaT-VPI-Hib'],
    ]);
    // Même contenu que le calendrier importé.
    for (const r of dcat) {
      const ligne = donnees.calendrier.find((l) => l.id === r.ligne)!;
      expect(ligne.age_ou_moment).toBe(r.libelle);
      expect(ligne.produits.find((p) => p.fiches.includes('dcat-hb-vpi-hib'))?.sigle).toBe(r.sigle);
    }
  });

  it('bébé de 2 mois : DCaT-HB-VPI-Hib à 2 mois (aujourd’hui), 4 mois, puis DCaT-VPI-Hib à 1 an; autres produits à leurs repères', () => {
    const pl = planCas('bebe2mois');
    expect(doses(pl, 'dcat-hb-vpi-hib')).toEqual([
      [1, REF, 'DCaT-HB-VPI-Hib'],
      [2, '2027-02-10', 'DCaT-HB-VPI-Hib'],
      [3, '2027-10-10', 'DCaT-VPI-Hib'],
    ]);
    const dcat = el(pl, 'dcat-hb-vpi-hib');
    expect(dcat.calendrierRegulier).toBe(true);
    expect(dcat.dosesRestantes).toBe(3);
    // Intervalle du PIQ entre DCaT-HB-VPI-Hib et DCaT-VPI-Hib (6 mois) respecté, repère de 1 an retenu.
    expect(dcat.prochaines[2].intervalleLibelle).toBe('repère du calendrier régulier : 1 an');
    expect(doses(pl, 'pneu-c')).toEqual([
      [1, REF, 'Pneu-C-20'],
      [2, '2027-02-10', 'Pneu-C-20'],
      [3, '2027-10-10', 'Pneu-C-20'],
    ]);
    expect(el(pl, 'rota').prochaines.map((d) => d.aPartirDu)).toEqual([REF, '2027-02-10']);
    expect(doses(pl, 'rro-var')).toEqual([
      [1, '2027-10-10', 'RRO-Var'],
      [2, '2028-04-10', 'RRO-Var'],
    ]);
    expect(doses(pl, 'hahb')).toEqual([[1, '2028-04-10', 'HAHB']]);
    expect(doses(pl, 'men-c-acwy')).toEqual([[1, '2028-04-10', 'Men-C-ACWY']]);
    // La visite de 1 an regroupe DCaT-VPI-Hib et Pneu-C-20 (éléments « à faire »).
    expect(pl.visites.find((v) => v.date === '2027-10-10')?.doses.map((d) => d.produitId)).toEqual(expect.arrayContaining(['dcat-hb-vpi-hib', 'pneu-c']));
    expect(planEnTexte(pl)).toContain('Dose 3 à partir du 2027-10-10 (repère du calendrier régulier : 1 an ; 1 an (calendrier régulier) : DCaT-VPI-Hib)');
  });

  it('bébé de 6 mois sans dose déclarée : rattrapage du calendrier des 3 mois à moins de 1 an (4 semaines, puis 1 an et 6 mois après la dernière DCaT-HB-VPI-Hib)', () => {
    const pl = plan(naissance('2026-06-10'));
    expect(doses(pl, 'dcat-hb-vpi-hib')).toEqual([
      [1, REF, 'DCaT-HB-VPI-Hib'],
      [2, '2027-01-07', 'DCaT-HB-VPI-Hib'],
      [3, '2027-07-07', 'DCaT-VPI-Hib'],
    ]);
    expect(el(pl, 'dcat-hb-vpi-hib').prochaines[2].intervalleLibelle).toBe('intervalle minimal 6 mois selon le PIQ, depuis la dernière dose');
    expect(doses(pl, 'pneu-c').map((d) => d[1])).toEqual([REF, '2027-01-07', '2027-06-10']);
    expect(doses(pl, 'rro-var').map((d) => d[1])).toEqual(['2027-06-10', '2027-12-10']);
    // Citation du PIQ : « DCaT-VPI-Hib : respecter un intervalle minimal de 6 mois après la dernière dose de vaccin DCaT-HB-VPI-Hib ».
    expect(texte('piq-calendriers-de-vaccination__vaccination-des-enfants-ages-de-3-mois-a-moins-de-1-an~0')).toContain(
      'DCaT-VPI-Hib : respecter un intervalle minimal de 6 mois après la dernière dose de vaccin DCaT-HB-VPI-Hib',
    );
    // Rota : « la vaccination doit débuter avant l’âge de 20 semaines » : aucune dose calculée à 6 mois.
    expect(el(pl, 'rota').prochaines).toEqual([]);
  });

  it('bébé de 6 mois avec 2 doses reçues à 2 et 4 mois : reste DCaT-VPI-Hib à 1 an (plus « reçu complet »)', () => {
    const pl = plan(naissance('2026-06-10'), {
      'dcat-hb-vpi-hib': { doses: 2, derniere: '2026-10-10' },
      'pneu-c': { doses: 2, derniere: '2026-10-10' },
    });
    expect(el(pl, 'dcat-hb-vpi-hib').statut).toBe('a_faire');
    expect(doses(pl, 'dcat-hb-vpi-hib')).toEqual([[3, '2027-06-10', 'DCaT-VPI-Hib']]);
    expect(doses(pl, 'pneu-c')).toEqual([[3, '2027-06-10', 'Pneu-C-20']]);
  });

  it('enfant de 13 mois, carnet à jour : doses de 1 an aujourd’hui, puis 18 mois', () => {
    const recus = { 'dcat-hb-vpi-hib': { doses: 2, derniere: '2026-03-10' }, 'pneu-c': { doses: 2, derniere: '2026-03-10' } };
    const pl = plan(naissance('2025-11-10'), recus);
    expect(doses(pl, 'dcat-hb-vpi-hib')).toEqual([[3, REF, 'DCaT-VPI-Hib']]);
    expect(doses(pl, 'pneu-c')).toEqual([[3, REF, 'Pneu-C-20']]);
    expect(doses(pl, 'rro-var')).toEqual([
      [1, REF, 'RRO-Var'],
      [2, '2027-05-10', 'RRO-Var'],
    ]);
    expect(doses(pl, 'hahb')).toEqual([[1, '2027-05-10', 'HAHB']]);
    expect(doses(pl, 'men-c-acwy')).toEqual([[1, '2027-05-10', 'Men-C-ACWY']]);
    expect(el(pl, 'dcat-hb-vpi-hib').remarques.join(' ')).not.toMatch(/Plusieurs schémas/);
  });

  it('enfant de 13 mois sans dose déclarée : dose de 1 an, avec renvoi au calendrier des 1 à 3 ans (prudence)', () => {
    const pl = plan(naissance('2025-11-10'));
    const e = el(pl, 'dcat-hb-vpi-hib');
    expect(doses(pl, 'dcat-hb-vpi-hib')).toEqual([[3, REF, 'DCaT-VPI-Hib']]);
    expect(e.remarques[0]).toContain('à 2 mois, 4 mois non déclarées : vérifier le carnet');
    expect(e.remarques[0]).toContain(rp.calendrier_nourrisson!.rattrapage_1_a_3_ans.extrait);
  });

  it('série déclarée complète aux 3 repères : « reçu complet »', () => {
    const pl = plan(naissance('2026-10-10'), { 'dcat-hb-vpi-hib': { doses: 3, derniere: '2026-12-01' } });
    expect(el(pl, 'dcat-hb-vpi-hib').statut).toBe('recu_complet');
  });

  it('bébé de 2 mois : visites du 10 févr. 2027, du 10 oct. 2027 et du 10 avr. 2028 (calendrier régulier importé)', () => {
    const pl = planCas('bebe2mois');
    const visite = (date: string) => pl.visites.find((v) => v.date === date)?.doses.map((d) => `${d.produitId}#${d.numero}`).sort();
    expect(visite('2027-02-10')).toEqual(['dcat-hb-vpi-hib#2', 'pneu-c#2', 'rota#2']);
    expect(visite('2027-10-10')).toEqual(['dcat-hb-vpi-hib#3', 'pneu-c#3', 'rro-var#1']);
    expect(visite('2028-04-10')).toEqual(['hahb#1', 'men-c-acwy#1', 'rro-var#2']);
    expect(el(pl, 'rro-var').pourquoi[0]).toBe('Calendrier régulier : 1 an, 18 mois');
    expect(el(pl, 'hahb').pourquoi[0]).toBe('Calendrier régulier : 18 mois');
    expect(el(pl, 'men-c-acwy').pourquoi[0]).toBe('Calendrier régulier : 18 mois');
  });

  it('moins de 2 ans : tout produit du calendrier régulier à un repère à venir est « à faire », motif et citation de la ligne du calendrier, doses dans les visites', () => {
    for (const nais of ['2026-10-10', '2026-06-10', '2025-11-10']) {
      const p = naissance(nais);
      const pl = plan(p);
      const aVenir = calendrierPourProfil(donnees, p, voc).filter(
        (r) => (r.statut === 'actuel' || r.statut === 'a_venir') && /^(\d+ mois|1 an)$/.test(r.ligne.age_ou_moment),
      );
      for (const r of aVenir)
        for (const prod of r.ligne.produits) {
          const e = pl.elements.find((x) => prod.fiches.includes(x.produitId))!;
          if (prod.sigle === 'Rota' && !e.prochaines.length) continue; // 1re dose avant 20 semaines (fiche Rota)
          const ctx = `${nais} ${prod.sigle} ${r.ligne.age_ou_moment}`;
          expect(e.statut, ctx).toBe('a_faire');
          expect(e.calendrierRegulier, ctx).toBe(true);
          expect(e.pourquoi[0], ctx).toMatch(/^Calendrier( régulier)? : /);
          // Citation de la ligne du calendrier, vérifiée mot pour mot dans le passage du PIQ.
          const attendu = `${r.ligne.age_ou_moment.trim()} ${r.ligne.produits.map((x) => x.texte_source.replace(/\s+/g, ' ')).join(' ')}`;
          expect(e.citations?.map((c) => c.extrait), ctx).toContain(attendu);
          for (const c of e.citations ?? []) citee(c);
          for (const d of e.prochaines)
            expect(pl.visites.find((v) => v.date === d.aPartirDu)?.doses.some((x) => x.produitId === e.produitId && x.numero === d.numero), ctx).toBe(true);
        }
    }
  });

  it('varicelle et hépatite A hors calendrier régulier : inchangées (à préciser, sans dose de calendrier)', () => {
    for (const nais of ['2026-10-10', '2026-06-10', '2025-11-10']) {
      const pl = plan(naissance(nais));
      for (const id of ['var', 'ha']) {
        const e = el(pl, id);
        expect(e.statut, `${nais} ${id}`).toBe('a_preciser');
        expect(e.calendrierRegulier).toBeUndefined();
        expect(pl.visites.some((v) => v.doses.some((d) => d.produitId === id))).toBe(false);
      }
    }
  });

  it('le plan dit la même chose que le calendrier importé (repères actuels et à venir jusqu’à 18 mois)', () => {
    const cas: [Profil, Record<string, DosesRecues>][] = [
      [naissance('2026-10-10'), {}],
      [naissance('2026-06-10'), { 'dcat-hb-vpi-hib': { doses: 1, derniere: '2026-08-10' }, 'pneu-c': { doses: 1, derniere: '2026-08-10' } }],
      [naissance('2025-11-10'), { 'dcat-hb-vpi-hib': { doses: 2, derniere: '2026-03-10' }, 'pneu-c': { doses: 2, derniere: '2026-03-10' } }],
    ];
    for (const [p, recus] of cas) {
      const pl = plan(p, recus);
      const cal = calendrierPourProfil(donnees, p, voc).filter(
        (r) => (r.statut === 'actuel' || r.statut === 'a_venir') && /^(\d+ mois|1 an)$/.test(r.ligne.age_ou_moment),
      );
      expect(cal.length).toBeGreaterThan(0);
      for (const r of cal)
        for (const prod of r.ligne.produits) {
          const e = pl.elements.find((x) => prod.fiches.includes(x.produitId))!;
          // Rota : la 1re dose doit précéder 20 semaines (fiche Rota) : absente après cet âge.
          if (prod.sigle === 'Rota' && !e.prochaines.length) continue;
          expect(e, `${prod.sigle} au repère ${r.ligne.age_ou_moment}`).toBeTruthy();
          expect(
            e.prochaines.some((d) => d.repere === r.ligne.age_ou_moment && d.vaccin === prod.sigle),
            `${prod.sigle} au repère ${r.ligne.age_ou_moment}`,
          ).toBe(true);
        }
    }
  });
});

describe('Point 2 — motifs cliniques, jamais une borne d’âge seule', () => {
  it('67 ans : dT (et non dcaT), motif « Vaccination des adultes : 1 dose additionnelle de dT à 50 ans », cité', () => {
    const e = el(planCas('diabete67'), 'dcat-dt');
    expect(e.schema?.id).toBe('dcat-dt/dt-50-ans');
    expect(e.vaccin).toBe('dT');
    expect(e.pourquoi).toEqual(['Vaccination des adultes : 1 dose additionnelle de dT à l’âge de 50 ans, sauf dose reçue à partir de 40 ans']);
    expect(e.remarques).toContain('Aucune dose de rappel n’est nécessaire si une dose a été administrée à partir de l’âge de 40 ans : vérifier le carnet.');
    expect(e.citations?.length).toBe(3);
    for (const c of e.citations!) citee(c);
    // Ligne d’origine de l’indication (fiche dcaT, dcaT-VPI et dT, L1), qui ne dit pas quel vaccin donner.
    expect(e.ligneCode).toBe('L1');
  });

  it('estBorneAge reconnaît les critères techniques d’âge', () => {
    for (const t of ['Âge : 4 ans ou plus', 'Âge : 21 ans ou plus et au plus 45 ans révolus', '21 ans ou plus et au plus 45 ans révolus', 'moins de 2 ans', '4 ans ou plus'])
      expect(estBorneAge(t), t).toBe(true);
    for (const t of ['Calendrier : 65 ans', 'Calendrier des adultes (18 ans et plus)', 'Diabète', 'Selon l’âge (ligne L1 de la fiche)', 'Grossesse en cours'])
      expect(estBorneAge(t), t).toBe(false);
  });

  const profilsDemo = PROFILS_DEMO.map((d) => ({ nom: d.id, p: { date_reference: REF, ...d.profil } as Profil }));
  it('aucun motif n’est un simple critère d’âge : 4 cas de référence et 20 profils fictifs', () => {
    expect(profilsDemo.length).toBe(20);
    const tous = [
      ...(Object.keys(CAS) as (keyof typeof CAS)[]).map((k) => ({ nom: k, pl: planCas(k) })),
      ...profilsDemo.map(({ nom, p }) => ({ nom, pl: plan(p) })),
      ...profilsDemo.map(({ nom, p }) => ({ nom: `${nom} (historique inconnu)`, pl: plan(p, {}, { historiqueInconnu: true }) })),
    ];
    let selonAge = 0;
    for (const { nom, pl } of tous)
      for (const e of pl.elements)
        for (const m of e.pourquoi) {
          expect(estBorneAge(m), `${nom} › ${e.sigle} : « ${m} »`).toBe(false);
          expect(m, `${nom} › ${e.sigle}`).not.toMatch(/^Âge\s*:|révolus/i);
          if (m.startsWith('Selon l’âge')) {
            selonAge++;
            expect(m).toMatch(/^Selon l’âge \(lignes? L\d+(, L\d+)* de la fiche\)$/);
          }
        }
    expect(selonAge).toBeGreaterThan(0);
  });
});

describe('Point 3 — nom en langage courant', () => {
  it('chaque fiche a un nom courant; chaque mot vient du titre ou d’un extrait cité', () => {
    const noms = rp.noms_courants!;
    expect(new Set(noms.map((n) => n.fiche))).toEqual(new Set(fiches.map((f) => f.id)));
    const mots = (t: string) => normaliser(t).split(/[^a-z0-9]+/).filter((m) => m && !['et', 'la', 'le', 'les', 'de', 'du', 'des', 'a', 'l', 'd', 'contre'].includes(m));
    for (const n of noms) {
      const titre = fiches.find((f) => f.id === n.fiche)!.titre;
      for (const v of [{ nom: n.nom, citation: n.citation }, ...(n.par_vaccin ?? [])]) {
        if (v.citation) citee(v.citation);
        const permis = new Set([...mots(titre), ...(v.citation ? mots(v.citation.extrait) : []), ...(n.citation ? mots(n.citation.extrait) : [])]);
        for (const m of mots(v.nom)) expect(permis.has(m), `${n.fiche} : ${m}`).toBe(true);
        expect(v.nom).not.toMatch(/\b(VPI|Hib|HB|dcaT|dT|DCaT)\b/);
      }
    }
  });

  it('noms attendus : Grippe, Zona, Pneumocoque; dcaT sans poliomyélite; dT sans coqueluche', () => {
    const enceinte = planCas('enceinte');
    expect(el(enceinte, 'inf-injectable').nomCourant).toBe('Grippe');
    expect(el(enceinte, 'dcat-dt').nomCourant).toBe('Coqueluche, diphtérie, tétanos (dcaT)');
    expect(el(enceinte, 'dcat-dt').nomCourant).not.toMatch(/poliomyélite/i);
    const d67 = planCas('diabete67');
    expect(el(d67, 'zona-su').nomCourant).toBe('Zona');
    expect(el(d67, 'pneu-c').nomCourant).toBe('Pneumocoque');
    expect(el(d67, 'dcat-dt').nomCourant).toBe('Diphtérie, tétanos (dT)');
    expect(el(planCas('bebe2mois'), 'dcat-hb-vpi-hib').nomCourant).toBe(
      'Diphtérie, coqueluche, tétanos, hépatite B, poliomyélite, Hæmophilus influenzæ de type b (DCaT-HB-VPI-Hib)',
    );
    for (const k of Object.keys(CAS) as (keyof typeof CAS)[]) for (const e of planCas(k).elements) expect(e.nomCourant, e.produitId).toBeTruthy();
  });
});

describe('Point 4 — noms commerciaux', () => {
  it('chaque nom cite sa fiche (Composition), mot pour mot; le vaccin visé cite le tableau des noms commerciaux au Québec', () => {
    const pc = rp.produits_commerciaux!;
    expect(pc.produits.length).toBeGreaterThan(60);
    for (const p of pc.produits) {
      for (const c of p.citations) citee(c);
      expect(p.citations[0].extrait).toContain(p.nom);
      if (p.vaccin) expect(p.citations.some((c) => c.extrait === `${p.nom} ${p.vaccin}`)).toBe(true);
    }
    for (const r of pc.restrictions_schemas) citee(r.citation);
  });

  const noms = (pl: PlanVaccinal, id: string) => el(pl, id).produitsCommerciaux;
  it('30 ans, enceinte de 28 semaines : dcaT Adacel ou Boostrix; grippe sans les produits de 65 ans et plus; VRS Abrysvo seulement', () => {
    const pl = planCas('enceinte');
    expect(noms(pl, 'dcat-dt')).toEqual(['Adacel', 'Boostrix']);
    expect(noms(pl, 'inf-injectable')).toEqual(['Flucelvax', 'Fluviral', 'Fluzone', 'Influvac']);
    expect(noms(pl, 'vrs')).toEqual(['Abrysvo']);
    expect(el(pl, 'vrs').citationsProduitsCommerciaux?.some((c) => c.extrait.includes('Utiliser le vaccin Abrysvo'))).toBe(true);
    expect(noms(pl, 'covid-19')).toEqual(['Comirnaty', 'Spikevax', 'Nuvaxovid']);
  });

  it('67 ans, diabète : Shingrix; Td Adsorbées (dT); Capvaxive (Pneu-C-21 au calendrier de 65 ans); grippe avec Fluad et Fluzone Haute dose; VRS sans mRESVIA (75 ans et plus)', () => {
    const pl = planCas('diabete67');
    expect(noms(pl, 'zona-su')).toEqual(['Shingrix']);
    expect(noms(pl, 'dcat-dt')).toEqual(['Td Adsorbées']);
    expect(noms(pl, 'pneu-c')).toEqual(['Capvaxive']);
    expect(noms(pl, 'inf-injectable')).toEqual(['Fluad', 'Flucelvax', 'Fluviral', 'Fluzone', 'Fluzone Haute dose', 'Influvac']);
    expect(noms(pl, 'vrs')).toEqual(['Arexvy', 'Abrysvo']);
  });

  it('bébé de 2 mois : Infanrix hexa (2 et 4 mois) puis Infanrix-IPV/Hib ou Pentacel (1 an); Prevnar 20; Rotarix ou RotaTeq; rien pour les produits inclus', () => {
    const pl = planCas('bebe2mois');
    expect(noms(pl, 'dcat-hb-vpi-hib')).toEqual(['Infanrix hexa', 'Infanrix-IPV/Hib', 'Pentacel']);
    expect(noms(pl, 'pneu-c')).toEqual(['Prevnar 20']);
    expect(noms(pl, 'rota')).toEqual(['Rotarix', 'RotaTeq']);
    expect(noms(pl, 'hb')).toBeUndefined();
    // DCaT-VPI n’est pas disponible au Québec : Quadracel et Infanrix-IPV ne sont jamais proposés.
    for (const e of pl.elements) expect(e.produitsCommerciaux ?? []).not.toContain('Quadracel');
  });

  it('45 ans, travailleuse de la santé sans carnet : Adacel, Boostrix (dcaT) et Td Adsorbées (dT); M-M-R II ou Priorix; Varilrix ou Varivax', () => {
    const pl = planCas('sante45');
    expect(noms(pl, 'dcat-dt')).toEqual(['Adacel', 'Boostrix', 'Td Adsorbées']);
    expect(noms(pl, 'rro')).toEqual(['M-M-R II', 'Priorix']);
    expect(noms(pl, 'var')).toEqual(['Varilrix', 'Varivax']);
    expect(noms(pl, 'inf-injectable')).toEqual(['Flucelvax', 'Fluviral', 'Fluzone', 'Influvac']);
  });
});

describe('Texte du plan', () => {
  it('« à administrer » seulement pour la lettre G d’un élément à faire (décision du client du 10 décembre 2026)', () => {
    for (const k of Object.keys(CAS) as (keyof typeof CAS)[]) {
      const pl = planCas(k);
      expect(lignesTermesInterdits(planEnTexte(pl))).toEqual([]);
      const t = pl.elements.flatMap((e) => [...e.pourquoi, ...e.remarques, e.nomCourant ?? '']).join('\n');
      expect(t).not.toMatch(/à administrer/i);
      expect(t).not.toMatch(/aucun vaccin recommandé/i);
    }
  });
});
