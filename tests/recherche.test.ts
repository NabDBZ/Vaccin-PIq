import { describe, expect, it } from 'vitest';
import { fiches, passages } from './aide';
import { IndexRecherche, fichesCorrespondantes } from '../src/moteur/recherche';
import type { CategoriePage } from '../src/contrat/types';

const toutes: CategoriePage[] = ['courant', 'historique', 'bibliographie', 'feuillet'];
const index = new IndexRecherche(passages());
const chercher = (q: string, elargie = false, categories = toutes) => index.rechercher(q, { elargie, categories });

describe('Recherche documentaire', () => {
  it('ignore la casse et les accents', () => {
    const a = chercher('hépatite B').resultats.map((r) => r.passage.id);
    const b = chercher('HEPATITE b').resultats.map((r) => r.passage.id);
    expect(a.length).toBeGreaterThan(10);
    expect(b).toEqual(a);
  });
  it('accepte un sigle, un nom de vaccin, une maladie et une situation', () => {
    for (const q of ['Zona-SU', 'Pneu-C', 'rougeole', 'hémodialyse', 'grossesse', 'GCSH']) expect(chercher(q).resultats.length, q).toBeGreaterThan(0);
    expect(fichesCorrespondantes(fiches, 'HB').map((f) => f.id)).toContain('hb');
    expect(fichesCorrespondantes(fiches, 'grippe').map((f) => f.id)).toEqual(['inf-aviaire', 'inf-injectable', 'inf-intranasal']);
  });
  it('donne la fiche, la rubrique, un extrait et un lien officiel', () => {
    const r = chercher('immunodéprimées 18 ans zona').resultats[0];
    expect(r.passage.titre_page).toMatch(/Zona-SU/);
    expect(r.passage.rubrique.at(-1)).toBe('Indications');
    expect(r.passage.url_officielle).toBe('https://msss.gouv.qc.ca/professionnels/vaccination/piq-vaccins/zona-su-vaccin-sous-unitaire-contre-le-zona/#indications');
    expect(r.extrait[0].correspondance.length).toBeGreaterThan(0);
  });
  it('distingue les fiches courantes des bulletins historiques', () => {
    const r = chercher('Zona-SU');
    expect(r.parCategorie.courant).toBeGreaterThan(0);
    expect(r.parCategorie.historique).toBeGreaterThan(0);
    const courants = chercher('Zona-SU', false, ['courant']).resultats;
    expect(courants.every((x) => x.passage.categorie === 'courant')).toBe(true);
  });
  it('sans résultat : liste vide; la recherche élargie retrouve une orthographe approchée', () => {
    expect(chercher('xyzzyq inexistant').resultats).toHaveLength(0);
    expect(chercher('rougeolle').resultats).toHaveLength(0);
    expect(chercher('rougeolle', true).resultats.length).toBeGreaterThan(0);
  });
});
