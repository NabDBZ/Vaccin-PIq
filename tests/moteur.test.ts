import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { donnees, profil, RACINE } from './aide';
import { consulter } from '../src/moteur/moteur';
import { evaluer, Vocabulaire } from '../src/moteur/logique';
import { ajouter, intervalleNaissance, evaluerMin, evaluerMax, versJour } from '../src/moteur/age';
import { conceptsRecette } from '../src/demo/profils';
import type { Expr, Profil } from '../src/contrat/types';

const voc = new Vocabulaire(donnees.regles.concepts);
/** Produits présentés et produits écartés selon les réponses (précision non remplie, lignes non applicables). */
const tousProduits = (r: ReturnType<typeof consulter>) => [...r.produits, ...(r.exclus ?? []).map((x) => x.produit)];

describe('Recette Zona-SU (9 profils synthétiques)', () => {
  const recette = JSON.parse(readFileSync(join(RACINE, 'sources/edition-2026-12-07/recette-zona-su.json'), 'utf-8'));
  for (const [n, p] of (recette.profils as any[]).entries()) {
    it(`cas ${n + 1} : ${p.age_ans_revolus} ans, immunodépression ${p.immunodepression_selon_PIQ}, condition de la note ${p.au_moins_une_condition_de_la_note_ligne_4}`, () => {
      const r = consulter(donnees, profil({ ans: p.age_ans_revolus, concepts: conceptsRecette(p.immunodepression_selon_PIQ, p.au_moins_une_condition_de_la_note_ligne_4) }), { modeEssai: true });
      const zona = r.produits.find((x) => x.fiche.id === 'zona-su');
      const lignes = (etat: string) =>
        (zona?.evaluations ?? []).filter((e) => e.etat === etat).map((e) => Number(e.indication.repere.slice(1))).sort();
      expect(lignes('applicable')).toEqual(p.lignes_correspondantes);
      expect(lignes('a_preciser')).toEqual(p.lignes_a_preciser);
    });
  }
  it('sans mode d’essai, aucune règle candidate n’est exercée', () => {
    const r = consulter(donnees, profil({ ans: 71 }), { modeEssai: false });
    expect(r.produits.flatMap((p) => p.evaluations)).toHaveLength(0);
    // La piste du calendrier (71 ans) reste disponible.
    expect(r.produits.find((p) => p.fiche.id === 'zona-su')?.pistes[0].ligne_id).toBe('calendrier-12');
  });
  it('diabète sans précision : la ligne A demande le caractère insulinodépendant', () => {
    const r = consulter(donnees, profil({ ans: 46, concepts: { diabete: 'present', immunodepression: 'absent' } }), { modeEssai: true });
    const l4 = r.produits.find((p) => p.fiche.id === 'zona-su')!.evaluations.find((e) => e.indication.repere === 'L4')!;
    expect(l4.etat).toBe('a_preciser');
    expect(l4.manquants.map((m) => m.cle)).toContain('diabete_insulinodependant');
  });
});

