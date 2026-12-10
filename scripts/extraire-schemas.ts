/**
 * Extraction reproductible des schémas de doses (nombre de doses, intervalles, rappels, moment)
 * depuis la rubrique « Administration » (ou « Posologie et calendrier », « Calendrier ») des fiches.
 *
 *   npx tsx scripts/extraire-schemas.ts               → édition active
 *   npx tsx scripts/extraire-schemas.ts 2026-12-07    → édition nommée
 *   npx tsx scripts/extraire-schemas.ts -- --detail   → liste chaque schéma
 *
 * Entrées : public/donnees/<édition>/{fiches,passages,regles}.json (produits par `npm run import`)
 *           + transcriptions manuelles regles/schemas/<produit>.json.
 * Sortie  : public/donnees/<édition>/schemas.json, ajouté à la liste des fichiers de edition.json.
 *
 * Principes :
 * - rien n’est inventé : chaque schéma cite son passage et son extrait d’origine; chaque extrait,
 *   libellé d’intervalle et moment est vérifié mot pour mot dans le texte du passage;
 * - ce qui n’est pas extractible de façon fiable reste vide (`confiance: 'aucune'`) avec la source;
 * - confiance « haute » : ligne d’un tableau dont le nombre de doses, le contexte et chaque intervalle
 *   sont explicites; « moyenne » : tableau, mais un élément manque, est conditionnel ou transcrit;
 *   « faible » : lu dans un paragraphe.
 * - conversion : 1 semaine = 7 jours, 1 mois = 30 jours, 1 an = 365 jours (champ `jours`); le
 *   libellé d’origine est conservé et le plan calcule les dates en unités civiles.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Concept, Expr, Fiche, Passage } from '../src/contrat/types.ts';
import { normaliser, normaliserBlancs } from '../src/moteur/normaliser.ts';
import {
  JOURS_PAR_UNITE,
  type Confiance,
  type Duree,
  type FichierSchemas,
  type Intervalle,
  type IntervalleDoses,
  type RappelSchema,
  type SchemaDoses,
  type UniteDuree,
} from '../src/moteur/plan.ts';
import { blocsHorsTableaux, enLigne, tableaux, type Cellule, type Tableau } from './lib/html-tableaux.ts';

const RACINE = resolve(import.meta.dirname, '..');
const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
const lireJson = <T>(p: string): T => JSON.parse(readFileSync(p, 'utf-8')) as T;

export const REGLE_CONVERSION =
  '1 semaine = 7 jours; 1 mois = 30 jours; 1 an = 365 jours (champ « jours »). Le libellé d’origine est conservé; les dates du plan sont calculées en unités civiles (mois et années civils, jour inexistant ramené au dernier jour du mois).';

const RUBRIQUES_SCHEMA = /^(administration|posologie et calendrier|calendrier)$/i;

/* ------------------------------------------------------------------ */
/* Durées et intervalles                                               */
/* ------------------------------------------------------------------ */

const RE_UNITE = '(jours?|semaines?|mois|ans?|années?)';

function unite(u: string): UniteDuree {
  const x = u.toLowerCase();
  if (x.startsWith('jour')) return 'jours';
  if (x.startsWith('semaine')) return 'semaines';
  if (x === 'mois') return 'mois';
  return 'ans';
}

const NOMS: Record<UniteDuree, [string, string]> = { jours: ['jour', 'jours'], semaines: ['semaine', 'semaines'], mois: ['mois', 'mois'], ans: ['an', 'ans'] };

export function duree(valeur: number, u: UniteDuree, libelle?: string): Duree {
  if (!(valeur > 0)) throw new Error(`Durée non positive : ${valeur} ${u}`);
  return { valeur, unite: u, jours: valeur * JOURS_PAR_UNITE[u], libelle: libelle ?? `${valeur} ${NOMS[u][valeur > 1 ? 1 : 0]}` };
}

/** Lit une durée ou une plage : « 4 semaines », « 2 à 12 mois », « de 6 à 12 mois », « 6 mois ou plus », « 5 à 10 ans ». */
export function lireIntervalle(texte: string): Intervalle | null {
  const t = texte.replace(/ /g, ' ');
  const plage = new RegExp(`(\\d+)\\s*(?:${RE_UNITE}\\s*)?(?:à|-)\\s*(\\d+)\\s*${RE_UNITE}`, 'i').exec(t);
  if (plage) {
    const u2 = unite(plage[4]);
    const u1 = plage[2] ? unite(plage[2]) : u2;
    return { min: duree(Number(plage[1]), u1), max: duree(Number(plage[3]), u2), libelle: plage[0].trim() };
  }
  const simple = new RegExp(`(\\d+)\\s*${RE_UNITE}(\\s+ou plus)?`, 'i').exec(t);
  if (!simple) return null;
  return { min: duree(Number(simple[1]), unite(simple[2])), max: null, libelle: simple[0].trim() };
}

/** Durée exacte (la valeur entière doit être une durée, ex. « 6 semaines »). */
function dureeExacte(texte: string): Duree | null {
  const m = new RegExp(`^(\\d+)\\s*${RE_UNITE}\\.?$`, 'i').exec(texte.trim());
  return m ? duree(Number(m[1]), unite(m[2]), m[0].replace(/\.$/, '').trim()) : null;
}

/* ------------------------------------------------------------------ */
/* Contexte : âge à la 1re dose, situations, légende du tableau        */
/* ------------------------------------------------------------------ */

interface ContexteLu {
  condition: Expr | null;
  nonEncode: string[];
  fenetre: SchemaDoses['fenetre_grossesse'];
  partiel: string[];
}

const borne = (valeur: number, u: UniteDuree, inclusif: boolean) => ({ valeur, unite: u, inclusif });

