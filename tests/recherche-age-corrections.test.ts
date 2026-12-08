import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { RACINE, passages, regles } from './aide';
import { IndexRecherche, extraits, rechercherConcepts, type PassageIndexe } from '../src/moteur/recherche';
import { AGE_MAX_ANS, intervalleNaissance, versIso, versJour } from '../src/moteur/age';
import type { CategoriePage, SaisieAge, UniteAge } from '../src/contrat/types';

const toutes: CategoriePage[] = ['courant', 'historique', 'bibliographie', 'feuillet'];
const actif = JSON.parse(readFileSync(join(RACINE, 'public/donnees/index.json'), 'utf-8')).active as string;

describe('Sélecteur de conditions : ordre des suggestions (M2)', () => {
  const c = regles.concepts;
  const premier = (q: string) => rechercherConcepts(c, q)[0]?.id;
  it('« asthme » propose d’abord le concept général « Asthme bronchique »', () => {
    expect(premier('asthme')).toBe('asthme');
    expect(premier('  Asthme ')).toBe('asthme');
    expect(premier('asthm')).toBe('asthme');
    const ids = rechercherConcepts(c, 'asthme').map((x) => x.id);
    expect(ids.indexOf('asthme')).toBeLessThan(ids.indexOf('asthme_grave_suivi'));
  });
  it('la correspondance exacte du libellé passe avant tout le reste', () => {
    expect(premier('Asthme assez grave pour suivi médical régulier ou soins hospitaliers')).toBe('asthme_grave_suivi');
    expect(premier('diabète')).toBe(c.find((x) => x.libelle === 'Diabète')!.id);
  });
  it('à pertinence égale, un concept passe avant ses descendants', () => {
    for (const q of ['asth', 'diab', 'gcs', 'grossesse', 'asplénie']) {
      const res = rechercherConcepts(c, q);
      const rang = new Map(res.map((x, i) => [x.id, i]));
      for (const x of res)
        for (const p of x.parents ?? []) if (rang.has(p) && res.find((y) => y.id === p)) {
          // Le parent n’est après l’enfant que s’il correspond moins bien à la requête.
          const parent = res.find((y) => y.id === p)!;
          const prefixe = (l: string) => l.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').startsWith(q.normalize('NFD').replace(/[̀-ͯ]/g, ''));
          if (prefixe(parent.libelle) === prefixe(x.libelle)) expect(rang.get(p)!, `${q} : ${p} avant ${x.id}`).toBeLessThan(rang.get(x.id)!);
        }
    }
  });
});

describe('Recherche documentaire : performance et extraits', () => {
  it('les extraits ne sont calculés que pour les résultats lus', () => {
    const index = new IndexRecherche(passages());
    const espion = vi.spyOn(index, 'extraitsPour');
    const { resultats } = index.rechercher('vaccin', { elargie: false, categories: toutes });
    expect(resultats.length).toBeGreaterThan(500);
    expect(espion).not.toHaveBeenCalled();
    const page = resultats.slice(0, 20).map((r) => r.extrait);
    expect(espion).toHaveBeenCalledTimes(20);
    expect(page.every((e) => e.length > 0)).toBe(true);
    // Mémorisé : une seconde lecture ne recalcule pas.
    void resultats[0].extrait;
    expect(espion).toHaveBeenCalledTimes(20);
  });
  it('« vaccin » (recherche + extraits de la première page) en moins de 50 ms', () => {
    const index = new IndexRecherche(passages());
    index.rechercher('vaccin', { elargie: false, categories: toutes }); // échauffement
    const t0 = performance.now();
    const { resultats } = index.rechercher('vaccin', { elargie: false, categories: toutes });
    resultats.slice(0, 20).forEach((r) => r.extrait);
    expect(performance.now() - t0).toBeLessThan(50);
  });
  it('les extraits mis en cache sont identiques au calcul direct', () => {
    const index = new IndexRecherche(passages());
    for (const r of index.rechercher('hépatite B', { elargie: false, categories: toutes }).resultats.slice(0, 30))
      expect(r.extrait).toEqual(extraits(r.passage.texte, r.termes));
  });
  it('l’indexation par tranches donne les mêmes résultats que l’indexation complète', async () => {
    const legers = JSON.parse(readFileSync(join(RACINE, 'public/donnees', actif, 'passages-index.json'), 'utf-8')) as PassageIndexe[];
    const differe = new IndexRecherche(legers, { differe: true });
    expect(differe.pret).toBe(false);
    let tranches = 0;
    await differe.indexerParTranches(async () => void tranches++, 2);
    expect(differe.pret).toBe(true);
    expect(tranches).toBeGreaterThan(1);
    const complet = new IndexRecherche(passages());
    for (const q of ['Zona-SU', 'hémodialyse', 'rage postexposition', 'grossesse']) {
      const a = differe.rechercher(q, { elargie: false, categories: toutes }).resultats.map((r) => [r.passage.id, r.score.toFixed(6)]);
      const b = complet.rechercher(q, { elargie: false, categories: toutes }).resultats.map((r) => [r.passage.id, r.score.toFixed(6)]);
      expect(a, q).toEqual(b);
    }
  });
  it('passages-index.json contient les passages de passages.json sans le HTML', () => {
    const legers = JSON.parse(readFileSync(join(RACINE, 'public/donnees', actif, 'passages-index.json'), 'utf-8')) as (PassageIndexe & { html?: string })[];
    const complets = passages();
    expect(legers.length).toBe(complets.length);
    legers.forEach((p, i) => {
      expect(p.html).toBeUndefined();
      const { html: _html, ...attendu } = complets[i];
      expect(p).toEqual(attendu);
    });
  });
});

