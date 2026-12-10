/**
 * Questionnaire adaptatif (plan v5, §7) : couverture « aucun oubli », aucune question inutile,
 * équivalence avec la saisie à la main, « Non à tout », cas concrets et temps de calcul.
 *
 * Deux jeux de données : le paquet importé (public/donnees) et le vocabulaire source
 * (regles/concepts.json, avec les regroupements du questionnaire), tel qu’il sera après `npm run import`.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { donnees, fiches, profil, RACINE } from './aide';
import { consulter, type DonneesMoteur } from '../src/moteur/moteur';
import { Vocabulaire } from '../src/moteur/logique';
import { validerRegles } from '../src/moteur/validation';
import {
  avecDeductions,
  conceptsDecisifs,
  construireQuestionnaire,
  deductionsAge,
  formulation,
  nonATout,
  pucesRapides,
  questionsVisibles,
  signatureResultat,
  toutesQuestions,
  type Questionnaire,
  type QuestionProfil,
} from '../src/moteur/questionnaire';
import { appliquerChangements } from '../src/etat/consultation';
import type { Concept, Etat3, Profil, SaisieAge } from '../src/contrat/types';

const conceptsSource = (JSON.parse(readFileSync(join(RACINE, 'regles/concepts.json'), 'utf-8')) as { concepts: Concept[] }).concepts;
const source: DonneesMoteur = { ...donnees, regles: { ...donnees.regles, concepts: conceptsSource } };
const JEUX: [string, DonneesMoteur][] = [
  ['paquet importé', donnees],
  ['vocabulaire source', source],
];

const age = (valeur: number, unite: SaisieAge['unite']): SaisieAge => ({ mode: 'age', valeur, unite, date_naissance: null });
const AGES: [string, SaisieAge, boolean][] = [
  // [nom, âge, grossesse pertinente]
  ['0 jour', age(0, 'jours'), false],
  ['2 mois', age(2, 'mois'), false],
  ['18 mois', age(18, 'mois'), false],
  ['5 ans', age(5, 'ans'), false],
  ['15 ans', age(15, 'ans'), true],
  ['30 ans', age(30, 'ans'), true],
  ['46 ans', age(46, 'ans'), true],
  ['65 ans', age(65, 'ans'), false],
  ['71 ans', age(71, 'ans'), false],
  ['80 ans', age(80, 'ans'), false],
];
const PROFILS: [string, Profil][] = AGES.flatMap(([nom, a, g]) => [
  [nom, profil({ age: a })] as [string, Profil],
  ...(g ? [[`${nom} + grossesse`, profil({ age: a, concepts: { grossesse: 'present' } })] as [string, Profil]] : []),
]);

const sig = (d: DonneesMoteur, p: Profil, modeEssai: boolean) => signatureResultat(consulter(d, p, { modeEssai }));
const avec = (p: Profil, c: Record<string, Etat3 | null>): Profil => appliquerChangements({ profil: p, deduites: {} }, c).profil;

/** Concepts dont la réponse change le résultat, par évaluation exhaustive du moteur complet (référence). */
function decisifsExhaustifs(d: DonneesMoteur, p: Profil, voc: Vocabulaire, modeEssai: boolean): Set<string> {
  const base = sig(d, p, modeEssai);
  const r = new Set<string>();
  for (const c of voc.concepts) {
    const explicite = p.concepts[c.id];
    const res = voc.resoudre(c.id, p.concepts);
    if ((explicite === undefined || explicite === 'inconnu') && (res.par || res.conflit)) continue;
    const variantes: Record<string, Etat3 | null>[] = [{ [c.id]: 'present' }, { [c.id]: 'absent' }];
    if (explicite === 'present' || explicite === 'absent') variantes.push({ [c.id]: null });
    if (variantes.some((v) => sig(d, avec(p, v), modeEssai) !== base)) r.add(c.id);
  }
  return r;
}

/** Chemin (concepts parents, de la racine au parent direct) de chaque question de l’arbre. */
function chemins(q: Questionnaire): Map<string, string[]> {
  const m = new Map<string, string[]>();
  const visiter = (x: QuestionProfil, ch: string[]) => {
    m.set(x.concept, ch);
    for (const s of x.sousQuestions) visiter(s, [...ch, x.concept]);
  };
  for (const g of q.groupes) for (const x of g.questions) visiter(x, []);
  return m;
}

