/**
 * Import reproductible d’une édition du PIQ.
 *
 *   npm run import               → édition active de regles/editions.json
 *   npm run import -- 2026-12-07 → édition nommée
 *
 * Entrées : dossier source préservé (CSV, JSON, corpus HTML, feuillets) + fichiers rédigés de regles/.
 * Sortie  : public/donnees/<edition>/*.json et public/donnees/index.json.
 * L’import échoue si un total diverge des attendus déclarés pour l’édition.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import sanitizeHtml from 'sanitize-html';
import { lireCsv } from './lib/csv.ts';
import { NOM_PASSAGES_INDEX, passagesPourIndex } from './lib/passages-index.ts';
import { ecrireSchemas } from './extraire-schemas.ts';
import { normaliser, normaliserBlancs } from '../src/moteur/normaliser.ts';
import { validerRegles } from '../src/moteur/validation.ts';
import type {
  CategoriePage,
  CitationPIQ,
  CodePIQ,
  FichePlan,
  ReglesPlan,
  ReperesCalendrier,
  Concept,
  Edition,
  Fiche,
  FenetreCalendrier,
  Indication,
  LigneCalendrier,
  LigneProfil,
  NatureProduit,
  Page,
  Passage,
  ProduitMentionne,
  Qualificatif,
  Regle,
} from '../src/contrat/types.ts';
import type { NomCourantFiche, ProduitCommercial, ReglesPlanEtendues, RestrictionSchemaProduits } from '../src/moteur/plan.ts';

const RACINE = resolve(import.meta.dirname, '..');

const sha256 = (s: string | Buffer) => createHash('sha256').update(s).digest('hex');
const lireJson = <T>(p: string): T => JSON.parse(readFileSync(p, 'utf-8')) as T;

/* ------------------------------------------------------------------ */
/* Configuration                                                       */
/* ------------------------------------------------------------------ */

interface ConfigEditions {
  active: string;
  editions: Record<
    string,
    {
      dossier_source: string;
      date_collecte: string;
      date_miroir_officiel: string;
      attendus: {
        lignes_indication: number;
        fiches_indications: number;
        codes: Record<string, number>;
        calendrier_regulier: number;
        conditions_medicales: number;
        milieux_habitudes: number;
        pages: number;
      };
    }
  >;
}

const config = lireJson<ConfigEditions>(join(RACINE, 'regles/editions.json'));
const idEdition = process.argv[2] ?? config.active;
const conf = config.editions[idEdition];
if (!conf) {
  console.error(`Édition inconnue : ${idEdition}. Éditions déclarées : ${Object.keys(config.editions).join(', ')}`);
  process.exit(1);
}
const SRC = join(RACINE, conf.dossier_source);
const SORTIE = join(RACINE, 'public/donnees', idEdition);
mkdirSync(SORTIE, { recursive: true });

const produitsConf = lireJson<{ fiches: Record<string, string>; sigles: Record<string, string[]> }>(
  join(RACINE, 'regles/produits.json'),
);

const empreintes: Record<string, string> = {};
function lireSource(rel: string): string {
  const p = join(SRC, rel);
  const buf = readFileSync(p);
  empreintes[rel] = sha256(buf);
  return buf.toString('utf-8');
}

/* ------------------------------------------------------------------ */
/* Assainissement HTML                                                 */
/* ------------------------------------------------------------------ */

function absolu(href: string, base: string): string {
  try {
    return new URL(href, base).toString();
  } catch {
    return href;
  }
}

/** Lettre de code correspondant au libellé du pictogramme (« Gratuite » → G, « Recommandé » → R, « Autorisée » → A). */
function lettreDuLibelle(alt: string): 'G' | 'R' | 'A' | null {
  const n = normaliser(alt);
  if (/^gratuit/.test(n)) return 'G';
  if (/^recommand/.test(n)) return 'R';
  if (/^autoris/.test(n)) return 'A';
  return null;
}

function assainir(html: string, urlBase: string): string {
  return sanitizeHtml(html, {
    allowedTags: [
      'p', 'ul', 'ol', 'li', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'caption',
      'a', 'strong', 'em', 'b', 'i', 'br', 'h2', 'h3', 'h4', 'h5', 'h6', 'abbr', 'span', 'sup', 'sub', 'div', 'blockquote',
    ],
    allowedAttributes: {
      a: ['href', 'target', 'rel'],
      abbr: ['title'],
      th: ['colspan', 'rowspan', 'scope'],
      td: ['colspan', 'rowspan'],
      span: ['class'],
    },
    allowedClasses: { span: ['source', 'picto', 'picto-G', 'picto-R', 'picto-A', 'picto-autre', 'image-source'] },
    allowedSchemes: ['https', 'http', 'mailto'],
    exclusiveFilter: (frame) => frame.tag === 'a' && !frame.attribs.href && !frame.text.trim(),
    transformTags: {
      a: (_tag, attribs) => {
        if (!attribs.href) return { tagName: 'span', attribs: {} as Record<string, string> };
        return {
          tagName: 'a',
          attribs: { href: absolu(attribs.href, urlBase), target: '_blank', rel: 'noopener noreferrer' },
        };
      },
      img: (_tag, attribs) => {
        const src = attribs.src ?? '';
        const m = src.match(/indication-([A-Z])\.svg/);
        const alt = (attribs.alt ?? '').trim();
        if (m) {
          // Lettre du pictogramme et libellé divergents (ex. EJ L2 et L3 : pictogramme R, libellé « Autorisée ») :
          // aucun code n’est affiché tant que la discordance n’est pas clarifiée.
          const lettreAlt = lettreDuLibelle(alt);
          if (lettreAlt && lettreAlt !== m[1]) {
            return {
              tagName: 'span',
              attribs: { class: 'picto picto-autre' },
              text: `Code à clarifier (pictogramme ${m[1]}, libellé « ${alt} »)`,
            };
          }
          return {
            tagName: 'span',
            attribs: { class: `picto picto-${m[1]}` },
            text: `${m[1]} — ${alt || 'pictogramme'}`,
          };
        }
        return {
          tagName: 'span',
          attribs: { class: 'image-source' },
          text: `[Image du PIQ${alt ? ` : ${alt}` : ''} — à consulter sur la page officielle]`,
        };
      },
    },
    selfClosing: ['br'],
  });
}

