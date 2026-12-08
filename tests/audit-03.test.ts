/**
 * Non-régression des corrections de l’audit 03 (exactitude de l’information).
 * Les profils reprennent le tableau des 23 profils de l’audit (section 9), date de référence 2026-12-08.
 */
import { describe, expect, it } from 'vitest';
import { donnees, edition, fiches, passages } from './aide';
import { consulter, type ResultatConsultation } from '../src/moteur/moteur';
import { Vocabulaire } from '../src/moteur/logique';
import { construireSynthese, dateAffichee, lieeAuProfil, motsCles, resumeLigne, syntheseEnTexte } from '../src/moteur/synthese';
import type { Etat3, Profil, SaisieAge } from '../src/contrat/types';

const voc = new Vocabulaire(donnees.regles.concepts);
const REF = '2026-12-08';
const ans = (valeur: number): SaisieAge => ({ mode: 'age', valeur, unite: 'ans', date_naissance: null });
const mois = (valeur: number): SaisieAge => ({ mode: 'age', valeur, unite: 'mois', date_naissance: null });
const semaines = (valeur: number): SaisieAge => ({ mode: 'age', valeur, unite: 'semaines', date_naissance: null });
const p = (age: SaisieAge, concepts: Record<string, Etat3> = {}): Profil => ({ date_reference: REF, age, concepts });
const essai = (pr: Profil) => consulter(donnees, pr, { modeEssai: true });
const defaut = (pr: Profil) => consulter(donnees, pr, { modeEssai: false });
const ids = (r: ResultatConsultation) => r.produits.map((x) => x.fiche.id);
const produit = (r: ResultatConsultation, id: string) => r.produits.find((x) => x.fiche.id === id);
const exclu = (r: ResultatConsultation, id: string) => r.exclus?.find((x) => x.produit.fiche.id === id);
const proches = (pr: Profil) =>
  new Set(Object.entries(pr.concepts).filter(([, e]) => e === 'present').flatMap(([id]) => [id, ...voc.descendants(id), ...voc.ancetres(id)]));
const synthese = (pr: Profil, modeEssai: boolean) => {
  const r = consulter(donnees, pr, { modeEssai });
  return construireSynthese({ ...donnees, edition }, r, [], pr, voc, { modeEssai, demo: null, proches: proches(pr) });
};

/** Les 23 profils de l’audit (section 9), plus l’asthme grave à 30 ans (ECP-1). */
const PROFILS: Record<string, Profil> = {
  '1 mois': p(mois(1)),
  '2 mois': p(mois(2)),
  '20 semaines': p(semaines(20)),
  '9 mois': p(mois(9)),
  '1er anniversaire': p({ mode: 'naissance', valeur: null, unite: 'ans', date_naissance: '2025-12-08' }),
  '18 mois': p(mois(18)),
  '5 ans': p(ans(5)),
  '9 ans': p(ans(9)),
  '15 ans': p(ans(15)),
  '30 ans, enceinte': p(ans(30), { grossesse: 'present' }),
  '50 ans': p(ans(50)),
  '64 ans': p(ans(64)),
  '65 ans': p(ans(65)),
  '70 ans': p(ans(70)),
  '71 ans': p(ans(71)),
  '46 ans, immunodépression': p(ans(46), { immunodepression: 'present' }),
  '55 ans, dialyse': p(ans(55), { dialyse: 'present' }),
  '40 ans, porteur HB': p(ans(40), { porteur_hb: 'present' }),
  '76 ans, RPA': p(ans(76), { rpa: 'present' }),
  '80 ans, CHSLD': p(ans(80), { chsld: 'present' }),
  '35 ans, travailleur de la santé': p(ans(35), { travailleur_sante: 'present' }),
  '40 ans, cancer': p(ans(40), { tumeur_solide: 'present' }),
  '30 ans, immunodépression absente et VIH présent': p(ans(30), { immunodepression: 'absent', vih: 'present' }),
  '30 ans, asthme grave': p(ans(30), { asthme_grave_suivi: 'present' }),
};