describe('Vocabulaire source : formulations et cohérence', () => {
  const voc = new Vocabulaire(conceptsSource);
  it('chaque concept a une question rédigée, posée en langage clair (« … ? »)', () => {
    expect(conceptsSource.filter((c) => !c.question?.trim()).map((c) => c.id)).toEqual([]);
    for (const c of conceptsSource) {
      const f = formulation(voc, c.id);
      expect(f.libelle, c.id).toMatch(/\?$/);
      expect(f.libelle.length, c.id).toBeGreaterThan(10);
    }
  });
  it('les regroupements du questionnaire sont des parents sans règle ni ligne de tableau', () => {
    const regroupements = conceptsSource.filter((c) => c.groupe === 'Regroupements du questionnaire');
    expect(regroupements.map((c) => c.id).sort()).toEqual(
      ['communaute_particuliere', 'entourage_a_risque', 'exposition_recente', 'habitudes_risque_its', 'maladie_chronique', 'mere_hepatite_b', 'milieu_vie_collectif', 'travail_milieu_risque', 'voyage_prevu'].sort(),
    );
    for (const c of regroupements) {
      expect(c.ligne_profil, c.id).toBeUndefined();
      expect(voc.enfantsDirects(c.id).length, c.id).toBeGreaterThan(0);
    }
  });
  it('références valides et cas d’essai rejoués avec le vocabulaire source', () => {
    const v = validerRegles({
      concepts: conceptsSource,
      regles: donnees.regles.regles,
      fenetres: donnees.regles.fenetres_calendrier,
      qualificatifs: donnees.regles.qualificatifs,
      indications: new Map(fiches.flatMap((f) => f.indications.map((i) => [i.id, i] as const))),
      lignesProfil: donnees.lignesProfil,
      calendrier: donnees.calendrier,
    });
    expect(v.erreurs).toEqual([]);
  });
  it('le vocabulaire source ne diffère du paquet importé que par les questions et les regroupements', () => {
    const importe = new Map(donnees.regles.concepts.map((c) => [c.id, c]));
    for (const c of conceptsSource) {
      const avant = importe.get(c.id);
      if (!avant) {
        expect(c.groupe, c.id).toBe('Regroupements du questionnaire');
        continue;
      }
      const { question: _q1, parents: p1, ...reste1 } = c;
      const { question: _q2, parents: p2, ...reste2 } = avant;
      expect(reste1, c.id).toEqual(reste2);
      // Parents : ceux d’avant, plus au plus un regroupement.
      const ajoutes = (p1 ?? []).filter((x) => !(p2 ?? []).includes(x));
      expect((p2 ?? []).every((x) => (p1 ?? []).includes(x)), c.id).toBe(true);
      expect(ajoutes.length, c.id).toBeLessThanOrEqual(1);
      if (avant.question) expect(c.question, c.id).toBe(avant.question);
    }
  });
});

describe('Concepts décisifs : identiques à l’évaluation exhaustive du moteur', () => {
  for (const [jeu, d] of JEUX) {
    const voc = new Vocabulaire(d.regles.concepts);
    for (const modeEssai of [false, true])
      for (const [nom, p0] of PROFILS) {
        it(`${jeu}, ${nom}, ${modeEssai ? 'avec' : 'sans'} règles candidates`, () => {
          const p = avecDeductions(p0, voc).profil;
          const rapide = conceptsDecisifs(d, p, voc, { inclureCandidates: modeEssai }).map((x) => x.concept);
          expect(new Set(rapide)).toEqual(decisifsExhaustifs(d, p, voc, modeEssai));
        });
      }
  }
});