function texteBrut(html: string): string {
  return normaliserBlancs(
    sanitizeHtml(html.replace(/<(br|\/p|\/li|\/tr|\/h[1-6]|\/td|\/th)[^>]*>/gi, ' $& '), {
      allowedTags: [],
      allowedAttributes: {},
    })
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'"),
  );
}

/* ------------------------------------------------------------------ */
/* Corpus : pages et passages                                          */
/* ------------------------------------------------------------------ */

const LIBELLES_CHAPITRES: Record<string, string> = {
  'piq-administration-des-produits-immunisants': 'Administration des produits immunisants',
  'piq-bibliographie': 'Bibliographie',
  'piq-calendriers-de-vaccination': 'Calendriers de vaccination',
  'piq-communication': 'Communication',
  'piq-description-des-maladies-evitables-par-la-vaccination': 'Description des maladies évitables par la vaccination',
  'piq-feuilles-d-information-pour-le-consentement': 'Feuilles d’information pour le consentement',
  'piq-gestion-des-vaccins': 'Gestion des vaccins',
  'piq-immunoglobulines': 'Immunoglobulines',
  'piq-immunologie-de-la-vaccination': 'Immunologie de la vaccination',
  'piq-impacts-des-programmes-de-vaccination': 'Impacts des programmes de vaccination',
  'piq-informations-generales': 'Informations générales',
  'piq-manifestations-cliniques-apres-la-vaccination': 'Manifestations cliniques après la vaccination',
  'piq-principales-modifications': 'Principales modifications (bulletins historiques)',
  'piq-programmes-et-noms-commerciaux-des-vaccins': 'Programmes et noms commerciaux des vaccins',
  'piq-responsabilites-professionnelles-et-legales': 'Responsabilités professionnelles et légales',
  'piq-urgences-liees-a-la-vaccination': 'Urgences liées à la vaccination',
  'piq-vaccinologie-pratique': 'Vaccinologie pratique',
  'piq-vaccins': 'Vaccins',
  'protocole-d-immunisation-du-quebec-piq': 'Accueil du PIQ',
};

function categorieDe(chapitre: string): CategoriePage {
  if (chapitre === 'piq-principales-modifications') return 'historique';
  if (chapitre === 'piq-bibliographie') return 'bibliographie';
  return 'courant';
}

const normUrl = (u: string) => u.split('#')[0].replace(/\/+$/, '');

interface PageBrute {
  url: string;
  url_finale: string;
  titre: string;
  date_affichee: string;
  date_collecte: string;
  contenu_html: string;
}

const inventaire = lireCsv(lireSource('corpus/inventaire.csv'), ',');
const pages: Page[] = [];
const passages: Passage[] = [];
const contenus = new Map<string, { html: string; page: Page }>();
const empreintesVues = new Map<string, string>();
let alias = 0;