describe('Tableau des profils de l’audit : invariants', () => {
  for (const [nom, pr] of Object.entries(PROFILS)) {
    for (const modeEssai of [false, true]) {
      it(`${nom} (${modeEssai ? 'mode d’essai' : 'par défaut'})`, () => {
        const r = consulter(donnees, pr, { modeEssai });
        for (const x of r.produits) {
          // ECP-2 : jamais « À consulter » avec toutes les précisions du tableau non remplies.
          if (x.niveau === 'piste') expect(x.pistes.some((pi) => pi.qualificatif?.valeur !== 'faux'), x.fiche.id).toBe(true);
          // ECP-1 : produit présenté seulement si une règle n’est pas « non applicable » ou si des lignes restent sans règle.
          if (x.evaluations.length && x.evaluations.every((e) => e.etat === 'non_applicable')) {
            const lignes = x.fiche.indications.filter((i) => i.code_piq !== 'À clarifier');
            expect(lignes.every((i) => x.evaluations.some((e) => e.indication.id === i.id)), x.fiche.id).toBe(false);
          }
        }
        // ECP-1 : Inf intranasal jamais présenté hors de 2 à 59 ans ni chez une personne immunodéprimée.
        const age = pr.age.valeur ?? 0;
        if (pr.age.unite === 'ans' && (age > 59 || pr.concepts.immunodepression === 'present' || pr.concepts.asthme_grave_suivi === 'present'))
          expect(ids(r)).not.toContain('inf-intranasal');
      });
    }
  }
});

describe('ECP-1 — Inf intranasal (Flumist)', () => {
  it('65, 70 et 76 ans (RPA) : écarté, dans les deux modes, avec son motif', () => {
    for (const nom of ['65 ans', '70 ans', '76 ans, RPA'] as const) {
      expect(ids(defaut(PROFILS[nom]))).not.toContain('inf-intranasal');
      expect(ids(essai(PROFILS[nom]))).not.toContain('inf-intranasal');
      expect(exclu(essai(PROFILS[nom]), 'inf-intranasal')?.motif).toBe('lignes_non_applicables');
    }
    expect(exclu(defaut(PROFILS['65 ans']), 'inf-intranasal')?.motif).toBe('precision_non_remplie');
    // Inf injectable reste présenté.
    expect(produit(essai(PROFILS['65 ans']), 'inf-injectable')?.niveau).toBe('indication');
  });
  it('immunodépression, asthme grave, cancer : écarté', () => {
    for (const nom of ['46 ans, immunodépression', '30 ans, asthme grave', '40 ans, cancer'] as const) {
      expect(ids(defaut(PROFILS[nom]))).not.toContain('inf-intranasal');
      expect(ids(essai(PROFILS[nom]))).not.toContain('inf-intranasal');
    }
  });
  it('enfant de 10 ans avec diabète : à préciser (contre-indications), écarté si immunodéprimé', () => {
    const r = essai(p(ans(10), { diabete: 'present' }));
    const l1 = produit(r, 'inf-intranasal')!.evaluations.find((e) => e.indication.repere === 'L1')!;
    expect(l1.etat).toBe('a_preciser');
    expect(l1.manquants.map((m) => m.cle)).toEqual(expect.arrayContaining(['immunodepression', 'asthme_grave_ci', 'grossesse']));
    const ci = essai(p(ans(10), { diabete: 'present', immunodepression: 'present' }));
    expect(ids(ci)).not.toContain('inf-intranasal');
    const ok = essai(p(ans(10), { diabete: 'present', immunodepression: 'absent', asthme_grave_ci: 'absent', grossesse: 'absent' }));
    expect(produit(ok, 'inf-intranasal')?.niveau).toBe('indication');
  });
  it('enfant de 5 ans, asthme assez grave pour suivi (par défaut) : piste à préciser, question sur l’asthme grave', () => {
    const r = defaut(p(ans(5), { asthme_grave_suivi: 'present' }));
    const x = produit(r, 'inf-intranasal')!;
    expect(x.niveau).toBe('a_preciser');
    expect(x.pistes[0].qualificatif?.manquants.map((m) => m.cle)).toContain('asthme_grave_ci');
    expect(x.pistes[0].produit.fiches).toEqual(['inf-intranasal']);
    // Le sigle « Inf » continue de viser Inf injectable sans ce qualificatif.
    expect(produit(r, 'inf-injectable')!.pistes[0].qualificatif).toBeNull();
  });
});