function lireAge(libelle: string): ContexteLu {
  const res: ContexteLu = { condition: null, nonEncode: [], fenetre: null, partiel: [] };
  let t = libelle.replace(/\(\d\)/g, '').replace(/\s+/g, ' ').trim();
  const conds: Expr[] = [];
  let m: RegExpExecArray | null;
  if ((m = /^(?:de\s+)?(\d+)\s*à\s*(\d+)\s*semaines de grossesse$/i.exec(t))) {
    conds.push({ concept: 'grossesse' });
    res.fenetre = { debut_semaines: Number(m[1]), fin_semaines: Number(m[2]), libelle: t };
    t = '';
  } else if (/^femmes? enceintes?$/i.test(t)) {
    conds.push({ concept: 'grossesse' });
    t = '';
  } else if (/^3e année du secondaire$/i.test(t)) {
    conds.push({ concept: 'eleve_3e_secondaire' });
    t = '';
  } else if ((m = new RegExp(`^moins de (\\d+)\\s*${RE_UNITE}`, 'i').exec(t))) {
    conds.push({ age: { max: borne(Number(m[1]), unite(m[2]), false) } });
    t = t.slice(m[0].length);
  } else if ((m = new RegExp(`^(\\d+)\\s*(?:${RE_UNITE}\\s*)?(?:à moins de|à <)\\s*(\\d+)\\s*${RE_UNITE}`, 'i').exec(t))) {
    const u2 = unite(m[4]);
    conds.push({ age: { min: borne(Number(m[1]), m[2] ? unite(m[2]) : u2, true), max: borne(Number(m[3]), u2, false) } });
    t = t.slice(m[0].length);
  } else if ((m = new RegExp(`^(\\d+)\\s*(?:${RE_UNITE}\\s*)?à\\s*(\\d+)\\s*${RE_UNITE}`, 'i').exec(t))) {
    const u2 = unite(m[4]);
    conds.push({ age: { min: borne(Number(m[1]), m[2] ? unite(m[2]) : u2, true), max: borne(Number(m[3]), u2, true) } });
    t = t.slice(m[0].length);
  } else if ((m = new RegExp(`^(≥\\s*)?(\\d+)\\s*${RE_UNITE}(\\s+(?:ou|et) plus)?`, 'i').exec(t))) {
    conds.push({ age: { min: borne(Number(m[2]), unite(m[3]), true) } });
    if (!m[1] && !m[4]) res.partiel.push(`âge ponctuel « ${m[0].trim()} » lu comme un âge minimal`);
    t = t.slice(m[0].length);
  }
  t = t.replace(/^\s*\/?\s*\(.*?\)\s*/, '').trim(); // « 5 ans ou plus (60 mois ou plus) »
  if (t) {
    if (/^immunodéprimés ou dialysés$/i.test(t)) conds.push({ un_parmi: [{ concept: 'immunodepression' }, { concept: 'dialyse' }] });
    else if (/^immunodéprimés?$/i.test(t)) conds.push({ concept: 'immunodepression' });
    else res.nonEncode.push(t);
  }
  if (!conds.length && !res.nonEncode.length) res.nonEncode.push(libelle);
  res.condition = conds.length === 0 ? null : conds.length === 1 ? conds[0] : { tous: conds };
  return res;
}