for (const ligne of inventaire) {
  const fichier = ligne.fichier;
  const brut = lireJson<PageBrute>(join(SRC, 'corpus', fichier));
  empreintes[`corpus/${fichier}`] = sha256(readFileSync(join(SRC, 'corpus', fichier)));
  const id = fichier.replace(/^pages\//, '').replace(/\.json$/, '');
  const page: Page = {
    id,
    url: ligne.url,
    url_finale: ligne.url_finale || brut.url_finale,
    redirection: ligne.redirection === 'oui',
    titre: ligne.titre || brut.titre,
    chapitre: ligne.section,
    chapitre_libelle: LIBELLES_CHAPITRES[ligne.section] ?? ligne.section,
    date_affichee: ligne.date_affichee || brut.date_affichee || '',
    date_collecte: brut.date_collecte,
    origine: ligne.origine,
    categorie: categorieDe(ligne.section),
    sha256: ligne.empreinte_sha256_html,
  };
  pages.push(page);
  // Plusieurs adresses (alias, redirections) peuvent porter le même contenu : on n’indexe qu’une fois.
  const deja = empreintesVues.get(page.sha256);
  if (deja) {
    alias++;
    continue;
  }
  empreintesVues.set(page.sha256, id);
  contenus.set(id, { html: brut.contenu_html, page });
}

function decouper(page: Page, html: string): Passage[] {
  const urlPage = normUrl(page.url_finale) + '/';
  let h = html
    .replace(/<ul class="menu-publication[\s\S]*?<\/ul>/g, '')
    .replace(/<h1[\s\S]*?<\/h1>/g, '')
    .replace(/<script[\s\S]*?<\/script>/g, '')
    .replace(/<form[\s\S]*?<\/form>/g, '');
  const morceaux = h.split(/(?=<h[2-5][\s>])/);
  const pile: { niveau: number; titre: string; ancre: string | null }[] = [];
  const res: Passage[] = [];
  let n = 0;
  for (const m of morceaux) {
    const titreM = m.match(/^<h([2-5])[^>]*>([\s\S]*?)<\/h\1>/);
    let corps = m;
    let ancrePropre: string | null = null;
    if (titreM) {
      const niveau = Number(titreM[1]);
      const titre = texteBrut(titreM[2]);
      const idM = titreM[0].match(/\sid="([^"]+)"/);
      ancrePropre = idM ? idM[1] : null;
      while (pile.length && pile[pile.length - 1].niveau >= niveau) pile.pop();
      pile.push({ niveau, titre, ancre: ancrePropre });
      corps = m.slice(titreM[0].length);
    }
    const texte = texteBrut(corps);
    if (texte.length < 3) continue;
    const ancreParent = [...pile].reverse().find((e) => e.ancre)?.ancre ?? null;
    const ancre = ancrePropre ?? ancreParent;
    const rubrique = pile.map((e) => e.titre);
    if (!rubrique.length) rubrique.push(page.titre);
    res.push({
      id: `${page.id}~${n++}`,
      page_id: page.id,
      titre_page: page.titre,
      chapitre_libelle: page.chapitre_libelle,
      rubrique,
      ancre,
      ancre_exacte: ancrePropre !== null,
      url_page: urlPage,
      url_officielle: ancre ? `${urlPage}#${ancre}` : urlPage,
      categorie: page.categorie,
      date_affichee: page.date_affichee,
      texte,
      html: assainir(titreM ? m : corps, urlPage),
    });
  }
  return res;
}

for (const { html, page } of contenus.values()) passages.push(...decouper(page, html));

/* Feuillets d’information (publications associées) */
const feuillets = lireCsv(lireSource('sources/inventaire-pdf.csv'), ',');
for (const f of feuillets) {
  const rel = `sources/${f.extrait_texte}`;
  if (!existsSync(join(SRC, rel))) continue;
  const txt = lireSource(rel);
  const id = `feuillet~${f.extrait_texte.replace(/[^a-zA-Z0-9]+/g, '-')}`;
  const paragraphes = txt
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${p.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!).replace(/\n/g, '<br/>')}</p>`)
    .join('\n');
  pages.push({
    id,
    url: f.url,
    url_finale: f.url,
    redirection: false,
    titre: f.titre,
    chapitre: 'feuillets',
    chapitre_libelle: `Feuillet pour la personne à vacciner — ${f.groupe}`,
    date_affichee: '',
    date_collecte: conf.date_collecte,
    origine: 'publication associée',
    categorie: 'feuillet',
    sha256: f.sha256_texte,
  });
  passages.push({
    id: `${id}~0`,
    page_id: id,
    titre_page: f.titre,
    chapitre_libelle: `Feuillet pour la personne à vacciner — ${f.groupe}`,
    rubrique: [f.titre],
    ancre: null,
    ancre_exacte: false,
    url_page: f.url,
    url_officielle: f.url,
    categorie: 'feuillet',
    date_affichee: '',
    texte: normaliserBlancs(txt),
    html: paragraphes,
  });
}

/* ------------------------------------------------------------------ */
/* Fiches et indications                                               */
/* ------------------------------------------------------------------ */

const lignesInd = lireCsv(lireSource('donnees/indications.csv'));
const contexte = lireJson<
  {
    fiche: string;
    nature: NatureProduit;
    url: string;
    mise_a_jour_affichee: string;
    collecte: string;
    indications: { repere: string; code: string; liens: { libelle?: string; texte?: string; url?: string; href?: string }[] }[];
    section_html: string;
  }[]
>(join(SRC, 'donnees/indications-contexte.json'));
empreintes['donnees/indications-contexte.json'] = sha256(readFileSync(join(SRC, 'donnees/indications-contexte.json')));

const pagesParUrl = new Map<string, Page>();
for (const p of pages) {
  if (!p.redirection) pagesParUrl.set(normUrl(p.url_finale), p);
}

const slugFiche = (url: string) => normUrl(url).split('/').pop()!;
const fiches: Fiche[] = [];
const erreurs: string[] = [];

for (const c of contexte) {
  const slug = slugFiche(c.url);
  const id = produitsConf.fiches[slug];
  if (!id) {
    erreurs.push(`Fiche sans identifiant court dans regles/produits.json : ${slug}`);
    continue;
  }
  const urlPage = normUrl(c.url) + '/';
  const page = pagesParUrl.get(normUrl(c.url)) ?? null;
  const contenu = page ? contenus.get(page.id) ?? [...contenus.values()].find((x) => x.page.sha256 === page.sha256) : undefined;
  const rubriques: Fiche['rubriques'] = [];
  if (contenu) {
    for (const m of contenu.html.matchAll(/<h3[^>]*>([\s\S]*?)<\/h3>/g)) {
      const idM = m[0].match(/\sid="([^"]+)"/);
      rubriques.push({ ancre: idM ? idM[1] : null, titre: texteBrut(m[1]) });
    }
  }
  const lignes = lignesInd.filter((l) => l.fiche === c.fiche);
  const indications: Indication[] = lignes.map((l) => {
    const ctx = c.indications.find((i) => i.repere === l.repere);
    const texte = l.indication_et_notes;
    const discordance =
      l.code_piq === 'À clarifier' ||
      !l.libelle_accessible.toLowerCase().startsWith(
        ({ G: 'gratuit', R: 'recommand', A: 'autoris' } as Record<string, string>)[l.pictogramme] ?? '§',
      );
    return {
      id: `${id}#${l.repere}`,
      fiche_id: id,
      repere: l.repere,
      sous_section: l.sous_section,
      code_piq: l.code_piq as CodePIQ,
      pictogramme: l.pictogramme,
      libelle_accessible: l.libelle_accessible,
      discordance,
      texte,
      notes: texte
        .split('\n')
        .map((s) => s.trim())
        .filter((s) => /^note\b/i.test(s)),
      liens: (ctx?.liens ?? []).map((x) => ({
        libelle: x.libelle ?? x.texte ?? x.url ?? x.href ?? '',
        url: absolu(x.url ?? x.href ?? '', urlPage),
      })),
      source_url: l.source,
      mise_a_jour_affichee: l.mise_a_jour_affichee,
      empreinte: sha256(normaliserBlancs(texte)),
    };
  });
  fiches.push({
    id,
    sigle: c.fiche.split(' : ')[0].trim(),
    titre: c.fiche,
    nature: c.nature,
    url: urlPage,
    url_indications: `${urlPage}#indications`,
    mise_a_jour_affichee: c.mise_a_jour_affichee,
    date_collecte: c.collecte,
    page_id: page?.id ?? null,
    section_html: assainir(c.section_html, urlPage),
    indications,
    rubriques,
  });
}