describe('Pistes « À consulter pour ce profil »', () => {
  it('maladie rénale chronique : ligne du tableau et vaccins; HB à préciser sans statut attribué', () => {
    const r = consulter(donnees, profil({ ans: 46, concepts: { renale_chronique: 'present' } }), { modeEssai: false });
    const ids = r.produits.map((p) => p.fiche.id).sort();
    expect(ids).toEqual(['covid-19', 'hb', 'inf-injectable', 'pneu-c'].sort());
    // « Inf » du tableau : Inf intranasal vise les 2 à 17 ans (ligne L1) — écarté à 46 ans (audit 03, ECP-1).
    expect(r.exclus?.map((x) => x.produit.fiche.id)).toEqual(['inf-intranasal']);
    const hb = r.produits.find((p) => p.fiche.id === 'hb')!;
    expect(hb.pistes[0].ligne_id).toBe('conditions-03');
    expect(hb.pistes[0].produit.precision).toBe('si hémodialyse, dialyse péritonéale ou insuffisance rénale chronique');
    expect(hb.pistes[0].qualificatif?.valeur).toBe('inconnu');
    expect(hb.niveau).toBe('a_preciser');
    expect(hb.evaluations).toHaveLength(0);
    expect(r.vaccinationDeBase.map((p) => p.ligne_id)).toContain('conditions-03');
  });
  it('maladie rénale avec dialyse : la précision HB est remplie; absente : non remplie', () => {
    const oui = consulter(donnees, profil({ ans: 46, concepts: { dialyse: 'present' } }), { modeEssai: false });
    expect(oui.produits.find((p) => p.fiche.id === 'hb')!.pistes[0].qualificatif?.valeur).toBe('vrai');
    const non = consulter(donnees, profil({ ans: 46, concepts: { renale_chronique: 'present', dialyse: 'absent', insuffisance_renale_chronique: 'absent' } }), { modeEssai: false });
    expect(tousProduits(non).find((p) => p.fiche.id === 'hb')!.pistes[0].qualificatif?.valeur).toBe('faux');
    // Précision non remplie : jamais « À consulter pour ce profil » (audit 03, ECP-2).
    expect(non.produits.some((p) => p.fiche.id === 'hb')).toBe(false);
  });
  it('asthme grave : qualificatif Pneu-C 50 ans et plus faux la veille, vrai le jour du 50e anniversaire', () => {
    const q = (naissance: string) =>
      tousProduits(consulter(donnees, profil({ age: { mode: 'naissance', valeur: null, unite: 'ans', date_naissance: naissance }, concepts: { asthme_grave_suivi: 'present' } }), { modeEssai: false }))
        .find((p) => p.fiche.id === 'pneu-c')!
        .pistes.find((x) => x.ligne_id === 'conditions-05')!.qualificatif?.valeur;
    expect(q('1976-12-08')).toBe('faux');
    expect(q('1976-12-07')).toBe('vrai');
    expect(q('1976-12-06')).toBe('vrai');
  });
  it('immunodépression : les qualificatifs restent attachés au bon produit', () => {
    const r = consulter(donnees, profil({ ans: 30, concepts: { immunodepression: 'present' } }), { modeEssai: false });
    const q = (id: string) => tousProduits(r).find((p) => p.fiche.id === id)!.pistes.find((x) => x.ligne_id === 'conditions-11')!.qualificatif;
    expect(q('vph')?.valeur).toBe('vrai'); // 21 à 45 ans
    expect(q('zona-su')?.valeur).toBe('vrai'); // 18 ans et plus
    expect(q('men-b')?.valeur).toBe('inconnu'); // GCSH ou déficiences
    expect(q('vrs')?.manquants.map((m) => m.cle).sort()).toEqual(['car_t', 'gcsh', 'greffe_pulmonaire']);
    expect(q('ac-vrs')?.valeur).toBe('faux'); // nourrissons
  });
  it('calendrier : 65 ans fait ressortir Pneu-C-21 et Inf; grossesse fait ressortir dcaT', () => {
    const r = consulter(donnees, profil({ ans: 65 }), { modeEssai: false });
    expect(r.produits.flatMap((p) => p.pistes).map((p) => p.produit.sigle).sort()).toEqual(['Inf', 'Pneu-C-21']);
    expect(r.produits.map((p) => p.fiche.id)).not.toContain('inf-intranasal');
    const g = consulter(donnees, profil({ ans: 30, concepts: { grossesse: 'present' } }), { modeEssai: false });
    expect(g.produits.map((p) => p.fiche.id)).toEqual(['dcat-dt']);
  });
  it('aucun critère : aucun produit (l’interface affiche « Aucun passage trouvé », jamais « aucun vaccin recommandé »)', () => {
    const r = consulter(donnees, profil({}), { modeEssai: true });
    expect(r.produits.filter((p) => p.niveau !== 'a_preciser')).toHaveLength(0);
  });
});