describe('Couverture : aucun oubli, aucune question inutile', () => {
  for (const [jeu, d] of JEUX) {
    const voc = new Vocabulaire(d.regles.concepts);
    for (const modeEssai of [false, true])
      for (const [nom, p0] of PROFILS) {
        it(`${jeu}, ${nom}, ${modeEssai ? 'avec' : 'sans'} règles candidates`, { timeout: 30_000 }, () => {
          const opts = { inclureCandidates: modeEssai };
          const q = construireQuestionnaire(d, p0, voc, opts);
          const p1 = avec(p0, q.deductions);
          const decisifs = decisifsExhaustifs(d, p1, voc, modeEssai);
          const ch = chemins(q);
          const deduits = deductionsAge(p0, voc);

          // 1. Aucun oubli : chaque concept décisif est posé (question ou sous-question), ou déduit de l’âge.
          for (const c of decisifs) expect(ch.has(c) || c in deduits, `${c} manque`).toBe(true);

          // 2. Sous-question atteignable : après « Oui » à chaque parent du chemin, le concept est visible,
          //    ou sa réponse ne change plus rien (son effet passait entièrement par le parent).
          const parChemin = new Map<string, string[]>();
          for (const c of decisifs) {
            const chemin = ch.get(c) ?? [];
            if (!chemin.length) continue;
            const k = chemin.join('>');
            if (!parChemin.has(k)) parChemin.set(k, []);
            parChemin.get(k)!.push(c);
          }
          for (const [k, cs] of parChemin) {
            const p2 = avec(p1, Object.fromEntries(k.split('>').map((x) => [x, 'present' as Etat3])));
            const visibles = new Set(
              construireQuestionnaire(d, p2, voc, opts).groupes.flatMap((g) => questionsVisibles(g.questions)).map((x) => x.concept),
            );
            const base = sig(d, p2, modeEssai);
            for (const c of cs) {
              if (visibles.has(c)) continue;
              const change = ['present', 'absent'].some((e) => sig(d, avec(p2, { [c]: e as Etat3 }), modeEssai) !== base);
              expect(change, `${c} : décisif après « Oui » à ${k}, mais non visible`).toBe(false);
            }
          }

          // 3. Aucune question inutile : chaque question change le résultat, ou c’est le parent nécessaire d’une telle question.
          const utile = (x: QuestionProfil): boolean => decisifs.has(x.concept) || x.sousQuestions.some(utile);
          for (const x of q.groupes.flatMap((g) => toutesQuestions(g.questions))) expect(utile(x), `${x.concept} inutile`).toBe(true);
          // Rien n’est posé deux fois.
          const tous = q.groupes.flatMap((g) => toutesQuestions(g.questions)).map((x) => x.concept);
          expect(new Set(tous).size).toBe(tous.length);
          // Compteurs.
          const vis = q.groupes.flatMap((g) => questionsVisibles(g.questions));
          expect(q.total).toBe(vis.length);
          expect(q.repondues).toBe(vis.filter((x) => x.repondue).length);
        });
      }
  }
});

/** Répond à toutes les questions visibles selon les faits, jusqu’à ce qu’il n’en reste plus. */
function parcourir(d: DonneesMoteur, p0: Profil, voc: Vocabulaire, modeEssai: boolean, vrai: (c: string) => boolean) {
  let p = p0;
  let etat = { profil: p0, deduites: {} as Record<string, Etat3> };
  let q = construireQuestionnaire(d, p, voc, { inclureCandidates: modeEssai });
  etat = appliquerChangements(etat, q.deductions, { deduites: true });
  p = etat.profil;
  const reponses: Record<string, Etat3> = {};
  for (let tour = 0; tour < 50; tour++) {
    q = construireQuestionnaire(d, p, voc, { inclureCandidates: modeEssai });
    const restantes = q.groupes.flatMap((g) => questionsVisibles(g.questions)).filter((x) => !x.repondue);
    if (!restantes.length) return { profil: p, reponses, questionnaire: q };
    // Une question à la fois, dans l’ordre d’affichage.
    const x = restantes[0];
    reponses[x.concept] = vrai(x.concept) ? 'present' : 'absent';
    etat = appliquerChangements(etat, { [x.concept]: reponses[x.concept] });
    p = etat.profil;
  }
  throw new Error('questionnaire sans fin');
}