/* ------------------------------------------------------------------ */
/* Tableaux transversaux                                               */
/* ------------------------------------------------------------------ */

function produitsDe(cellule: string): ProduitMentionne[] {
  // Une ligne qui commence par « ( » complète la précédente (ex. « Ac-VRS* » + « (en saison) »).
  const brutes: string[] = [];
  for (const l of cellule.split('\n').map((s) => s.trim()).filter(Boolean)) {
    if (l.startsWith('(') && brutes.length) brutes[brutes.length - 1] += ` ${l}`;
    else brutes.push(l);
  }
  const res: ProduitMentionne[] = [];
  for (const texte of brutes) {
    const m = texte.match(/^(.*?)\s*(?:\((.*)\))?$/);
    const tete = (m?.[1] ?? texte).replace(/\*+$/, '').trim();
    const precision = m?.[2]?.trim() ?? null;
    if (/^vaccination de base$/i.test(tete)) {
      res.push({ texte_source: texte, sigle: 'Vaccination de base', precision, fiches: [], vaccination_de_base: true });
      continue;
    }
    // « Men-B et Men-C-ACWY (si …) » : deux produits, même qualificatif.
    for (const sigle of tete.split(/\s+et\s+/)) {
      const fichesVisees = produitsConf.sigles[sigle];
      if (!fichesVisees) erreurs.push(`Sigle sans correspondance dans regles/produits.json : « ${sigle} » (${texte})`);
      res.push({ texte_source: texte, sigle, precision, fiches: fichesVisees ?? [], vaccination_de_base: false });
    }
  }
  return res;
}

const profilsCsv = lireCsv(lireSource('donnees/profils.csv'));
const lignesProfil: LigneProfil[] = [];
let rangC = 0;
let rangM = 0;
for (const l of profilsCsv) {
  const conditions = /conditions médicales/i.test(l.tableau);
  const rang = conditions ? ++rangC : ++rangM;
  const tableau = conditions ? 'conditions' : 'milieux';
  const ancre = conditions ? 'vaccins-selon-les-conditions-medicales' : 'vaccins-milieux-les-habitudes-de-vie';
  lignesProfil.push({
    id: `${tableau}-${String(rang).padStart(2, '0')}`,
    tableau,
    titre_tableau: l.tableau,
    libelle: l.profil.split('\n')[0].trim(),
    texte: l.profil,
    produits: produitsDe(l.produits_a_considerer),
    note_de_tableau: l.note_de_tableau,
    source_url: `${normUrl(l.source)}/#${ancre}`,
    mise_a_jour_affichee: l.mise_a_jour_affichee,
    rang,
  });
}

const calendrierCsv = lireCsv(lireSource('donnees/calendrier-regulier.csv'));
const calendrier: LigneCalendrier[] = calendrierCsv.map((l, i) => ({
  id: `calendrier-${String(i + 1).padStart(2, '0')}`,
  age_ou_moment: l.age_ou_moment,
  produits: produitsDe(l.produits),
  precisions: l.precisions,
  note_de_tableau: l.note_de_tableau,
  source_url: l.source,
  mise_a_jour_affichee: l.mise_a_jour_affichee,
  rang: i + 1,
}));