describe('Âge civil et bornes', () => {
  const r = versJour('2026-12-07')!;
  const iv = (p: Profil['age']) => intervalleNaissance(p, '2026-12-07') as { min: number; max: number };
  const borne = (valeur: number, unite: 'ans' | 'mois' | 'semaines' | 'jours') => ({ valeur, unite, inclusif: true });
  it('veille, jour et lendemain d’une borne (date de naissance)', () => {
    const naissance = (d: string) => iv({ mode: 'naissance', valeur: null, unite: 'ans', date_naissance: d });
    expect(evaluerMin(naissance('2008-12-08'), r, borne(18, 'ans'))).toBe('faux');
    expect(evaluerMin(naissance('2008-12-07'), r, borne(18, 'ans'))).toBe('vrai');
    expect(evaluerMin(naissance('2008-12-06'), r, borne(18, 'ans'))).toBe('vrai');
  });
  it('29 février : l’anniversaire civil est retenu le 28 février les années non bissextiles', () => {
    expect(ajouter(versJour('2008-02-29')!, 1, 'ans')).toBe(versJour('2009-02-28'));
    expect(ajouter(versJour('2026-01-31')!, 1, 'mois')).toBe(versJour('2026-02-28'));
  });
  it('un âge imprécis qui chevauche la borne déclenche une précision', () => {
    // « 4 mois » : entre 17 et 21 semaines environ ; la borne de 20 semaines est indéterminée.
    expect(evaluerMax(iv({ mode: 'age', valeur: 4, unite: 'mois', date_naissance: null }), r, { valeur: 20, unite: 'semaines', inclusif: false })).toBe('inconnu');
    // « 20 semaines » exactes : la borne « moins de 20 semaines » n’est pas remplie.
    expect(evaluerMax(iv({ mode: 'age', valeur: 20, unite: 'semaines', date_naissance: null }), r, { valeur: 20, unite: 'semaines', inclusif: false })).toBe('faux');
    // « 1 an » ne permet pas de trancher « moins de 18 mois ».
    expect(evaluerMax(iv({ mode: 'age', valeur: 1, unite: 'ans', date_naissance: null }), r, { valeur: 18, unite: 'mois', inclusif: false })).toBe('inconnu');
  });
  it('49 ans révolus satisfait « 18 à 49 ans »; 50 ans non', () => {
    const b = { valeur: 49, unite: 'ans' as const, inclusif: true };
    expect(evaluerMax(iv({ mode: 'age', valeur: 49, unite: 'ans', date_naissance: null }), r, b)).toBe('vrai');
    expect(evaluerMax(iv({ mode: 'age', valeur: 50, unite: 'ans', date_naissance: null }), r, b)).toBe('faux');
  });
  it('saisies invalides', () => {
    expect(intervalleNaissance({ mode: 'age', valeur: -1, unite: 'ans', date_naissance: null }, '2026-12-07')).toHaveProperty('erreur');
    expect(intervalleNaissance({ mode: 'age', valeur: 2.5, unite: 'ans', date_naissance: null }, '2026-12-07')).toHaveProperty('erreur');
    expect(intervalleNaissance({ mode: 'naissance', valeur: null, unite: 'ans', date_naissance: '2030-01-01' }, '2026-12-07')).toHaveProperty('erreur');
    expect(intervalleNaissance({ mode: 'age', valeur: null, unite: 'ans', date_naissance: null }, '2026-12-07')).toBeNull();
  });
});

describe('Logique à trois valeurs', () => {
  const p = (concepts: Profil['concepts']) => profil({ ans: 40, concepts });
  const ou: Expr = { un_parmi: [{ concept: 'lupus' }, { concept: 'mii' }] };
  const et: Expr = { tous: [{ concept: 'lupus' }, { concept: 'mii' }] };
  it('OU : un vrai suffit; tous faux pour faux; sinon inconnu', () => {
    expect(evaluer(ou, p({ lupus: 'present' }), voc).valeur).toBe('vrai');
    expect(evaluer(ou, p({ lupus: 'absent', mii: 'absent' }), voc).valeur).toBe('faux');
    expect(evaluer(ou, p({ lupus: 'absent' }), voc).valeur).toBe('inconnu');
  });
  it('ET : un faux suffit; tous vrais pour vrai; sinon inconnu', () => {
    expect(evaluer(et, p({ lupus: 'absent' }), voc).valeur).toBe('faux');
    expect(evaluer(et, p({ lupus: 'present', mii: 'present' }), voc).valeur).toBe('vrai');
    expect(evaluer(et, p({ lupus: 'present' }), voc).valeur).toBe('inconnu');
  });
  it('NON préserve inconnu; hiérarchie des concepts', () => {
    expect(evaluer({ non: { concept: 'lupus' } }, p({}), voc).valeur).toBe('inconnu');
    expect(voc.resoudre('renale_chronique', { dialyse: 'present' }).etat).toBe('present');
    expect(voc.resoudre('dialyse', { renale_chronique: 'absent' }).etat).toBe('absent');
    expect(voc.resoudre('diabete_insulinodependant', { diabete: 'present' }).etat).toBe('inconnu');
  });
});
