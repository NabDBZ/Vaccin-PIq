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
  zona: ['zoster'],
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

export interface ResultatRecherche {
  passage: Passage;
  score: number;
  termes: string[];
  extrait: { avant: string; correspondance: string; apres: string }[];
}

const POIDS_CATEGORIE: Record<CategoriePage, number> = { courant: 1, feuillet: 0.8, historique: 0.55, bibliographie: 0.35 };

export class IndexRecherche {
  private ms: MiniSearch<DocRecherche>;
  private parId: Map<string, Passage>;

  constructor(readonly passages: Passage[]) {
    this.parId = new Map(passages.map((p) => [p.id, p]));
    this.ms = new MiniSearch<DocRecherche>({
      fields: ['titre', 'rubrique', 'texte'],
      storeFields: ['categorie'],
      tokenize: tokeniser,
      processTerm: (t) => traiterTerme(t),
      searchOptions: { boost: { titre: 3, rubrique: 2 }, processTerm: (t) => traiterTerme(t) },
    });
    this.ms.addAll(
      passages.map((p) => ({
        id: p.id,
        titre: p.titre_page,
        rubrique: p.rubrique.join(' '),
        texte: p.texte,
        categorie: p.categorie,
      })),
    );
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

  rechercher(texte: string, options: OptionsRecherche): { resultats: ResultatRecherche[]; parCategorie: Record<CategoriePage, number> } {
    const parCategorie: Record<CategoriePage, number> = { courant: 0, historique: 0, bibliographie: 0, feuillet: 0 };
    const q = this.construireRequete(texte, options.elargie);
    if (!q) return { resultats: [], parCategorie };
    const bruts: SearchResult[] = this.ms.search(q.requete);
    const resultats: ResultatRecherche[] = [];
    for (const r of bruts) {
      const p = this.parId.get(String(r.id));
      if (!p) continue;
      parCategorie[p.categorie]++;
      if (!options.categories.includes(p.categorie)) continue;
      const termesTrouves = [...new Set([...Object.keys(r.match), ...q.termes])];
      resultats.push({
        passage: p,
        score: r.score * POIDS_CATEGORIE[p.categorie],
        termes: termesTrouves,
        extrait: extraits(p.texte, termesTrouves),
      });
    }
    resultats.sort((a, b) => b.score - a.score);
    return { resultats, parCategorie };
  }
}

/** Extraits autour des premières occurrences des termes (comparaison normalisée). */
export function extraits(texte: string, termes: string[], largeur = 110, max = 2) {
  // Correspondance entre positions du texte normalisé et du texte original.
  let norm = '';
  const pos: number[] = [];
  for (let i = 0; i < texte.length; i++) {
    const n = normaliser(texte[i]);
    for (const ch of n) {
      norm += ch;
      pos.push(i);
    }
  }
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
  const res: { avant: string; correspondance: string; apres: string }[] = [];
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

/** Recherche de concepts de profil (libellé et synonymes), pour le sélecteur. */
export function rechercherConcepts(concepts: Concept[], texte: string): Concept[] {
  const q = normaliser(texte).trim();
  if (!q) return [];
  const mots = q.split(/\s+/);
  const score = (c: Concept) => {
    const champs = [c.libelle, ...(c.synonymes ?? [])].map(normaliser);
    if (champs.some((ch) => ch === q)) return 3;
    if (champs.some((ch) => ch.startsWith(q))) return 2;
    if (mots.every((m) => champs.some((ch) => ch.includes(m)))) return 1;
    return 0;
  };
  // À pertinence égale, le terme général (ligne du tableau) précède ses précisions.
  const bonus = (c: Concept) => (c.type === 'precision' ? 0 : 0.5);
  return concepts
    .map((c) => ({ c, s: score(c) }))
    .filter((x) => x.s > 0)
    .map((x) => ({ ...x, s: x.s + bonus(x.c) }))
    .sort((a, b) => b.s - a.s || a.c.libelle.localeCompare(b.c.libelle, 'fr'))
    .map((x) => x.c);
}