const tablesCalendriers = lireJson<unknown>(join(SRC, 'donnees/tables-calendriers-et-meningocoque.json'));
empreintes['donnees/tables-calendriers-et-meningocoque.json'] = sha256(
  readFileSync(join(SRC, 'donnees/tables-calendriers-et-meningocoque.json')),
);

/* ------------------------------------------------------------------ */
/* Légende officielle                                                  */
/* ------------------------------------------------------------------ */

const pageLegende = pages.find((p) =>
  p.url_finale.includes('responsabilites-du-vaccinateur-selon-des-differentes-recommandations-de-vaccination'),
);
const legende: Edition['legende'] = {
  source_url:
    'https://msss.gouv.qc.ca/professionnels/vaccination/piq-responsabilites-professionnelles-et-legales/responsabilites-du-vaccinateur-selon-des-differentes-recommandations-de-vaccination/',
  titre: 'Signification des lettres correspondant aux différentes indications de vaccination',
  mise_a_jour_affichee: pageLegende?.date_affichee ?? '',
  note_financement: '* L’indication peut être financée par d’autres instances (ex. : gouvernement fédéral, employeur).',
  codes: [
    {
      code: 'G',
      libelle: 'Gratuite',
      signification: 'Indication soutenue financièrement par le MSSS dans le cadre du PQI',
      action: 'Le professionnel habilité doit recommander le vaccin selon cette indication',
    },
    {
      code: 'R',
      libelle: 'Recommandée',
      signification:
        'Indication recommandée par un organisme consultatif canadien en vaccination (CCNI ou québécois (CIQ)), mais non soutenue financièrement par le MSSS*',
      action:
        'Le professionnel habilité doit informer les personnes visées par cette indication sur une base individuelle. Lorsque les recommandations du CIQ et du CCNI sont différentes, la recommandation du CIQ a prépondérance',
    },
    {
      code: 'A',
      libelle: 'Autorisée',
      signification:
        'Indication autorisée en fonction de la monographie ou par le CIQ, mais non soutenue financièrement par le MSSS*',
      action: 'Le professionnel habilité peut informer les personnes visées par cette indication',
    },
  ],
};
// Contrôle : la légende reprise ci-dessus doit toujours figurer dans la page collectée.
if (pageLegende) {
  const t = passages.filter((p) => p.page_id === pageLegende.id).map((p) => p.texte).join(' ');
  for (const c of legende.codes) {
    if (!t.includes(c.action.split('.')[0])) erreurs.push(`Légende : action du code ${c.code} introuvable dans la page source.`);
  }
} else erreurs.push('Page de la légende officielle introuvable dans le corpus.');

/* ------------------------------------------------------------------ */
/* Règles rédigées (vocabulaire, pistes, règles candidates)            */
/* ------------------------------------------------------------------ */

const lireOuVide = <T>(rel: string, defaut: T): T => (existsSync(join(RACINE, rel)) ? lireJson<T>(join(RACINE, rel)) : defaut);
const concepts = lireOuVide<{ concepts: Concept[] }>('regles/concepts.json', { concepts: [] }).concepts;
const pistesConf = lireOuVide<{ fenetres_calendrier: FenetreCalendrier[]; qualificatifs: Qualificatif[] }>(
  'regles/pistes.json',
  { fenetres_calendrier: [], qualificatifs: [] },
);
const regles: Regle[] = [];
const dossierRegles = join(RACINE, 'regles/indications');
if (existsSync(dossierRegles)) {
  for (const f of readdirSync(dossierRegles).filter((x) => x.endsWith('.json')).sort()) {
    const contenu = lireJson<{ regles: Regle[] }>(join(dossierRegles, f));
    regles.push(...contenu.regles);
  }
}

const indicationsParId = new Map(fiches.flatMap((f) => f.indications.map((i) => [i.id, i] as const)));
const verif = validerRegles({
  concepts,
  regles,
  fenetres: pistesConf.fenetres_calendrier,
  qualificatifs: pistesConf.qualificatifs,
  indications: indicationsParId,
  lignesProfil,
  calendrier,
});
erreurs.push(...verif.erreurs);

