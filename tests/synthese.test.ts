import { describe, expect, it } from 'vitest';
import { donnees, edition, profil } from './aide';
import { consulter } from '../src/moteur/moteur';
import { Vocabulaire } from '../src/moteur/logique';
import { calendrierPourProfil, construireSynthese, dateLongue, syntheseEnTexte } from '../src/moteur/synthese';
import type { Profil } from '../src/contrat/types';

const voc = new Vocabulaire(donnees.regles.concepts);
const statuts = (p: Profil) => Object.fromEntries(calendrierPourProfil(donnees, p, voc).map((r) => [r.ligne.id, r.statut]));

describe('Calendrier régulier situé selon le profil', () => {
  it('46 ans : repères de l’enfance dépassés, 50 ans à venir', () => {
    const s = statuts(profil({ ans: 46 }));
    expect(s['calendrier-02']).toBe('passe');
    expect(s['calendrier-08']).toBe('passe');
    expect(s['calendrier-10']).toBe('a_venir');
    expect(s['calendrier-12']).toBe('a_venir');
    expect(s['calendrier-09']).toBe('situation');
  });
  it('71 ans : repères 65 ans et 71 ans correspondent', () => {
    const s = statuts(profil({ ans: 71 }));
    expect(s['calendrier-11']).toBe('actuel');
    expect(s['calendrier-12']).toBe('actuel');
    expect(s['calendrier-10']).toBe('passe');
  });
  it('date de naissance connue : échéance exacte du prochain repère', () => {
    const p = profil({ age: { mode: 'naissance', valeur: null, unite: 'ans', date_naissance: '2026-10-07' } });
    const reperes = calendrierPourProfil(donnees, p, voc);
    expect(reperes.find((r) => r.ligne.id === 'calendrier-02')?.statut).toBe('actuel');
    expect(reperes.find((r) => r.ligne.id === 'calendrier-03')?.echeance).toEqual({ debut: '2027-02-07', fin: '2027-02-07' });
  });
  it('âge non saisi : aucun repère d’âge situé', () => {
    const s = statuts(profil({}));
    expect(s['calendrier-02']).toBe('inconnu');
  });
  it('grossesse présente : repère « Femme enceinte » correspond', () => {
    expect(statuts(profil({ ans: 30, concepts: { grossesse: 'present' } }))['calendrier-09']).toBe('actuel');
    expect(statuts(profil({ ans: 30, concepts: { grossesse: 'absent' } }))['calendrier-09']).toBe('non_concerne');
  });
});

describe('Synthèse exportable', () => {
  const p = profil({ ans: 46, concepts: { renale_chronique: 'present' } });
  const r = consulter(donnees, p, { modeEssai: true });
  const s = construireSynthese({ ...donnees, edition }, r, [], p, voc, { modeEssai: true, demo: null });
  const texte = syntheseEnTexte(s);

  it('reprend le profil, les dates et l’avertissement', () => {
    expect(texte).toContain('Âge : 46 ans');
    expect(texte).toContain(`Corpus du ${dateLongue(edition.date_collecte)}`);
    expect(texte).toContain('règles candidates, non validées cliniquement');
    expect(texte).toContain('ne suffit pas à déterminer qu’une dose est due');
  });
  it('HB : précision demandée sans statut attribué', () => {
    const hb = s.produits.find((x) => x.id === 'hb');
    expect(hb?.niveau).toBe('a_preciser');
    expect(hb?.questions.join(' ')).toMatch(/hémodialyse/);
  });
  it('codes et légende officielle conservés', () => {
    expect(texte).toMatch(/\[G — Gratuite\]/);
    expect(texte).toContain('LÉGENDE OFFICIELLE DES CODES');
    expect(texte).toContain(edition.legende.codes[0].signification);
  });
  it('liens officiels vers les indications et l’administration', () => {
    expect(texte).toMatch(/Indications : https:\/\/msss\.gouv\.qc\.ca\//);
    expect(texte).toMatch(/Posologie et calendrier du produit : https:\/\//);
  });
  it('aucune mention trompeuse', () => {
    expect(texte).not.toMatch(/aucun vaccin recommandé/i);
    expect(texte).not.toMatch(/dose due\b(?! :)/);
  });
});

describe('Synthèse limitée au profil déclaré', () => {
  const p = profil({ ans: 46, concepts: { renale_chronique: 'present' } });
  const r = consulter(donnees, p, { modeEssai: true });
  const proches = new Set(['renale_chronique', ...voc.descendants('renale_chronique'), ...voc.ancetres('renale_chronique')]);
  const s = construireSynthese({ ...donnees, edition }, r, [], p, voc, { modeEssai: true, demo: null, proches });
  it('HB : question sur la dialyse conservée, autres facteurs de risque résumés', () => {
    const hb = s.produits.find((x) => x.id === 'hb')!;
    expect(hb.questions.join(' ')).toMatch(/hémodialyse/);
    expect(hb.questions.join(' ')).not.toMatch(/HARSAH/);
    expect(hb.questions_omises + hb.lignes_omises).toBeGreaterThan(0);
    expect(syntheseEnTexte(s)).toContain('Non repris ici (sans lien avec le profil déclaré)');
  });
  it('nombre de précisions raisonnable', () => {
    expect(s.questions.length).toBeLessThan(10);
  });
});