describe('Équivalence : répondre au questionnaire = saisir les concepts à la main', () => {
  const voc = new Vocabulaire(conceptsSource);
  const SCENARIOS: [string, Profil, string[]][] = [
    ['30 ans + grossesse, travailleuse de la santé', profil({ ans: 30, concepts: { grossesse: 'present' } }), ['travailleur_sante', 'grossesse_13_semaines_plus']],
    ['67 ans, diabète et voyage', profil({ ans: 67 }), ['diabete', 'voyage_influenza']],
    ['2 mois, aucun facteur', profil({ age: age(2, 'mois') }), []],
    ['45 ans en CHSLD', profil({ ans: 45, concepts: { chsld: 'present' } }), ['chsld']],
    ['55 ans, dialyse et immunodépression (VIH)', profil({ ans: 55 }), ['dialyse', 'vih']],
  ];
  for (const modeEssai of [false, true])
    for (const [nom, p0, faits] of SCENARIOS) {
      it(`${nom}, ${modeEssai ? 'avec' : 'sans'} règles candidates`, () => {
        const presents = new Set(faits.flatMap((f) => [f, ...voc.ancetres(f)]));
        for (const [k, v] of Object.entries(p0.concepts)) if (v === 'present') for (const a of [k, ...voc.ancetres(k)]) presents.add(a);
        const vrai = (c: string) => presents.has(c);
        const { profil: pq, reponses } = parcourir(source, p0, voc, modeEssai, vrai);

        // a) Mêmes réponses saisies à la main, une à une, dans un autre ordre : même résultat, exactement.
        let pm = p0;
        for (const [k, v] of Object.entries({ ...deductionsAge(p0, voc), ...reponses }).reverse()) pm = avec(pm, { [k]: v });
        expect(consulter(source, pm, { modeEssai })).toEqual(consulter(source, pq, { modeEssai }));

        // b) Saisie exhaustive à la main (chaque concept du vocabulaire, selon les faits) : même résultat.
        const deduits = deductionsAge(p0, voc);
        const exhaustif: Record<string, Etat3> = {};
        for (const c of voc.concepts) {
          if (c.id in deduits) exhaustif[c.id] = deduits[c.id];
          else exhaustif[c.id] = vrai(c.id) ? 'present' : 'absent';
        }
        const pe = { ...p0, concepts: exhaustif };
        expect(sig(source, pq, modeEssai)).toBe(sig(source, pe, modeEssai));

        // c) Plus rien à préciser qui dépende d’une réponse du profil.
        const r = consulter(source, pq, { modeEssai });
        const manquants = r.produits.flatMap((x) => [
          ...x.evaluations.flatMap((e) => e.manquants),
          ...x.pistes.flatMap((pi) => pi.qualificatif?.manquants ?? []),
        ]);
        expect(manquants.filter((m) => voc.parId.has(m.cle)).map((m) => m.cle)).toEqual([]);
        // Un fait n’est jamais contredit; il n’est demandé que s’il change le résultat (sinon il reste inconnu).
        for (const f of faits) expect(voc.resoudre(f, pq.concepts).etat).not.toBe('absent');
      });
    }
});

describe('« Non à tout »', () => {
  for (const [jeu, d] of JEUX) {
    const voc = new Vocabulaire(d.regles.concepts);
    const cas: [string, Profil][] = [
      ...PROFILS,
      ['45 ans, CHSLD, diabète, « je ne sais pas » à l’immunodépression', profil({ ans: 45, concepts: { chsld: 'present', diabete: 'present', immunodepression: 'inconnu' } })],
      ['30 ans, maladie chronique Oui, rein Non', profil({ ans: 30, concepts: { maladie_chronique: 'present', renale_chronique: 'absent' } })],
    ];
    for (const [nom, p0] of cas)
      it(`${jeu}, ${nom}`, () => {
        for (const modeEssai of [false, true]) {
          const q = construireQuestionnaire(d, p0, voc, { inclureCandidates: modeEssai });
          const p = avec(p0, q.deductions);
          for (const g of q.groupes) {
            const ch = nonATout(p, g, voc);
            // Aucune réponse existante modifiée (y compris « Je ne sais pas » et les déductions).
            for (const k of Object.keys(ch)) expect(p.concepts[k], `${g.id} : ${k}`).toBeUndefined();
            expect(Object.values(ch).every((v) => v === 'absent')).toBe(true);
            const apres = avec(p, ch);
            expect(voc.contradictions(apres.concepts)).toEqual([]);
            // Toutes les questions visibles du groupe ont maintenant une réponse. (Une réponse Non peut rendre
            // décisive une nouvelle question, ex. « risque très élevé d’IIP : Non » → « risque élevé? » : elle s’ajoute.)
            const q2 = construireQuestionnaire(d, apres, voc, { inclureCandidates: modeEssai });
            const avant = new Set(questionsVisibles(g.questions).map((x) => x.concept));
            const g2 = q2.groupes.find((x) => x.id === g.id);
            const restantes = g2 ? questionsVisibles(g2.questions).filter((x) => !x.repondue && avant.has(x.concept)) : [];
            expect(restantes.map((x) => x.concept), g.id).toEqual([]);
          }
        }
      });
  }
  it('n’écrase ni un Oui déduit d’une sous-question ni un « Je ne sais pas »', () => {
    const voc = new Vocabulaire(conceptsSource);
    const p = profil({ ans: 45, concepts: { chsld: 'present', immunodepression: 'inconnu' } });
    const q = construireQuestionnaire(source, p, voc, { inclureCandidates: true });
    const tout = Object.assign({}, ...q.groupes.map((g) => nonATout(avec(p, q.deductions), g, voc)));
    expect(tout.milieu_vie_collectif).toBeUndefined();
    expect(tout.chsld).toBeUndefined();
    expect(tout.immunodepression).toBeUndefined();
    expect(tout.rpa).toBe('absent');
  });
});