/* Règles du plan vaccinal (regles/plan.json) : chaque extrait doit figurer mot pour mot dans son passage. */
const reglesPlan = lireOuVide<ReglesPlan | null>('regles/plan.json', null);
if (reglesPlan) {
  const passagesParId = new Map(passages.map((p) => [p.id, p] as const));
  const fichesParId = new Map(fiches.map((f) => [f.id, f] as const));
  const verifierCitation = (c: CitationPIQ, ou: string) => {
    const p = passagesParId.get(c.passage_id);
    if (!p) return void erreurs.push(`Plan (${ou}) : passage ${c.passage_id} introuvable.`);
    if (!normaliserBlancs(p.texte).includes(normaliserBlancs(c.extrait)))
      erreurs.push(`Plan (${ou}) : extrait introuvable dans ${c.passage_id} : « ${c.extrait.slice(0, 80)}… »`);
    c.url = p.url_officielle;
    c.rubrique = p.rubrique.join(' › ');
  };
  const completerFiche = (f: FichePlan, ou: string) => {
    const fiche = fichesParId.get(f.fiche);
    if (!fiche) return void erreurs.push(`Plan (${ou}) : fiche ${f.fiche} introuvable.`);
    f.sigle = fiche.sigle;
    f.titre = fiche.titre;
    f.url = fiche.url;
    return fiche;
  };
  for (const g of reglesPlan.grossesse) {
    completerFiche(g, `grossesse ${g.fiche}`);
    verifierCitation(g.citation, `grossesse ${g.fiche}`);
  }
  for (const c of reglesPlan.combines) {
    if (!fichesParId.has(c.combine)) erreurs.push(`Plan : fiche combinée ${c.combine} introuvable.`);
    for (const m of c.couvre) {
      const fiche = completerFiche(m, `combiné ${m.fiche}`);
      for (const l of m.lignes)
        if (fiche && !fiche.indications.some((i) => i.repere === l)) erreurs.push(`Plan : ligne ${m.fiche} ${l} introuvable.`);
      verifierCitation(m.citation, `combiné ${m.fiche}`);
    }
  }
  const snp = reglesPlan.statut_non_prouve;
  for (const c of snp.conduites) verifierCitation(c.citation, `statut non prouvé ${c.id}`);
  verifierCitation(snp.calendrier_adultes.citation, 'calendrier des adultes');
  verifierCitation(snp.renvoi_enfants, 'renvoi enfants');
  for (const p of snp.calendrier_adultes.produits) {
    const fiche = completerFiche(p, `amorce ${p.fiche}`);
    const ind = fiche?.indications.find((i) => i.repere === p.ligne);
    if (fiche && !ind) erreurs.push(`Plan : ligne ${p.fiche} ${p.ligne} introuvable.`);
    p.code = ind?.code_piq;
    for (const c of p.citations) verifierCitation(c, `amorce ${p.fiche}`);
  }
  const rpe = reglesPlan as ReglesPlanEtendues;
  // Motifs cliniques par schéma et renvois des calendriers pour amorcer la vaccination des nourrissons.
  for (const m of rpe.motifs_schemas ?? []) for (const c of m.citations) verifierCitation(c, `motif ${m.schema}`);
  if (rpe.calendrier_nourrisson) {
    verifierCitation(rpe.calendrier_nourrisson.rattrapage_moins_1_an, 'calendrier nourrisson (moins de 1 an)');
    verifierCitation(rpe.calendrier_nourrisson.rattrapage_1_a_3_ans, 'calendrier nourrisson (1 à 3 ans)');
  }
  // Noms en langage courant (regles/noms-courants.json) : chaque mot vient du titre de la fiche ou d’un extrait cité.
  const VIDES_NOM = new Set(['et', 'la', 'le', 'les', 'de', 'du', 'des', 'a', 'l', 'd', 'contre']);
  const mots = (t: string) => normaliser(t).split(/[^a-z0-9]+/).filter((m) => m && !VIDES_NOM.has(m));
  const nc = lireOuVide<{ noms: NomCourantFiche[] } | null>('regles/noms-courants.json', null);
  if (nc) {
    for (const n of nc.noms) {
      const fiche = fichesParId.get(n.fiche);
      if (!fiche) {
        erreurs.push(`Noms courants : fiche ${n.fiche} introuvable.`);
        continue;
      }
      const controler = (nom: string, c: CitationPIQ | undefined, ou: string) => {
        if (c) verifierCitation(c, ou);
        const permis = new Set([...mots(fiche.titre), ...(c ? mots(c.extrait) : []), ...(n.citation ? mots(n.citation.extrait) : [])]);
        const absents = mots(nom).filter((m) => !permis.has(m));
        if (absents.length) erreurs.push(`Noms courants (${ou}) : « ${absents.join(', ')} » ne figure ni dans le titre de la fiche ni dans l’extrait cité.`);
      };
      controler(n.nom, n.citation, `nom courant ${n.fiche}`);
      for (const v of n.par_vaccin ?? []) controler(v.nom, v.citation, `nom courant ${n.fiche} ${v.vaccin}`);
    }
    for (const f of fiches) if (!nc.noms.some((n) => n.fiche === f.id)) erreurs.push(`Noms courants : fiche ${f.id} sans nom courant.`);
    rpe.noms_courants = nc.noms;
  }
  // Noms commerciaux (regles/produits-commerciaux.json) : le nom figure dans sa première citation (Composition).
  const pc = lireOuVide<{ produits: ProduitCommercial[]; restrictions_schemas: RestrictionSchemaProduits[] } | null>('regles/produits-commerciaux.json', null);
  if (pc) {
    for (const p of pc.produits) {
      const ou = `produit commercial ${p.fiche} ${p.nom}`;
      if (!fichesParId.has(p.fiche)) erreurs.push(`Plan (${ou}) : fiche introuvable.`);
      if (!p.citations.length) erreurs.push(`Plan (${ou}) : aucune citation.`);
      for (const c of p.citations) verifierCitation(c, ou);
      if (p.citations[0] && !normaliserBlancs(p.citations[0].extrait).includes(p.nom)) erreurs.push(`Plan (${ou}) : nom absent de la première citation.`);
      if (p.vaccin && !p.citations.some((c) => normaliserBlancs(c.extrait).includes(`${p.nom} ${p.vaccin}`)))
        erreurs.push(`Plan (${ou}) : le vaccin ${p.vaccin} n’est rattaché au nom par aucune citation.`);
      // Calendrier propre au produit : extraits de la rubrique Administration; la remarque est l’un d’eux.
      if (p.calendrier) {
        for (const c of p.calendrier.citations) verifierCitation(c, `${ou} (calendrier)`);
        const r = p.calendrier.remarque;
        if (r && !p.calendrier.citations.some((c) => normaliserBlancs(c.extrait).includes(normaliserBlancs(r))))
          erreurs.push(`Plan (${ou}) : remarque de calendrier absente des extraits cités.`);
      }
    }
    for (const r of pc.restrictions_schemas) {
      verifierCitation(r.citation, `restriction ${r.schema}`);
      for (const n of r.noms) if (!r.citation.extrait.includes(n)) erreurs.push(`Plan (restriction ${r.schema}) : ${n} absent de l’extrait.`);
    }
    rpe.produits_commerciaux = pc;
  }
  // Critères des adultes (liste « Vaccins déjà reçus ») : fiche connue, extraits vérifiés mot pour mot.
  if (rpe.historique_adultes) {
    verifierCitation(rpe.historique_adultes.citation, 'historique des adultes');
    for (const h of rpe.historique_adultes.produits) {
      completerFiche({ fiche: h.fiche }, `historique adulte ${h.fiche}`);
      if (!h.citations.length) erreurs.push(`Plan (historique adulte ${h.fiche}) : aucune citation.`);
      for (const c of h.citations) verifierCitation(c, `historique adulte ${h.fiche} (${h.antigene})`);
    }
  }
  // Repères du calendrier régulier du nourrisson (jusqu’à 18 mois), par fiche, tirés de tableaux.json,
  // avec le sigle du vaccin nommé au repère (ex. DCaT-VPI-Hib à 1 an).
  const reperes = new Map<string, ReperesCalendrier>();
  for (const l of calendrier) {
    const m = /^(\d+)\s*(mois|ans?)$/.exec(l.age_ou_moment.trim());
    if (!m) continue;
    const valeur = Number(m[1]);
    const unite = m[2] === 'mois' ? 'mois' : 'ans';
    if ((unite === 'mois' ? valeur : valeur * 12) > 18) continue;
    // Citation de la ligne du calendrier (âge puis vaccins, tels qu’ils figurent dans le passage de la page).
    const extrait = `${l.age_ou_moment.trim()} ${l.produits.map((p) => p.texte_source.replace(/\s+/g, ' ')).join(' ')}`;
    const passage = passages.find((x) => x.url_officielle.startsWith(l.source_url) && normaliserBlancs(x.texte).includes(extrait));
    if (!passage) erreurs.push(`Plan : ligne du calendrier « ${extrait} » introuvable dans la page ${l.source_url}.`);
    const citation: CitationPIQ | undefined = passage ? { passage_id: passage.id, extrait } : undefined;
    if (citation) verifierCitation(citation, `calendrier ${l.id}`);
    for (const p of l.produits)
      for (const f of p.fiches) {
        const r = reperes.get(f) ?? { fiche: f, reperes: [] };
        r.reperes.push({ libelle: l.age_ou_moment.trim(), valeur, unite, ligne: l.id, sigle: p.sigle, ...(citation ? { citation } : {}) } as ReperesCalendrier['reperes'][number]);
        reperes.set(f, r);
      }
  }
  reglesPlan.reperes_calendrier = [...reperes.values()].sort((a, b) => a.fiche.localeCompare(b.fiche));
}