describe('ECP-2 — qualificatifs entre parenthèses', () => {
  it('40 ans, porteur HB : HB écarté (jamais « À consulter »), qualificatif repris dans la synthèse', () => {
    const r = defaut(PROFILS['40 ans, porteur HB']);
    expect(ids(r)).not.toContain('hb');
    expect(exclu(r, 'hb')?.motif).toBe('precision_non_remplie');
    const s = synthese(PROFILS['40 ans, porteur HB'], false);
    expect(s.produits.map((x) => x.id)).not.toContain('hb');
    expect(s.exclus?.find((x) => x.id === 'hb')?.details.join(' ')).toContain(
      '« HB (sauf pour porteurs de l’hépatite B) » — selon les réponses, la précision du tableau n’est pas remplie',
    );
    const texte = syntheseEnTexte(s);
    const consulterBloc = texte.split('NON RETENUS SELON LES RÉPONSES')[0];
    expect(consulterBloc).not.toMatch(/■ HB :/);
    expect(texte).toContain('NON RETENUS SELON LES RÉPONSES');
  });
  it('55 ans, dialyse : précision remplie, affichée dans le motif (texte et HTML)', () => {
    const s = synthese(PROFILS['55 ans, dialyse'], false);
    expect(s.produits.find((x) => x.id === 'hb')!.motifs.join(' ')).toContain(
      '« HB (si hémodialyse, dialyse péritonéale ou insuffisance rénale chronique) » — précision du tableau remplie selon les réponses',
    );
  });
  it('maladie rénale sans précision : qualificatif « à préciser » dans le motif', () => {
    const pr = p(ans(46), { renale_chronique: 'present' });
    const s = synthese(pr, false);
    expect(s.produits.find((x) => x.id === 'hb')!.motifs.join(' ')).toContain('— précision du tableau à préciser');
  });
  it('46 ans, immunodépression : Ac-VRS (nourrissons) et VPH (21 à 45 ans) ne sont plus « À consulter »', () => {
    const r = defaut(PROFILS['46 ans, immunodépression']);
    expect(ids(r)).not.toContain('ac-vrs');
    expect(ids(r)).not.toContain('vph');
    expect(r.exclus?.map((x) => x.produit.fiche.id)).toEqual(expect.arrayContaining(['ac-vrs', 'vph']));
  });
});

describe('ECP-3 — lignes liées au profil au niveau « Indication »', () => {
  it('76 ans en RPA : VRS L1 et L2 (G) reprises avec leurs questions, en plus de L4 (A)', () => {
    const s = synthese(PROFILS['76 ans, RPA'], true);
    const vrs = s.produits.find((x) => x.id === 'vrs')!;
    expect(vrs.niveau).toBe('indication');
    expect(vrs.lignes.map((l) => l.repere)).toEqual(expect.arrayContaining(['L1', 'L2', 'L4']));
    expect(vrs.lignes.find((l) => l.repere === 'L1')!.code).toBe('G');
    expect(vrs.questions.join(' ')).toMatch(/catégorie 3 ou 4/);
    expect(vrs.questions.join(' ')).toMatch(/programme pilote/);
    expect(s.questions.join(' ')).toMatch(/catégorie 3 ou 4/);
  });
});

describe('ECP-4 — tumeur solide maligne', () => {
  it('ne rend plus l’immunodépression présente : inconnue, avec la question « certaines tumeurs solides malignes »', () => {
    const pr = PROFILS['40 ans, cancer'];
    expect(voc.resoudre('immunodepression', pr.concepts).etat).toBe('inconnu');
    const r = essai(pr);
    for (const [id, repere] of [['zona-su', 'L1'], ['hb', 'L4']] as const) {
      const e = produit(r, id)!.evaluations.find((x) => x.indication.repere === repere)!;
      expect(e.etat, `${id} ${repere}`).toBe('a_preciser');
      const m = e.manquants.find((x) => x.cle === 'tumeur_solide_immunodepression')!;
      expect(m.question).toContain('certaines tumeurs solides malignes');
    }
    expect(produit(r, 'vph')!.evaluations.find((x) => x.indication.repere === 'L3')!.etat).not.toBe('applicable');
  });
  it('par défaut : la ligne « immunodépression » ressort « à préciser » avec la même question', () => {
    const r = defaut(PROFILS['40 ans, cancer']);
    const zona = produit(r, 'zona-su')!;
    expect(zona.niveau).toBe('a_preciser');
    expect(zona.pistes[0].qualificatif?.manquants.map((m) => m.cle)).toContain('tumeur_solide_immunodepression');
    const s = synthese(PROFILS['40 ans, cancer'], false);
    expect(s.questions.join(' ')).toContain('certaines tumeurs solides malignes');
  });
  it('réponse « présent » : l’immunodépression devient présente', () => {
    const r = essai(p(ans(40), { tumeur_solide: 'present', tumeur_solide_immunodepression: 'present' }));
    expect(produit(r, 'zona-su')!.evaluations.find((x) => x.indication.repere === 'L1')!.etat).toBe('applicable');
  });
});

