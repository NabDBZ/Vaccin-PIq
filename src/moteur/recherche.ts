/**
 * Recherche documentaire locale et déterministe dans le corpus du PIQ (MiniSearch).
 * Insensible à la casse et aux accents; développe les sigles et synonymes courants.
 */
import MiniSearch, { type Query, type SearchResult } from 'minisearch';
import type { CategoriePage, Concept, Fiche, Passage } from '../contrat/types';
import { normaliser } from './normaliser';

const MOTS_VIDES = new Set(
  'le la les l un une des de du d et ou a au aux en dans par pour sur avec sans ce cette ces se sa son ses leur leurs qui que qu quoi est sont etre ne pas plus moins y il elle on'.split(' '),
);

/** Sigles et synonymes : chaque clé (normalisée) est développée en expressions équivalentes. */
const SYNONYMES: Record<string, string[]> = {
  hb: ['hepatite b'],
  ha: ['hepatite a'],
  vhb: ['hepatite b'],
  vhc: ['hepatite c'],
  inf: ['influenza', 'grippe'],
  grippe: ['influenza'],
  influenza: ['grippe'],
  vrs: ['virus respiratoire syncytial'],
  rsv: ['virus respiratoire syncytial'],
  vph: ['papillome'],
  hpv: ['papillome'],
  zona: ['zoster', 'zona-su'],
  pneumocoque: ['pneu'],
  pneumonie: ['pneumocoque'],
  meningocoque: ['men'],
  coqueluche: ['dcat'],
  tetanos: ['dt'],
  rougeole: ['rro'],
  varicelle: ['var'],
  rage: ['rig'],
  gcsh: ['greffe de cellules souches'],
  greffe: ['transplantation', 'gcsh'],
  covid: ['sras-cov-2', 'covid-19'],
  mpox: ['variole simienne'],
  bcg: ['tuberculose'],
  tct: ['tuberculine'],
  harsah: ['hommes ayant des relations sexuelles avec d autres hommes'],
  udi: ['drogues par injection'],
  irc: ['insuffisance renale chronique'],
  dialyse: ['hemodialyse'],
  enceinte: ['grossesse'],
  grossesse: ['enceinte'],
  immunosupprime: ['immunodeprime', 'immunodepression'],
  immunodeprime: ['immunodepression'],
  chik: ['chikungunya'],
  ej: ['encephalite japonaise'],
  fj: ['fievre jaune'],
  typhoide: ['typh'],
};