/* ------------------------------------------------------------------ */
/* Contrôle des totaux                                                 */
/* ------------------------------------------------------------------ */

const codes: Record<string, number> = {};
for (const f of fiches) for (const i of f.indications) codes[i.code_piq] = (codes[i.code_piq] ?? 0) + 1;
const totaux: Edition['totaux'] = {
  fiches_indications: fiches.length,
  lignes_indication: fiches.reduce((n, f) => n + f.indications.length, 0),
  codes,
  calendrier_regulier: calendrier.length,
  conditions_medicales: lignesProfil.filter((l) => l.tableau === 'conditions').length,
  milieux_habitudes: lignesProfil.filter((l) => l.tableau === 'milieux').length,
  pages: inventaire.length,
  passages: passages.length,
  feuillets: feuillets.length,
  regles: regles.length,
};

const att = conf.attendus;
const ecarts: string[] = [];
const comparer = (nom: string, obtenu: number, attendu: number) => {
  if (obtenu !== attendu) ecarts.push(`${nom} : obtenu ${obtenu}, attendu ${attendu}`);
};
comparer('Lignes d’indication', totaux.lignes_indication, att.lignes_indication);
comparer('Fiches avec indications', totaux.fiches_indications, att.fiches_indications);
for (const [k, v] of Object.entries(att.codes)) comparer(`Code ${k}`, codes[k] ?? 0, v);
comparer('Calendrier régulier', totaux.calendrier_regulier, att.calendrier_regulier);
comparer('Conditions médicales', totaux.conditions_medicales, att.conditions_medicales);
comparer('Milieux ou habitudes de vie', totaux.milieux_habitudes, att.milieux_habitudes);
comparer('Pages inventoriées', totaux.pages, att.pages);
// Les lignes du CSV non rattachées à une fiche du JSON contextuel signalent une divergence entre fichiers.
const rattachees = new Set(fiches.flatMap((f) => f.indications.map((i) => `${f.titre}|${i.repere}`)));
const orphelines = lignesInd.filter((l) => !rattachees.has(`${l.fiche}|${l.repere}`));
if (orphelines.length) ecarts.push(`${orphelines.length} ligne(s) du CSV sans fiche dans indications-contexte.json`);