describe('Âge : années incomplètes et plafond commun (m1, m10)', () => {
  const R = '2026-12-07';
  const age = (valeur: number, unite: UniteAge): SaisieAge => ({ mode: 'age', valeur, unite, date_naissance: null });
  const naissance = (d: string): SaisieAge => ({ mode: 'naissance', valeur: null, unite: 'ans', date_naissance: d });
  it('une année à 1, 2 ou 3 chiffres n’est jamais interprétée comme 19xx', () => {
    for (const d of ['0050-06-01', '0024-01-15', '0005-03-03', '0199-12-31', '0000-01-01']) expect(versJour(d), d).toBeNull();
    expect(versIso(versJour('1950-06-01')!)).toBe('1950-06-01');
    expect(versIso(versJour('2024-02-29')!)).toBe('2024-02-29');
    expect(versJour('2023-02-29')).toBeNull();
    expect(versJour('2026-13-01')).toBeNull();
  });
  it('date de naissance à année incomplète : erreur explicite, pas un âge de 76 ans', () => {
    const r = intervalleNaissance(naissance('0050-06-01'), R);
    expect(r).toHaveProperty('erreur');
    expect((r as { erreur: string }).erreur).toMatch(/incomplète/);
    expect(intervalleNaissance(age(65, 'ans'), '0026-12-07')).toHaveProperty('erreur');
  });
  it('le même plafond de 130 ans s’applique à toutes les unités et à la date de naissance', () => {
    expect(AGE_MAX_ANS).toBe(130);
    const ok = (s: SaisieAge) => expect(intervalleNaissance(s, R), JSON.stringify(s)).not.toHaveProperty('erreur');
    const ko = (s: SaisieAge) => expect(intervalleNaissance(s, R), JSON.stringify(s)).toHaveProperty('erreur');
    ok(age(130, 'ans'));
    ko(age(131, 'ans'));
    ok(age(130 * 12 + 11, 'mois'));
    ko(age(131 * 12, 'mois'));
    ko(age(1_600, 'mois'));
    ok(age(6_700, 'semaines'));
    ko(age(7_000, 'semaines'));
    ok(age(47_000, 'jours'));
    ko(age(50_000, 'jours'));
    ko(age(1e12, 'jours'));
    ok(naissance('1896-12-08'));
    ko(naissance('1895-12-07'));
    ok(naissance('1900-01-01'));
  });
  it('intervalle correct pour une naissance antérieure à 1970', () => {
    const iv = intervalleNaissance(age(65, 'ans'), R) as { min: number; max: number };
    expect(versIso(iv.max)).toBe('1961-12-07');
    expect(versIso(iv.min)).toBe('1960-12-08');
  });
});