describe('Déductions de l’âge et puces rapides', () => {
  const voc = new Vocabulaire(conceptsSource);
  it('30 ans : pas d’élève du primaire, ni de nouveau-né; né avant 2009', () => {
    const d = deductionsAge(profil({ ans: 30 }), voc);
    expect(d).toMatchObject({ eleve_4e_primaire: 'absent', mere_hepatite_b: 'absent', ne_depuis_2009_04_01: 'absent', ne_depuis_2019_06_01: 'absent' });
    expect(d.grossesse).toBeUndefined();
  });
  it('2 mois : pas de grossesse; né après 2019; âge inconnu : aucune déduction', () => {
    expect(deductionsAge(profil({ age: age(2, 'mois') }), voc)).toMatchObject({ grossesse: 'absent', ne_depuis_2019_06_01: 'present' });
    expect(deductionsAge(profil({}), voc)).toEqual({});
  });
  it('une réponse donnée contraire à la déduction est conservée et posée', () => {
    const p = profil({ ans: 30, concepts: { eleve_4e_primaire: 'present' } });
    const q = construireQuestionnaire(source, p, voc, { inclureCandidates: true });
    expect(q.deductions.eleve_4e_primaire).toBeUndefined();
    expect(q.groupes.flatMap((g) => g.questions).find((x) => x.concept === 'eleve_4e_primaire')?.reponse).toBe('present');
  });
  it('puces adaptées à l’âge (5 à 6)', () => {
    const ids = (p: Profil) => pucesRapides(p, voc).map((x) => x.concept);
    expect(ids(profil({ ans: 30 }))).toEqual(['grossesse', 'travailleur_sante', 'voyage_prevu', 'maladie_chronique', 'immunodepression', 'milieu_vie_collectif']);
    expect(ids(profil({ ans: 9 }))).toEqual(['voyage_prevu', 'maladie_chronique', 'immunodepression', 'eleve_4e_primaire']);
    expect(ids(profil({ age: age(2, 'mois') }))).toEqual(['naissance_moins_37_semaines', 'voyage_prevu', 'maladie_chronique', 'immunodepression']);
    expect(ids(profil({ ans: 70 }))).not.toContain('grossesse');
    for (const a of [0, 2, 9, 14, 30, 70]) expect(ids(profil({ ans: a })).length).toBeLessThanOrEqual(6);
  });
});