/** Réduction très simple des pluriels et élisions françaises. */
export function traiterTerme(terme: string): string | null {
  let t = normaliser(terme).replace(/^(l|d|qu|j|n|s|c|m|t)'/, '');
  t = t.replace(/[^a-z0-9-]/g, '');
  if (!t || MOTS_VIDES.has(t)) return null;
  if (t.length > 4 && /[sx]$/.test(t) && !/(ss|us|is)$/.test(t)) t = t.slice(0, -1);
  return t;
}

const tokeniser = (texte: string) => normaliser(texte).split(/[^a-z0-9']+/).filter(Boolean);

export interface DocRecherche {
  id: string;
  titre: string;
  rubrique: string;
  texte: string;
  categorie: CategoriePage;
}

export interface OptionsRecherche {
  /** Élargir : OU entre les mots, approximation orthographique. */
  elargie: boolean;
  categories: CategoriePage[];
}

/** Passage tel qu’il est indexé et affiché dans la liste de résultats (sans le HTML source). */
export type PassageIndexe = Omit<Passage, 'html'>;

export type Extrait = { avant: string; correspondance: string; apres: string };

export interface ResultatRecherche {
  passage: PassageIndexe;
  score: number;
  termes: string[];
  /** Calculé à la première lecture seulement (on n’affiche qu’une tranche des résultats). */
  readonly extrait: Extrait[];
}

const POIDS_CATEGORIE: Record<CategoriePage, number> = { courant: 1, feuillet: 0.8, historique: 0.55, bibliographie: 0.35 };

const versDoc = (p: PassageIndexe): DocRecherche => ({
  id: p.id,
  titre: p.titre_page,
  rubrique: p.rubrique.join(' '),
  texte: p.texte,
  categorie: p.categorie,
});

/** Résultat dont les extraits sont calculés paresseusement, puis mémorisés. */
class Resultat implements ResultatRecherche {
  private calcule: Extrait[] | null = null;
  constructor(
    readonly passage: PassageIndexe,
    readonly score: number,
    readonly termes: string[],
    private readonly index: IndexRecherche,
  ) {}
  get extrait(): Extrait[] {
    return (this.calcule ??= this.index.extraitsPour(this.passage, this.termes));
  }
}

export class IndexRecherche {
  private ms: MiniSearch<DocRecherche>;
  private parId: Map<string, PassageIndexe>;
  /** Texte normalisé de chaque passage déjà rencontré (pour les extraits). */
  private prepares = new Map<string, TextePrepare>();
  private restants: PassageIndexe[];

  /**
   * @param differe si vrai, l’indexation n’est pas faite dans le constructeur :
   * appeler `indexerParTranches` (construction en petites tranches, sans bloquer l’interface).
   */
  constructor(readonly passages: PassageIndexe[], options: { differe?: boolean } = {}) {
    this.parId = new Map(passages.map((p) => [p.id, p]));
    this.ms = new MiniSearch<DocRecherche>({
      fields: ['titre', 'rubrique', 'texte'],
      storeFields: ['categorie'],
      tokenize: tokeniser,
      processTerm: (t) => traiterTerme(t),
      searchOptions: { boost: { titre: 3, rubrique: 2 }, processTerm: (t) => traiterTerme(t) },
    });
    this.restants = [...passages];
    if (!options.differe) this.indexerTout();
  }

  /** Vrai quand tous les passages sont indexés. */
  get pret(): boolean {
    return this.restants.length === 0;
  }

  private indexerTout() {
    this.ms.addAll(this.restants.map(versDoc));
    this.restants = [];
  }

  /**
   * Indexe les passages par tranches d’au plus `budgetMs` millisecondes, en cédant la main
   * entre deux tranches (`ceder`), pour que la saisie et l’affichage restent prioritaires.
   */
  async indexerParTranches(ceder: () => Promise<void>, budgetMs = 8, annule: () => boolean = () => false): Promise<void> {
    let i = 0;
    while (i < this.restants.length) {
      const debut = performance.now();
      while (i < this.restants.length && performance.now() - debut < budgetMs) this.ms.add(versDoc(this.restants[i++]));
      if (i < this.restants.length) {
        await ceder();
        if (annule()) {
          this.restants = this.restants.slice(i);
          return;
        }
      }
    }
    this.restants = [];
  }

  construireRequete(texte: string, elargie: boolean): { requete: Query; termes: string[] } | null {
    const mots = tokeniser(texte)
      .map((m) => ({ brut: m, t: traiterTerme(m) }))
      .filter((m): m is { brut: string; t: string } => !!m.t);
    if (!mots.length) return null;
    const termes = new Set<string>();
    const sousRequetes: Query[] = mots.map(({ t }, i) => {
      termes.add(t);
      const options = { prefix: (i === mots.length - 1 || elargie) && t.length >= 3, fuzzy: elargie && t.length >= 4 ? 0.2 : false } as const;
      const alternatives: Query[] = [{ queries: [t], ...options }];
      for (const syn of SYNONYMES[t] ?? []) {
        const st = tokeniser(syn).map(traiterTerme).filter((x): x is string => !!x);
        st.forEach((x) => termes.add(x));
        alternatives.push({ queries: st, combineWith: 'AND', prefix: true });
      }
      return alternatives.length === 1 ? alternatives[0] : { queries: alternatives, combineWith: 'OR' };
    });
    return { requete: { queries: sousRequetes, combineWith: elargie ? 'OR' : 'AND' }, termes: [...termes] };
  }

  /**
   * Résultats triés par pertinence. Les extraits ne sont pas calculés ici : ils le sont à la
   * première lecture de `resultat.extrait`, donc seulement pour la tranche affichée.
   */
  rechercher(texte: string, options: OptionsRecherche): { resultats: ResultatRecherche[]; parCategorie: Record<CategoriePage, number> } {
    const parCategorie: Record<CategoriePage, number> = { courant: 0, historique: 0, bibliographie: 0, feuillet: 0 };
    const q = this.construireRequete(texte, options.elargie);
    if (!q) return { resultats: [], parCategorie };
    const bruts: SearchResult[] = this.ms.search(q.requete);
    const resultats: Resultat[] = [];
    for (const r of bruts) {
      const p = this.parId.get(String(r.id));
      if (!p) continue;
      parCategorie[p.categorie]++;
      if (!options.categories.includes(p.categorie)) continue;
      const termesTrouves = [...new Set([...Object.keys(r.match), ...q.termes])];
      resultats.push(new Resultat(p, r.score * POIDS_CATEGORIE[p.categorie], termesTrouves, this));
    }
    resultats.sort((a, b) => b.score - a.score);
    return { resultats, parCategorie };
  }

  /** Extraits d’un passage (texte normalisé mis en cache). */
  extraitsPour(p: PassageIndexe, termes: string[]): Extrait[] {
    let prep = this.prepares.get(p.id);
    if (!prep) this.prepares.set(p.id, (prep = preparerTexte(p.texte)));
    return extraitsPrepares(p.texte, prep, termes);
  }
}

interface TextePrepare {
  /** Texte normalisé (casse, accents). */
  norm: string;
  /** Position dans le texte original de chaque caractère du texte normalisé. */
  pos: Int32Array;
}

/** Normalise un texte caractère par caractère en gardant la correspondance des positions. */
export function preparerTexte(texte: string): TextePrepare {
  const morceaux: string[] = [];
  const pos = new Int32Array(texte.length * 2 + 1);
  let n = 0;
  const cache = new Map<string, string>();
  for (let i = 0; i < texte.length; i++) {
    const c = texte.charCodeAt(i);
    let ch: string;
    if (c < 128) ch = c >= 65 && c <= 90 ? String.fromCharCode(c + 32) : c === 96 ? "'" : texte[i];
    else {
      const brut = texte[i];
      let v = cache.get(brut);
      if (v === undefined) cache.set(brut, (v = normaliser(brut)));
      ch = v;
    }
    for (let k = 0; k < ch.length; k++) pos[n++] = i;
    morceaux.push(ch);
  }
  return { norm: morceaux.join(''), pos: pos.subarray(0, n) };
}

/** Extraits autour des premières occurrences des termes (comparaison normalisée). */
export function extraits(texte: string, termes: string[], largeur = 110, max = 2): Extrait[] {
  return extraitsPrepares(texte, preparerTexte(texte), termes, largeur, max);
}

function extraitsPrepares(texte: string, { norm, pos }: TextePrepare, termes: string[], largeur = 110, max = 2): Extrait[] {
  const trouves: { debut: number; fin: number }[] = [];
  const tri = [...termes].filter((t) => t.length >= 2).sort((a, b) => b.length - a.length);
  for (const t of tri) {
    const re = new RegExp(`(^|[^a-z0-9])(${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'g');
    let m: RegExpExecArray | null;
    while ((m = re.exec(norm)) && trouves.length < 20) {
      const d = m.index + m[1].length;
      let f = d + m[2].length;
      while (f < norm.length && /[a-z0-9]/.test(norm[f])) f++; // étendre au mot complet (préfixe)
      if (!trouves.some((x) => d < x.fin && f > x.debut)) trouves.push({ debut: pos[d], fin: (pos[f - 1] ?? pos[d]) + 1 });
    }
  }
  trouves.sort((a, b) => a.debut - b.debut);
  const res: Extrait[] = [];
  let dernierFin = -1;
  for (const t of trouves) {
    if (res.length >= max) break;
    if (t.debut < dernierFin) continue;
    const debut = Math.max(0, t.debut - largeur);
    const fin = Math.min(texte.length, t.fin + largeur);
    res.push({
      avant: (debut > 0 ? '… ' : '') + texte.slice(debut, t.debut),
      correspondance: texte.slice(t.debut, t.fin),
      apres: texte.slice(t.fin, fin) + (fin < texte.length ? ' …' : ''),
    });
    dernierFin = fin;
  }
  if (!res.length) res.push({ avant: '', correspondance: '', apres: texte.slice(0, largeur * 2) + (texte.length > largeur * 2 ? ' …' : '') });
  return res;
}

/** Fiches dont le sigle ou le titre correspond à la requête (accès direct). */
export function fichesCorrespondantes(fiches: Fiche[], texte: string): Fiche[] {
  const q = normaliser(texte).trim();
  if (q.length < 2) return [];
  const mots = q.split(/\s+/).filter((m) => !MOTS_VIDES.has(m));
  const contientMot = (texte: string, mot: string) =>
    new RegExp(`(^|[^a-z0-9])${mot.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`).test(texte);
  return fiches.filter((f) => {
    const sigle = normaliser(f.sigle);
    const titre = normaliser(f.titre).replace(/'/g, ' ');
    if (sigle === q || sigle.split(/,\s*|\s+et\s+/).includes(q)) return true;
    if (!mots.length) return false;
    // Chaque mot (ou l’un de ses synonymes) doit figurer comme mot entier ou début de mot du titre.
    return mots.every((m) => {
      const t = traiterTerme(m) ?? m;
      const prefixe = (v: string) => v.length >= 4 && new RegExp(`(^|[^a-z0-9])${v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(titre);
      return [m, t].some((v) => contientMot(titre, v) || prefixe(v)) || (SYNONYMES[t] ?? []).some((v) => contientMot(titre, v));
    });
  });
}

/**
 * Recherche de concepts de profil (libellé et synonymes), pour le sélecteur.
 * Ordre : correspondance exacte (libellé, puis synonyme), puis début (libellé, puis synonyme), puis mots contenus; à pertinence égale,
 * un concept passe avant ses descendants (« Asthme bronchique » avant « Asthme assez grave… »),
 * un terme général avant une précision, puis ordre alphabétique.
 */
export function rechercherConcepts(concepts: Concept[], texte: string): Concept[] {
  const q = normaliser(texte).trim().replace(/\s+/g, ' ');
  if (!q) return [];
  const mots = q.split(' ');
  const score = (c: Concept) => {
    const libelle = normaliser(c.libelle);
    const champs = [libelle, ...(c.synonymes ?? []).map(normaliser)];
    if (libelle === q) return 5;
    if (champs.some((ch) => ch === q)) return 4;
    if (libelle.startsWith(q)) return 3;
    if (champs.some((ch) => ch.startsWith(q))) return 2;
    if (mots.every((m) => champs.some((ch) => ch.includes(m)))) return 1;
    return 0;
  };
  const parId = new Map(concepts.map((c) => [c.id, c]));
  const profondeurs = new Map<string, number>();
  // Profondeur hiérarchique : 0 pour un concept sans parent, 1 + profondeur du parent le plus profond sinon.
  const profondeur = (c: Concept, vus = new Set<string>()): number => {
    const connue = profondeurs.get(c.id);
    if (connue !== undefined) return connue;
    vus.add(c.id);
    let d = 0;
    for (const id of c.parents ?? []) {
      const parent = parId.get(id);
      if (parent && !vus.has(id)) d = Math.max(d, 1 + profondeur(parent, vus));
    }
    profondeurs.set(c.id, d);
    return d;
  };
  const rangType = (c: Concept) => (c.type === 'precision' ? 1 : 0);
  return concepts
    .map((c) => ({ c, s: score(c) }))
    .filter((x) => x.s > 0)
    .map((x) => ({ ...x, d: profondeur(x.c), t: rangType(x.c) }))
    .sort((a, b) => b.s - a.s || a.d - b.d || a.t - b.t || a.c.libelle.localeCompare(b.c.libelle, 'fr'))
    .map((x) => x.c);
}

/* ------------------------------------------------------------------ */
/* Informations de recherche (conditions non cochables)                */
/* ------------------------------------------------------------------ */

/**
 * Réponse informative à une recherche de condition qui n’est pas une condition du profil
 * (ex. tabac). Chaque information cite un passage du PIQ (extrait vérifié par les tests).
 */
export interface InformationRecherche {
  id: string;
  titre: string;
  texte: string;
  citation: { passage_id: string; extrait: string } | null;
  /** Action proposée à l’interface : ajouter un vaccin au plan, ou cocher « historique inconnu ». */
  action?: { type: 'ajouter_vaccin'; fiche: string } | { type: 'historique_inconnu' };
}

interface EntreeInformation extends InformationRecherche {
  /** Termes (normalisés) qui déclenchent l’information : mot entier ou expression contenue. */
  termes: string[];
}

export const INFORMATIONS_CONDITIONS: readonly EntreeInformation[] = [
  {
    id: 'tabagisme',
    termes: ['tabac', 'tabagisme', 'fumeur', 'fumeuse', 'fume', 'fumer', 'cigarette', 'cigarettes', 'vapotage'],
    titre: 'Tabagisme',
    texte:
      'Le tabagisme n’est pas, à lui seul, une indication de vaccination dans le PIQ. Le PIQ le cite parmi les facteurs associés à une réponse moins satisfaisante au vaccin contre l’hépatite B.',
    citation: {
      passage_id: 'piq-vaccins__hb-vaccin-contre-l-hepatite-b~18',
      extrait:
        'les facteurs suivants ont été associés à une réponse immunitaire moins satisfaisante : âge supérieur à 40 ans, présence d’une maladie chronique, sexe masculin, tabagisme et obésité.',
    },
  },
  {
    id: 'zona',
    termes: ['zona', 'zoster', 'zona-su', 'shingrix'],
    titre: 'Zona : vaccin Zona-SU',
    texte: 'Le zona n’est pas une condition du profil. Le vaccin Zona-SU s’ajoute au plan; les doses déjà reçues se notent dans le plan avec « Déjà reçu ».',
    citation: null,
    action: { type: 'ajouter_vaccin', fiche: 'zona-su' },
  },
  {
    id: 'statut-non-prouve',
    termes: ['carnet', 'pas de carnet', 'sans carnet', 'preuve de vaccination', 'aucune preuve', 'statut vaccinal inconnu', 'historique inconnu'],
    titre: 'Pas de carnet ni de preuve de vaccination',
    texte:
      'Sans preuve de vaccination, cocher « Historique vaccinal inconnu » : le plan suit la rubrique « Personnes qui ne peuvent pas prouver leur statut vaccinal » (amorcer la vaccination).',
    citation: {
      passage_id: 'piq-calendriers-de-vaccination__personnes-qui-ne-peuvent-pas-prouver-leur-statut-vaccinal~0',
      extrait: 'la conduite à tenir variera selon l’âge de la personne, son milieu de travail et ses antécédents vaccinaux.',
    },
    action: { type: 'historique_inconnu' },
  },
];

/**
 * Informations à afficher pour une recherche de condition (sélecteur « Autre condition »), en plus
 * ou à la place des concepts trouvés. Ce ne sont pas des conditions cochables.
 */
export function informationsConditions(texte: string): InformationRecherche[] {
  const q = normaliser(texte).trim().replace(/\s+/g, ' ');
  if (q.length < 3) return [];
  const mots = q.split(/[^a-z0-9-]+/).filter(Boolean);
  return INFORMATIONS_CONDITIONS.filter((i) =>
    i.termes.some((t) => (t.includes(' ') ? q.includes(t) : mots.includes(t) || (q.length >= 4 && t.startsWith(q)))),
  ).map(({ termes: _t, ...info }) => info);
}
