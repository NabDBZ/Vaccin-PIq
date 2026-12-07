import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { donnees, edition, fiches, RACINE, regles } from './aide';
import { validerRegles } from '../src/moteur/validation';

describe('Totaux de l’instantané importé', () => {
  it('132 lignes d’indication sur 40 fiches, 82 G, 28 R, 20 A, 2 à clarifier', () => {
    expect(edition.totaux.lignes_indication).toBe(132);
    expect(edition.totaux.fiches_indications).toBe(40);
    expect(fiches.flatMap((f) => f.indications)).toHaveLength(132);
    expect(edition.totaux.codes).toEqual({ G: 82, R: 28, A: 20, 'À clarifier': 2 });
  });
  it('12 entrées du calendrier régulier, 13 conditions médicales, 17 milieux ou habitudes de vie', () => {
    expect(donnees.calendrier).toHaveLength(12);
    expect(donnees.lignesProfil.filter((l) => l.tableau === 'conditions')).toHaveLength(13);
    expect(donnees.lignesProfil.filter((l) => l.tableau === 'milieux')).toHaveLength(17);
  });
  it('types de produit distincts : 115 lignes de vaccins, 11 d’immunoglobulines, 4 d’anticorps monoclonal, 2 de test', () => {
    const n = (nat: string) => fiches.filter((f) => f.nature === nat).flatMap((f) => f.indications).length;
    expect([n('vaccin'), n('immunoglobulines'), n('anticorps monoclonal'), n('test cutané')]).toEqual([115, 11, 4, 2]);
  });
  it('chaque produit des tableaux transversaux est relié à une fiche (sauf « Vaccination de base »)', () => {
    for (const l of [...donnees.lignesProfil, ...donnees.calendrier])
      for (const p of l.produits) expect(p.vaccination_de_base || p.fiches.length > 0, `${l.id} ${p.sigle}`).toBe(true);
  });
});

describe('Lignes discordantes de la fiche d’encéphalite japonaise', () => {
  const ej = fiches.find((f) => f.id === 'ej')!;
  it('L2 et L3 sont « À clarifier », conservent les valeurs brutes et leur lien source', () => {
    for (const r of ['L2', 'L3']) {
      const i = ej.indications.find((x) => x.repere === r)!;
      expect(i.code_piq).toBe('À clarifier');
      expect(i.discordance).toBe(true);
      expect(i.pictogramme).toBe('R');
      expect(i.libelle_accessible).toBe('Autorisée');
      expect(i.source_url).toBe('https://msss.gouv.qc.ca/professionnels/vaccination/piq-vaccins/encephalite-japonaise-ej/#indications');
    }
    expect(ej.indications.find((x) => x.repere === 'L1')!.code_piq).toBe('R');
  });
  it('aucune règle ne vise une ligne à clarifier', () => {
    expect(regles.regles.filter((r) => r.indication === 'ej#L2' || r.indication === 'ej#L3')).toHaveLength(0);
  });
});

describe('Règles rédigées', () => {
  it('toutes les références sont valides et tous les cas d’essai sont rejoués avec succès', () => {
    const v = validerRegles({
      concepts: regles.concepts,
      regles: regles.regles,
      fenetres: regles.fenetres_calendrier,
      qualificatifs: regles.qualificatifs,
      indications: new Map(fiches.flatMap((f) => f.indications.map((i) => [i.id, i] as const))),
      lignesProfil: donnees.lignesProfil,
      calendrier: donnees.calendrier,
    });
    expect(v.erreurs).toEqual([]);
  });
  it('aucune règle n’est validée : toutes restent candidates à la révision clinique', () => {
    expect(regles.regles.length).toBeGreaterThanOrEqual(4);
    expect(regles.regles.every((r) => r.validation.etat === 'candidate')).toBe(true);
    expect(regles.fenetres_calendrier.every((r) => r.validation.etat === 'candidate')).toBe(true);
    expect(regles.qualificatifs.every((r) => r.validation.etat === 'candidate')).toBe(true);
  });
});

describe('Confidentialité du profil', () => {
  const fichiers = (d: string): string[] =>
    readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? fichiers(join(d, f)) : [join(d, f)]));
  const code = fichiers(join(RACINE, 'src'))
    .filter((f) => /\.(tsx?|css)$/.test(f))
    .map((f) => [f, readFileSync(f, 'utf-8')] as const);
  it('aucun stockage persistant, journal, analytique ni envoi réseau autre que le chargement des données', () => {
    for (const [f, t] of code) {
      expect(t, f).not.toMatch(/localStorage|sessionStorage|indexedDB|document\.cookie|console\.(log|info|debug)|sendBeacon|gtag|analytics/);
      for (const m of t.matchAll(/fetch\(([^)]*)\)/g)) expect(m[1], f).toMatch(/chemin/);
    }
  });
  it('aucune donnée de profil dans les routes (paramètres limités aux identifiants de fiche et de passage)', () => {
    const app = readFileSync(join(RACINE, 'src/App.tsx'), 'utf-8');
    const routes = [...app.matchAll(/path="([^"]+)"/g)].map((m) => m[1]);
    expect(routes).toEqual(['/', '/recherche', '/fiches', '/fiches/:id', '/passages/:id', '/couverture', '*']);
    for (const [f, t] of code) expect(t, f).not.toMatch(/useSearchParams|URLSearchParams|history\.pushState/);
  });
});