if (ecarts.length || erreurs.length) {
  console.error(`\nImport de l’édition ${idEdition} interrompu.`);
  for (const e of ecarts) console.error(`  ✗ Total divergent — ${e}`);
  for (const e of erreurs) console.error(`  ✗ ${e}`);
  console.error('\nIdentifier la cause (fichier source, analyse CSV, correspondance des sigles ou règle) avant de poursuivre.');
  process.exit(1);
}

/* ------------------------------------------------------------------ */
/* Écriture du paquet                                                  */
/* ------------------------------------------------------------------ */

const edition: Edition = {
  id: idEdition,
  date_collecte: conf.date_collecte,
  date_miroir_officiel: conf.date_miroir_officiel,
  genere_le: new Date().toISOString(),
  empreintes_entrees: Object.fromEntries(
    Object.entries(empreintes)
      .filter(([k]) => !k.startsWith('corpus/pages/'))
      .sort(),
  ),
  totaux,
  legende,
};
// Les empreintes des 359 pages sont regroupées en une seule empreinte pour alléger le manifeste.
edition.empreintes_entrees['corpus/pages/* (empreinte combinée)'] = sha256(
  Object.entries(empreintes)
    .filter(([k]) => k.startsWith('corpus/pages/'))
    .sort()
    .map(([k, v]) => `${k}:${v}`)
    .join('\n'),
);
for (const f of ['regles/produits.json', 'regles/concepts.json', 'regles/pistes.json', 'regles/plan.json', 'regles/noms-courants.json', 'regles/produits-commerciaux.json']) {
  if (existsSync(join(RACINE, f))) edition.empreintes_entrees[f] = sha256(readFileSync(join(RACINE, f)));
}

const ecrire = (nom: string, donnees: unknown) => {
  const contenu = JSON.stringify(donnees);
  writeFileSync(join(SORTIE, nom), contenu);
  return { nom, octets: contenu.length, sha256: sha256(contenu) };
};
const fichiersSortie = [
  ecrire('fiches.json', fiches),
  ecrire('tableaux.json', { lignes_profil: lignesProfil, calendrier, tables_calendriers: tablesCalendriers }),
  ecrire('pages.json', pages),
  ecrire('passages.json', passages),
  // Passages sans HTML : seul fichier lu pour construire l’index de recherche dans l’application.
  ecrire(NOM_PASSAGES_INDEX, passagesPourIndex(passages)),
  ecrire('regles.json', {
    concepts,
    fenetres_calendrier: pistesConf.fenetres_calendrier,
    qualificatifs: pistesConf.qualificatifs,
    regles: verif.regles,
    ...(reglesPlan ? { plan: reglesPlan } : {}),
  }),
];
writeFileSync(join(SORTIE, 'edition.json'), JSON.stringify({ ...edition, fichiers: fichiersSortie }, null, 2));

const indexPath = join(RACINE, 'public/donnees/index.json');
const index = existsSync(indexPath) ? lireJson<{ active: string; editions: string[] }>(indexPath) : { active: idEdition, editions: [] };
if (!index.editions.includes(idEdition)) index.editions.push(idEdition);
index.editions.sort();
index.active = config.active;
writeFileSync(indexPath, JSON.stringify(index, null, 2));

console.log(`Édition ${idEdition} importée dans ${relative(RACINE, SORTIE)}/`);
console.log(`  ${totaux.lignes_indication} lignes d’indication sur ${totaux.fiches_indications} fiches — ${Object.entries(codes).map(([k, v]) => `${v} ${k}`).join(', ')}`);
console.log(`  ${totaux.calendrier_regulier} entrées du calendrier régulier, ${totaux.conditions_medicales} conditions médicales, ${totaux.milieux_habitudes} milieux ou habitudes de vie`);
console.log(`  ${totaux.pages} pages inventoriées (${alias} alias au contenu identique), ${totaux.passages} passages indexés, ${totaux.feuillets} feuillets`);
console.log(`  ${concepts.length} concepts, ${pistesConf.fenetres_calendrier.length} fenêtres de calendrier, ${pistesConf.qualificatifs.length} qualificatifs, ${totaux.regles} règles (${verif.regles.filter((r) => r.source_modifiee).length} suspendue(s) pour source modifiée)`);
for (const f of fichiersSortie) console.log(`  ${f.nom.padEnd(14)} ${(f.octets / 1024).toFixed(0).padStart(6)} Kio`);

// Schémas de doses structurés (rubrique Administration des fiches + regles/schemas/) : schemas.json,
// ajouté à la liste des fichiers de edition.json. Même résultat que `npx tsx scripts/extraire-schemas.ts`.
try {
  ecrireSchemas(idEdition);
} catch (e) {
  console.error((e as Error).message);
  process.exit(1);
}