describe('ECP-5 — version courte sans coupure de sens', () => {
  const inf = fiches.find((f) => f.id === 'inf-injectable')!.indications.find((i) => i.repere === 'L1')!;
  it('femme enceinte : Inf L1 garde « présentant l’une des conditions susmentionnées » et la branche des 13 semaines', () => {
    const r = resumeLigne(inf.texte, motsCles(['Grossesse en cours', 'enceinte', 'femme enceinte']));
    expect(r).toContain('Femmes enceintes présentant l’une des conditions susmentionnées');
    expect(r).toContain('(13 semaines et plus)');
    expect(r).not.toContain('…');
  });
  it('RPA : Inf L1 garde la branche « Résidents de tout âge des RPA »', () => {
    const r = resumeLigne(inf.texte, motsCles(['Résident d’une RPA ou d’un autre milieu collectif avec une proportion élevée de personnes aînées et vulnérables']));
    expect(r).toContain('Résidents de tout âge des RPA');
  });
  it('aucun élément n’est jamais coupé : chaque ligne du résumé est une ligne entière du texte', () => {
    for (const [nom, pr] of Object.entries(PROFILS)) {
      const s = synthese(pr, true);
      for (const x of s.produits)
        for (const l of x.lignes) {
          const source = new Set(l.texte.split('\n').map((t) => t.trim()));
          for (const t of l.resume.split('\n')) {
            if (/^\[\d+ autres? éléments? de la liste non repris/.test(t)) continue;
            expect(source.has(t), `${nom} ${x.sigle} ${l.repere} : ${t}`).toBe(true);
          }
          expect(l.resume.split('\n')[0]).toBe(l.texte.split('\n')[0].trim());
        }
    }
  });
  it('liste d’alternatives indépendantes : élément lié au profil repris en entier, omissions comptées', () => {
    const hib = fiches.find((f) => f.id === 'hib')!.indications.find((i) => i.repere === 'L2')!;
    const r = resumeLigne(hib.texte, motsCles(['Immunodépression (condition amenant une immunodépression)']));
    expect(r).toContain('États d’immunodépression (voir Vaccinologie pratique, Immunodépression).');
    expect(r).toContain('[2 autres éléments de la liste non repris — voir le texte complet]');
  });
});

describe('Inexactitudes', () => {
  it('INX-1 — EJ L2 et L3 : plus de « R — Autorisée » dans la section en contexte ni dans les passages', () => {
    const ej = fiches.find((f) => f.id === 'ej')!;
    expect(ej.section_html).not.toContain('R — Autorisée');
    expect(ej.section_html.match(/Code à clarifier \(pictogramme R, libellé « Autorisée »\)/g)).toHaveLength(2);
    expect(ej.section_html).toContain('R — Recommandée');
    expect(passages().some((x) => x.html.includes('R — Autorisée'))).toBe(false);
  });
  it('INX-2 — Ac-VRS : non applicable aux adultes (40, 46, 70, 76 ans), toujours à préciser à 1 mois', () => {
    for (const pr of [p(ans(40)), PROFILS['46 ans, immunodépression'], PROFILS['70 ans'], PROFILS['76 ans, RPA']]) {
      const r = essai(pr);
      expect(ids(r)).not.toContain('ac-vrs');
    }
    expect(produit(essai(PROFILS['1 mois']), 'ac-vrs')?.niveau).toBe('a_preciser');
  });
  it('INX-3 — RPA et VRS : le qualificatif suit les catégories de RPA et le programme pilote', () => {
    const q = (age: number, c: Record<string, Etat3>) =>
      [...defaut(p(ans(age), { rpa: 'present', ...c })).produits, ...(defaut(p(ans(age), { rpa: 'present', ...c })).exclus ?? []).map((x) => x.produit)]
        .find((x) => x.fiche.id === 'vrs')!
        .pistes.find((x) => x.ligne_id === 'milieux-17')!.qualificatif!;
    expect(q(76, { rpa_categorie_3_4: 'present' }).valeur).toBe('vrai');
    expect(q(76, { rpa_categorie_1_2: 'present', programme_pilote_vrs_en_vigueur: 'present' }).valeur).toBe('vrai');
    expect(q(76, { rpa_categorie_1_2: 'present', rpa_categorie_3_4: 'absent', programme_pilote_vrs_en_vigueur: 'absent' }).valeur).toBe('faux');
    expect(q(74, { rpa_categorie_3_4: 'present' }).valeur).toBe('faux');
    expect(q(76, {}).manquants.map((m) => m.cle)).toEqual(expect.arrayContaining(['rpa_categorie_3_4', 'rpa_categorie_1_2', 'programme_pilote_vrs_en_vigueur']));
  });
  it('INX-4 — « Exclusion non remplie » n’est jamais un motif ni un lien avec le profil', () => {
    const pr = p(ans(40), { hepatique_chronique: 'present', porteur_hb: 'absent' });
    const r = essai(pr);
    const l4 = produit(r, 'hb')!.evaluations.find((e) => e.indication.repere === 'L4')!;
    expect(l4.satisfaits.map((c) => c.libelle)).toContain('Exclusion non remplie : Porteur de l’hépatite B (réponse : absent)');
    const s = construireSynthese({ ...donnees, edition }, r, [], pr, voc, { modeEssai: true, demo: null, proches: proches(pr) });
    expect(s.produits.flatMap((x) => x.motifs).join(' ')).not.toMatch(/Exclusion/);
    // Une ligne reliée au profil seulement par une exclusion écartée n’est pas « liée au profil ».
    const seule = essai(p(ans(40), { porteur_hb: 'absent' }));
    for (const e of seule.produits.flatMap((x) => x.evaluations))
      if (e.satisfaits.every((c) => c.cle === 'age' || c.libelle.startsWith('Exclusion')) && !e.manquants.length)
        expect(lieeAuProfil(e, new Set())).toBe(false);
  });
  it('INX-5 — Rota hors fenêtre (9 mois) écarté; Ac-VRS « en saison » évalué', () => {
    expect(ids(defaut(PROFILS['9 mois']))).not.toContain('rota');
    expect(ids(essai(PROFILS['9 mois']))).not.toContain('rota');
    expect(produit(defaut(PROFILS['2 mois']), 'rota')?.niveau).toBe('piste');
    const acvrs = produit(defaut(PROFILS['1 mois']), 'ac-vrs')!;
    expect(acvrs.niveau).toBe('a_preciser');
    expect(acvrs.pistes[0].qualificatif?.manquants.map((m) => m.cle)).toEqual(['naissance_pendant_saison_vrs']);
    expect(ids(defaut(p(mois(1), { naissance_pendant_saison_vrs: 'absent' })))).not.toContain('ac-vrs');
  });
  it('INX-6 — détenu d’un établissement fédéral : HB L4 et HA L4 à préciser (jamais non applicable d’office)', () => {
    const r = essai(p(ans(30), { detenu_federal: 'present' }));
    for (const id of ['hb', 'ha']) {
      const l4 = produit(r, id)!.evaluations.find((e) => e.indication.repere === 'L4')!;
      expect(l4.etat, id).toBe('a_preciser');
      expect(l4.manquants.map((m) => m.cle)).toContain('detenu_federal_ligne_confirmee');
    }
    const prov = essai(p(ans(30), { detenu_provincial: 'present' }));
    expect(produit(prov, 'hb')!.evaluations.find((e) => e.indication.repere === 'L4')!.etat).toBe('applicable');
  });
  it('INX-7 — immunodépression absente et VIH présent : contradiction exposée, rien de concluant', () => {
    const pr = PROFILS['30 ans, immunodépression absente et VIH présent'];
    const r = essai(pr);
    expect(r.contradictions).toEqual([expect.objectContaining({ ancetre: 'immunodepression', descendant: 'vih' })]);
    expect(produit(r, 'vph')!.evaluations.find((e) => e.indication.repere === 'L3')!.etat).toBe('a_preciser');
    expect(produit(r, 'zona-su')!.evaluations.find((e) => e.indication.repere === 'L1')!.etat).toBe('a_preciser');
    const s = synthese(pr, true);
    expect(s.contradictions).toHaveLength(1);
    expect(syntheseEnTexte(s)).toContain('RÉPONSES CONTRADICTOIRES');
    expect(defaut(PROFILS['46 ans, immunodépression']).contradictions).toEqual([]);
  });
  it('INX-8 — travailleur de la santé : HB à préciser, question sur l’exposition au sang reliée au profil', () => {
    const pr = PROFILS['35 ans, travailleur de la santé'];
    const r = essai(pr);
    const hb = produit(r, 'hb')!;
    expect(hb.niveau).toBe('a_preciser');
    const l5 = hb.evaluations.find((e) => e.indication.repere === 'L5')!;
    expect(l5.manquants.map((m) => m.cle)).toContain('travailleur_sante_risque_sang');
    expect(lieeAuProfil(l5, proches(pr))).toBe(true);
    expect(synthese(pr, true).produits.find((x) => x.id === 'hb')!.questions.join(' ')).toMatch(/travailleur de la santé/);
    const oui = essai(p(ans(35), { travailleur_sante: 'present', travailleur_sante_risque_sang: 'present' }));
    expect(produit(oui, 'hb')!.evaluations.find((e) => e.indication.repere === 'L5')!.etat).toBe('applicable');
  });
  it('INX-9 — Men-C-ACWY à 18 mois et 15 ans : reste à préciser (antécédent d’IIM) en attente de décision clinique', () => {
    for (const nom of ['18 mois', '15 ans'] as const) {
      const x = produit(essai(PROFILS[nom]), 'men-c-acwy')!;
      expect(x.niveau).toBe('a_preciser');
      expect(x.evaluations.flatMap((e) => e.manquants).map((m) => m.cle)).toContain('antecedent_iim');
    }
    expect(produit(essai(p(mois(18), { antecedent_iim: 'absent' })), 'men-c-acwy')!.niveau).toBe('indication');
  });
});

describe('Imprécisions corrigées dans le code', () => {
  it('IMP-1 — la synthèse reprend le renvoi « Vaccination de base »', () => {
    const s = synthese(PROFILS['55 ans, dialyse'], false);
    expect(s.vaccination_de_base?.[0]).toContain('Maladies rénales chroniques');
    expect(syntheseEnTexte(s)).toContain('Vaccination de base : voir le calendrier régulier');
  });
  it('IMP-2 — repères dépassés énumérés avec leurs produits (pas de plage ambiguë)', () => {
    const t = syntheseEnTexte(synthese(PROFILS['40 ans, porteur HB'], false));
    expect(t).toContain('8 repères dépassés');
    expect(t).toContain('Naissance (Ac-VRS); 2 mois (DCaT-HB-VPI-Hib, Pneu-C-20, Rota)');
    expect(t).not.toMatch(/Naissance à 14 à 16 ans/);
  });
  it('IMP-6 — VPH : lien vers la fiche quand la rubrique Administration n’a pas d’ancre', () => {
    const s = synthese(PROFILS['9 ans'], true);
    const vph = s.produits.find((x) => x.id === 'vph')!;
    expect(vph.url_administration).toBe(fiches.find((f) => f.id === 'vph')!.url);
    expect(vph.administration_sans_ancre).toBe(true);
    expect(syntheseEnTexte(s)).toContain('(rubrique « Administration » de la fiche)');
  });
  it('IMP-7 — motifs sans deux-points final ni doublon concept/ligne', () => {
    const s = synthese(PROFILS['46 ans, immunodépression'], true);
    const motifs = s.produits.flatMap((x) => x.motifs);
    expect(motifs.some((m) => /:\s*$/.test(m))).toBe(false);
    expect(motifs).toContain('Conditions médicales › Conditions amenant une immunodépression');
    const hep = synthese(p(ans(40), { hepatique_chronique: 'present', porteur_hb: 'absent' }), true);
    const covid = hep.produits.find((x) => x.id === 'covid-19')!;
    expect(covid.motifs.filter((m) => /hépatique/i.test(m))).toHaveLength(1);
  });
  it('IMP-8 — « lésion médullaire » et « trouble cognitif » retrouvent le concept des sécrétions', () => {
    expect(voc.parId.get('evacuation_secretions')!.synonymes).toEqual(expect.arrayContaining(['lésion médullaire', 'trouble cognitif']));
  });
  it('IMP-9 — dates de fiche sans heure ni zéro initial', () => {
    expect(dateAffichee('02 novembre 2018, 09:26')).toBe('2 novembre 2018');
    expect(dateAffichee('01 mars 2026')).toBe('1er mars 2026');
    expect(dateAffichee('30 juin 2026')).toBe('30 juin 2026');
    for (const x of synthese(PROFILS['46 ans, immunodépression'], true).produits) expect(x.mise_a_jour).not.toMatch(/^0|:\d\d/);
  });
});
