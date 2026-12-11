/**
 * Plan v7 (agent J) :
 * 1. calendrier selon le produit commercial choisi (`optionsProduits`, `produitsChoisis`);
 * 2. liste « Vaccins déjà reçus » à proposer selon l’âge (`vaccinsHistoriquePourProfil`);
 * 3. catégorie G / R / A (`categorie`, `LIBELLES_CATEGORIE`, `libelleCategorie`).
 * Chaque extrait cité est vérifié mot pour mot dans passages.json.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { donnees, edition, lignesTermesInterdits, passages, profil, RACINE } from './aide';
import { consulter } from '../src/moteur/moteur';
import { Vocabulaire } from '../src/moteur/logique';
import {
  CITATIONS_CATEGORIE,
  construirePlan,
  LIBELLES_CATEGORIE,
  libelleCategorie,
  planEnTexte,
  reglesPlanDe,
  vaccinsHistoriquePourProfil,
  type DosesRecues,
  type FichierSchemas,
  type PlanVaccinal,
  type ReglesPlanEtendues,
} from '../src/moteur/plan';
import { normaliserBlancs } from '../src/moteur/normaliser';
import type { CitationPIQ, Profil } from '../src/contrat/types';

const actif = JSON.parse(readFileSync(join(RACINE, 'public/donnees/index.json'), 'utf-8')).active as string;
const schemas = (JSON.parse(readFileSync(join(RACINE, 'public/donnees', actif, 'schemas.json'), 'utf-8')) as FichierSchemas).schemas;
const voc = new Vocabulaire(donnees.regles.concepts);
const rp = reglesPlanDe(donnees.regles)! as ReglesPlanEtendues;
const REF = '2026-12-10';

function plan(p: Profil, produitsChoisis?: Record<string, string>, recus: Record<string, DosesRecues> = {}, o: { semainesGrossesse?: number } = {}) {
  const resultat = consulter(donnees, p, { modeEssai: true });
  return construirePlan({ resultat, schemas, recus, profil: p, voc, dateReference: p.date_reference, reglesPlan: rp, produitsChoisis, ...o });
}
const el = (pl: PlanVaccinal, id: string) => {
  const e = pl.elements.find((x) => x.produitId === id);
  if (!e) throw new Error(`élément absent : ${id}`);
  return e;
};
const texte = (id: string) => normaliserBlancs(passages().find((p) => p.id === id)?.texte ?? '');
const citee = (c: CitationPIQ) => expect(texte(c.passage_id), c.extrait).toContain(normaliserBlancs(c.extrait));
const naissance = (date: string): Profil => ({ date_reference: REF, age: { mode: 'naissance', valeur: null, unite: 'ans', date_naissance: date }, concepts: {} });

const PROFILS: Record<string, Profil> = {
  bebe2mois: naissance('2026-10-10'),
  enfant12: profil({ ans: 12, date_reference: REF }),
  enceinte30: profil({ ans: 30, date_reference: REF, concepts: { grossesse: 'present' } }),
  asplenie30: profil({ ans: 30, date_reference: REF, concepts: { asplenie: 'present' } }),
  immuno30: profil({ ans: 30, date_reference: REF, concepts: { immunodepression: 'present' } }),
  adulte67: profil({ ans: 67, date_reference: REF }),
};

describe('Catégorie G / R / A', () => {
  it('chaque libellé est fidèle à la légende officielle, citée mot pour mot', () => {
    for (const k of ['G', 'R', 'A'] as const) {
      citee(CITATIONS_CATEGORIE[k]);
      const officiel = edition.legende.codes.find((c) => c.code === k)!;
      expect(CITATIONS_CATEGORIE[k].extrait).toContain(officiel.signification);
    }
    expect(LIBELLES_CATEGORIE).toEqual({ G: 'Gratuit', R: 'Recommandé, non gratuit', A: 'Autorisé, non gratuit' });
    // « non gratuit » : « non soutenue financièrement par le MSSS » (R et A).
    expect(CITATIONS_CATEGORIE.R.extrait).toContain('non soutenue financièrement par le MSSS');
    expect(CITATIONS_CATEGORIE.A.extrait).toContain('non soutenue financièrement par le MSSS');
  });

  it('categorie reprend le code de la ligne; « À administrer » seulement pour G à faire', () => {
    for (const p of Object.values(PROFILS)) {
      const pl = plan(p);
      for (const e of pl.elements) {
        expect(e.categorie ?? null).toBe(e.code === 'G' || e.code === 'R' || e.code === 'A' ? e.code : null);
        const lib = libelleCategorie(e);
        if (lib && /administrer/i.test(lib)) expect([e.statut, e.categorie]).toEqual(['a_faire', 'G']);
      }
      expect(lignesTermesInterdits(planEnTexte(pl))).toEqual([]);
    }
    expect(libelleCategorie({ categorie: 'G', statut: 'a_faire' })).toBe('À administrer — gratuit');
    for (const statut of ['a_preciser', 'a_verifier', 'reporte', 'inclus', 'recu_complet'] as const)
      expect(libelleCategorie({ categorie: 'G', statut })).toBe('Gratuit');
    expect(libelleCategorie({ categorie: 'R', statut: 'a_faire' })).toBe('Recommandé, non gratuit');
    expect(libelleCategorie({ statut: 'a_faire' })).toBeNull();
  });

  it('67 ans : Pneu-C et grippe G, Zona-SU R, VRS A', () => {
    const pl = plan(PROFILS.adulte67);
    expect(el(pl, 'pneu-c').categorie).toBe('G');
    expect(el(pl, 'inf-injectable').categorie).toBe('G');
    expect(el(pl, 'zona-su').categorie).toBe('R');
    expect(el(pl, 'vrs').categorie).toBe('A');
  });
});

describe('Options de produits commerciaux', () => {
  it('mêmes noms que produitsCommerciaux; chaque citation est mot pour mot dans le PIQ', () => {
    for (const p of Object.values(PROFILS)) {
      for (const e of plan(p).elements) {
        if (!e.produitsCommerciaux) {
          expect(e.optionsProduits).toBeUndefined();
          continue;
        }
        expect(e.optionsProduits!.map((o) => o.nom)).toEqual(e.produitsCommerciaux);
        for (const o of e.optionsProduits!) {
          expect(o.resume).not.toBe('');
          expect(o.citations.length).toBeGreaterThan(0);
          o.citations.forEach(citee);
          if (o.schemaId) expect(schemas.some((s) => s.id === o.schemaId)).toBe(true);
        }
      }
    }
  });

  it('HB : Engerix-B et Recombivax HB partagent le même tableau (schemaId null, même résumé)', () => {
    const e = el(plan(PROFILS.immuno30), 'hb');
    const [a, b] = e.optionsProduits!;
    expect([a.nom, b.nom]).toEqual(['Engerix-B', 'Recombivax HB']);
    expect(a.schemaId).toBeNull();
    expect(b.schemaId).toBeNull();
    expect(a.resume).toBe(b.resume);
    expect(a.resume).toMatch(/^3 doses/);
    expect(a.citations[0].extrait).toBe('Calendrier régulier d’Engerix-B et Recombivax HB (10 µg/ml)');
  });

  it('Rota : Rotarix et RotaTeq, 2 doses selon le même calendrier (RotaTeq : avis du CIQ cité)', () => {
    const e = el(plan(PROFILS.bebe2mois), 'rota');
    for (const o of e.optionsProduits!) {
      expect(o.schemaId).toBeNull();
      expect(o.resume).toMatch(/^2 doses/);
      expect(o.citations.map((c) => c.extrait)).toContain('Calendrier de Rotarix et RotaTeq Le calendrier régulier inclut l’administration de 2 doses à 2 et 4 mois.');
    }
    const rotateq = e.optionsProduits!.find((o) => o.nom === 'RotaTeq')!;
    expect(rotateq.citations.some((c) => c.extrait.includes('calendrier à 2 doses de vaccin RotaTeq'))).toBe(true);
  });

  it('Men-B : Bexsero et Trumenba ont chacun leur tableau', () => {
    const e = el(plan(PROFILS.enfant12), 'men-b');
    expect(e.optionsProduits!.map((o) => [o.nom, o.schemaId])).toEqual([
      ['Bexsero', 'men-b/t1/1-an-calendrier-regulier'],
      ['Trumenba', 'men-b/t2/10-ans'],
    ]);
  });

  it('nourrisson : Pentacel et Infanrix-IPV/Hib → schéma DCaT-VPI-Hib à 1 an; Infanrix hexa → schéma générique', () => {
    const e = el(plan(PROFILS.bebe2mois), 'dcat-hb-vpi-hib');
    const o = Object.fromEntries(e.optionsProduits!.map((x) => [x.nom, x.schemaId]));
    expect(o).toEqual({ 'Infanrix hexa': null, 'Infanrix-IPV/Hib': 'dcat-hb-vpi-hib/pentavalent-1-an', Pentacel: 'dcat-hb-vpi-hib/pentavalent-1-an' });
  });

  it('HA : la posologie propre au produit est reprise dans le résumé', () => {
    const e = el(plan(PROFILS.enfant12), 'ha');
    for (const o of e.optionsProduits!) expect(o.resume).toContain('Posologie : 0,5 ml Havrix ou 0,5 ml Vaqta ou 0,5 ml (80 U) Avaxim');
  });
});

describe('Calendrier selon le produit choisi', () => {
  it('sans choix (absent ou vide), le plan est identique', () => {
    for (const p of Object.values(PROFILS)) expect(plan(p, {})).toEqual(plan(p));
  });

  it('Men-B, 30 ans avec asplénie : sans choix, schéma ambigu; Bexsero → tableau de Bexsero, doses et visites', () => {
    const p = PROFILS.asplenie30;
    const sans = el(plan(p), 'men-b');
    expect(sans.schema).toBeNull();
    expect(sans.prochaines).toEqual([]);
    const pl = plan(p, { 'men-b': 'Bexsero' });
    const e = el(pl, 'men-b');
    expect(e.produitChoisi).toBe('Bexsero');
    expect(e.schema?.id).toBe('men-b/t1/1-an-calendrier-regulier');
    expect(e.statut).toBe('a_faire');
    expect(e.prochaines.map((d) => d.aPartirDu)).toEqual(['2026-12-10', '2027-01-07']);
    expect(pl.visites.find((v) => v.date === '2027-01-07')?.doses).toEqual([{ produitId: 'men-b', sigle: 'Men-B', numero: 2 }]);
    expect(e.remarques[0]).toMatch(/^Calendrier selon le produit choisi \(Bexsero\)/);
    // Les autres éléments ne changent pas.
    const autres = (x: PlanVaccinal) => x.elements.filter((y) => y.produitId !== 'men-b');
    expect(autres(pl)).toEqual(autres(plan(p)));
  });

  it('Trumenba : sous-calendrier de 3 doses pour les personnes à risque accru → à préciser, réserve citée', () => {
    const pl = plan(PROFILS.asplenie30, { 'men-b': 'Trumenba' });
    const e = el(pl, 'men-b');
    expect(e.schema?.id).toBe('men-b/t2/10-ans');
    expect(e.statut).toBe('a_preciser');
    expect(e.remarques.join(' ')).toContain('Pour les personnes à risque accru d’infection invasive à méningocoque en raison d’une condition médicale');
    expect(pl.visites.flatMap((v) => v.doses).some((d) => d.produitId === 'men-b')).toBe(false);
  });

  it('produit au même calendrier (Engerix-B) : doses inchangées, produit retenu', () => {
    const p = PROFILS.immuno30;
    const e = el(plan(p, { hb: 'Engerix-B' }), 'hb');
    expect(e.produitChoisi).toBe('Engerix-B');
    expect(e.prochaines).toEqual(el(plan(p), 'hb').prochaines);
    expect(e.schema?.id).toBe('hb/t1/20-ans-et-plus');
  });

  it('RotaTeq : 2 doses, avis du CIQ repris en remarque', () => {
    const e = el(plan(PROFILS.bebe2mois, { rota: 'RotaTeq' }), 'rota');
    expect(e.produitChoisi).toBe('RotaTeq');
    expect(e.prochaines.length).toBe(2);
    expect(e.remarques.some((r) => r.includes('calendrier à 2 doses de vaccin RotaTeq'))).toBe(true);
  });

  it('Cervarix : remarque du PIQ sur le VPH-2 (même calendrier, sans gratuité, VPH-4 ou VPH-9 aussi nécessaire)', () => {
    const e = el(plan(PROFILS.enfant12, { vph: 'Cervarix' }), 'vph');
    expect(e.produitChoisi).toBe('Cervarix');
    expect(e.schema?.id).toBe('vph/t1/9-a-20-ans-1');
    expect(e.remarques.some((r) => r.includes('selon le même calendrier que le VPH-9, sans gratuité'))).toBe(true);
  });

  it('produit non proposé pour le profil : choix non appliqué, remarque', () => {
    const p = PROFILS.immuno30;
    const e = el(plan(p, { hb: 'Twinrix', vph: 'Cervarix' }), 'hb');
    expect(e.produitChoisi).toBeUndefined();
    expect(e.remarques.at(-1)).toBe('Produit choisi (Twinrix) non proposé pour ce profil selon le PIQ : choix non appliqué.');
    expect(e.prochaines).toEqual(el(plan(p), 'hb').prochaines);
    // VPH chez la personne immunodéprimée : seul Gardasil 9 (VPH-9) est proposé.
    expect(el(plan(p, { vph: 'Cervarix' }), 'vph').produitChoisi).toBeUndefined();
  });

  it('calendrier régulier du nourrisson : le choix ne modifie pas les repères', () => {
    const p = PROFILS.bebe2mois;
    const e = el(plan(p, { 'dcat-hb-vpi-hib': 'Pentacel' }), 'dcat-hb-vpi-hib');
    expect(e.produitChoisi).toBe('Pentacel');
    expect(e.prochaines).toEqual(el(plan(p), 'dcat-hb-vpi-hib').prochaines);
  });
});

describe('Vaccins déjà reçus à proposer selon l’âge', () => {
  const liste = (p: Profil) =>
    vaccinsHistoriquePourProfil({ profil: p, reglesPlan: rp, schemas, donnees }).map((v) => [v.produitId, v.dosesAttendues, v.repere]);

  it('2 mois : Ac-VRS (en saison, nombre non fixé), DCaT-HB-VPI-Hib, Pneu-C, Rota (1 dose)', () => {
    expect(liste(naissance('2026-10-10'))).toEqual([
      ['ac-vrs', null, 'Naissance'],
      ['dcat-hb-vpi-hib', 1, '2 mois'],
      ['pneu-c', 1, '2 mois'],
      ['rota', 1, '2 mois'],
    ]);
  });

  it('6 mois : 2 doses aux repères 2 et 4 mois', () => {
    expect(liste(naissance('2026-06-10'))).toEqual([
      ['ac-vrs', null, 'Naissance'],
      ['dcat-hb-vpi-hib', 2, '2 mois'],
      ['pneu-c', 2, '2 mois'],
      ['rota', 2, '2 mois'],
    ]);
  });

  it('13 mois : 3e dose de DCaT-VPI-Hib et de Pneu-C-20, 1re dose de RRO-Var à 1 an', () => {
    expect(liste(naissance('2025-11-10'))).toEqual([
      ['ac-vrs', null, 'Naissance'],
      ['dcat-hb-vpi-hib', 3, '2 mois'],
      ['pneu-c', 3, '2 mois'],
      ['rota', 2, '2 mois'],
      ['rro-var', 1, '1 an'],
    ]);
  });

  it('5 ans : repères de 18 mois et de 4 à 6 ans', () => {
    expect(liste(profil({ ans: 5, date_reference: REF }))).toEqual([
      ['ac-vrs', null, 'Naissance'],
      ['dcat-hb-vpi-hib', 3, '2 mois'],
      ['pneu-c', 3, '2 mois'],
      ['rota', 2, '2 mois'],
      ['rro-var', 2, '1 an'],
      ['hahb', 1, '18 mois'],
      ['men-c-acwy', 1, '18 mois'],
      ['dcat-dt', 1, '4 à 6 ans'],
    ]);
  });

  it('30 ans enceinte : critères des adultes (VPH : 0 dose à 21 ans et plus, non proposé)', () => {
    expect(liste(profil({ ans: 30, date_reference: REF, concepts: { grossesse: 'present' } }))).toEqual([
      ['dcat-dt', 3, null],
      ['vpi', null, null],
      ['rro', 2, null],
      ['var', null, null],
    ]);
  });

  it('45 ans : RRO 2 doses (née depuis 1980)', () => {
    expect(liste(profil({ ans: 45, date_reference: REF }))).toEqual([
      ['dcat-dt', 3, null],
      ['vpi', null, null],
      ['rro', 2, null],
      ['var', null, null],
    ]);
  });

  it('67 ans : RRO 1 dose (rubéole, née avant 1970), Pneu-C et grippe à 65 ans; pas encore le zona (71 ans)', () => {
    expect(liste(profil({ ans: 67, date_reference: REF }))).toEqual([
      ['dcat-dt', 3, null],
      ['vpi', null, null],
      ['rro', 1, null],
      ['var', null, null],
      ['pneu-c', 1, '65 ans'],
      ['inf-injectable', 1, '65 ans'],
    ]);
  });

  it('20 ans : VPH proposé, nombre non fixé (« 1 dose de VPH-9 OU 2 doses »); 72 ans : zona 2 doses', () => {
    expect(liste(profil({ ans: 20, date_reference: REF }))).toContainEqual(['vph', null, null]);
    expect(liste(profil({ ans: 72, date_reference: REF }))).toContainEqual(['zona-su', 2, '71 ans']);
  });

  it('âge inconnu : liste vide; chaque citation est mot pour mot dans le PIQ; noms courants', () => {
    expect(liste({ date_reference: REF, age: { mode: 'age', valeur: null, unite: 'ans', date_naissance: null }, concepts: {} })).toEqual([]);
    for (const p of [naissance('2025-11-10'), profil({ ans: 67, date_reference: REF })]) {
      for (const v of vaccinsHistoriquePourProfil({ profil: p, reglesPlan: rp, schemas, donnees })) {
        expect(v.nomCourant).toBe(rp.noms_courants!.find((n) => n.fiche === v.produitId)!.nom);
        v.citations.forEach(citee);
      }
    }
    rp.historique_adultes!.produits.flatMap((h) => h.citations).forEach(citee);
    citee(rp.historique_adultes!.citation);
  });
});