describe('Cas concrets', () => {
  const voc = new Vocabulaire(conceptsSource);
  const visibles = (q: Questionnaire) => q.groupes.flatMap((g) => questionsVisibles(g.questions)).map((x) => x.concept);
  const poses = (q: Questionnaire) => q.groupes.flatMap((g) => toutesQuestions(g.questions)).map((x) => x.concept);

  it('30 ans + grossesse : semaines de grossesse, travail en santé, immunodépression, maladies chroniques, voyage', () => {
    const p = profil({ ans: 30, concepts: { grossesse: 'present' } });
    const q = construireQuestionnaire(source, p, voc, { inclureCandidates: true });
    const v = visibles(q);
    // Sous-questions de la grossesse, visibles puisque la grossesse est déclarée.
    expect(v).toEqual(expect.arrayContaining(['grossesse', 'grossesse_13_semaines_plus', 'grossesse_32_36_semaines']));
    expect(v).toEqual(expect.arrayContaining(['immunodepression', 'maladie_chronique', 'voyage_prevu', 'travail_milieu_risque']));
    expect(poses(q)).toContain('travailleur_sante');
    expect(q.groupes.flatMap((g) => g.questions).find((x) => x.concept === 'travail_milieu_risque')!.sousQuestions.map((x) => x.concept)).toContain('travailleur_sante');
    // Rien sur l’école ni le nouveau-né.
    for (const c of ['eleve_4e_primaire', 'mere_aghbs_positive', 'mere_hepatite_b', 'naissance_pendant_saison_vrs']) expect(poses(q)).not.toContain(c);
    expect(q.total).toBeLessThanOrEqual(25);
    // Sans règles candidates : seules les lignes des tableaux comptent (pas de semaine de grossesse).
    const q0 = construireQuestionnaire(source, p, voc, { inclureCandidates: false });
    expect(visibles(q0)).toEqual(expect.arrayContaining(['immunodepression', 'maladie_chronique']));
    expect(q0.total).toBeLessThanOrEqual(10);
  });
  it('67 ans : ni grossesse, ni école, ni nouveau-né', () => {
    const q = construireQuestionnaire(source, profil({ ans: 67 }), voc, { inclureCandidates: true });
    for (const c of ['grossesse', 'eleve_4e_primaire', 'eleve_3e_secondaire', 'mere_hepatite_b', 'debut_saison_vrs_moins_19_mois']) expect(poses(q)).not.toContain(c);
    expect(visibles(q)).toEqual(expect.arrayContaining(['maladie_chronique', 'immunodepression', 'milieu_vie_collectif']));
    expect(q.total).toBeLessThanOrEqual(25);
  });
  it('2 mois : la mère et la saison du VRS, jamais la grossesse ni le travail', () => {
    const q = construireQuestionnaire(source, profil({ age: age(2, 'mois') }), voc, { inclureCandidates: true });
    expect(visibles(q)).toEqual(expect.arrayContaining(['mere_hepatite_b', 'maladie_chronique', 'immunodepression']));
    for (const c of ['grossesse', 'eleve_4e_primaire', 'vrs_recu_grossesse_anterieure', 'travail_milieu_risque', 'travailleur_sante', 'habitudes_risque_its'])
      expect(poses(q)).not.toContain(c);
    expect(q.total).toBeLessThanOrEqual(25);
  });
  it('45 ans en CHSLD : CHSLD répondu, les autres milieux en sous-questions', () => {
    const q = construireQuestionnaire(source, profil({ ans: 45, concepts: { chsld: 'present' } }), voc, { inclureCandidates: true });
    const milieu = q.groupes.find((g) => g.id === 'milieux')!.questions.find((x) => x.concept === 'milieu_vie_collectif')!;
    expect(milieu.reponse).toBe('present');
    expect(milieu.deduite).toBe(true);
    expect(milieu.sousQuestions.find((x) => x.concept === 'chsld')).toMatchObject({ reponse: 'present', repondue: true });
    expect(q.repondues).toBeGreaterThanOrEqual(2);
    expect(q.total).toBeLessThanOrEqual(30);
  });
});

describe('Temps de calcul', () => {
  it('conceptsDecisifs : moins de 50 ms pour un profil courant (sans mémoïsation du profil)', () => {
    const voc = new Vocabulaire(conceptsSource);
    // Données neuves : l’index est construit au premier appel (compté dans la mesure « à froid »).
    const d: DonneesMoteur = { ...source };
    const t0 = performance.now();
    conceptsDecisifs(d, profil({ ans: 30, concepts: { grossesse: 'present' } }), voc, { inclureCandidates: true });
    const froid = performance.now() - t0;
    const temps: number[] = [];
    for (let i = 0; i < 20; i++) {
      // Date de référence différente à chaque appel : aucun résultat mémorisé n’est réutilisé.
      const p = profil({ ans: 30 + (i % 40), concepts: { grossesse: 'present' }, date_reference: `2026-12-${String(10 + (i % 15)).padStart(2, '0')}` });
      const t = performance.now();
      conceptsDecisifs(d, p, voc, { inclureCandidates: true });
      temps.push(performance.now() - t);
    }
    temps.sort((a, b) => a - b);
    const median = temps[Math.floor(temps.length / 2)];
    expect(median).toBeLessThan(50);
    expect(froid).toBeLessThan(250);
    // Questionnaire complet (déductions, arbre, formulations) : même ordre de grandeur.
    const t = performance.now();
    construireQuestionnaire(d, profil({ ans: 67, date_reference: '2026-12-31' }), voc, { inclureCandidates: true });
    expect(performance.now() - t).toBeLessThan(50);
  });
});