/** Concepts déduits de la légende du tableau (ex. Pneu-C : « condition à risque élevé d’IIP »). */
function lireLegende(legende: string): { condition: Expr | null; nonEncode: string | null } {
  const l = legende.replace(/[’']/g, '’');
  if (/risque très élevé d’IIP/i.test(l)) return { condition: { concept: 'risque_tres_eleve_iip' }, nonEncode: null };
  if (/risque élevé d’IIP/i.test(l)) return { condition: { concept: 'risque_eleve_iip' }, nonEncode: null };
  if (/Nunavik/i.test(l)) return { condition: { concept: 'communaute_nunavik_terres_cries' }, nonEncode: null };
  if (/mère est AgHBs positif/i.test(l))
    return {
      condition: { un_parmi: [{ concept: 'mere_aghbs_positive' }, { concept: 'mere_statut_aghbs_inconnu' }, { concept: 'mere_hb_aigue_3e_trimestre' }] },
      nonEncode: null,
    };
  const pour = /\b(?:pour les|en)\s+(.+)$/i.exec(l)?.[1] ?? null;
  if (!pour || /^(personnes|enfants) âgé(e)?s de/i.test(pour) || /en bonne santé/i.test(pour)) return { condition: null, nonEncode: null };
  return { condition: null, nonEncode: pour };
}

const et = (...es: (Expr | null)[]): Expr | null => {
  const xs = es.filter((e): e is Expr => !!e);
  return xs.length === 0 ? null : xs.length === 1 ? xs[0] : { tous: xs };
};

/* ------------------------------------------------------------------ */
/* Précisions : intervalles, âge minimal, rappels                      */
/* ------------------------------------------------------------------ */

interface PrecisionsLues {
  generique: { recommande: Intervalle | null; minimal: Intervalle | null; libelles: string[] };
  parPaire: Map<number, { recommande: Intervalle | null; minimal: Intervalle | null; libelles: string[] }>;
  depuisDerniere: SchemaDoses['intervalle_depuis_derniere_dose'];
  ageMinimal: Duree | null;
  rappels: RappelSchema[];
  notes: string[];
  partiel: string[];
  /** Paires (numéro de la dose d’arrivée) visées par une exception : intervalle minimal non retenu. */
  exceptions: Set<number>;
  /**
   * Intervalles minimaux plus stricts propres à une situation (exception, « pour les doses administrées avant
   * l’âge de 1 an ») : par prudence, le plus long des intervalles minimaux est retenu pour la paire.
   */
  minimauxStricts: Map<number, { iv: Intervalle; libelle: string }>;
}

const NEGATIF_RAPPEL = /aucune dose de rappel|n’est pas recommandé|n'est pas recommandé|ne sont pas établis|n’ont pas été établis|n'ont pas été établis|pas recommandé de façon systématique|n’est requise|ne pas redonner/i;

function paire(p: PrecisionsLues, a: number) {
  let x = p.parPaire.get(a);
  if (!x) p.parPaire.set(a, (x = { recommande: null, minimal: null, libelles: [] }));
  return x;
}

function lirePrecisions(lignes: string[]): PrecisionsLues {
  const p: PrecisionsLues = {
    generique: { recommande: null, minimal: null, libelles: [] },
    parPaire: new Map(),
    depuisDerniere: null,
    ageMinimal: null,
    rappels: [],
    notes: [],
    partiel: [],
    exceptions: new Set(),
    minimauxStricts: new Map(),
  };
  const retenirStrict = (seg: string, ligne: string) => {
    const sp = /^(.*?)\s+entre\s+(?:la|les)\s+(\d)(?:re|e)\s+et\s+(?:la\s+)?(\d)e\s+doses?/i.exec(seg.trim().replace(/^.*?:\s*/, '').replace(/^exception\s*:\s*/i, ''));
    if (!sp) return;
    const iv = lireIntervalle(sp[1]);
    const a = Number(sp[3]);
    const avant = p.minimauxStricts.get(a);
    if (iv && (!avant || iv.min.jours > avant.iv.min.jours)) p.minimauxStricts.set(a, { iv, libelle: ligne });
  };
  let sousCalendrier = false;
  for (const brute of lignes) {
    const ligne = brute.trim();
    if (!ligne || /^s\.\s?o\.?$/i.test(ligne)) continue;
    let m: RegExpExecArray | null;
    // Sous-calendrier pour un autre groupe (ex. « Administrer 3 doses … aux personnes immunodéprimées ») :
    // ses lignes ne sont jamais mêlées au calendrier de la ligne; elles restent en notes.
    if (/administrer\s+[2-9]\s+doses/i.test(ligne) && /immunodéprim|VIH|risque accru|dialys/i.test(ligne)) {
      sousCalendrier = true;
      p.partiel.push(`sous-calendrier pour un autre groupe : « ${ligne} »`);
    }
    if (sousCalendrier) {
      p.notes.push(ligne);
      continue;
    }
    if ((m = new RegExp(`^Prendre 1 capsule tous les (\\d+\\s*${RE_UNITE})`, 'i').exec(ligne))) {
      p.generique.recommande = lireIntervalle(m[1]);
      p.generique.libelles.push(ligne);
      continue;
    }
    if ((m = /^Âge minimal\s*:\s*(.+)$/i.exec(ligne))) {
      const d = dureeExacte(m[1]);
      if (d) p.ageMinimal = d;
      else if (!/naissance/i.test(m[1])) {
        p.notes.push(ligne);
        p.partiel.push(`âge minimal non structuré : « ${ligne} »`);
      } else p.notes.push(ligne);
      continue;
    }
    if ((m = /^Intervalle depuis la dernière dose reçue[^:]*:\s*(.+)$/i.exec(ligne))) {
      const rec = lireIntervalle(m[1].replace(/\(.*\)/, ''));
      const min = /\(minimal\s+([^)]+)\)/i.exec(m[1]);
      p.depuisDerniere = { recommande: rec, minimal: min ? lireIntervalle(min[1]) : null, libelles: [ligne] };
      continue;
    }
    if ((m = /^Intervalles?\s+(recommandés?\s+et\s+minimal|recommandés?|minima(?:l|ux))(?=[\s:])(.*?):\s*(.+)$/i.exec(ligne))) {
      const genre = /et\s+minimal/i.test(m[1]) ? 'deux' : /^recommand/i.test(m[1]) ? 'recommande' : 'minimal';
      const qualif = m[2].trim();
      const valeur = m[3];
      const poser = (cible: { recommande: Intervalle | null; minimal: Intervalle | null; libelles: string[] }, iv: Intervalle | null) => {
        if (!iv) return;
        if (genre !== 'minimal') cible.recommande = iv;
        if (genre !== 'recommande') cible.minimal = iv;
        if (!cible.libelles.includes(ligne)) cible.libelles.push(ligne);
      };
      if (/depuis la dernière dose/i.test(qualif)) {
        p.depuisDerniere ??= { recommande: null, minimal: null, libelles: [] };
        poser(p.depuisDerniere, lireIntervalle(valeur));
        continue;
      }
      if (qualif) {
        p.notes.push(ligne);
        p.partiel.push(`intervalle conditionnel : « ${ligne} »`);
        // Intervalles minimaux propres à une situation : le plus strict est retenu par paire (prudence).
        if (genre === 'minimal') for (const seg of valeur.split(';')) retenirStrict(seg, ligne);
        continue;
      }
      for (const seg of valeur.split(';')) {
        if (/exception/i.test(seg)) {
          p.partiel.push(`exception à l’intervalle : « ${seg.trim()} »`);
          if (!p.notes.includes(ligne)) p.notes.push(ligne);
          // Par prudence, l’intervalle minimal de la paire visée par l’exception n’est pas retenu.
          const visee = /entre\s+(?:la|les)\s+(\d)(?:re|e)\s+et\s+(?:la\s+)?(\d)e\s+doses?/i.exec(seg);
          if (visee) p.exceptions.add(Number(visee[2]));
          // L’intervalle de l’exception (plus long) devient l’intervalle minimal de la paire : jamais plus court que le texte.
          if (genre !== 'recommande') retenirStrict(seg, ligne);
          continue;
        }
        const sp = /^(.*?)\s+entre\s+(?:la|les)\s+(\d)(?:re|e)\s+et\s+(?:la\s+)?(\d)e\s+doses?/i.exec(seg.trim());
        if (sp) poser(paire(p, Number(sp[3])), lireIntervalle(sp[1]));
        else poser(p.generique, lireIntervalle(seg));
      }
      continue;
    }
    if ((m = /intervalle minimal de\s+(.+?)\s+entre les doses/i.exec(ligne))) {
      const iv = lireIntervalle(m[1]);
      if (iv) {
        p.generique.minimal = iv;
        p.generique.libelles.push(ligne);
        continue;
      }
    }
    const re = new RegExp(`la\\s+(\\d)e\\s+dose\\s+(\\d+\\s*${RE_UNITE})\\s+après\\s+la\\s+(\\d)(?:re|e)\\s+dose`, 'gi');
    const suites = [...ligne.matchAll(re)];
    if (suites.length && /^Administrer la/i.test(ligne)) {
      for (const s of suites) {
        const x = paire(p, Number(s[1]));
        x.recommande = lireIntervalle(s[2]);
        if (!x.libelles.includes(ligne)) x.libelles.push(ligne);
      }
      continue;
    }
    if (/rappel|revacciner|revaccination|tous les \d+\s*(ans|mois)/i.test(ligne) && !NEGATIF_RAPPEL.test(ligne)) {
      const tous = new RegExp(`tous les (\\d+\\s*${RE_UNITE})`, 'i').exec(ligne);
      const apres = new RegExp(`(\\d+\\s*${RE_UNITE})\\s+après`, 'i').exec(ligne);
      const iv = tous ? lireIntervalle(tous[1]) : apres ? lireIntervalle(apres[1]) : null;
      p.rappels.push({ libelle: ligne, intervalle: iv, recurrent: !!tous });
      continue;
    }
    p.notes.push(ligne);
  }
  return p;
}

function intervallesPour(p: PrecisionsLues, doses: number | null, partiel: string[]): IntervalleDoses[] {
  if (doses === null || doses < 2) {
    if (p.generique.libelles.length && doses !== null) partiel.push('intervalle donné pour une série d’une seule dose');
    return [];
  }
  const res: IntervalleDoses[] = [];
  for (let a = 2; a <= doses; a++) {
    const s = p.parPaire.get(a);
    const recommande = s?.recommande ?? p.generique.recommande;
    let minimal = p.exceptions.has(a) ? (s?.minimal ?? null) : (s?.minimal ?? p.generique.minimal);
    const strict = p.minimauxStricts.get(a);
    const libellesStricts: string[] = [];
    if (strict && (!minimal || strict.iv.min.jours > minimal.min.jours)) {
      minimal = strict.iv;
      libellesStricts.push(strict.libelle);
    }
    const libelles = [...new Set([...(s?.libelles ?? []), ...p.generique.libelles, ...libellesStricts])];
    if (!recommande && !minimal) partiel.push(`intervalle entre la dose ${a - 1} et la dose ${a} non donné`);
    res.push({ de: a - 1, a, recommande, minimal, libelles });
  }
  return res;
}

/* ------------------------------------------------------------------ */
/* Tableaux                                                            */
/* ------------------------------------------------------------------ */

interface Contexte {
  fiche: Fiche;
  passage: Passage;
  rangTableau: number;
}

const texteCellule = (c: Cellule | undefined) => enLigne(c?.texte ?? '');
const lignesCellule = (c: Cellule | undefined) => (c?.texte ?? '').split('\n').map((x) => x.trim()).filter(Boolean);

export function slug(s: string): string {
  return normaliser(s)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
}

/** En-têtes de colonnes : dernière ligne du thead, sinon première ligne du corps si elle n’a que des en-têtes. */
function colonnes(t: Tableau): { entetes: string[]; corps: Cellule[][]; intertitres: string[] } {
  const intertitres: string[] = [];
  let corps = [...t.lignes];
  let entetes = t.entetes.length ? t.entetes[t.entetes.length - 1].map((c) => enLigne(c.texte)) : null;
  while (!entetes && corps.length) {
    const l = corps[0];
    if (l.length === 1 && l[0].entete) {
      intertitres.push(enLigne(l[0].texte));
      corps = corps.slice(1);
      continue;
    }
    if (l.every((c) => c.entete)) {
      entetes = l.map((c) => enLigne(c.texte));
      corps = corps.slice(1);
    }
    break;
  }
  return { entetes: entetes ?? [], corps, intertitres };
}

const confianceDe = (partiel: string[], nonEncode: string[], doses: number | null): { confiance: Confiance; motif: string } => {
  const raisons = [...partiel];
  if (nonEncode.length) raisons.push(`contexte non encodé : ${nonEncode.join(' ; ')}`);
  if (doses === null) raisons.push('nombre de doses variable ou non numérique');
  return raisons.length
    ? { confiance: 'moyenne', motif: `Tableau, mais : ${raisons.join(' ; ')}.` }
    : { confiance: 'haute', motif: 'Ligne de tableau : nombre de doses, contexte et intervalles explicites.' };
};

function base(ctx: Contexte, t: Tableau, extrait: string): Pick<SchemaDoses, 'produit_id' | 'sigle' | 'source' | 'origine'> {
  return {
    produit_id: ctx.fiche.id,
    sigle: ctx.fiche.sigle,
    origine: 'extraction',
    source: {
      passage_id: ctx.passage.id,
      ancre: ctx.passage.ancre,
      url: ctx.passage.url_officielle,
      rubrique: ctx.passage.rubrique.slice(1).join(' › '),
      tableau: t.legende || null,
      extrait,
    },
  };
}

/** Tableau « Âge | Nombre de doses | Précisions » (et variantes : plusieurs colonnes de précisions, rappel). */
function tableauParAge(ctx: Contexte, t: Tableau): SchemaDoses[] | null {
  const { entetes, corps, intertitres } = colonnes(t);
  const n = entetes.map((h) => normaliser(h));
  const iAge = n.findIndex((h) => /^age|age ou age gestationnel/.test(h));
  const iDoses = n.findIndex((h) => /^nombre (total )?de (doses|capsules)|^nombre de doses/.test(h));
  if (iAge < 0 || iDoses < 0) return null;
  const iPrec = n.map((h, i) => (/^precision/.test(h) ? i : -1)).filter((i) => i >= 0);
  const iRappel = n.findIndex((h) => /^rappel/.test(h));
  const iInfection = n.findIndex((h) => /^infection prevenue/.test(h));
  const legende = lireLegende(t.legende);
  const notesTableau = [...intertitres, ...t.notes.flatMap((x) => x.split('\n'))].filter((x) => x && !/^Notes?\s*:$/i.test(x));
  const annuelle = notesTableau.find((x) => /administration annuelle/i.test(x));
  // Rappels périodiques énoncés en note du tableau ou en paragraphe de la rubrique (« 1 dose tous les 5 ans aux personnes … »).
  const rappelsCommuns: RappelSchema[] = [...notesTableau, ...blocsHorsTableaux(ctx.passage.html)]
    .filter((x) => new RegExp(`tous les \\d+\\s*${RE_UNITE}`, 'i').test(x) && /dose/i.test(x) && !NEGATIF_RAPPEL.test(x))
    .filter((x, i, a) => a.indexOf(x) === i)
    .map((x) => ({ libelle: x, intervalle: lireIntervalle(new RegExp(`tous les (\\d+\\s*${RE_UNITE})`, 'i').exec(x)![1]), recurrent: true }));
  const res: SchemaDoses[] = [];
  for (const ligne of corps) {
    if (ligne.length < 2) continue;
    const ageTxt = texteCellule(ligne[iAge]);
    const extrait = ligne.map(texteCellule).filter(Boolean).join(' | ');
    if (/^rappel$/i.test(ageTxt)) {
      // Ligne « Rappel » : rappel de toutes les séries du tableau.
      const lignesP = iPrec.flatMap((i) => lignesCellule(ligne[i]));
      for (const s of res) {
        for (const l of lignesP) {
          const ap = new RegExp(`(\\d+\\s*${RE_UNITE})\\s+après`, 'i').exec(l);
          s.rappels.push({ libelle: l, intervalle: ap ? lireIntervalle(ap[1]) : null, recurrent: false });
        }
        s.source.extrait += ` || ${extrait}`;
      }
      continue;
    }
    const age = lireAge(ageTxt);
    const dosesTxt = texteCellule(ligne[iDoses]).replace(/\(\d\)/g, '').trim();
    // « 0 » (aucune dose requise) est conservé dans le libellé, jamais comme nombre de doses.
    const doses = /^\d+$/.test(dosesTxt) && Number(dosesTxt) > 0 ? Number(dosesTxt) : null;
    const colonnesPrec = iPrec.length ? iPrec : [-1];
    for (const ip of colonnesPrec) {
      const suffixe = iPrec.length > 1 ? entetes[ip].replace(/^Précisions\s*-\s*/i, '') : '';
      let condSuffixe: Expr | null = null;
      const nonEncode = [...age.nonEncode];
      if (suffixe && /éclosion/i.test(suffixe)) condSuffixe = { concept: 'risque_eclosion_men_b' };
      else if (suffixe && /postexposition/i.test(suffixe)) condSuffixe = { concept: 'contact_etroit_iim_b' };
      else if (suffixe && !/calendrier régulier/i.test(suffixe)) nonEncode.push(suffixe);
      if (iInfection >= 0) nonEncode.push(`infection prévenue : ${texteCellule(ligne[iInfection])}`);
      if (legende.nonEncode) nonEncode.push(legende.nonEncode);
      const lignesP = ip >= 0 ? lignesCellule(ligne[ip]) : [];
      if (iRappel >= 0) lignesP.push(...lignesCellule(ligne[iRappel]).map((l) => (/rappel/i.test(l) ? l : `Rappel : ${l}`)));
      const p = lirePrecisions(lignesP);
      if (iRappel >= 0) {
        // Colonne « Rappel … » : les libellés restent ceux de la cellule.
        for (const r of p.rappels) r.libelle = r.libelle.replace(/^Rappel : /, '');
      }
      const partiel = [...age.partiel, ...p.partiel];
      const intervalles = intervallesPour(p, doses, partiel);
      if (annuelle) p.rappels.push({ libelle: annuelle, intervalle: null, recurrent: true });
      for (const r of rappelsCommuns) if (!p.rappels.some((x) => x.libelle === r.libelle)) p.rappels.push(r);
      const { confiance, motif } = confianceDe(partiel, nonEncode, doses);
      const libelleCtx = [iInfection >= 0 ? texteCellule(ligne[iInfection]) : null, ageTxt, suffixe || null].filter(Boolean).join(' — ');
      const extraitCellules = [iInfection, iAge, iDoses, ip, iRappel].filter((i) => i >= 0).map((i) => texteCellule(ligne[i])).filter(Boolean);
      res.push({
        id: `${ctx.fiche.id}/t${ctx.rangTableau}/${slug(libelleCtx)}`,
        vaccin: null,
        contexte: {
          libelle: libelleCtx,
          condition: et(legende.condition, age.condition, condSuffixe),
          precision_non_encodee: nonEncode.length ? nonEncode.join(' ; ') : null,
        },
        doses,
        doses_libelle: texteCellule(ligne[iDoses]) || null,
        intervalles,
        intervalle_depuis_derniere_dose: p.depuisDerniere,
        age_minimal: p.ageMinimal,
        ages_minimaux_doses: null,
        rappels: p.rappels,
        moment: age.fenetre ? age.fenetre.libelle : null,
        moments_doses: null,
        fenetre_grossesse: age.fenetre,
        notes: [...p.notes, ...notesTableau],
        confiance,
        motif_confiance: motif,
        ...base(ctx, t, extraitCellules.join(' | ')),
      });
    }
  }
  return res;
}

/** Tableau « Dose (ou Visite) | Intervalle | Précisions » : une seule série, doses en lignes. */
function tableauSequence(ctx: Contexte, t: Tableau): SchemaDoses[] | null {
  const { entetes, corps } = colonnes(t);
  const n = entetes.map((h) => normaliser(h));
  if (!(/^(dose|visite)$/.test(n[0] ?? '') && /^intervalle$/.test(n[1] ?? ''))) return null;
  const iPrec = n.findIndex((h) => /^precision/.test(h));
  const legende = lireLegende(t.legende);
  const notesTableau = t.notes.flatMap((x) => x.split('\n')).filter(Boolean);
  const intervallesMinimaux = notesTableau.find((x) => /considérés comme des intervalles minimaux/i.test(x)) ?? null;
  interface LigneSeq { numero: number; jour: number | null; jourMax: number | null; apres: Intervalle | null; momentTxt: string | null; prec: PrecisionsLues; restreinte: boolean; extrait: string; brut: string[] }
  const seq: LigneSeq[] = [];
  for (const ligne of corps) {
    const num = Number(/(\d+)/.exec(texteCellule(ligne[0]))?.[1]);
    if (!num) continue;
    const iv = texteCellule(ligne[1]);
    const jour = /^Jour (\d+)(?: à (\d+))?$/i.exec(iv);
    const apres = new RegExp(`^(\\d+\\s*${RE_UNITE})\\s+après`, 'i').exec(iv);
    const brut = iPrec >= 0 ? lignesCellule(ligne[iPrec]) : [];
    seq.push({
      numero: num,
      jour: jour ? Number(jour[1]) : null,
      jourMax: jour?.[2] ? Number(jour[2]) : null,
      apres: apres ? lireIntervalle(apres[1]) : null,
      momentTxt: !jour && !apres ? iv : null,
      prec: lirePrecisions(brut.filter((l) => !/seulement aux personnes immunodéprimées/i.test(l))),
      restreinte: brut.some((l) => /seulement aux personnes immunodéprimées/i.test(l)),
      extrait: ligne.map(texteCellule).filter(Boolean).join(' | '),
      brut,
    });
  }
  if (!seq.length) return null;
  const construire = (lignes: LigneSeq[], suffixe: string, condSup: Expr | null): SchemaDoses => {
    const partiel: string[] = [];
    const intervalles: IntervalleDoses[] = [];
    for (let k = 1; k < lignes.length; k++) {
      const a = lignes[k];
      const prec = lignes[k - 1];
      let recommande: Intervalle | null = null;
      const libelles: string[] = [];
      if (a.jour !== null && prec.jour !== null) {
        const d1 = a.jour - prec.jour;
        const d2 = a.jourMax !== null ? a.jourMax - prec.jour : null;
        const lib = `Jour ${prec.jour}${prec.jourMax !== null ? ` à ${prec.jourMax}` : ''} → Jour ${a.jour}${a.jourMax !== null ? ` à ${a.jourMax}` : ''}`;
        recommande = { min: duree(d1, 'jours'), max: d2 !== null ? duree(d2, 'jours') : null, libelle: d2 !== null ? `${d1} à ${d2} jours` : `${d1} jours` };
        libelles.push(lib);
      } else if (a.apres) {
        recommande = a.apres;
        libelles.push(texteCellule({ texte: a.extrait.split(' | ')[1] ?? '', entete: false }));
      }
      // Intervalle minimal donné dans la ligne de la dose (« Intervalle minimal : 4 jours entre les 2e et 3e doses »).
      const pp = a.prec.parPaire.get(a.numero) ?? (a.prec.generique.minimal || a.prec.generique.recommande ? a.prec.generique : null);
      let minimal = pp?.minimal ?? null;
      if (pp) libelles.push(...pp.libelles);
      if (!minimal) {
        const lmin = a.brut.find((l) => /^Intervalle minimal\s*:/i.test(l));
        const v = lmin ? lireIntervalle(lmin.replace(/^[^:]*:/, '')) : null;
        if (v && lmin) {
          minimal = v;
          libelles.push(lmin);
        }
      }
      if (!minimal && a.brut.some((l) => /considéré comme l’intervalle minimal|considéré comme l'intervalle minimal/i.test(l)) && recommande) {
        minimal = recommande;
        libelles.push(a.brut.find((l) => /intervalle minimal/i.test(l))!);
      }
      if (!minimal && intervallesMinimaux && recommande) {
        minimal = recommande;
        libelles.push(intervallesMinimaux);
      }
      if (!recommande && !minimal) partiel.push(`intervalle avant la dose ${a.numero} non donné`);
      intervalles.push({ de: k, a: k + 1, recommande, minimal, libelles: [...new Set(libelles)] });
    }
    const notes = lignes.flatMap((l) => l.prec.notes.map((x) => `Dose ${l.numero} : ${x}`));
    for (const l of lignes.slice(1)) if (l.prec.ageMinimal) partiel.push(`âge minimal propre à la dose ${l.numero}`);
    const nonEncode = legende.nonEncode ? [legende.nonEncode] : [];
    const { confiance, motif } = confianceDe([...partiel, ...lignes.flatMap((l) => l.prec.partiel)], nonEncode, lignes.length);
    const momentsDoses = lignes.map((l) => (l.momentTxt ? l.momentTxt : null));
    return {
      id: `${ctx.fiche.id}/t${ctx.rangTableau}/sequence${suffixe ? `-${slug(suffixe)}` : ''}`,
      vaccin: null,
      contexte: {
        libelle: [t.legende, suffixe].filter(Boolean).join(' — '),
        condition: et(legende.condition, condSup),
        precision_non_encodee: nonEncode.length ? nonEncode.join(' ; ') : null,
      },
      doses: lignes.length,
      doses_libelle: `${lignes.length} (lignes ${lignes.map((l) => l.numero).join(', ')} du tableau)`,
      intervalles,
      intervalle_depuis_derniere_dose: null,
      age_minimal: lignes[0].prec.ageMinimal,
      ages_minimaux_doses: null,
      rappels: lignes.flatMap((l) => l.prec.rappels),
      moment: null,
      moments_doses: momentsDoses.some(Boolean) ? momentsDoses : null,
      fenetre_grossesse: null,
      notes: [...notes, ...notesTableau],
      confiance,
      motif_confiance: motif,
      ...base(ctx, t, lignes.map((l) => l.extrait).join(' || ')),
    };
  };
  const generales = seq.filter((l) => !l.restreinte);
  const res = [construire(generales, '', null)];
  if (generales.length !== seq.length) res.push(construire(seq, 'personnes immunodéprimées', { concept: 'immunodepression' }));
  return res;
}

/* ------------------------------------------------------------------ */
/* Transcriptions manuelles (regles/schemas/<produit>.json)            */
/* ------------------------------------------------------------------ */

type IntervalleManuel = string | null;
interface SchemaManuel {
  id: string;
  /** Remplace un schéma extrait (l’extraction doit le produire, sinon erreur). */
  remplace?: string;
  vaccin?: string | null;
  contexte: { libelle: string; condition: Expr | null; precision_non_encodee?: string | null };
  doses: number | null;
  doses_libelle?: string | null;
  intervalles?: { de: number; a: number; recommande?: IntervalleManuel; minimal?: IntervalleManuel; libelles: string[] }[];
  intervalle_depuis_derniere_dose?: { recommande?: IntervalleManuel; minimal?: IntervalleManuel; libelles: string[] } | null;
  age_minimal?: string | null;
  ages_minimaux_doses?: (string | null)[] | null;
  rappels?: { libelle: string; intervalle?: IntervalleManuel; recurrent: boolean }[];
  moment?: string | null;
  moments_doses?: (string | null)[] | null;
  fenetre_grossesse?: SchemaDoses['fenetre_grossesse'];
  notes?: string[];
  source: { passage_id: string; tableau?: string | null; extrait: string };
  empreinte_passage: string;
  confiance: Confiance;
  motif_confiance: string;
}
/** Complément d’un schéma extrait : chaque valeur est citée du même passage. */
interface ComplementManuel {
  id: string;
  /** Contexte encodé à la main (ex. borne d’âge citée dans la précision); la légende du tableau reste dans le libellé. */
  contexte?: { condition: Expr | null; precision_non_encodee: string | null; citation: string };
  moment?: string;
  moments_doses?: (string | null)[];
  ages_minimaux_doses?: (string | null)[];
  notes?: string[];
  motif: string;
}
interface FichierManuel {
  produit: string;
  redige_le: string;
  note?: string;
  schemas?: SchemaManuel[];
  completer?: ComplementManuel[];
  retirer?: { id: string; motif: string }[];
}

const empreintePassage = (p: Passage) => sha256(normaliserBlancs(p.texte));

/* ------------------------------------------------------------------ */
/* Contrôles                                                           */
/* ------------------------------------------------------------------ */

const norm = (s: string) =>
  normaliserBlancs(normaliser(s))
    .replace(/\s*([:;,.])\s*/g, '$1 ')
    .replace(/\s+([)\]])/g, '$1')
    .replace(/([(\[])\s+/g, '$1')
    .trim();

function verifierCitation(texte: string, passage: Passage, quoi: string, erreurs: string[]) {
  const t = norm(passage.texte);
  for (const morceau of texte.split(/\s*\|\|?\s*/)) {
    const m = morceau.trim();
    if (!m) continue;
    if (!t.includes(norm(m))) erreurs.push(`${quoi} : « ${m.slice(0, 90)} » absent du passage ${passage.id}`);
  }
}

function verifierSchema(s: SchemaDoses, passages: Map<string, Passage>, concepts: Set<string>, erreurs: string[]) {
  const p = passages.get(s.source.passage_id);
  const q = `${s.id}`;
  if (!p) {
    erreurs.push(`${q} : passage inconnu ${s.source.passage_id}`);
    return;
  }
  if (s.confiance === 'aucune') return;
  if (!s.source.extrait.trim()) erreurs.push(`${q} : extrait vide`);
  verifierCitation(s.source.extrait, p, `${q} extrait`, erreurs);
  if (s.doses !== null && !(Number.isInteger(s.doses) && s.doses >= 1)) erreurs.push(`${q} : nombre de doses invalide (${s.doses})`);
  const durees: Duree[] = [];
  const ajout = (i: Intervalle | null) => i && durees.push(i.min, ...(i.max ? [i.max] : []));
  for (const i of s.intervalles) {
    ajout(i.recommande);
    ajout(i.minimal);
    if (i.a !== i.de + 1 || i.de < 1 || (s.doses !== null && i.a > s.doses)) erreurs.push(`${q} : paire d’intervalle invalide ${i.de}→${i.a}`);
    if (i.minimal && i.recommande && i.minimal.min.jours > i.recommande.min.jours) erreurs.push(`${q} : intervalle minimal supérieur au recommandé`);
    for (const l of i.libelles) if (!/^Jour \d/.test(l)) verifierCitation(l, p, `${q} intervalle`, erreurs);
  }
  if (s.intervalle_depuis_derniere_dose) {
    ajout(s.intervalle_depuis_derniere_dose.recommande);
    ajout(s.intervalle_depuis_derniere_dose.minimal);
    for (const l of s.intervalle_depuis_derniere_dose.libelles) verifierCitation(l, p, `${q} intervalle depuis la dernière dose`, erreurs);
  }
  for (const r of s.rappels) {
    ajout(r.intervalle);
    verifierCitation(r.libelle, p, `${q} rappel`, erreurs);
  }
  if (s.age_minimal) durees.push(s.age_minimal);
  for (const d of s.ages_minimaux_doses ?? []) if (d) {
    durees.push(d);
    verifierCitation(d.libelle, p, `${q} âge minimal de dose`, erreurs);
  }
  for (const d of durees) {
    if (!(d.valeur > 0) || d.jours !== d.valeur * JOURS_PAR_UNITE[d.unite]) erreurs.push(`${q} : durée invalide ${JSON.stringify(d)}`);
  }
  if (s.moment) verifierCitation(s.moment, p, `${q} moment`, erreurs);
  // Les notes des tableaux par dose portent le préfixe « Dose n : » (ajouté), le reste est cité.
  for (const n of s.notes) verifierCitation(n.replace(/^Dose \d+ : /, ''), p, `${q} note`, erreurs);
  if (s.fenetre_grossesse) verifierCitation(s.fenetre_grossesse.libelle, p, `${q} fenêtre de grossesse`, erreurs);
  for (const m of s.moments_doses ?? []) if (m) verifierCitation(m, p, `${q} moment de dose`, erreurs);
  for (const c of s.contexte.condition ? conceptsExpr(s.contexte.condition) : []) if (!concepts.has(c)) erreurs.push(`${q} : concept inconnu ${c}`);
}

function conceptsExpr(e: Expr): string[] {
  if ('tous' in e) return e.tous.flatMap(conceptsExpr);
  if ('un_parmi' in e) return e.un_parmi.flatMap(conceptsExpr);
  if ('non' in e) return conceptsExpr(e.non);
  if ('concept' in e) return [e.concept];
  return [];
}

/* ------------------------------------------------------------------ */
/* Extraction                                                          */
/* ------------------------------------------------------------------ */

export interface ResultatExtraction {
  fichier: FichierSchemas;
  avertissements: string[];
}

export function extraireSchemas(idEdition: string): ResultatExtraction {
  const dossier = join(RACINE, 'public/donnees', idEdition);
  const fiches = lireJson<Fiche[]>(join(dossier, 'fiches.json'));
  const passages = lireJson<Passage[]>(join(dossier, 'passages.json'));
  const concepts = new Set(lireJson<{ concepts: Concept[] }>(join(dossier, 'regles.json')).concepts.map((c) => c.id));
  const parId = new Map(passages.map((p) => [p.id, p]));
  const avertissements: string[] = [];
  const erreurs: string[] = [];
  const empreintes: Record<string, string> = {};

  const extraits: SchemaDoses[] = [];
  const sourcesAdmin = new Map<string, Passage>();
  for (const fiche of [...fiches].sort((a, b) => a.id.localeCompare(b.id))) {
    const admin = passages.filter((p) => p.page_id === fiche.page_id && p.rubrique.length >= 2 && RUBRIQUES_SCHEMA.test(p.rubrique[1].trim()));
    if (admin[0]) sourcesAdmin.set(fiche.id, admin[0]);
    let rang = 0;
    for (const passage of admin) {
      empreintes[`passage:${passage.id}`] = empreintePassage(passage);
      for (const t of tableaux(passage.html)) {
        rang++;
        const ctx = { fiche, passage, rangTableau: rang };
        const s = tableauParAge(ctx, t) ?? tableauSequence(ctx, t);
        if (s) extraits.push(...s);
      }
    }
  }

  // Transcriptions manuelles.
  const dossierManuel = join(RACINE, 'regles/schemas');
  const manuels: SchemaDoses[] = [];
  const retires = new Set<string>();
  const remplaces = new Set<string>();
  if (existsSync(dossierManuel)) {
    for (const f of readdirSync(dossierManuel).filter((x) => x.endsWith('.json')).sort()) {
      const brut = readFileSync(join(dossierManuel, f), 'utf-8');
      empreintes[`regles/schemas/${f}`] = sha256(brut);
      const fm = JSON.parse(brut) as FichierManuel;
      const fiche = fiches.find((x) => x.id === fm.produit);
      if (!fiche) {
        erreurs.push(`regles/schemas/${f} : produit inconnu ${fm.produit}`);
        continue;
      }
      for (const c of fm.completer ?? []) {
        const cible = extraits.find((s) => s.id === c.id);
        if (!cible) {
          erreurs.push(`regles/schemas/${f} : schéma à compléter introuvable ${c.id}`);
          continue;
        }
        if (c.contexte) {
          cible.contexte.condition = c.contexte.condition;
          cible.contexte.precision_non_encodee = c.contexte.precision_non_encodee;
          cible.notes.push(c.contexte.citation);
        }
        if (c.moment !== undefined) cible.moment = c.moment;
        if (c.moments_doses) cible.moments_doses = c.moments_doses;
        if (c.ages_minimaux_doses) cible.ages_minimaux_doses = c.ages_minimaux_doses.map((x) => (x ? dureeExacte(x) : null));
        if (c.notes) cible.notes.push(...c.notes);
        cible.motif_confiance += ` Complété à la main (regles/schemas/${f}) : ${c.motif}`;
      }
      for (const r of fm.retirer ?? []) {
        if (!extraits.some((s) => s.id === r.id)) erreurs.push(`regles/schemas/${f} : schéma à retirer introuvable ${r.id} (l’extraction a changé?)`);
        retires.add(r.id);
      }
      for (const m of fm.schemas ?? []) {
        const p = parId.get(m.source.passage_id);
        if (!p) {
          erreurs.push(`regles/schemas/${f} : passage inconnu ${m.source.passage_id}`);
          continue;
        }
        if (m.remplace) {
          if (!extraits.some((s) => s.id === m.remplace)) erreurs.push(`regles/schemas/${f} : schéma à remplacer introuvable ${m.remplace}`);
          remplaces.add(m.remplace);
        }
        const modifiee = empreintePassage(p) !== m.empreinte_passage;
        if (modifiee) avertissements.push(`${m.id} : le passage ${p.id} a changé depuis la transcription (empreinte différente) — schéma suspendu.`);
        const dm = (x: string | null | undefined) => {
          if (!x) return null;
          const d = dureeExacte(x);
          if (!d) erreurs.push(`${m.id} : durée illisible « ${x} »`);
          return d;
        };
        const iv = (x: IntervalleManuel | undefined) => {
          if (!x) return null;
          const r = lireIntervalle(x);
          if (!r) erreurs.push(`${m.id} : intervalle illisible « ${x} »`);
          return r;
        };
        manuels.push({
          id: m.id,
          produit_id: fiche.id,
          sigle: fiche.sigle,
          vaccin: m.vaccin ?? null,
          contexte: { libelle: m.contexte.libelle, condition: m.contexte.condition, precision_non_encodee: m.contexte.precision_non_encodee ?? null },
          doses: m.doses,
          doses_libelle: m.doses_libelle ?? (m.doses === null ? null : String(m.doses)),
          intervalles: (m.intervalles ?? []).map((i) => ({ de: i.de, a: i.a, recommande: iv(i.recommande), minimal: iv(i.minimal), libelles: i.libelles })),
          intervalle_depuis_derniere_dose: m.intervalle_depuis_derniere_dose
            ? {
                recommande: iv(m.intervalle_depuis_derniere_dose.recommande),
                minimal: iv(m.intervalle_depuis_derniere_dose.minimal),
                libelles: m.intervalle_depuis_derniere_dose.libelles,
              }
            : null,
          age_minimal: dm(m.age_minimal),
          ages_minimaux_doses: m.ages_minimaux_doses ? m.ages_minimaux_doses.map(dm) : null,
          rappels: (m.rappels ?? []).map((r) => ({ libelle: r.libelle, intervalle: iv(r.intervalle), recurrent: r.recurrent })),
          moment: m.moment ?? null,
          moments_doses: m.moments_doses ?? null,
          fenetre_grossesse: m.fenetre_grossesse ?? null,
          notes: m.notes ?? [],
          source: {
            passage_id: p.id,
            ancre: p.ancre,
            url: p.url_officielle,
            rubrique: p.rubrique.slice(1).join(' › '),
            tableau: m.source.tableau ?? null,
            extrait: m.source.extrait,
          },
          confiance: m.confiance,
          motif_confiance: m.motif_confiance,
          origine: 'transcription',
          ...(modifiee ? { source_modifiee: true } : {}),
        });
      }
    }
  }

  const ids = new Set(manuels.map((m) => m.id));
  const schemas: SchemaDoses[] = [...extraits.filter((s) => !retires.has(s.id) && !remplaces.has(s.id) && !ids.has(s.id)), ...manuels];

  // Produits sans schéma exploitable : entrée « aucune » avec la source à consulter.
  const produitsSansSchema: string[] = [];
  for (const fiche of fiches) {
    if (schemas.some((s) => s.produit_id === fiche.id && s.confiance !== 'aucune')) continue;
    produitsSansSchema.push(fiche.id);
    const p = sourcesAdmin.get(fiche.id);
    schemas.push({
      id: `${fiche.id}/aucun`,
      produit_id: fiche.id,
      sigle: fiche.sigle,
      vaccin: null,
      contexte: { libelle: 'Posologie non extraite', condition: null, precision_non_encodee: null },
      doses: null,
      doses_libelle: null,
      intervalles: [],
      intervalle_depuis_derniere_dose: null,
      age_minimal: null,
      ages_minimaux_doses: null,
      rappels: [],
      moment: null,
      moments_doses: null,
      fenetre_grossesse: null,
      notes: [],
      source: {
        passage_id: p?.id ?? '',
        ancre: p?.ancre ?? null,
        url: p?.url_officielle ?? fiche.url,
        rubrique: p ? p.rubrique.slice(1).join(' › ') : 'Fiche',
        tableau: null,
        extrait: '',
      },
      confiance: 'aucune',
      motif_confiance: p
        ? 'Aucun tableau de calendrier exploitable (posologie seule, algorithme ou texte libre) : consulter la rubrique.'
        : 'Aucune rubrique « Administration » trouvée : consulter la fiche.',
      origine: 'extraction',
    });
  }

  schemas.sort((a, b) => a.produit_id.localeCompare(b.produit_id) || a.id.localeCompare(b.id));
  const vus = new Set<string>();
  for (const s of schemas) {
    if (vus.has(s.id)) erreurs.push(`identifiant en double : ${s.id}`);
    vus.add(s.id);
    if (s.source.passage_id) verifierSchema(s, parId, concepts, erreurs);
  }
  if (erreurs.length) throw new Error(`Extraction des schémas interrompue :\n  - ${erreurs.join('\n  - ')}`);

  const parConfiance: Record<Confiance, number> = { haute: 0, moyenne: 0, faible: 0, aucune: 0 };
  for (const s of schemas) parConfiance[s.confiance]++;
  return {
    fichier: {
      edition: idEdition,
      regle_conversion: REGLE_CONVERSION,
      empreintes: Object.fromEntries(Object.entries(empreintes).sort()),
      totaux: { produits: fiches.length, schemas: schemas.length, par_confiance: parConfiance, produits_sans_schema: produitsSansSchema.sort() },
      schemas,
    },
    avertissements,
  };
}

export const NOM_SCHEMAS = 'schemas.json';

/** Écrit schemas.json et l’ajoute (ou le met à jour) dans la liste des fichiers de edition.json. */
export function ecrireSchemas(idEdition: string, detail = false): FichierSchemas {
  const { fichier, avertissements } = extraireSchemas(idEdition);
  const dossier = join(RACINE, 'public/donnees', idEdition);
  const contenu = JSON.stringify(fichier);
  writeFileSync(join(dossier, NOM_SCHEMAS), contenu);
  const cheminEdition = join(dossier, 'edition.json');
  const edition = lireJson<{ fichiers?: { nom: string; octets: number; sha256: string }[] }>(cheminEdition);
  const fichiers = (edition.fichiers ?? []).filter((f) => f.nom !== NOM_SCHEMAS);
  fichiers.push({ nom: NOM_SCHEMAS, octets: Buffer.byteLength(contenu), sha256: sha256(contenu) });
  writeFileSync(cheminEdition, JSON.stringify({ ...edition, fichiers }, null, 2));

  const t = fichier.totaux;
  console.log(`Schémas de doses (édition ${idEdition}) : ${t.schemas} schémas pour ${t.produits} produits — ${Object.entries(t.par_confiance).map(([k, v]) => `${v} ${k}`).join(', ')}`);
  console.log(`  Produits sans schéma extrait (${t.produits_sans_schema.length}) : ${t.produits_sans_schema.join(', ') || 'aucun'}`);
  for (const a of avertissements) console.warn(`  Attention : ${a}`);
  if (detail) {
    for (const s of fichier.schemas) {
      const iv = s.intervalles.map((i) => `${i.de}→${i.a} rec ${i.recommande?.libelle ?? '—'} min ${i.minimal?.libelle ?? '—'}`).join(' ; ');
      console.log(`  [${s.confiance.padEnd(7)}] ${s.id} — ${s.contexte.libelle} — doses ${s.doses ?? s.doses_libelle ?? '?'}${iv ? ` — ${iv}` : ''}`);
    }
  }
  console.log(`  ${NOM_SCHEMAS} ${(Buffer.byteLength(contenu) / 1024).toFixed(0)} Kio`);
  return fichier;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2).filter((a) => a !== '--');
  const detail = args.includes('--detail');
  const id =
    args.find((a) => !a.startsWith('--')) ?? lireJson<{ active: string }>(join(RACINE, 'public/donnees/index.json')).active;
  try {
    ecrireSchemas(id, detail);
  } catch (e) {
    console.error((e as Error).message);
    process.exit(1);
  }
}
