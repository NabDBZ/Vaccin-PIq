/**
 * Parcours de bout en bout dans Chromium (Playwright) : démarre un serveur Vite, exécute les parcours de
 * l’interface v7 (écran 1 « Patient » : âge, cases à cocher et vaccins déjà reçus → écran 2 « Vaccins du patient »,
 * groupes G / R / A, produit choisi, calendrier de vaccination, avec les vues discrètes Produits / Calendrier /
 * Synthèse), enregistre des captures dans captures/ et compte les écarts.   npm run test:e2e
 *
 * Une vérification liée à un bogue connu de l’application porte la mention « BOGUE » dans son message :
 * elle échoue tant que le bogue n’est pas corrigé (aucune vérification n’est affaiblie pour le masquer).
 */
import { createServer } from 'vite';
import { chromium, devices } from 'playwright';
import { mkdirSync, readFileSync } from 'node:fs';

const PORT = 5179;
const BASE = `http://127.0.0.1:${PORT}`;
mkdirSync('captures', { recursive: true });

let echecs = 0;
const enEchec = [];
const verifier = (cond, message) => {
  console.log(`${cond ? '  ✓' : '  ✗'} ${message}`);
  if (!cond) {
    echecs++;
    enEchec.push(message);
  }
};
const INTERDIT = /aucun vaccin (n.est )?recommand/i;

/* Formulations interdites partout : « aucun vaccin recommandé ».
 * Décision du client (10 décembre 2026) : « à administrer » et « dû » sont permis pour un vaccin à faire ; ils restent
 * interdits pour un élément à préciser, à vérifier ou reporté, et pour VPH, RRO et Var pendant la grossesse
 * (vérifié à part : `administrerMalPlace`, `lignesNoteMalPlacees`). */
const FORMULATIONS = [/aucun vaccin (?:n.est )?recommand/giu];
const ADMINISTRER = /à administrer|(?<![\p{L}\p{N}])dû(?![\p{L}\p{N}])/iu;
function formulationsInterdites(texte) {
  const t = texte ?? '';
  const trouve = [];
  for (const re of FORMULATIONS)
    for (const m of t.matchAll(re)) trouve.push(`« …${t.slice(Math.max(0, m.index - 30), m.index + m[0].length + 20).replace(/\s+/g, ' ')}… »`);
  return trouve;
}

/* Termes de profil qui ne doivent jamais apparaître dans la console, l’URL ou le stockage. */
const DONNEES_PROFIL = /\b(?:2|30|46|65|67|71) (?:ans|mois)\b|r[ée]nale?|dialyse|grossesse|enceinte|diab[eè]te|asthme|zona|immunod|vih/i;

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
/** Même présentation que l’application (dateLongue) : « 1er mars 2026 », « 10 décembre 2026 ». */
const dateLongue = (iso) => {
  const [a, m, j] = iso.split('-').map(Number);
  return `${j === 1 ? '1er' : j} ${MOIS[m - 1]} ${a}`;
};
/** Même présentation que l’application (dateAbregee) : « 7 janv. 2027 », « 1er déc. 2026 ». */
const dateAbregee = (iso) =>
  new Intl.DateTimeFormat('fr-CA', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`)).replace(/^1 /, '1er ');
const versIso = (d) => d.toISOString().slice(0, 10);
const jourUTC = (iso) => new Date(`${iso}T00:00:00Z`);
const plusJours = (iso, n) => versIso(new Date(jourUTC(iso).getTime() + n * 86400000));
/** Même date n mois plus tôt (jour ramené au dernier jour du mois au besoin). */
function moinsMois(iso, n) {
  const [a, m, j] = iso.split('-').map(Number);
  const cible = new Date(Date.UTC(a, m - 1 - n, 1));
  const dernier = new Date(Date.UTC(cible.getUTCFullYear(), cible.getUTCMonth() + 1, 0)).getUTCDate();
  cible.setUTCDate(Math.min(j, dernier));
  return versIso(cible);
}
/** Date du jour au Québec, comme l’application (date de référence par défaut). */
const aujourdhuiQuebec = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

const serveur = await createServer({ server: { port: PORT, host: '127.0.0.1', strictPort: true }, logLevel: 'error' });
await serveur.listen();
const navigateur = await chromium.launch();

/* Questions essentielles du moteur, calculées comme l’écran 1 (pour la garantie « chaque question essentielle a sa
 * case ») : racines et sous-questions d’une case cochée, hors questions complémentaires, masquées, déduites à Non et
 * semaines (remplacées par leur champ). Sans carnet, les antécédents ne sont pas montrés (ils restent inconnus). */
const moteurQuestions = await serveur.ssrLoadModule('/src/moteur/questionnaire.ts');
const moteurLogique = await serveur.ssrLoadModule('/src/moteur/logique.ts');
const dossierDonnees = `public/donnees/${JSON.parse(readFileSync('public/donnees/index.json', 'utf-8')).active}`;
const lireJson = (f) => JSON.parse(readFileSync(`${dossierDonnees}/${f}`, 'utf-8'));
const tableauxMoteur = lireJson('tableaux.json');
const donneesMoteur = { fiches: lireJson('fiches.json'), lignesProfil: tableauxMoteur.lignes_profil, calendrier: tableauxMoteur.calendrier, regles: lireJson('regles.json') };
const vocMoteur = new moteurLogique.Vocabulaire(donneesMoteur.regles.concepts);
const SEMAINES = ['grossesse_13_semaines_plus', 'grossesse_32_36_semaines'];
function casesAttendues(valeur, unite, concepts, { sansCarnet = false } = {}) {
  const questionnaire = (c) =>
    moteurQuestions.construireQuestionnaire(donneesMoteur, { date_reference: aujourdhuiQuebec(), age: { mode: 'age', valeur, unite, date_naissance: null }, concepts: c }, vocMoteur, {
      inclureCandidates: true,
    });
  let q = questionnaire(concepts);
  if (sansCarnet) {
    // « Aucun vaccin connu / pas de carnet » : les antécédents affichés passent à « inconnu » (comme l’écran 1).
    const c = { ...concepts };
    for (const g of q.groupes.filter((x) => x.id === 'antecedents'))
      for (const x of g.questions) if (x.niveau !== 'complementaire' && !x.masquee && !x.deduite && c[x.concept] !== 'present') c[x.concept] = 'inconnu';
    q = questionnaire(c);
  }
  const attendues = [];
  const parcourir = (qs, parent) => {
    for (const x of qs) {
      if (x.niveau === 'complementaire' || x.masquee || SEMAINES.includes(x.concept) || (x.deduite && x.reponse === 'absent')) continue;
      attendues.push({ concept: x.concept, parent });
      if (x.reponse === 'present') parcourir(x.sousQuestions, x.concept);
    }
  };
  for (const g of q.groupes) if (!(sansCarnet && g.id === 'antecedents')) parcourir(g.questions, null);
  return attendues;
}

const urlsVues = [];
async function nouvellePage(options = { viewport: { width: 1366, height: 900 } }) {
  const contexte = await navigateur.newContext({ permissions: ['clipboard-read', 'clipboard-write'], ...options });
  // La boîte d’impression du navigateur n’existe pas sans affichage : window.print est compté, puis le
  // document est produit avec page.pdf() dans le rendu « print ».
  await contexte.addInitScript(() => {
    window.__impressions = 0;
    window.print = () => {
      window.__impressions++;
    };
  });
  const page = await contexte.newPage();
  const erreurs = [];
  const journal = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  page.on('console', (m) => {
    journal.push(m.text());
    if (m.type() === 'error') erreurs.push(m.text());
  });
  // Avertissement « beforeunload » quand un profil est en cours : accepté.
  page.on('dialog', (d) => d.accept().catch(() => {}));
  // Aucune requête réseau ne doit sortir de l’application locale.
  const externes = [];
  page.on('request', (r) => !r.url().startsWith(BASE) && !r.url().startsWith('data:') && externes.push(r.url()));
  page.on('framenavigated', (f) => f === page.mainFrame() && urlsVues.push(f.url()));
  return { page, contexte, erreurs, journal, externes };
}

/* ---------------- Utilitaires du parcours ---------------- */
/** Écran 1 « Patient » (âge, cases, vaccins reçus) et écran 2 « Vaccins du patient ». */
const etapeProfil = (p) => p.locator('h1#titre-profil');
const etapeResultat = (p) => p.locator('h1#titre-resultat');
async function choisirUnite(p, unite) {
  await p.locator('.segments-unite label').filter({ has: p.locator(`input[value="${unite}"]`) }).click();
}
/** Doses déclarées à l’écran 1 pour un vaccin : valeur du bouton segmenté choisi (« 0 », « 1 »…). */
const dosesDeclarees = (p, id) => p.locator(`#hist-${id}-doses [role="radio"][aria-checked="true"]`).getAttribute('data-valeur');
/** Pastilles de produit (écran 2) d’un vaccin : libellés et pastille choisie. */
async function pastillesProduit(p, id) {
  const g = p.locator(`#choix-produit-${id}`);
  const noms = (await g.locator('[role="radio"]').allInnerTexts()).map((x) => x.trim());
  const choisie = ((await g.locator('[role="radio"][aria-checked="true"]').innerText().catch(() => '')) ?? '').trim();
  return { g, noms, choisie };
}
const pastille = (p, id, nom) => p.locator(`#choix-produit-${id}`).getByRole('radio', { name: nom, exact: true });
/** Case d’une situation (écran 1) : cochée = Oui. */
const caseSituation = (p, concept) => p.locator(`#case-${concept}`);
const boutonVoirPlan = (p) => p.getByRole('button', { name: /^Voir les vaccins/ });
async function voirPlan(p) {
  await boutonVoirPlan(p).click();
  await etapeResultat(p).waitFor({ state: 'attached' });
  await p.locator('#titre-plan').waitFor({ state: 'attached' });
}
/** Profil d’exemple (petit lien de l’écran 1) : revient à l’écran 1 au besoin, puis l’ouvre. */
async function chargerExemple(p, id) {
  if (!(await p.locator('#profil-demo').count())) await modifierProfil(p);
  await p.selectOption('#profil-demo', id);
  await etapeResultat(p).waitFor({ state: 'attached' });
}
/** « Modifier » (en-tête du plan) : retour à l’écran 1. */
async function modifierProfil(p) {
  await p.locator('.resume-profil').getByRole('button', { name: /Modifier/ }).click();
  await etapeProfil(p).waitFor();
}
/** Lien discret « Autre situation… » : ouvre la recherche de conditions (combobox). */
async function autreSituation(p) {
  if (!(await p.locator('#recherche-concept').count())) await p.getByRole('button', { name: 'Autre situation…' }).click();
  await p.locator('#recherche-concept').waitFor();
}
/** « Copier » (note courte) ou « Copier le détail complet » (menu) : texte du presse-papiers. */
async function copier(p, detail = false) {
  await p.evaluate(() => navigator.clipboard.writeText(''));
  if (detail) {
    await p.locator('.bouton-menu-export').click();
    await p.locator('.choix-export', { hasText: 'Copier le détail complet' }).click();
  } else await p.getByRole('button', { name: 'Copier', exact: true }).click();
  await p.waitForFunction(() => /copi/.test(document.querySelector('.message-copie')?.textContent ?? ''), null, { timeout: 5000 }).catch(() => {});
  return p.evaluate(() => navigator.clipboard.readText());
}
/** Vérifications communes de la note courte (bouton « Copier »). */
function verifierNote(note, nom, age) {
  const lignes = note.split('\n').filter((l) => l.trim());
  verifier(lignes.length > 0 && lignes.length <= 25, `${nom} : note courte de ${lignes.length} lignes (au plus 25)`);
  verifier(note.includes(age), `${nom} : la note contient l’âge (${age})`);
  verifier(/^Vaccins reçus\b/m.test(note) && /^Vaccins selon le PIQ\b/m.test(note), `${nom} : la note contient les sections « Vaccins reçus » et « Vaccins selon le PIQ »`);
  verifier(!/ANNEXE/i.test(note) && !/\(ligne [^)]*\)|\bL\d+\b/.test(note), `${nom} : la note n’a ni annexe ni code de ligne`);
  verifier(/^Source : PIQ, version du .+ — outil d’aide à la décision, à valider par le professionnel$/m.test(note), `${nom} : la note finit par la source (PIQ, version, à valider par le professionnel)`);
  verifier(lignesNoteMalPlacees(note).length === 0, `${nom} : « à administrer » / « dû » jamais sur une ligne à préciser, à vérifier ou après la grossesse ${lignesNoteMalPlacees(note).join(' | ')}`);
  verifier(formulationsInterdites(note).length === 0, `${nom} : aucune formulation interdite dans la note ${formulationsInterdites(note).join(' | ')}`);
}
async function onglet(p, nom) {
  await p.getByRole('tab', { name: nom }).click();
}
/** Ouvre le tiroir « Détails » d’un produit depuis l’onglet Produits. */
async function tiroirProduit(p, id) {
  await p.locator('article', { has: p.locator(`#produit-${id}`) }).getByRole('button', { name: /Détails/ }).click();
  const t = p.locator('dialog.tiroir[open]', { has: p.locator(`#tiroir-produit-${id}`) });
  await t.waitFor();
  return t;
}
async function fermerTiroir(p) {
  await p.keyboard.press('Escape');
  await p.locator('dialog.tiroir[open]').waitFor({ state: 'detached' });
}
const rangeePlan = (p, id) => p.locator('li.rangee-plan', { has: p.locator(`#plan-${id}`) });
/** Groupes G / R / A / autres de l’écran 2 (vaccins à faire). */
const groupesAFaire = (p) => p.locator('.vue-plan .groupe-categorie');
/**
 * Même règle que `lignesTermesInterdits` (tests/aide.ts) : « à administrer » / « dû » seulement dans la section « À faire »
 * — à l’écran 2, les groupes G / R / A / autres (`.groupe-categorie`), la ligne de résumé qui les compte et l’aide qui les
 * précède. Ailleurs (à préciser, à vérifier, après la grossesse, calendrier, reçus, tiroir) : jamais. Renvoie les fautes.
 */
const administrerMalPlace = (p) =>
  p.locator('.vue-plan').evaluate((v, src) => {
    const re = new RegExp(src, 'iu');
    const fautes = [];
    // Rangées hors section « À faire » (y compris une rangée a_preciser placée n’importe où).
    for (const x of v.querySelectorAll('.rangee-plan:not(.statut-a_faire), .carte-preciser'))
      if (re.test(x.textContent ?? '')) fautes.push((x.textContent ?? '').replace(/\s+/g, ' ').slice(0, 80));
    // Tout texte hors des zones permises.
    const copie = v.cloneNode(true);
    copie.querySelectorAll('.groupe-categorie, .resume-vaccins, .tete-groupes, dialog').forEach((n) => n.remove());
    for (const n of copie.querySelectorAll('*'))
      if (n.children.length === 0 && re.test(n.textContent ?? '')) fautes.push(`hors « À faire » : ${(n.textContent ?? '').replace(/\s+/g, ' ').slice(0, 80)}`);
    return fautes;
  }, ADMINISTRER.source);
/**
 * Note courte : « à administrer » / « dû » permis seulement dans la section « À faire », soit le titre du groupe G
 * (« À administrer — gratuit (G) : ») et les lignes « - … » sous un titre de groupe G / R / A / autres.
 */
const TITRE_GROUPE_NOTE = /^(?:.+ \((?:G|R|A)\)|Autres vaccins(?: du plan)?) :$/;
function lignesNoteMalPlacees(note) {
  const fautes = [];
  let dansAFaire = false;
  for (const l of note.split('\n')) {
    if (!l.startsWith('- ')) dansAFaire = TITRE_GROUPE_NOTE.test(l);
    const permis = dansAFaire && (l.startsWith('- ') || TITRE_GROUPE_NOTE.test(l));
    if (!permis && ADMINISTRER.test(l)) fautes.push(l);
  }
  return fautes;
}
/** PDF pour la personne : « à administrer » / « dû » seulement dans les groupes G / R / A / autres du tableau. */
const administrerMalPlacePdf = (p) =>
  p.locator('.zone-impression .document-synthese').evaluate((d, src) => {
    const re = new RegExp(src, 'iu');
    const copie = d.cloneNode(true);
    copie.querySelectorAll('tbody').forEach((tb) => {
      if (/\((?:G|R|A)\)$|^Autres vaccins$/.test((tb.querySelector('.groupe-personne')?.textContent ?? '').trim())) tb.remove();
    });
    return [...copie.querySelectorAll('*')].filter((n) => n.children.length === 0 && re.test(n.textContent ?? '')).map((n) => (n.textContent ?? '').slice(0, 80));
  }, ADMINISTRER.source);
/**
 * Chaque élément du plan (sauf déjà reçu ou inclus dans un combiné) est visible à l’écran 2 sans aucun clic, et
 * chaque rangée porte une étiquette d’origine (« Calendrier régulier », « Selon la situation : … »).
 */
async function toutEstVisible(p, nom) {
  const liste = ((await p.locator('.vue-plan').getAttribute('data-elements')) ?? '').split(' ').filter(Boolean).map((x) => x.split(':'));
  const attendus = liste.filter(([, st]) => st !== 'recu_complet' && st !== 'inclus');
  const caches = [];
  for (const [id] of attendus) if (!(await p.locator(`[id="plan-${id}"]`).first().isVisible())) caches.push(id);
  verifier(attendus.length > 0 && caches.length === 0, `${nom} : les ${attendus.length} éléments du plan sont visibles sans clic ${caches.join(', ')}`);
  const sansOrigine = await p
    .locator('.vue-plan li.rangee-plan:not(.statut-recu_complet):not(.statut-inclus)')
    .evaluateAll((ls) => ls.filter((l) => l.offsetParent !== null && !(l.querySelector('.etiquette-origine')?.textContent ?? '').trim()).map((l) => l.querySelector('h4')?.id));
  verifier(sansOrigine.length === 0, `${nom} : chaque rangée porte une étiquette d’origine ${sansOrigine.join(', ')}`);
  const fautes = await administrerMalPlace(p);
  verifier(fautes.length === 0, `${nom} : « à administrer » / « dû » seulement dans la section « À faire » ${fautes.join(' | ')}`);
}
/** Nombre de pages d’un PDF produit par Chromium (objets « /Type /Page »). */
const pagesPdf = (pdf) => (pdf.toString('latin1').match(/\/Type\s*\/Page(?!s)/g) ?? []).length;
/**
 * « Imprimer / PDF pour la personne » (bouton principal) ou « Dossier clinique » (petit menu) : vérifie l’appel
 * à l’impression, rend le document en mode « print » et le produit en PDF (format Lettre).
 */
async function exporterPdf(p, format, chemin) {
  const avant = await p.evaluate(() => window.__impressions);
  if (format === 'personne') await p.getByRole('button', { name: /Imprimer \/ PDF pour la personne/ }).click();
  else {
    await p.locator('.bouton-menu-export').click();
    await p.locator('.choix-export', { hasText: 'Dossier clinique' }).click();
  }
  // L’impression est lancée après la mise en page du document (une image, puis ~30 ms) : attendre l’appel.
  const imprime = await p
    .waitForFunction((n) => window.__impressions === n + 1, avant, { timeout: 3000 })
    .then(() => true, () => false);
  await p.emulateMedia({ media: 'print' });
  const doc = p.locator('.zone-impression .document-synthese');
  const visible = await doc.isVisible();
  const texte = visible ? await doc.innerText() : '';
  if (visible && format === 'personne') {
    const fautes = await administrerMalPlacePdf(p);
    verifier(fautes.length === 0, `PDF personne : « à administrer » / « dû » seulement dans les groupes à faire ${fautes.join(' | ')}`);
  }
  // Lignes des tableaux du document : texte de chaque cellule.
  const lignes = visible
    ? await doc.locator('tbody tr').evaluateAll((trs) => trs.map((tr) => [...tr.querySelectorAll('th, td')].map((c) => c.innerText.replace(/\s+/g, ' ').trim())))
    : [];
  const pdf = await p.pdf({ path: chemin, format: 'Letter', printBackground: true });
  await p.emulateMedia({ media: 'screen' });
  return { imprime, visible, texte, lignes, pdf, pages: pagesPdf(pdf) };
}
/** Sigles des vaccins vivants à reporter après la grossesse (fiches VPH, RRO, Var, RRO-Var). */
const REPORTES_GROSSESSE = [
  { id: 'vph', sigle: 'VPH' },
  { id: 'rro', sigle: 'RRO' },
  { id: 'var', sigle: 'Var' },
  { id: 'rro-var', sigle: 'RRO-Var' },
];
/** Lignes d’un tableau du document dont la 1re cellule porte ce sigle comme mot entier (RRO ≠ RRO-Var, Var ≠ RRO-Var). */
const lignesSigle = (lignes, sigle) => lignes.filter((cellules) => new RegExp(`(^|\\s)${sigle}(?![\\p{L}\\p{N}-])`, 'u').test(cellules[0] ?? ''));
async function confidentialite(page, nom, journal) {
  const s = await page.evaluate(async () => ({
    l: localStorage.length,
    s: sessionStorage.length,
    c: document.cookie,
    i: indexedDB.databases ? (await indexedDB.databases()).length : 0,
  }));
  verifier(s.l === 0 && s.s === 0 && s.c === '' && s.i === 0, `${nom} : aucun stockage (local, session, témoin, IndexedDB)`);
  const fuites = journal.filter((t) => DONNEES_PROFIL.test(t));
  verifier(fuites.length === 0, `${nom} : aucune donnée de profil dans la console ${fuites.join(' | ')}`);
}

try {
  /* ---------------- Parcours 1 : profil, questions, produits, tiroir, fiche, modification, nouveau profil ---------------- */
  console.log('Parcours 1 — profil, questions, résultat, tiroir de détails, fiche, modification, nouveau profil');
  const { page, contexte, erreurs, journal, externes } = await nouvellePage();
  await page.goto(BASE + '/');
  await etapeProfil(page).waitFor();
  await page.keyboard.press('Tab');
  verifier((await page.evaluate(() => document.activeElement?.textContent)) === 'Aller au contenu', 'Le premier arrêt de tabulation est le lien d’évitement');
  verifier(
    (await page.getByRole('tab').count()) === 0 && (await page.locator('#recherche-concept').count()) === 0,
    'État initial : écran « Patient » seul (ni onglets de résultat, ni recherche de condition ouverte)',
  );
  verifier(
    (await page.locator('.stepper, .fil-etapes, #jauge-questions, [role=progressbar]').count()) === 0,
    'Écran 1 : ni étapes numérotées ni jauge',
  );

  // « 46 » seul ne fixe pas l’âge : l’unité est demandée (Entrée = Voir les vaccins, refusé).
  await page.locator('#age-valeur').focus();
  await page.keyboard.type('46');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(150);
  verifier(
    (await etapeResultat(page).count()) === 0 && (await page.locator('#age-question-unite').isVisible()) && (await page.locator('.tuile-case').count()) === 0,
    '« 46 » sans unité puis Entrée : on reste à l’écran 1, l’unité est demandée, aucune case',
  );
  await choisirUnite(page, 'ans');
  await page.locator('.tuile-case').first().waitFor();
  verifier(await page.getByText('Cochez ce qui s’applique').isVisible(), 'Unité « ans » choisie : les cases « Cochez ce qui s’applique » apparaissent');

  // Condition ajoutée au clavier par « Autre situation… ».
  await autreSituation(page);
  await page.locator('#recherche-concept').focus();
  await page.keyboard.type('renale chro');
  await page.waitForSelector('#liste-concepts [role=option]');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(150);
  verifier(
    await page.locator('#question-renale_chronique .sous-cases #case-dialyse').isVisible(),
    'Écran 1 : la précision HB (hémodialyse ou dialyse) est une sous-case de « Maladie des reins »',
  );
  verifier(/rénale|reins/i.test(await page.locator('.ecran-qui .bloc-cases').first().locator('input:checked').evaluateAll((a) => a.map((i) => i.closest('label')?.textContent).join(' '))), 'Condition « maladie rénale chronique » ajoutée au clavier (case cochée)');
  await voirPlan(page);
  verifier((await page.locator('#onglet-plan').getAttribute('aria-selected')) === 'true', 'Résultat : la vue Vaccins est ouverte par défaut');
  verifier(
    (await page.getByRole('tab').allTextContents()).map((t) => t.replace(/\d+$/, '').trim()).join('|') === 'Vaccins|Produits|Calendrier|Synthèse',
    'Ordre des onglets discrets : Vaccins, Produits, Calendrier, Synthèse',
  );
  verifier(/^46 ans · .*(rein|rénale)/i.test((await page.locator('.resume-profil .texte-resume').textContent()) ?? ''), `En-tête du plan : « 46 ans · … — Modifier » (${await page.locator('.resume-profil').textContent()})`);
  verifier((await page.locator('.vue-plan #plan-hb').count()) === 1, 'Plan : HB figure dans le plan');

  await onglet(page, 'Produits');
  const hb = page.locator('article', { has: page.locator('#produit-hb') });
  await hb.waitFor();
  verifier(await hb.locator('.badge.etat-carte').getByText('À préciser', { exact: true }).isVisible(), 'Produits : HB marqué « À préciser »');
  for (const id of ['inf-injectable', 'pneu-c', 'covid-19']) verifier(await page.locator(`#produit-${id}`).isVisible(), `Produit de la ligne affiché : ${id}`);
  await page.screenshot({ path: 'captures/01-profil-renal.png', fullPage: false });

  let t = await tiroirProduit(page, 'hb');
  verifier(await t.getByText('si hémodialyse, dialyse péritonéale ou insuffisance rénale chronique', { exact: false }).first().isVisible(), 'Tiroir HB : la précision du tableau est affichée');
  verifier(
    await t.getByText('la précision du tableau n’est pas remplie', { exact: false }).isVisible(),
    'Tiroir HB : sous-case « dialyse » non cochée → enregistrée Non, la précision du tableau n’est pas remplie',
  );
  const lien = await t.getByRole('link', { name: /Ouvrir la rubrique officielle/ }).first().getAttribute('href');
  verifier(lien === 'https://msss.gouv.qc.ca/professionnels/vaccination/piq-vaccins/hb-vaccin-contre-l-hepatite-b/#indications', `Tiroir HB : lien officiel de la rubrique (${lien})`);
  verifier(new URL(page.url()).pathname === '/' && !new URL(page.url()).search && !new URL(page.url()).hash, 'Tiroir ouvert : URL inchangée');

  // Lire le texte du PIQ (page fiche) puis revenir.
  await t.getByRole('link', { name: /Lire tout le texte du PIQ/ }).click();
  await page.waitForSelector('h1:has-text("HB : vaccin contre l")');
  verifier(await page.getByRole('heading', { name: /Passage local/ }).first().isVisible(), 'Fiche HB : passage local de la section Indications affiché');
  verifier((await page.locator('.html-source').first().textContent()).includes('hépatite B'), 'Fiche HB : le passage local contient le texte de la section');
  await page.screenshot({ path: 'captures/02-fiche-hb.png' });
  await page.getByRole('link', { name: /Retour aux résultats/ }).click();
  await etapeResultat(page).waitFor({ state: 'attached' });
  verifier(/46 ans/.test(await page.locator('.resume-profil').textContent()), 'Retour aux résultats : l’âge est conservé (46 ans)');
  verifier((await page.locator('#onglet-produits').getAttribute('aria-selected')) === 'true' && (await page.locator('#produit-hb').isVisible()), 'Retour aux résultats : onglet Produits et carte HB conservés');

  // Répondre à la précision HB : « Modifier », cocher la sous-case « dialyse ».
  await modifierProfil(page);
  await caseSituation(page, 'dialyse').check();
  await voirPlan(page);
  await onglet(page, 'Produits');
  t = await tiroirProduit(page, 'hb');
  verifier(await t.getByText('Précision du tableau remplie').isVisible(), 'Après réponse « Oui » : précision HB remplie (tiroir)');
  verifier((await t.locator('.ligne-indication.etat-applicable .crit-faux').count()) === 0, 'Ligne retenue : aucune branche « ou » présentée comme ✗');
  await fermerTiroir(page);

  // Règles non validées affichées par défaut, avec la marque ◦ (lien en cours de validation clinique), masquables dans Options.
  verifier(await page.locator('#produit-zona-su').isVisible(), 'Règles non validées affichées par défaut : Zona-SU ressort');
  const rangeeZona = page.locator('article', { has: page.locator('#produit-zona-su') });
  verifier(
    (await rangeeZona.locator('.etiquette-verifier').innerText()).trim().startsWith('◦') &&
      /lien en cours de validation clinique/.test(await rangeeZona.locator('.etiquette-verifier').textContent()),
    'Produits : Zona-SU porte la marque ◦ (« lien en cours de validation clinique » pour les lecteurs d’écran)',
  );
  t = await tiroirProduit(page, 'zona-su');
  verifier(
    await t.getByText('Indication correspondant aux critères — ◦ lien en cours de validation clinique').first().isVisible(),
    'Zona-SU : « Indication correspondant aux critères — ◦ lien en cours de validation clinique »',
  );
  verifier((await t.getByText(/règle non validée|règle candidate/i).count()) === 0, 'Tiroir Zona-SU : plus de jargon « règle non validée » ni « règle candidate »');
  await fermerTiroir(page);
  // Plan : la marque ◦ sur la rangée, expliquée une seule fois par une phrase d’en-tête.
  await onglet(page, 'Vaccins');
  verifier((await rangeePlan(page, 'zona-su').locator('.marque-validation button').count()) === 1, 'Plan : Zona-SU porte la marque ◦ (bouton d’explication)');
  const entete = (await page.locator('.info-plan > summary').innerText()).replace(/\s+/g, ' ');
  verifier(
    /◦ : lien en cours de validation clinique/.test(entete) && /En savoir plus/.test(entete),
    `Plan : une ligne discrète en bas explique la marque ◦, avec « En savoir plus » (${entete.slice(0, 160)})`,
  );
  verifier((await page.locator('.vue-plan').getByText(/à vérifier \(règle non validée\)/).count()) === 0, 'Plan : plus de mention « à vérifier (règle non validée) »');
  await onglet(page, 'Produits');
  verifier((await page.getByText('Mode d’essai.', { exact: false }).count()) === 0, 'Aucun bandeau « Mode d’essai » à l’écran principal');
  const options = page.locator('details.menu-options:has(summary:visible)').first();
  await options.locator('summary').click();
  const masquer = options.getByLabel(/Masquer les règles non encore validées cliniquement/);
  await masquer.check();
  await page.waitForTimeout(150);
  verifier((await page.locator('#produit-zona-su').count()) === 0, 'Options › Masquer les règles non validées : Zona-SU (règle candidate) disparaît');
  await masquer.uncheck();
  await page.waitForTimeout(150);
  verifier(await page.locator('#produit-zona-su').isVisible(), 'Options › règles non validées réaffichées : Zona-SU revient');
  await page.keyboard.press('Escape');

  // Nouvelle consultation.
  await page.getByRole('button', { name: 'Nouveau profil' }).first().click();
  await etapeProfil(page).waitFor();
  verifier((await page.locator('#age-valeur').inputValue()) === '', 'Nouveau profil : âge effacé');
  verifier((await page.getByRole('tab').count()) === 0 && (await page.locator('.resume-profil').count()) === 0, 'Nouveau profil : résultats effacés (retour à l’étape Profil)');
  await page.locator('#age-valeur').fill('46 ans');
  await caseSituation(page, 'maladie_chronique').waitFor();
  verifier(
    (await page.locator('.ecran-qui input[type=checkbox]:checked:not(:disabled)').count()) === 0 && (await page.locator('#case-renale_chronique, #case-dialyse, .ajouts-recherche').count()) === 0,
    'Nouveau profil : conditions et réponses effacées (aucune case cochée)',
  );
  await page.getByRole('button', { name: 'Nouveau profil' }).first().click();
  await confidentialite(page, 'Parcours 1', journal);
  verifier(urlsVues.every((u) => !/46|renal|dialyse|profil=|\?/i.test(u.replace(BASE, ''))), `Aucune donnée de profil dans les URL (${[...new Set(urlsVues)].map((u) => u.replace(BASE, '')).join(', ')})`);
  verifier(externes.length === 0, `Aucune requête externe (${externes.length})`);
  verifier(erreurs.length === 0, `Aucune erreur dans la console ${erreurs.join(' | ')}`);
  await contexte.close();

  /* ---------------- Recherche documentaire ---------------- */
  console.log('Parcours 2 — recherche directe dans le PIQ');
  const r = await nouvellePage();
  await r.page.goto(BASE + '/recherche');
  await r.page.locator('#champ-recherche').fill('ZONA su');
  await r.page.keyboard.press('Enter');
  await r.page.waitForSelector('.liste-passages li');
  verifier(await r.page.getByRole('link', { name: 'Zona-SU : vaccin sous-unitaire contre le zona' }).first().isVisible(), 'Accès direct à la fiche Zona-SU');
  const nb = async (re) => Number(((await r.page.locator('.categories label', { hasText: re }).textContent()) ?? '').match(/\((\d+)\)/)?.[1] ?? 0);
  verifier((await nb(/courante/)) > 0 && (await nb(/historique/)) > 0, 'Fiches courantes et bulletins historiques comptés séparément');
  verifier((await r.page.locator('.badge.categorie.cat-courant').count()) > 0, 'Chaque passage porte son type (fiche courante, bulletin historique…)');
  await r.page.locator('.categories label', { hasText: 'Fiche ou rubrique courante' }).locator('input').uncheck();
  await r.page.locator('.categories label', { hasText: 'Feuillet' }).locator('input').uncheck();
  await r.page.locator('.categories label', { hasText: 'Bibliographie' }).locator('input').uncheck();
  verifier((await r.page.locator('.liste-passages .badge.categorie').evaluateAll((b) => b.every((x) => x.classList.contains('cat-historique')))) && (await r.page.locator('.liste-passages li').count()) > 0, 'Filtre : bulletins historiques seulement');
  await r.page.screenshot({ path: 'captures/03b-recherche-historique.png' });
  for (const x of ['Fiche ou rubrique courante', 'Feuillet', 'Bibliographie']) await r.page.locator('.categories label', { hasText: x }).locator('input').check();
  verifier((await r.page.locator('.extrait mark').count()) > 0, 'Extraits avec termes surlignés');
  await r.page.screenshot({ path: 'captures/03-recherche.png' });
  await r.page.locator('#champ-recherche').fill('xyzzyq introuvable');
  await r.page.keyboard.press('Enter');
  verifier(await r.page.getByText('Aucun passage trouvé avec ces critères.').isVisible(), 'Sans résultat : « Aucun passage trouvé avec ces critères »');
  verifier(await r.page.getByRole('button', { name: /n’importe lequel des mots/ }).isVisible(), 'Sans résultat : bouton pour élargir la recherche');
  verifier(!INTERDIT.test(await r.page.locator('body').textContent()), 'Aucune mention « Aucun vaccin recommandé »');
  await r.page.locator('#champ-recherche').fill('rougeolle');
  await r.page.keyboard.press('Enter');
  await r.page.getByRole('button', { name: /n’importe lequel des mots/ }).click();
  verifier((await r.page.locator('.liste-passages li').count()) > 0, 'La recherche élargie retrouve « rougeolle »');
  await r.page.locator('.liste-passages li a').first().click();
  await r.page.waitForSelector('.page-passage');
  verifier(await r.page.getByRole('link', { name: /Ouvrir (cette rubrique|la rubrique parente|la page officielle|le PDF)/ }).first().isVisible(), 'Passage local avec lien officiel');
  await r.page.getByRole('button', { name: '← Retour' }).click();
  verifier((await r.page.locator('#champ-recherche').inputValue()) === 'rougeolle', 'Retour à la recherche : requête conservée');
  verifier(r.erreurs.length === 0, `Aucune erreur dans la console ${r.erreurs.join(' | ')}`);
  await r.contexte.close();

  /* ---------------- Encéphalite japonaise ---------------- */
  console.log('Parcours 3 — fiche EJ (codes discordants)');
  const e = await nouvellePage();
  await e.page.goto(BASE + '/fiches/ej');
  await e.page.waitForSelector('h1');
  const clarifier = e.page.locator('.carte .badge.code-clarifier');
  verifier((await clarifier.count()) === 2, `Deux lignes « Code à clarifier » (${await clarifier.count()})`);
  verifier((await clarifier.allTextContents()).every((x) => x.includes('Code à clarifier')), 'Le badge porte le texte « Code à clarifier »');
  const liensEj = await e.page.locator('.ligne-indication .source a').evaluateAll((as) => as.map((a) => a.href));
  verifier(liensEj.length === 3 && liensEj.every((h) => h.endsWith('/encephalite-japonaise-ej/#indications')), 'Chaque ligne EJ conserve son lien source');
  await e.page.screenshot({ path: 'captures/04-fiche-ej.png' });
  verifier(e.erreurs.length === 0, `Aucune erreur dans la console ${e.erreurs.join(' | ')}`);
  await e.contexte.close();

  /* ---------------- Profils fictifs : recette Zona-SU et les 20 profils ---------------- */
  console.log('Parcours 4 — profils fictifs : recette Zona-SU, puis les 20 profils (plan, synthèse, formulations)');
  {
    const z = await nouvellePage();
    await z.page.goto(BASE + '/');
    await z.page.waitForSelector('#profil-demo', { state: 'attached' });
    const attentes = { 'recette-zona-6': ['L2', 'L3'], 'recette-zona-9': ['L4'], 'asthme-46': ['L4'] };
    for (const [id, lignes] of Object.entries(attentes)) {
      await chargerExemple(z.page, id);
      await onglet(z.page, 'Produits');
      const tz = await tiroirProduit(z.page, 'zona-su');
      const applicables = await tz.locator('.ligne-indication.etat-applicable .repere').allTextContents();
      verifier(JSON.stringify(applicables.map((x) => x.replace('Ligne ', '')).sort()) === JSON.stringify(lignes), `${id} : lignes correspondantes ${applicables.join(', ')}`);
      await fermerTiroir(z.page);
    }

    await modifierProfil(z.page);
    const ids = await z.page.locator('#profil-demo option').evaluateAll((os) => os.map((o) => o.value).filter(Boolean));
    verifier(ids.length === 20, `20 profils fictifs proposés (${ids.length})`);
    const vides = [];
    const formulations = [];
    const accords = [];
    for (const id of ids) {
      await chargerExemple(z.page, id);
      await onglet(z.page, 'Vaccins');
      await z.page.locator('#titre-plan').waitFor();
      const plan = await z.page.locator('.vue-plan').innerText();
      if (/Le plan ne peut pas être calculé|Saisir un âge ou ajouter une condition/.test(plan)) vides.push(id);
      for (const m of plan.matchAll(/\b(\d+) autre doses\b/g)) accords.push(`${id} : « ${m[0]} »`);
      formulations.push(...formulationsInterdites(plan).map((x) => `${id} (plan) ${x}`));
      formulations.push(...(await administrerMalPlace(z.page)).map((x) => `${id} (« à administrer » sur un élément non à faire) ${x}`));
      await onglet(z.page, 'Synthèse');
      await z.page.locator('.vue-synthese .document-synthese').waitFor();
      formulations.push(...formulationsInterdites(await z.page.locator('.vue-synthese .document-synthese').innerText()).map((x) => `${id} (synthèse) ${x}`));
    }
    verifier(vides.length === 0, `20 profils : un plan est calculé pour chacun ${vides.join(', ')}`);
    verifier(formulations.length === 0, `20 profils : jamais « aucun vaccin recommandé », ni « à administrer » / « dû » sur un élément à préciser, à vérifier ou reporté ${formulations.slice(0, 5).join(' | ')}`);
    verifier(accords.length === 0, `BOGUE : accord de « autres doses » dans le plan ${[...new Set(accords)].slice(0, 3).join(' | ')}`);
    verifier(z.erreurs.length === 0, `20 profils : aucune erreur dans la console ${z.erreurs.join(' | ')}`);
    await confidentialite(z.page, '20 profils', z.journal);
    await z.contexte.close();
  }

  /* ---------------- Petit écran ---------------- */
  console.log('Parcours 5 — petit écran (téléphone) et tablette');
  for (const [nom, opts] of [['telephone', devices['iPhone 13']], ['tablette', devices['iPad (gen 7)']]]) {
    const m = await nouvellePage(opts);
    await m.page.goto(BASE + '/');
    await m.page.waitForSelector('#profil-demo', { state: 'attached' });
    await chargerExemple(m.page, 'renal-46');
    await m.page.locator('#titre-plan').waitFor();
    let debord = await m.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    verifier(debord <= 1, `${nom} : plan sans défilement horizontal (${debord}px)`);
    if (nom === 'telephone') verifier(await m.page.locator('.resume-profil').isVisible(), 'téléphone : résumé compact du profil visible');
    if (nom === 'telephone') {
      const lignes = await m.page.locator('.vue-plan .statut-a_faire .rangee-plan').evaluateAll((ls) =>
        ls.map((l) => {
          const motif = l.querySelector('.fait-pourquoi');
          const h = motif ? motif.getBoundingClientRect().height / parseFloat(getComputedStyle(motif).lineHeight) : 1;
          const gratuitSeul = !!l.querySelector('.etiquette-origine')?.textContent?.trim();
          const nom = l.querySelector('.nom-courant');
          const lignesNom = nom ? nom.getBoundingClientRect().height / parseFloat(getComputedStyle(nom).lineHeight) : 1;
          return { id: l.querySelector('h4')?.id, motifUneLigne: h < 1.6 && lignesNom < 2.6, gratuitSeul };
        }),
      );
      verifier(
        lignes.length > 0 && lignes.every((x) => x.motifUneLigne && x.gratuitSeul),
        `téléphone : nom sur 2 lignes au plus, motif sur une ligne et étiquette d’origine visible ${lignes.filter((x) => !x.motifUneLigne || !x.gratuitSeul).map((x) => x.id).join(', ')}`,
      );
    }
    await onglet(m.page, 'Produits');
    await m.page.waitForSelector('#produit-hb');
    debord = await m.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    verifier(debord <= 1, `${nom} : produits sans défilement horizontal (${debord}px)`);
    await m.page.locator('#produit-hb').scrollIntoViewIfNeeded();
    await m.page.screenshot({ path: `captures/05-${nom}.png` });
    verifier(m.erreurs.length === 0, `${nom} : aucune erreur dans la console ${m.erreurs.join(' | ')}`);
    await m.contexte.close();
  }

  /* ---------------- Calendrier, synthèse, copier, PDF ---------------- */
  console.log('Parcours 6 — calendrier selon le profil, synthèse, copier et exporter en PDF, onglets au clavier');
  {
    const o = await nouvellePage({ viewport: { width: 1366, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] });
    await o.page.goto(BASE + '/');
    await o.page.waitForSelector('#profil-demo', { state: 'attached' });
    await chargerExemple(o.page, 'age-71');
    await onglet(o.page, 'Calendrier');
    verifier(await o.page.locator('.repere.statut-actuel h3', { hasText: '71 ans' }).isVisible(), 'Calendrier : repère « 71 ans » correspondant au profil');
    verifier(await o.page.locator('.reperes-passes summary', { hasText: 'repères dépassés' }).isVisible(), 'Calendrier : repères dépassés regroupés');
    await chargerExemple(o.page, 'renal-46');
    await onglet(o.page, 'Calendrier');
    verifier(await o.page.locator('.repere.statut-a_venir', { hasText: '50 ans' }).locator('.etat-repere', { hasText: /entre le/ }).isVisible(), 'Calendrier : échéance du repère « 50 ans » à venir');
    verifier(await o.page.locator('.produit-situation', { hasText: 'HB' }).getByText(/Posologie et calendrier/).first().isVisible(), 'Calendrier propre au produit : lien vers la posologie et le calendrier du produit');
    await onglet(o.page, 'Synthèse');
    verifier(await o.page.locator('.vue-synthese .document-synthese').isVisible(), 'Synthèse affichée');
    const docSynthese = await o.page.locator('.vue-synthese .document-synthese').innerText();
    verifier(formulationsInterdites(docSynthese).length === 0, `Synthèse : aucune formulation interdite ${formulationsInterdites(docSynthese).join(' | ')}`);
    // « Copier » : note courte (profil, reçus, recommandés et plan, à préciser, source).
    const note = await copier(o.page);
    verifierNote(note, 'Copier (rénal 46 ans)', '46 ans');
    verifier(/Profil : 46 ans/.test(note) && /hémodialyse|dialyse|reins|rénale/i.test(note), 'Copier : la note donne l’âge et les conditions en langage courant');
    // « Copier le détail complet » (petit menu) : l’ancienne synthèse longue reste disponible.
    const presse = await copier(o.page, true);
    verifier(presse.includes('Âge : 46 ans') && presse.includes('hémodialyse') && presse.includes('LÉGENDE OFFICIELLE'), 'Copier le détail complet : synthèse texte dans le presse-papiers');
    verifier(presse.includes('PLAN VACCINAL INDICATIF'), 'Copier le détail complet : le plan vaccinal est intégré à la synthèse copiée');
    verifier(formulationsInterdites(presse).length === 0, `Copier le détail complet : aucune formulation interdite (« aucun vaccin recommandé », « dû », « à administrer ») ${formulationsInterdites(presse).join(' | ')}`);
    await o.page.emulateMedia({ media: 'print' });
    verifier(await o.page.locator('.zone-impression .document-synthese').isVisible(), 'PDF : la synthèse est imprimée');
    verifier(!(await o.page.locator('#racine').isVisible()), 'PDF : l’interface est masquée à l’impression');
    await o.page.pdf({ path: 'captures/06-synthese.pdf', format: 'Letter', printBackground: true });
    await o.page.emulateMedia({ media: 'screen' });
    verifier(new URL(o.page.url()).pathname === '/' && !new URL(o.page.url()).search && !new URL(o.page.url()).hash, 'Aucune donnée de profil dans l’URL après export');

    // Onglets au clavier : flèches (avec bouclage), Début, Fin.
    const actifId = () => o.page.evaluate(() => document.activeElement?.id);
    await o.page.locator('#onglet-synthese').focus();
    await o.page.keyboard.press('ArrowLeft');
    verifier((await actifId()) === 'onglet-calendrier' && (await o.page.locator('#onglet-calendrier').getAttribute('aria-selected')) === 'true', 'Onglets au clavier : ← de Synthèse active Calendrier');
    await o.page.keyboard.press('ArrowRight');
    await o.page.keyboard.press('ArrowRight');
    verifier((await actifId()) === 'onglet-plan', 'Onglets au clavier : → depuis Synthèse revient à Plan');
    await o.page.keyboard.press('End');
    verifier((await actifId()) === 'onglet-synthese', 'Onglets au clavier : Fin → Synthèse');
    await o.page.keyboard.press('Home');
    verifier((await actifId()) === 'onglet-plan' && (await o.page.locator('#vue-plan').count()) === 1, 'Onglets au clavier : Début → Plan (panneau affiché)');
    verifier(
      (await o.page.locator('[role=tab][tabindex="0"]').count()) === 1 && (await o.page.locator('[role=tabpanel]').getAttribute('aria-labelledby')) === 'onglet-plan',
      'Onglets : un seul arrêt de tabulation, panneau relié à l’onglet actif',
    );
    verifier(o.erreurs.length === 0, `Aucune erreur dans la console ${o.erreurs.join(' ')}`);
    await confidentialite(o.page, 'Parcours 6', o.journal);
    await o.contexte.close();
  }

  /* ---------------- Non-régression des correctifs d’interaction (ronde 4), adaptés au parcours v5 ---------------- */
  console.log('Parcours 7 — âge invalide, contradictions, combobox, filtres, Options, clavier, confidentialité');
  {
    const n = await nouvellePage({ viewport: { width: 1366, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] });
    const p = n.page;
    const actif = () => p.evaluate(() => document.activeElement?.tagName + '|' + (document.activeElement?.textContent ?? '').trim());
    await p.goto(BASE + '/');
    await etapeProfil(p).waitFor();
    verifier((await p.title()).startsWith('Consultation par profil'), `Titre du document propre à la page (${await p.title()})`);

    // Âge : saisie texte validée; molette et virgule ne modifient jamais la valeur en silence.
    const age = p.locator('#age-valeur');
    verifier((await age.getAttribute('type')) === 'text' && (await age.getAttribute('inputmode')) === 'numeric', 'Âge : champ texte numérique (pas de type=number)');
    await choisirUnite(p, 'ans');
    for (const v of ['-5', '2.5', '6,5', '131']) {
      await age.fill(v);
      await age.blur();
      await p.waitForTimeout(100);
      const decrit = (await age.getAttribute('aria-describedby')) ?? '';
      verifier(
        (await age.getAttribute('aria-invalid')) === 'true' && decrit.includes('age-erreur') && ((await p.locator('#age-erreur').textContent()) ?? '').trim().length > 0,
        `Âge « ${v} » : aria-invalid, message relié par aria-describedby`,
      );
      verifier((await age.inputValue()) === v, `Âge « ${v} » : valeur conservée telle quelle`);
      await boutonVoirPlan(p).click();
      await p.waitForTimeout(100);
      verifier(
        (await etapeResultat(p).count()) === 0 && (await p.locator('.manque-age').isVisible()) && (await p.getByRole('button', { name: /^Copier|Imprimer/ }).count()) === 0,
        `Âge « ${v} » : « Voir les vaccins » refusé (« Corrigez l’âge »), ni résultat, ni copie, ni export`,
      );
    }
    await age.fill('65');
    const boite = await age.boundingBox();
    await p.mouse.move(boite.x + 10, boite.y + boite.height / 2);
    await p.mouse.wheel(0, 120);
    await p.waitForTimeout(100);
    verifier((await age.inputValue()) === '65', 'Âge : la molette ne change pas la valeur');
    await age.fill('125');
    verifier(await p.locator('#age-avertissement').isVisible(), 'Âge > 120 ans : avertissement non bloquant');
    await age.fill('65');
    await p.getByRole('button', { name: 'Saisir la date de naissance' }).click();
    await p.waitForTimeout(100);
    await boutonVoirPlan(p).click();
    await p.waitForTimeout(100);
    verifier(
      (await p.locator('#date-naissance').getAttribute('aria-invalid')) === 'true' && (await etapeResultat(p).count()) === 0 && (await p.getByRole('button', { name: /^Copier/ }).count()) === 0,
      'Bascule vers une date de naissance vide : erreur sur le champ, aucun résultat ni export',
    );
    await p.getByRole('button', { name: 'Saisir l’âge en nombre' }).click();

    // Contradiction : immunodépression « Non » (case non cochée, enregistrée Non par « Voir les vaccins »), puis VIH ajouté.
    await age.fill('46 ans');
    await age.press('Enter');
    await etapeResultat(p).waitFor({ state: 'attached' });
    await modifierProfil(p);
    await autreSituation(p);
    await p.locator('#recherche-concept').fill('VIH');
    await p.waitForSelector('#liste-concepts [role=option]');
    await p.keyboard.press('Enter');
    verifier(await p.locator('.alerte-contradiction').isVisible(), 'Réponses contradictoires (immunodépression Non, VIH Oui) signalées');
    await p.locator('.alerte-contradiction').getByRole('button', { name: 'Retirer le Non' }).first().click();
    verifier((await p.locator('.alerte-contradiction').count()) === 0, '« Retirer le Non » lève la contradiction');

    // Combobox : Échap puis ↓ revient à la première suggestion.
    await p.locator('#recherche-concept').fill('diab');
    await p.waitForSelector('#liste-concepts [role=option]');
    await p.keyboard.press('Escape');
    await p.keyboard.press('ArrowDown');
    const choisie = await p.evaluate(() => document.getElementById(document.getElementById('recherche-concept')?.getAttribute('aria-activedescendant') ?? '')?.textContent ?? '');
    const premiere = (await p.locator('#liste-concepts [role=option]').first().textContent()) ?? '';
    verifier(choisie === premiere, 'Combobox : Échap puis ↓ active la première suggestion');
    await p.keyboard.press('Escape');
    await p.keyboard.press('Escape');

    // Filtres de lecture (onglet Produits) : restent ouverts, focus conservé.
    await voirPlan(p);
    await onglet(p, 'Produits');
    const filtres = p.locator('details.filtres');
    await filtres.locator('summary').click();
    const caseFiltre = filtres.locator('input[type=checkbox]').first();
    await caseFiltre.check();
    await caseFiltre.uncheck();
    verifier((await filtres.evaluate((d) => d.open)) && !(await actif()).startsWith('BODY'), 'Filtres : décocher le dernier filtre ne referme pas le panneau');
    await caseFiltre.check();
    await filtres.getByRole('button', { name: /Effacer les filtres/ }).click();
    await p.waitForTimeout(50);
    verifier((await filtres.evaluate((d) => d.open)) && (await actif()).startsWith('SUMMARY'), 'Filtres : « Effacer » garde le panneau ouvert et place le focus sur son titre');

    // Options au clavier : Entrée ouvre, Échap referme et rend le focus au bouton.
    const optionsVisibles = p.locator('details.menu-options:has(summary:visible)').first();
    await optionsVisibles.locator('summary').focus();
    await p.keyboard.press('Enter');
    verifier(await optionsVisibles.evaluate((d) => d.open), 'Options : Entrée ouvre le menu');
    await p.keyboard.press('Tab');
    verifier((await actif()).startsWith('INPUT'), 'Options : la case « Masquer les règles non encore validées » est atteinte au clavier');
    await p.keyboard.press('Escape');
    verifier(!(await optionsVisibles.evaluate((d) => d.open)) && (await actif()).includes('Options'), 'Options : Échap referme et rend le focus à « Options »');

    // Clavier : « 65 ans », Entrée, Alt+Maj+C → note copiée en 3 actions.
    await p.getByRole('button', { name: 'Nouveau profil' }).first().click();
    await etapeProfil(p).waitFor();
    await age.focus();
    await p.keyboard.type('65 ans');
    await p.keyboard.press('Enter');
    await etapeResultat(p).waitFor({ state: 'attached' });
    await p.waitForTimeout(100);
    await p.keyboard.press('Alt+Shift+KeyC');
    await p.waitForFunction(() => document.querySelector('.message-copie')?.textContent?.includes('copiée'), null, { timeout: 5000 }).catch(() => {});
    const copie = await p.evaluate(() => navigator.clipboard.readText().catch(() => ''));
    verifier(copie.includes('65 ans') && /^Vaccins selon le PIQ/m.test(copie), 'Clavier : « 65 ans », Entrée, Alt+Maj+C → plan affiché et note copiée (3 actions)');
    await p.keyboard.press('Tab');
    verifier((await p.locator('a.lien-evitement', { hasText: 'Aller aux résultats' }).count()) === 1, 'Lien d’évitement « Aller aux résultats »');
    await p.locator('a.lien-evitement', { hasText: 'Aller aux résultats' }).focus();
    await p.keyboard.press('Enter');
    verifier((await p.evaluate(() => document.activeElement?.getAttribute('role'))) === 'tab', '« Aller aux résultats » place le focus sur l’onglet actif');
    verifier((await p.locator('a[href*="#q-"]').count()) === 0, '« Voir la ligne » : aucun lien portant un identifiant de condition');
    verifier(urlsVues.every((u) => !/#q-|46|65|asthme|vih|immuno/i.test(u.replace(BASE, ''))), 'Aucune donnée de profil dans les URL du parcours 7');
    verifier(n.erreurs.length === 0, `Aucune erreur dans la console ${n.erreurs.join(' | ')}`);
    await confidentialite(p, 'Parcours 7', n.journal);
    await n.contexte.close();
  }

  /* ---------------- v5 : unité d’âge obligatoire ---------------- */
  console.log('Parcours 8 — unité d’âge : « 2 » sans unité ne produit aucun résultat');
  {
    const u = await nouvellePage();
    const p = u.page;
    await p.goto(BASE + '/');
    await etapeProfil(p).waitFor();
    await p.locator('#age-valeur').fill('2');
    await p.waitForTimeout(100);
    verifier(/2 ans ou 2 mois/.test((await p.locator('#age-question-unite').textContent()) ?? ''), '« 2 » : question « 2 ans ou 2 mois ? » affichée');
    verifier((await p.locator('.tuile-case').count()) === 0, '« 2 » sans unité : aucune case (l’âge n’est pas fixé)');
    await boutonVoirPlan(p).click();
    await p.waitForTimeout(150);
    verifier(
      (await etapeResultat(p).count()) === 0 && (await p.locator('#age-question-unite[role=alert]').isVisible()),
      '« 2 » sans unité, « Voir les vaccins » : aucun résultat, l’unité est exigée',
    );
    verifier((await p.evaluate(() => document.activeElement?.getAttribute('name'))) === 'age-unite', '« 2 » sans unité, « Voir les vaccins » : focus sur le choix de l’unité');
    await p.locator('#age-valeur').press('Enter');
    await p.waitForTimeout(100);
    verifier((await etapeResultat(p).count()) === 0, '« 2 » sans unité, Entrée : toujours aucun résultat');
    await choisirUnite(p, 'mois');
    await voirPlan(p);
    verifier(/^2 mois/.test(await p.locator('.resume-profil .texte-resume').textContent()), 'Unité « mois » choisie : plan de « 2 mois »');
    verifier(u.erreurs.length === 0, `Aucune erreur dans la console ${u.erreurs.join(' | ')}`);
    await u.contexte.close();
  }

  /* ---------------- Écran 1 : cases à cocher, sous-cases, non cochées enregistrées Non ---------------- */
  console.log('Parcours 9 — cases : sous-cases sous la case cochée, cases non cochées enregistrées « Non »');
  {
    const q = await nouvellePage();
    const p = q.page;
    await p.goto(BASE + '/');
    await etapeProfil(p).waitFor();
    await p.locator('#age-valeur').fill('46 ans');
    await caseSituation(p, 'maladie_chronique').waitFor();
    verifier((await p.locator('#question-asthme').count()) === 0, 'Avant toute case cochée : l’asthme (question complémentaire) n’a pas de case');
    verifier(
      (await p.locator('#phrase-non-coche').innerText()).trim() === 'Les situations non cochées seront considérées comme absentes.',
      'Écran 1 : la phrase « Les situations non cochées seront considérées comme absentes. » est affichée',
    );
    verifier((await p.locator('#question-maladie_chronique .sous-cases').count()) === 0, 'Case non cochée : aucune sous-case');
    await caseSituation(p, 'maladie_chronique').check();
    await p.locator('#question-maladie_chronique .sous-cases #case-diabete').waitFor();
    verifier(await p.locator('#question-maladie_chronique .sous-cases #case-diabete').isVisible(), 'Case « Maladie chronique » cochée : la sous-case « Diabète » apparaît dessous');
    await caseSituation(p, 'diabete').check();
    // Libellé long et exemples : petit texte relié à la case (aria-describedby), affiché au focus.
    const decrit = await caseSituation(p, 'diabete').getAttribute('aria-describedby');
    verifier(!!decrit && ((await p.locator(`[id="${decrit}"]`).textContent()) ?? '').trim().length > 0, 'Case : la question complète est reliée par aria-describedby');
    const nonCochees = await p
      .locator('.ecran-qui .bloc-cases:not(.bloc-protege) li[data-concept]')
      .evaluateAll((ls) => ls.filter((l) => !l.querySelector(':scope > label input')?.checked && !l.querySelector(':scope > label input')?.disabled).map((l) => l.dataset.concept));
    // Antécédents (anciennement « Déjà protégé contre ») : pastilles dans les lignes de « Vaccins déjà reçus ».
    const protections = await p.locator('.ecran-qui .bloc-recus li[data-concept]').evaluateAll((ls) => ls.map((l) => l.dataset.concept));
    verifier(protections.length > 0, `Écran 1 : antécédents dans les lignes de vaccins reçus (${protections.join(', ')})`);
    await voirPlan(p);
    await onglet(p, 'Synthèse');
    const profilSynthese = p.locator('.vue-synthese .profil-synthese');
    await profilSynthese.waitFor();
    const valeur = async (dt) => {
      const d = profilSynthese.locator('div', { has: p.locator('dt', { hasText: new RegExp(`^${dt}$`) }) }).locator('dd');
      return (await d.count()) ? (await d.innerText()).split(' · ').map((x) => x.trim()) : [];
    };
    const absents = await valeur('Absent');
    const presents = await valeur('Présent');
    const manquants = nonCochees.filter((c) => !absents.includes(vocMoteur.libelle(c)));
    verifier(nonCochees.length > 5 && manquants.length === 0, `« Voir les vaccins » : les ${nonCochees.length} cases non cochées sont enregistrées « Non » ${manquants.join(', ')}`);
    verifier(
      ['maladie_chronique', 'diabete'].every((c) => presents.includes(vocMoteur.libelle(c)) && !absents.includes(vocMoteur.libelle(c))),
      '« Voir les vaccins » : les cases cochées restent « Oui »',
    );
    verifier(
      protections.every((c) => !absents.includes(vocMoteur.libelle(c))),
      `« Déjà protégé contre » non coché : reste inconnu, jamais « Non » (${protections.join(', ')})`,
    );
    verifier(
      !absents.includes(vocMoteur.libelle('asthme')) && !presents.includes(vocMoteur.libelle('asthme')),
      'Question complémentaire (asthme) : laissée sans réponse',
    );
    await onglet(p, 'Vaccins');
    // Retour à l’écran 1 : décocher une case retire ses sous-cases cochées.
    await modifierProfil(p);
    verifier(await caseSituation(p, 'diabete').isChecked(), 'Retour à l’écran 1 : « Diabète » est toujours coché');
    await caseSituation(p, 'maladie_chronique').uncheck();
    await p.waitForTimeout(100);
    verifier((await caseSituation(p, 'diabete').count()) === 0, 'Décocher « Maladie chronique » retire la sous-case « Diabète »');
    verifier((await p.locator('.alerte-contradiction').count()) === 0, 'Cases : aucune contradiction créée');
    verifier(q.erreurs.length === 0, `Aucune erreur dans la console ${q.erreurs.join(' | ')}`);
    await confidentialite(p, 'Parcours 9', q.journal);
    await q.contexte.close();
  }

  /* ---------------- v5 (lot F) : semaines de grossesse, non-régression « 28 » devenu « 2 » ---------------- */
  console.log('Parcours 10 bis — semaines de grossesse : saisir « 28 », le dcaT suit');
  {
    const g = await nouvellePage({ viewport: { width: 1366, height: 900 } });
    const p = g.page;
    await p.goto(BASE + '/');
    await etapeProfil(p).waitFor();
    await p.locator('#age-valeur').fill('30');
    await choisirUnite(p, 'ans');
    await caseSituation(p, 'grossesse').check();
    const champ = p.locator('#semaines-grossesse');
    await champ.click();
    // Frappe lente, chiffre par chiffre : le champ ne doit pas être remplacé entre « 2 » et « 8 ».
    await champ.pressSequentially('28', { delay: 250 });
    verifier((await champ.inputValue()) === '28', `Semaines : « 28 » reste « 28 » pendant la saisie (${await champ.inputValue()})`);
    await champ.press('Tab');
    await p.waitForTimeout(150);
    verifier((await champ.inputValue()) === '28', `Semaines : « 28 » conservé après la sortie du champ (${await champ.inputValue()})`);
    await voirPlan(p);
    verifier(/Enceinte de 28 semaines/.test(await p.locator('.resume-profil').innerText()), 'Semaines : l’en-tête du plan dit « Enceinte de 28 semaines »');
    const dcat = rangeePlan(p, 'dcat-dt');
    const quand = (await dcat.count()) === 1 ? (await dcat.locator('.fait-quand').innerText()).replace(/\s+/g, ' ') : '';
    verifier(/^À administrer aujourd’hui/.test(quand) && (await p.locator('#donner-dcat-dt').isEnabled()), `Semaines : à 28 semaines, le dcaT est « À administrer aujourd’hui » (${quand})`);
    // Contre-épreuve : à 20 semaines, le dcaT n’est pas possible aujourd’hui (date affichée, case désactivée).
    await modifierProfil(p);
    await p.locator('#semaines-grossesse').fill('20');
    await voirPlan(p);
    const quand20 = (await rangeePlan(p, 'dcat-dt').locator('.fait-quand').innerText()).replace(/\s+/g, ' ');
    verifier(/^Dû à partir du /.test(quand20) && (await p.locator('#donner-dcat-dt').isDisabled()), `Semaines : à 20 semaines, le dcaT est « Dû à partir du … », non cochable aujourd’hui (${quand20})`);
    verifier(g.erreurs.length === 0, `Aucune erreur dans la console ${g.erreurs.join(' | ')}`);
    await g.contexte.close();
  }

  /* ---------------- Grossesse de 28 semaines (cible ≤ 5 actions) ---------------- */
  console.log('Parcours 10 — 30 ans, enceinte de 28 semaines → plan vaccinal et les deux PDF');
  {
    const g = await nouvellePage({ viewport: { width: 1366, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] });
    const p = g.page;
    await p.goto(BASE + '/');
    await etapeProfil(p).waitFor();
    let actions = 0;
    const action = async (f) => {
      actions++;
      await f();
    };
    const debut = Date.now();
    await action(() => p.locator('#age-valeur').fill('30 ans'));
    await action(() => caseSituation(p, 'grossesse').check());
    verifier(await caseSituation(p, 'grossesse').isChecked(), 'Case « Enceinte » : la grossesse est répondue Oui');
    // Le champ des semaines remplace les questions « 2e ou 3e trimestre » et « 32e à 36e semaine ».
    verifier(
      (await p.locator('#question-grossesse_13_semaines_plus, #question-grossesse_32_36_semaines').count()) === 0,
      'Écran 1 : aucune case « trimestre » ni « 32e à 36e semaine » (remplacées par le champ des semaines)',
    );
    verifier(await p.locator('#question-grossesse .sous-cases #semaines-grossesse').isVisible(), 'Écran 1 : champ « Semaines de grossesse » sous la case « Enceinte »');
    await action(() => p.locator('#semaines-grossesse').fill('28'));
    await action(() => voirPlan(p));
    const actionsPlan = actions;

    const dcat = rangeePlan(p, 'dcat-dt');
    const inf = rangeePlan(p, 'inf-injectable');
    const quandDcat = (await dcat.count()) === 1 ? (await dcat.locator('.fait-quand').innerText()).replace(/\s+/g, ' ') : '';
    verifier(/^À administrer aujourd’hui/.test(quandDcat), `Plan : à 28 semaines (sortie du champ en cliquant « Voir les vaccins »), le dcaT est « À administrer aujourd’hui » (${quandDcat})`);
    verifier(
      (await inf.count()) === 1 && /grossesse|trimestre/i.test(await inf.locator('.ligne-2').innerText()),
      'Plan : influenza (Inf injectable) listé, relié à la grossesse (2e ou 3e trimestre déduit des 28 semaines)',
    );
    verifier((await p.locator('.vue-plan .champ-semaines').count()) === 0, 'Plan : semaines connues, le champ n’est pas redemandé dans le plan');

    // Vaccins vivants et VPH : jamais « À faire » ni « dès aujourd’hui » pendant la grossesse; sinon sous « Après la grossesse ».
    const aFaire = groupesAFaire(p);
    let presentsApres = 0;
    for (const { id, sigle } of REPORTES_GROSSESSE) {
      const r = rangeePlan(p, id);
      const n = await r.count();
      verifier((await aFaire.locator(`#plan-${id}`).count()) === 0, `Grossesse : ${sigle} n’est pas dans « À faire »`);
      const texte = n ? ((await r.textContent()) ?? '').replace(/\s+/g, ' ') : '';
      verifier(!/aujourd’hui|à partir du/i.test(texte), `Grossesse : ${sigle} n’est proposé ni aujourd’hui ni à une date (${texte.slice(0, 120) || 'absent du plan'})`);
      verifier(!ADMINISTRER.test(texte), `Grossesse : ${sigle} n’est jamais « à administrer » ni « dû »`);
      verifier(
        (await p.locator(`#donner-${id}`).count()) === 0 || (await p.locator(`#donner-${id}`).isDisabled()),
        `Grossesse : ${sigle} ne peut pas être coché « donné aujourd’hui »`,
      );
      if (n) {
        presentsApres++;
        verifier(
          (await p.locator('.vue-plan details.groupe-plan.statut-reporte', { has: p.locator(`#plan-${id}`) }).count()) === 1,
          `Grossesse : ${sigle} figure sous « Après la grossesse »`,
        );
      }
    }
    verifier(presentsApres > 0 && /Après la grossesse/.test(await p.locator('#plan-reporte').innerText()), `Grossesse : un groupe « Après la grossesse » est affiché (${presentsApres} vaccin(s))`);
    // « Tout sélectionner » : jamais VPH, RRO ni Var parmi les vaccins donnés aujourd’hui.
    await p.getByRole('button', { name: 'Tout sélectionner' }).click();
    const donnesGrossesse = await p.locator('.vue-plan input[id^="donner-"]:checked').evaluateAll((a) => a.map((i) => i.id.replace('donner-', '')));
    verifier(
      donnesGrossesse.length > 0 && donnesGrossesse.every((id) => !REPORTES_GROSSESSE.some((x) => x.id === id)),
      `Grossesse, « Tout sélectionner » : ni VPH, ni RRO, ni Var donnés aujourd’hui (${donnesGrossesse.join(', ')})`,
    );
    const calendrierGrossesse = (await p.locator('.calendrier-suggere').textContent()) ?? '';
    verifier(!/\b(VPH|RRO|Var|Rougeole|Varicelle|papillome)\b/i.test(calendrierGrossesse), 'Grossesse : le calendrier suggéré ne propose ni VPH, ni RRO, ni Var');
    await p.getByRole('button', { name: 'Tout désélectionner' }).click();
    const textePlan = await p.locator('.vue-plan').innerText();
    verifier(formulationsInterdites(textePlan).length === 0, `Plan : aucune formulation interdite ${formulationsInterdites(textePlan).join(' | ')}`);
    const malPlaces = await administrerMalPlace(p);
    verifier(malPlaces.length === 0, `Grossesse : « à administrer » / « dû » jamais sur un élément à préciser, à vérifier ou reporté ${malPlaces.join(' | ')}`);
    await toutEstVisible(p, 'Grossesse 28 semaines');
    await p.screenshot({ path: 'captures/10-plan-grossesse.png', fullPage: true });

    // PDF « Dossier clinique ».
    actions++;
    const clinique = await exporterPdf(p, 'clinique', 'captures/10-plan-grossesse.pdf');
    verifier(clinique.imprime, 'PDF dossier clinique : menu « Dossier clinique » lance l’impression');
    verifier(clinique.visible, 'PDF dossier clinique : la synthèse est rendue pour l’impression');
    verifier(/dcaT/.test(clinique.texte) && /Inf injectable/.test(clinique.texte) && /Plan vaccinal/i.test(clinique.texte), 'PDF dossier clinique : le plan vaccinal (dcaT, Inf injectable) est dans le document');
    verifier(formulationsInterdites(clinique.texte).length === 0, `PDF dossier clinique : aucune formulation interdite ${formulationsInterdites(clinique.texte).join(' | ')}`);
    verifier(clinique.pdf.length > 10000 && clinique.pdf.subarray(0, 5).toString() === '%PDF-', `PDF dossier clinique généré (${clinique.pdf.length} octets, ${clinique.pages} pages)`);
    // PDF « Plan pour la personne ».
    const personne = await exporterPdf(p, 'personne', 'captures/10-plan-grossesse-personne.pdf');
    verifier(personne.imprime && personne.visible, 'PDF pour la personne : le bouton principal « Imprimer / PDF pour la personne » lance l’impression du plan simplifié');
    verifier(/Votre plan vaccinal/.test(personne.texte) && /dcaT/.test(personne.texte), 'PDF pour la personne : titre « Votre plan vaccinal » et dcaT');
    verifier(!/https?:\/\/|msss\.gouv|Code [GRA]\b/.test(personne.texte), 'PDF pour la personne : ni adresse web ni code G/R/A');
    verifier(formulationsInterdites(personne.texte).length === 0, `PDF pour la personne : aucune formulation interdite ${formulationsInterdites(personne.texte).join(' | ')}`);
    verifier(personne.pages === 1, `PDF pour la personne : tient sur 1 page pour le cas grossesse (${personne.pages} page(s))`);
    verifier(
      /Vaccins reçus/.test(personne.texte) && /À administrer — gratuit \(G\)/.test(personne.texte) && /Outil d’aide à la décision selon le PIQ/.test(personne.texte),
      'PDF pour la personne : données de base, vaccins reçus, groupes du PIQ et mention de prudence',
    );
    for (const { sigle } of REPORTES_GROSSESSE)
      verifier(lignesSigle(personne.lignes, sigle).every((l) => !ADMINISTRER.test(l.join(' '))), `PDF pour la personne : ${sigle} jamais « à administrer » pendant la grossesse`);
    for (const { sigle } of REPORTES_GROSSESSE) {
      for (const [nom, doc, apres] of [
        ['dossier clinique', clinique, /Après la grossesse/],
        ['pour la personne', personne, /Après l’accouchement/],
      ]) {
        const lignes = lignesSigle(doc.lignes, sigle);
        verifier(
          lignes.every((l) => !/dès aujourd’hui|à partir du|À faire/i.test(l.slice(1).join(' ')) && apres.test(l.join(' '))),
          `PDF ${nom} : ${sigle} jamais « À faire » ni « dès aujourd’hui »${lignes.length ? ', reporté après la grossesse' : ' (absent)'} ${lignes.map((l) => l.join(' | ')).join(' ¦ ')}`,
        );
      }
    }
    const duree = Date.now() - debut;
    const noteGrossesse = await copier(p);
    verifierNote(noteGrossesse, 'Copier (grossesse)', '30 ans');
    verifier(/^Profil : 30 ans, femme, enceinte de 28 semaines/m.test(noteGrossesse), `Copier (grossesse) : « femme » déduit de la grossesse (${noteGrossesse.split('\n').find((l) => l.startsWith('Profil')) ?? ''})`);

    // Même grossesse, sans carnet : la conduite « statut non prouvé » ajoute RRO et Var (calendrier des adultes);
    // pendant la grossesse, ils restent « Après la grossesse », à l’écran et dans les deux PDF.
    await p.locator('.historique-plan .interrupteur').click();
    await p.waitForTimeout(150);
    for (const { id, sigle } of REPORTES_GROSSESSE.filter((x) => x.id === 'rro' || x.id === 'var')) {
      verifier(
        (await p.locator('.vue-plan details.groupe-plan.statut-reporte', { has: p.locator(`#plan-${id}`) }).count()) === 1 &&
          (await aFaire.locator(`#plan-${id}`).count()) === 0,
        `Grossesse sans carnet : ${sigle} (statut non prouvé) reste sous « Après la grossesse », jamais « À faire »`,
      );
    }
    const cliniqueSansCarnet = await exporterPdf(p, 'clinique', 'captures/10-plan-grossesse-sans-carnet.pdf');
    const personneSansCarnet = await exporterPdf(p, 'personne', 'captures/10-plan-grossesse-sans-carnet-personne.pdf');
    for (const { sigle } of REPORTES_GROSSESSE) {
      for (const [nom, doc, apres] of [
        ['dossier clinique', cliniqueSansCarnet, /Après la grossesse/],
        ['pour la personne', personneSansCarnet, /Après l’accouchement/],
      ]) {
        const lignes = lignesSigle(doc.lignes, sigle);
        verifier(
          lignes.every((l) => !/dès aujourd’hui|à partir du|À faire/i.test(l.slice(1).join(' ')) && apres.test(l.join(' '))),
          `PDF ${nom}, sans carnet : ${sigle} jamais « À faire » ni « dès aujourd’hui »${lignes.length ? ', reporté après la grossesse' : ' (absent)'}`,
        );
      }
    }
    verifier(
      lignesSigle(personneSansCarnet.lignes, 'RRO').length === 1 && lignesSigle(personneSansCarnet.lignes, 'Var').length === 1,
      'PDF pour la personne, sans carnet : RRO et Var y figurent (après l’accouchement)',
    );

    verifier(
      actionsPlan <= 5,
      `Grossesse : 30 ans + 28 semaines → plan affiché en ${actionsPlan} actions, cible ≤ 5 (${actions} avec l’export PDF, ${Math.round(duree / 100) / 10} s)`,
    );
    verifier(duree < 30000, `Grossesse : plan exporté en moins de 30 s (${Math.round(duree / 100) / 10} s)`);
    verifier(new URL(p.url()).pathname === '/' && !new URL(p.url()).search && !new URL(p.url()).hash, 'Grossesse : aucune donnée de profil dans l’URL');
    verifier(g.erreurs.length === 0, `Aucune erreur dans la console ${g.erreurs.join(' | ')}`);
    await confidentialite(p, 'Parcours 10', g.journal);
    await g.contexte.close();
  }

  /* ---------------- Garantie : chaque question essentielle du moteur a sa case (4 cas de référence) ---------------- */
  console.log('Parcours 10 ter — écran 1 : chaque question essentielle du moteur a sa case, sous-cases sous la case cochée (4 cas)');
  for (const cas of [
    { nom: '30 ans enceinte de 28 semaines', valeur: 30, unite: 'ans', cocher: ['grossesse'], semaines: 28 },
    { nom: '67 ans diabète', valeur: 67, unite: 'ans', cocher: ['maladie_chronique', 'diabete'] },
    { nom: 'bébé de 2 mois', valeur: 2, unite: 'mois', cocher: [] },
    { nom: '45 ans travailleuse de la santé sans carnet', valeur: 45, unite: 'ans', cocher: ['travail_milieu_risque', 'travailleur_sante'], sansCarnet: true },
  ]) {
    const q = await nouvellePage();
    const p = q.page;
    await p.goto(BASE + '/');
    await etapeProfil(p).waitFor();
    await p.locator('#age-valeur').fill(`${cas.valeur} ${cas.unite}`);
    await p.locator('.tuile-case').first().waitFor();
    for (const c of cas.cocher) await caseSituation(p, c).check();
    if (cas.semaines) await p.locator('#semaines-grossesse').fill(String(cas.semaines));
    if (cas.sansCarnet) await p.locator('.case-carnet input').check();
    await p.waitForTimeout(150);
    const concepts = Object.fromEntries(cas.cocher.map((c) => [c, 'present']));
    if (cas.semaines) Object.assign(concepts, moteurQuestions.deductionsSemaines(cas.semaines));
    const attendues = casesAttendues(cas.valeur, cas.unite, concepts, { sansCarnet: cas.sansCarnet });
    const affichees = new Map(
      (
        await p.locator('.ecran-qui li[data-concept]').evaluateAll((ls) =>
          ls.filter((l) => l.offsetParent !== null).map((l) => [l.dataset.concept, l.parentElement?.closest('li[data-concept]')?.dataset.concept ?? null]),
        )
      ).map(([c, parent]) => [c, parent]),
    );
    const manquantes = attendues.filter((x) => !affichees.has(x.concept));
    const malPlacees = attendues.filter((x) => affichees.has(x.concept) && affichees.get(x.concept) !== x.parent);
    verifier(
      attendues.length > 0 && manquantes.length === 0,
      `Écran 1 (${cas.nom}) : les ${attendues.length} questions essentielles du moteur ont leur case ${manquantes.map((x) => x.concept).join(', ')}`,
    );
    verifier(
      malPlacees.length === 0 && attendues.filter((x) => x.parent).every((x) => cas.cocher.includes(x.parent)),
      `Écran 1 (${cas.nom}) : les sous-questions essentielles sont sous la case cochée (${attendues.filter((x) => x.parent).map((x) => `${x.parent} › ${x.concept}`).join(', ') || 'aucune'}) ${malPlacees.map((x) => x.concept).join(', ')}`,
    );
    const racinesSituations = await p.locator('.ecran-qui .bloc-cases:not(.bloc-protege) > .grille-cases > li[data-concept]').count();
    verifier(racinesSituations > 0 && racinesSituations <= 10, `Écran 1 (${cas.nom}) : ${racinesSituations} cases principales (au plus 10)`);
    const longs = await p.locator('.ecran-qui .bloc-cases .libelle-case').evaluateAll((a) => a.map((x) => x.textContent.trim()).filter((t) => t.split(/\s+/).length > 5));
    verifier(longs.length === 0, `Écran 1 (${cas.nom}) : libellés de cases courts ${longs.join(' | ')}`);
    verifier(q.erreurs.length === 0, `Aucune erreur dans la console ${q.erreurs.join(' | ')}`);
    await q.contexte.close();
  }

  console.log('Parcours 10 quater — bébé de 2 mois : pas d’HB ni de Hib séparés; « Tout sélectionner » → prochaine visite à 4 mois');
  {
    const b = await nouvellePage({ viewport: { width: 1366, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] });
    const p = b.page;
    await p.goto(BASE + '/');
    await etapeProfil(p).waitFor();
    await p.locator('#age-valeur').fill('2');
    await choisirUnite(p, 'mois');
    await voirPlan(p);
    const aFaire = groupesAFaire(p);
    verifier((await rangeePlan(p, 'dcat-hb-vpi-hib').count()) === 1 && (await aFaire.locator('#plan-dcat-hb-vpi-hib').count()) === 1, 'Bébé : DCaT-HB-VPI-Hib à faire');
    const titreHexa = ((await rangeePlan(p, 'dcat-hb-vpi-hib').locator('.nom-courant').textContent()) ?? '').replace(/\s+/g, ' ');
    verifier(/^Diphtérie, coqueluche… \(DCaT-HB-VPI-Hib\)/.test(titreHexa), `Bébé : nom long raccourci avec « … » et le sigle (${titreHexa.slice(0, 80)})`);
    verifier(
      /Inclut aussi[^.]*\bHB\b[^.]*\bHib\b/.test((await rangeePlan(p, 'dcat-hb-vpi-hib').textContent()) ?? ''),
      'Bébé : la rangée DCaT-HB-VPI-Hib indique qu’elle inclut HB et Hib (ne pas les donner séparément)',
    );
    const possibles = await aFaire.locator('input[id^="donner-"]:not([disabled])').count();
    const nomsPossibles = await aFaire
      .locator('li.rangee-plan', { has: p.locator('input[id^="donner-"]:not([disabled])') })
      .evaluateAll((ls) => ls.map((l) => l.querySelector('.nom-courant')?.childNodes[0]?.textContent?.trim()));
    const avantSelection = await p.locator('.visites-suggerees .dose-visite strong').allTextContents();
    verifier(
      avantSelection.every((n) => !nomsPossibles.some((x) => x && (x === n.trim() || x.startsWith(n.trim())))) && !/DCaT-HB-VPI-Hib|Pneumocoque|Rotavirus/.test(avantSelection.join(' ')),
      `Bébé : sans vaccin coché, le calendrier ne date aucune dose suivante des vaccins possibles aujourd’hui (${avantSelection.join(', ') || 'aucune visite'})`,
    );
    verifier(possibles > 0 && (await aFaire.locator('input[id^="donner-"]:checked').count()) === 0, `Bébé : ${possibles} vaccins « À administrer aujourd’hui », aucun pré-coché`);
    await toutEstVisible(p, 'Bébé de 2 mois');
    await p.getByRole('button', { name: 'Tout sélectionner' }).click();
    verifier((await aFaire.locator('input[id^="donner-"]:checked').count()) === possibles, 'Bébé : « Tout sélectionner » coche tous les vaccins possibles aujourd’hui');
    const ref = aujourdhuiQuebec();
    const naissance = moinsMois(ref, 2);
    const visites = p.locator('.visites-suggerees > li');
    const dates = await visites.evaluateAll((ls) => ls.map((l) => l.dataset.date));
    const attendues = [moinsMois(naissance, -4), moinsMois(naissance, -12)];
    verifier(dates[0] === attendues[0], `Bébé, tout sélectionné : prochaine visite au repère de 4 mois, le ${dateAbregee(attendues[0])} (affiché : ${dates.map(dateAbregee).join(', ')})`);
    verifier(dates.includes(attendues[1]), `Bébé, tout sélectionné : visite au repère de 1 an (${dateAbregee(attendues[1])})`);
    verifier(dates.length > 0 && dates.every((d) => d > ref), 'Bébé : aucune date passée ni d’aujourd’hui dans les prochaines visites');
    verifier(
      (await visites.first().locator('.date-visite').innerText()).trim() === `à partir du ${dateAbregee(attendues[0])}`,
      `Bébé : la visite est datée « à partir du ${dateAbregee(attendues[0])} »`,
    );
    const nomsVisites = await p.locator('.visites-suggerees .dose-visite strong').allTextContents();
    verifier(
      nomsVisites.length > 0 && nomsVisites.every((n) => !/^(HB|Hib|Hépatite B|Hæmophilus influenzæ de type b)$/.test(n.trim())),
      `Bébé : aucune dose d’HB ni de Hib séparée dans les prochaines visites (${[...new Set(nomsVisites)].join(', ')})`,
    );
    const note = await copier(p);
    verifierNote(note, 'Copier (bébé)', '2 mois');
    verifier(
      /^Administrés aujourd’hui : /m.test(note) && /^Prochaines doses :/m.test(note) && note.includes(`à partir du ${dateAbregee(attendues[0])}`),
      'Copier (bébé) : la note contient « Administrés aujourd’hui » puis « Prochaines doses » (4 mois)',
    );
    verifier(!/femme/i.test(note), 'Copier (bébé) : aucun sexe inventé dans la note');
    const personne = await exporterPdf(p, 'personne', 'captures/10-bebe-personne.pdf');
    verifier(/Donnés aujourd’hui/.test(personne.texte) && /Prochaines doses/.test(personne.texte), 'PDF pour la personne (bébé) : vaccins donnés aujourd’hui et prochaines doses');
    verifier(personne.pages === 1, `PDF pour la personne (bébé) : 1 page (${personne.pages})`);
    verifier(formulationsInterdites(personne.texte).length === 0, `PDF pour la personne (bébé) : aucune formulation interdite ${formulationsInterdites(personne.texte).join(' | ')}`);
    const textePlan = (await p.locator('.vue-plan').textContent()) ?? '';
    verifier(formulationsInterdites(textePlan).length === 0, `Bébé : aucune formulation interdite dans le plan ${formulationsInterdites(textePlan).join(' | ')}`);
    verifier(b.erreurs.length === 0, `Aucune erreur dans la console ${b.erreurs.join(' | ')}`);
    await confidentialite(p, 'Parcours 10 quater', b.journal);
    await b.contexte.close();
  }

  console.log('Parcours 10 quinquies — préposée de 45 ans en CHSLD, sans carnet : RRO et dcaT à faire, statut non prouvé');
  {
    const c = await nouvellePage();
    const p = c.page;
    await p.goto(BASE + '/');
    await etapeProfil(p).waitFor();
    await p.locator('#age-valeur').fill('45');
    await choisirUnite(p, 'ans');
    await caseSituation(p, 'travail_milieu_risque').check();
    await caseSituation(p, 'travailleur_sante').check();
    await p.locator('.case-carnet input').check();
    verifier(
      (await p.locator('.bloc-recus .liste-recus').count()) === 0 && (await p.locator('.bloc-recus .phrase-sans-carnet').isVisible()),
      'Écran 1, « Pas de carnet / inconnu » : la liste des vaccins reçus est remplacée par une phrase',
    );
    await voirPlan(p);
    verifier(/Sans carnet/.test(await p.locator('.resume-profil').innerText()), 'Sans carnet : l’en-tête du plan le dit');
    verifier(/Amorcer la vaccination/.test(await p.locator('.amorcer-plan').innerText()), 'Sans carnet : « Amorcer la vaccination selon le PIQ » en tête du plan');
    const aFaire = groupesAFaire(p);
    for (const [id, sigle] of [
      ['rro', 'RRO'],
      ['dcat-dt', 'dcaT'],
    ]) {
      const r = rangeePlan(p, id);
      verifier((await aFaire.locator(`#plan-${id}`).count()) === 1, `Sans carnet : ${sigle} figure à faire`);
      const motif = (await r.count()) ? ((await r.locator('.fait-pourquoi').textContent()) ?? '').replace(/\s+/g, ' ') : '';
      verifier(/statut vaccinal non prouvé/i.test(motif), `Sans carnet : ${sigle} avec le motif « statut vaccinal non prouvé » (${motif.trim()})`);
    }
    verifier(!/Vérifier le carnet/.test(await aFaire.allInnerTexts().then((t) => t.join(' '))), 'Sans carnet : aucune ligne à faire ne demande de « vérifier le carnet »');
    await toutEstVisible(p, 'Sans carnet, 45 ans');
    verifier((await administrerMalPlace(p)).length === 0, 'Sans carnet : « à administrer » / « dû » jamais sur un élément à préciser, à vérifier ou reporté');
    // Détails du RRO (ajouté par la conduite du PIQ, sans produit du moteur) : le tiroir s’ouvre et cite le PIQ.
    await rangeePlan(p, 'rro').getByRole('button', { name: /Détails/ }).click();
    const t = p.locator('dialog.tiroir[open]');
    await t.waitFor();
    verifier(/Statut vaccinal non prouvé/i.test(await t.innerText()), 'Sans carnet : le tiroir du RRO s’ouvre et donne le motif du PIQ');
    await fermerTiroir(p);
    const noteSansCarnet = await copier(p);
    verifierNote(noteSansCarnet, 'Copier (sans carnet)', '45 ans');
    verifier(/^Vaccins reçus : historique inconnu/m.test(noteSansCarnet), 'Copier (sans carnet) : « Vaccins reçus : historique inconnu »');
    const personneSansCarnet = await exporterPdf(p, 'personne', 'captures/10-sans-carnet-personne.pdf');
    verifier(personneSansCarnet.pages === 1, `PDF pour la personne (sans carnet) : 1 page (${personneSansCarnet.pages})`);
    verifier(c.erreurs.length === 0, `Aucune erreur dans la console ${c.erreurs.join(' | ')}`);
    await confidentialite(p, 'Parcours 10 quinquies', c.journal);
    await c.contexte.close();
  }

  console.log('Parcours 10 sexies — recherche « tabac » : information du PIQ, avec sa référence');
  {
    const f = await nouvellePage();
    const p = f.page;
    await p.goto(BASE + '/');
    await etapeProfil(p).waitFor();
    await p.locator('#age-valeur').fill('67 ans');
    await autreSituation(p);
    await p.locator('#recherche-concept').fill('tabac');
    const info = p.locator('.info-condition', { hasText: 'Tabagisme' });
    await info.waitFor();
    verifier(
      (await info.innerText()).includes('Le tabagisme n’est pas, à lui seul, une indication de vaccination dans le PIQ'),
      '« tabac » : « Le tabagisme n’est pas, à lui seul, une indication de vaccination dans le PIQ »',
    );
    const ref = info.getByRole('link', { name: /Texte du PIQ/ });
    verifier(
      (await ref.count()) === 1 && /\/passages\/piq-vaccins__hb-vaccin-contre-l-hepatite-b~18$/.test(decodeURIComponent(await ref.getAttribute('href'))),
      `« tabac » : référence au passage du PIQ cité (${await ref.textContent().catch(() => '')})`,
    );
    verifier((await p.locator('#liste-concepts').getByText('Aucune condition ne correspond').count()) === 0, '« tabac » : plus de « Aucune condition ne correspond »');
    await p.locator('#recherche-concept').fill('zona');
    const zona = p.locator('.info-condition', { hasText: 'Zona-SU' });
    await zona.waitFor();
    await zona.getByRole('button', { name: /Ajouter Zona-SU au plan/ }).click();
    verifier(/ajouté au plan/.test(await zona.getByRole('button').innerText()), '« zona » : l’action « Ajouter Zona-SU au plan » est faite');
    verifier(f.erreurs.length === 0, `Aucune erreur dans la console ${f.erreurs.join(' | ')}`);
    await f.contexte.close();
  }

  /* ---------------- Vaccins reçus (écran 1), groupes G / R / A, puis administrés aujourd’hui ---------------- */
  console.log('Parcours 11 — 67 ans, diabète : zona 1 dose saisi à l’écran 1, groupes G / R / A, grippe et zona administrés aujourd’hui');
  {
    const v = await nouvellePage({ viewport: { width: 1366, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] });
    const p = v.page;
    await p.goto(BASE + '/');
    await etapeProfil(p).waitFor();
    await p.locator('#age-valeur').fill('67');
    await choisirUnite(p, 'ans');
    await caseSituation(p, 'maladie_chronique').check();
    await caseSituation(p, 'diabete').check();
    // « Vaccins déjà reçus » sur le même écran : zona, 1 dose, il y a 11 mois.
    const ref = aujourdhuiQuebec();
    const derniere = moinsMois(ref, 11);
    const ligneZona = p.locator('.bloc-recus .ligne-recu[data-produit="zona-su"]');
    verifier((await ligneZona.count()) === 1, 'Écran 1 : « Vaccins déjà reçus » propose une ligne Zona (67 ans, diabète)');
    verifier((await dosesDeclarees(p, 'zona-su')) === '0', 'Écran 1 : doses de zona à 0 par défaut');
    verifier((await p.locator('#hist-zona-su-date').count()) === 0, 'Écran 1 : sans dose, pas de champ de date');
    await p.locator('#hist-zona-su-dose-1').click();
    verifier((await dosesDeclarees(p, 'zona-su')) === '1', 'Écran 1 : le bouton « 1 » inscrit 1 dose de zona');
    verifier(await p.locator('#hist-zona-su-date').isVisible(), 'Écran 1 : « Dernière dose » apparaît sous la ligne dès la 1re dose, sans clic supplémentaire');
    await p.locator('#hist-zona-su-date').fill(derniere);
    await voirPlan(p);
    verifier(
      /^67 ans · Diabète · 1 vaccin reçu$/.test(((await p.locator('.resume-profil .texte-resume').textContent()) ?? '').trim()),
      `En-tête : « 67 ans · Diabète · 1 vaccin reçu — Modifier » (${await p.locator('.resume-profil .texte-resume').textContent()})`,
    );
    const zona = rangeePlan(p, 'zona-su');
    verifier((await zona.count()) === 1, 'Résultat : Zona figure dans le plan (67 ans, diabète)');
    verifier(/^Zona — 2e dose/.test(((await zona.locator('.nom-courant').textContent()) ?? '').trim()), `Résultat : « Zona — 2e dose » (${await zona.locator('.nom-courant').textContent()})`);
    verifier(
      (await zona.locator('select').count()) === 0 &&
        (await zona.locator('.choix-produit [role="radio"]').allInnerTexts()).join('|') === 'Shingrix' &&
        (await zona.locator('.choix-produit [role="radio"]').getAttribute('aria-checked')) === 'true' &&
        /\d+ doses?/.test(await zona.locator('.posologie-produit').innerText()),
      'Résultat : produit unique (Shingrix) présélectionné en pastille, posologie affichée, sans sélecteur',
    );
    verifier((await zona.locator('.lien-recu').count()) === 0, 'Résultat : « Déjà reçu… » n’est plus dans la liste principale');
    // Trois groupes selon la lettre du PIQ.
    const titres = await groupesAFaire(p).locator('.titre-categorie').allInnerTexts();
    const t = titres.map((x) => x.replace(/\s*\d+\s*$/, '').trim());
    verifier(
      t[0] === 'À administrer — gratuit (G)' && t.includes('Recommandé, non gratuit (R)') && t.includes('Autorisé, non gratuit (A)') && t.indexOf('Recommandé, non gratuit (R)') < t.indexOf('Autorisé, non gratuit (A)'),
      `Groupes G / R / A présents et ordonnés (${t.join(' | ')})`,
    );
    verifier(
      (await p.locator('.groupe-categorie.categorie-A').evaluate((el) => el.tagName === 'SECTION' && el.classList.contains('leger'))) &&
        (await p.locator('.groupe-categorie.categorie-A .rangee-plan').first().isVisible()),
      '« Autorisé, non gratuit (A) » : jamais replié, en dernier, style plus léger',
    );
    const resume = ((await p.locator('.resume-vaccins').textContent()) ?? '').trim();
    verifier(/^\d+ vaccins? à administrer \(.*(du calendrier|selon la situation).*\)/.test(resume) && /recommandé/.test(resume) && /autorisé/.test(resume), `Ligne de résumé en haut (${resume})`);
    verifier(/Selon la situation : Diabète/.test(await rangeePlan(p, 'inf-injectable').locator('.etiquette-origine').innerText()), 'Grippe : étiquette « Selon la situation : Diabète »');
    await toutEstVisible(p, '67 ans diabète');
    // Situations rares (niveau « complementaire » du questionnaire du moteur) : une ligne explicite, questions repliées.
    const carteRares = p.locator('.vue-plan .carte-preciser');
    const ligneRares = ((await carteRares.locator('.ligne-rares > span').first().textContent().catch(() => '')) ?? '').replace(/\s+/g, ' ');
    verifier(/^\d+ situations? rares? peu(t|vent) ajouter des vaccins — vérifier/.test(ligneRares), `À préciser (67 ans) : « ${ligneRares.trim()} »`);
    verifier(
      (await carteRares.evaluate((el) => el.classList.contains('seulement-rares'))) && (await carteRares.locator('.questions-preciser').first().isHidden()),
      'À préciser (67 ans) : toutes rares → la carte se réduit à la ligne, questions masquées',
    );
    await carteRares.getByRole('button', { name: 'Afficher' }).click();
    verifier(
      (await carteRares.locator('.question-rapide').first().isVisible()) && (await carteRares.getByRole('button', { name: /Oui/ }).count()) > 0,
      'À préciser (67 ans) : « Afficher » déplie les questions Oui/Non',
    );
    await carteRares.getByRole('button', { name: 'Masquer' }).click();

    // Intervalle minimal du PIQ entre les doses 1 et 2 de Zona-SU : 4 semaines; jamais avant la date de référence.
    const attendue = [plusJours(derniere, 28), ref].sort().at(-1);
    const recu = ((await zona.locator('.fait-recu').textContent()) ?? '').replace(/\s+/g, ' ');
    verifier(recu.includes(`1 dose reçue · le ${dateLongue(derniere)}`), `Résultat : « 1 dose reçue · le ${dateLongue(derniere)} » affiché (${recu})`);
    let quandZona = ((await zona.locator('.fait-quand').textContent()) ?? '').trim();
    verifier(
      attendue === ref ? /^À administrer aujourd’hui/.test(quandZona) : quandZona.startsWith(`Dû à partir du ${dateAbregee(attendue)}`),
      `Résultat : dose 2 au plus tôt le ${dateLongue(attendue)} (dernière dose + 4 semaines, pas avant aujourd’hui) — affiché : ${quandZona}`,
    );
    // Tiroir : « Déjà reçu » et rappel du calendrier du produit (toutes les doses).
    await zona.getByRole('button', { name: /Détails/ }).click();
    const tz = p.locator('dialog.tiroir[open]');
    await tz.waitFor();
    verifier(/1 dose reçue/.test(await tz.locator('.section-recu').innerText()) && (await tz.getByRole('button', { name: /Modifier/ }).count()) > 0, 'Tiroir Zona : doses reçues et « Modifier » (ancien « Déjà reçu… »)');
    const calProduit = await tz.locator('.calendrier-produit li').allInnerTexts();
    verifier(calProduit.length >= 2 && /^1re dose/.test(calProduit[0]) && /^2e dose/.test(calProduit[1]), `Tiroir Zona : calendrier du produit, toutes les doses (${calProduit.join(' ; ')})`);
    await fermerTiroir(p);
    let detail = await copier(p, true);
    const blocZona = detail.split('\n- ').find((b) => b.startsWith('Zona-SU')) ?? '';
    verifier(blocZona.includes(`Dose 2 à partir du ${dateLongue(attendue)}`), `Copier le détail complet : dose 2 de Zona-SU (${blocZona.replace(/\s+/g, ' ').slice(0, 400)})`);
    verifier(detail.includes(`Zona-SU : 1 dose reçue · le ${dateLongue(derniere)}`), 'Copier le détail complet : la dose reçue est déclarée');

    // Administrés aujourd’hui : grippe et zona.
    verifier((await p.locator('.vue-plan input[id^="donner-"]:checked').count()) === 0, 'Administré aujourd’hui : aucun vaccin pré-coché');
    await p.locator('#donner-inf-injectable').check();
    await p.locator('#donner-zona-su').check();
    await p.waitForTimeout(150);
    verifier(/Administré aujourd’hui/.test((await zona.locator('.fait-quand').textContent()) ?? ''), 'Zona coché : « Administré aujourd’hui »');
    const calendrier = p.locator('.calendrier-suggere');
    const texteCal = ((await calendrier.textContent()) ?? '').replace(/\s+/g, ' ');
    verifier(/Calendrier de vaccination/.test(texteCal) && /Administré aujourd’hui : Grippe, Zona \(Shingrix\)/.test(texteCal), `Calendrier : « Administré aujourd’hui : Grippe, Zona (Shingrix) » (${texteCal.slice(0, 140)})`);
    const datesVisites = await p.locator('.visites-suggerees > li').evaluateAll((ls) => ls.map((l) => l.dataset.date));
    const nomsVisites = await p.locator('.visites-suggerees .dose-visite strong').allTextContents();
    verifier(datesVisites.every((d) => d > ref), `Calendrier : aucune date passée (${datesVisites.join(', ') || 'aucune visite'})`);
    verifier(
      nomsVisites.every((n) => !/^(Zona|Grippe)/.test(n.trim())),
      `Calendrier cohérent : série de zona complète et grippe annuelle, aucune nouvelle dose de zona ni de grippe (${nomsVisites.join(', ') || 'aucune'})`,
    );
    const restants = await p.locator('.vue-plan input[id^="donner-"]:not([disabled]):not(:checked)').evaluateAll((a) => a.map((i) => i.id.replace('donner-', '')));
    verifier(restants.length === 0 || /À prévoir dès que possible/.test(texteCal), `Calendrier : les vaccins possibles non cochés sont « À prévoir dès que possible » (${restants.join(', ')})`);
    const note = await copier(p);
    verifierNote(note, 'Copier (67 ans)', '67 ans');
    verifier(/^Profil : 67 ans, Diabète$/m.test(note), 'Copier (67 ans) : profil en langage courant, sans sexe inventé');
    verifier(note.includes(`Zona : 1 dose reçue · le ${dateLongue(derniere)}`), 'Copier (67 ans) : la dose reçue de zona est dans « Vaccins reçus »');
    verifier(/^Administrés aujourd’hui : Grippe, Zona$/m.test(note), 'Copier (67 ans) : « Administrés aujourd’hui : Grippe, Zona »');
    verifier(/Zona \(Shingrix\)/.test(note), 'Copier (67 ans) : produit entre parenthèses');
    verifier(
      /^À administrer — gratuit \(G\) :$/m.test(note) && /^Recommandé, non gratuit \(R\) :$/m.test(note) && /^Autorisé, non gratuit \(A\) :$/m.test(note),
      'Copier (67 ans) : la note suit les trois groupes du PIQ',
    );
    const personne = await exporterPdf(p, 'personne', 'captures/11-67-ans-personne.pdf');
    verifier(personne.pages === 1, `PDF pour la personne (67 ans) : 1 page (${personne.pages})`);
    verifier(/Donnés aujourd’hui/.test(personne.texte) && /Shingrix/.test(personne.texte) && /Vaccins reçus : Zona/.test(personne.texte), 'PDF pour la personne (67 ans) : vaccins reçus, donnés aujourd’hui et produit');
    verifier(
      ['À administrer — gratuit (G)', 'Autorisé, non gratuit (A)'].every((x) => personne.texte.includes(x)),
      'PDF pour la personne (67 ans) : groupes du PIQ (le zona administré aujourd’hui sort du groupe R)',
    );
    verifier(formulationsInterdites(personne.texte).length === 0, `PDF pour la personne (67 ans) : aucune formulation interdite ${formulationsInterdites(personne.texte).join(' | ')}`);

    // Dose reçue il y a 14 jours (corrigée à l’écran 1) : la date minimale tombe dans le futur; zona non cochable aujourd’hui.
    const recente = plusJours(ref, -14);
    const attendue2 = plusJours(recente, 28);
    await modifierProfil(p);
    await p.locator('#hist-zona-su-date').fill(recente);
    await voirPlan(p);
    quandZona = ((await zona.locator('.fait-quand').textContent()) ?? '').trim();
    verifier(quandZona.startsWith(`Dû à partir du ${dateAbregee(attendue2)}`), `Dose reçue il y a 14 jours : « Dû à partir du ${dateAbregee(attendue2)} » (intervalle minimal 4 semaines) — affiché : ${quandZona}`);
    verifier(
      (await p.locator('#donner-zona-su').isDisabled()) && !(await p.locator('#donner-zona-su').isChecked()),
      'Dose reçue il y a 14 jours : zona non cochable « administré aujourd’hui » (désactivé, avec sa date)',
    );
    detail = await copier(p, true);
    verifier(detail.includes(`Dose 2 à partir du ${dateLongue(attendue2)}`), `Copier le détail complet : « Dose 2 à partir du ${dateLongue(attendue2)} »`);
    const textePlan = (await p.locator('.vue-plan').textContent()) ?? '';
    verifier(formulationsInterdites(textePlan).length === 0, `Plan : aucune formulation interdite ${formulationsInterdites(textePlan).join(' | ')}`);
    verifier((await administrerMalPlace(p)).length === 0, '67 ans : « à administrer » / « dû » jamais sur un élément à préciser, à vérifier ou reporté');
    await p.screenshot({ path: 'captures/11-vaccins-recus.png', fullPage: true });
    verifier(new URL(p.url()).pathname === '/' && !new URL(p.url()).search && !new URL(p.url()).hash, 'Vaccins reçus : aucune donnée dans l’URL');
    verifier(v.erreurs.length === 0, `Aucune erreur dans la console ${v.erreurs.join(' | ')}`);
    await confidentialite(p, 'Parcours 11', v.journal);
    // Nouveau profil : les doses reçues, vaccins administrés et produits choisis sont effacés.
    await p.getByRole('button', { name: 'Nouveau profil' }).first().click();
    await p.locator('#age-valeur').fill('67 ans');
    await p.locator('#hist-zona-su-doses').waitFor();
    verifier((await dosesDeclarees(p, 'zona-su')) === '0' && (await p.locator('#hist-zona-su-date').count()) === 0, 'Nouveau profil : doses de zona remises à 0');
    await voirPlan(p);
    verifier((await p.locator('.vue-plan .fait-recu').count()) === 0 && !/vaccins? reçus?/.test(await p.locator('.resume-profil').innerText()), 'Nouveau profil : aucune dose reçue conservée');
    verifier((await p.locator('.vue-plan input[id^="donner-"]:checked').count()) === 0, 'Nouveau profil : aucun vaccin « administré aujourd’hui » conservé');
    await v.contexte.close();
  }

  console.log('Parcours 11 bis — bébé de 13 mois : « À jour selon le calendrier »');
  {
    const j = await nouvellePage();
    const p = j.page;
    await p.goto(BASE + '/');
    await etapeProfil(p).waitFor();
    await p.locator('#age-valeur').fill('13 mois');
    await p.locator('.bloc-recus .ligne-recu').first().waitFor();
    await p.getByRole('button', { name: 'À jour selon le calendrier' }).click();
    const lignes = await p.locator('.bloc-recus .ligne-recu').evaluateAll((ls) =>
      ls.map((l) => ({ id: l.dataset.produit, doses: Number(l.querySelector('.pastilles-segments [aria-checked="true"]')?.dataset.valeur), attendu: Number(/^(\d+)/.exec(l.querySelector('.attendu-recu')?.textContent ?? '')?.[1] ?? NaN) })),
    );
    const remplies = lignes.filter((x) => !Number.isNaN(x.attendu));
    verifier(
      remplies.length >= 3 && remplies.every((x) => x.doses === x.attendu) && lignes.filter((x) => Number.isNaN(x.attendu)).every((x) => x.doses === 0),
      `« À jour selon le calendrier » : chaque ligne reçoit les doses attendues (${lignes.map((x) => `${x.id}=${x.doses}`).join(', ')})`,
    );
    verifier(remplies.some((x) => x.id === 'dcat-hb-vpi-hib' && x.doses === 3), '13 mois : DCaT-HB-VPI-Hib, 3 doses attendues (2 mois, 4 mois, 1 an)');
    await voirPlan(p);
    verifier(/13 mois · \d+ vaccins reçus/.test(await p.locator('.resume-profil .texte-resume').innerText()), `13 mois à jour : l’en-tête compte les vaccins reçus (${await p.locator('.resume-profil .texte-resume').innerText()})`);
    verifier(
      (await groupesAFaire(p).locator('#plan-dcat-hb-vpi-hib, #plan-pneu-c').count()) === 0,
      '13 mois à jour : DCaT-HB-VPI-Hib et pneumocoque ne sont plus à faire (séries du calendrier reçues)',
    );
    verifier(
      (await p.locator('.vue-plan input[id^="donner-"]:not([disabled])').count()) === 0,
      '13 mois à jour : aucun vaccin à administrer aujourd’hui (prochain repère à 18 mois)',
    );
    verifier(j.erreurs.length === 0, `Aucune erreur dans la console ${j.erreurs.join(' | ')}`);
    await confidentialite(p, 'Parcours 11 bis', j.journal);
    await j.contexte.close();
  }

  console.log('Parcours 11 ter — 30 ans, asplénie : le produit choisi pour Men-B (Bexsero ou Trumenba) change le calendrier');
  {
    const r = await nouvellePage();
    const p = r.page;
    const ref = aujourdhuiQuebec();
    await p.goto(BASE + '/');
    await etapeProfil(p).waitFor();
    await p.locator('#age-valeur').fill('30 ans');
    await p.locator('#case-maladie_chronique').check();
    await p.locator('#case-ligne_asplenie').check();
    await p.locator('#case-asplenie').check();
    await voirPlan(p);
    const menBProduits = await pastillesProduit(p, 'men-b');
    verifier(
      (await p.locator('.vue-plan select').count()) === 0 && menBProduits.noms.join('|') === 'Au choix|Bexsero|Trumenba' && menBProduits.choisie === 'Au choix',
      `Men-B : pastilles « Au choix », Bexsero et Trumenba visibles sans menu, « Au choix » sélectionnée (${menBProduits.noms.join(' | ')})`,
    );
    verifier(
      (await menBProduits.g.getAttribute('role')) === 'radiogroup' && /^Produit\b/.test((await menBProduits.g.evaluate((el) => el.getAttribute('aria-labelledby').split(' ').map((i) => document.getElementById(i)?.textContent ?? '').join(' '))).trim()),
      'Men-B : groupe de pastilles role=radiogroup, libellé « Produit »',
    );
    const menB = groupesAFaire(p).locator('.rangee-plan', { has: p.locator('#plan-men-b') });
    verifier(/Choisir le produit pour adapter le calendrier/.test(await menB.locator('.posologie-produit').innerText()), 'Men-B : sans choix, « Choisir le produit pour adapter le calendrier » (le produit change le calendrier)');
    verifier(/Selon la situation : Asplénie/.test(await menB.locator('.etiquette-origine').innerText()), 'Men-B : étiquette d’origine « Selon la situation : Asplénie… »');
    await pastille(p, 'men-b', 'Bexsero').click();
    verifier((await pastille(p, 'men-b', 'Bexsero').getAttribute('aria-checked')) === 'true', 'Men-B : la pastille Bexsero est sélectionnée (pleine)');
    const posoBexsero = (await menB.locator('.posologie-produit').innerText()).trim();
    verifier(/dose/.test(posoBexsero) && !/Choisir le produit/.test(posoBexsero), `Bexsero : posologie affichée sous les pastilles (${posoBexsero})`);
    await p.locator('#donner-men-b').check();
    const calendrier = async () => ((await p.locator('.calendrier-suggere').innerText()) ?? '').replace(/\s+/g, ' ');
    const bexsero = await calendrier();
    const dose2 = plusJours(ref, 28);
    verifier(
      /Administré aujourd’hui : [^|]*Méningocoque de sérogroupe B \(Bexsero\)/.test(bexsero) &&
        new RegExp(`à partir du ${dateAbregee(dose2)} Méningocoque de sérogroupe B ?Bexsero · dose 2`).test(bexsero),
      `Bexsero : 1re dose le ${dateLongue(ref)}, 2e dose le ${dateLongue(dose2)} (+ 4 semaines) au calendrier (${bexsero.slice(0, 220)})`,
    );
    // Clavier : → sur Bexsero passe à Trumenba (focus et choix), comme des boutons radio.
    await pastille(p, 'men-b', 'Bexsero').focus();
    await p.keyboard.press('ArrowRight');
    await p.waitForTimeout(150);
    verifier(
      (await pastille(p, 'men-b', 'Trumenba').getAttribute('aria-checked')) === 'true' &&
        (await p.evaluate(() => document.activeElement?.textContent?.trim())) === 'Trumenba',
      'Clavier : la flèche → passe de Bexsero à Trumenba (focus et sélection)',
    );
    const tabbables = await menBProduits.g.locator('[role="radio"][tabindex="0"]').count();
    verifier(tabbables === 1, `Clavier : une seule pastille dans l’ordre de tabulation (${tabbables})`);
    // Trumenba peut faire passer Men-B dans un autre groupe (posologie à confirmer) : la rangée est cherchée partout.
    const posoTrumenba = (await rangeePlan(p, 'men-b').locator('.posologie-produit').innerText()).trim();
    const trumenba = await calendrier();
    verifier(trumenba !== bexsero && !/Bexsero · dose 2/.test(trumenba), `Choisir Trumenba change le calendrier (${trumenba.slice(0, 200)})`);
    verifier(posoTrumenba !== posoBexsero, `Trumenba : sa posologie remplace celle de Bexsero (${posoTrumenba})`);
    verifier(
      (await pastille(p, 'men-b', 'Bexsero').isVisible()) && (await pastille(p, 'men-b', 'Trumenba').getAttribute('aria-checked')) === 'true',
      'Trumenba : la rangée Men-B et ses pastilles restent visibles (retour possible à Bexsero)',
    );
    verifier((await administrerMalPlace(p)).length === 0, `Trumenba : « à administrer » absent des éléments à préciser (${(await administrerMalPlace(p)).join(' | ')})`);
    await p.keyboard.press('ArrowLeft');
    await p.waitForTimeout(150);
    verifier((await pastille(p, 'men-b', 'Bexsero').getAttribute('aria-checked')) === 'true', 'Clavier : la flèche ← revient à Bexsero');
    await p.locator('#donner-men-b').check();
    verifier((await calendrier()) === bexsero, 'Revenir à Bexsero redonne le même calendrier');
    const note = await copier(p);
    verifier(/Méningocoque de sérogroupe B \(Bexsero\)/.test(note), 'Copier : la note donne le produit choisi (Bexsero)');
    // Mobile : les pastilles passent à la ligne sans débordement.
    await p.setViewportSize({ width: 390, height: 844 });
    await p.waitForTimeout(150);
    const debordement = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    const horsCadre = await p.locator('.vue-plan .choix-produit .pastille').evaluateAll((bs) => bs.filter((b) => b.getBoundingClientRect().right > window.innerWidth).length);
    verifier(debordement <= 0 && horsCadre === 0, `390 px : pastilles de produit à la ligne, sans débordement (${debordement}px, ${horsCadre} hors cadre)`);
    const petitesPastilles = await p.locator('.vue-plan .choix-produit .pastille').evaluateAll((bs) => bs.map((b) => b.getBoundingClientRect()).filter((r) => r.height < 44 || r.width < 44).length);
    verifier(petitesPastilles === 0, `Pastilles de produit : 44 px ou plus (${petitesPastilles} trop petites)`);
    verifier(new URL(p.url()).pathname === '/' && !new URL(p.url()).search, 'Produit choisi : rien dans l’URL');
    verifier(r.erreurs.length === 0, `Aucune erreur dans la console ${r.erreurs.join(' | ')}`);
    await confidentialite(p, 'Parcours 11 ter', r.journal);
    await r.contexte.close();
  }

  console.log('Parcours 11 quater — bébé de 2 mois : Rotarix ou RotaTeq, même calendrier');
  {
    const r = await nouvellePage();
    const p = r.page;
    await p.goto(BASE + '/');
    await etapeProfil(p).waitFor();
    await p.locator('#age-valeur').fill('2 mois');
    await voirPlan(p);
    const rota = await pastillesProduit(p, 'rota');
    verifier(
      rota.noms.join('|') === 'Au choix|Rotarix|RotaTeq' && rota.choisie === 'Au choix',
      `Rotavirus : pastilles « Au choix », Rotarix et RotaTeq (${rota.noms.join(' | ')})`,
    );
    await p.getByRole('button', { name: 'Tout sélectionner' }).click();
    const calendrier = async () => ((await p.locator('.calendrier-suggere').innerText()) ?? '').replace(/\s+/g, ' ');
    const avant = await calendrier();
    const textes = {};
    for (const nom of ['Rotarix', 'RotaTeq']) {
      await pastille(p, 'rota', nom).click();
      await p.waitForTimeout(150);
      textes[nom] = await calendrier();
    }
    const sansProduit = (t) => t.replace(/\s*\((?:Rotarix|RotaTeq)\)/g, '').replace(/(?:Rotarix|RotaTeq) · /g, '');
    verifier(
      /Rotavirus \(Rotarix\)/.test(textes.Rotarix) && /Rotavirus \(RotaTeq\)/.test(textes.RotaTeq) && sansProduit(textes.Rotarix) === sansProduit(textes.RotaTeq) && sansProduit(textes.RotaTeq) === avant,
      `Rotarix ou RotaTeq : même calendrier (dates et doses identiques), seul le nom du produit change (${sansProduit(textes.Rotarix).slice(0, 200)})`,
    );
    const note = await copier(p);
    verifier(/Rotavirus \(RotaTeq\)/.test(note), 'Copier (bébé) : la note donne le produit choisi');
    verifier(r.erreurs.length === 0, `Aucune erreur dans la console ${r.erreurs.join(' | ')}`);
    await confidentialite(p, 'Parcours 11 quater', r.journal);
    await r.contexte.close();
  }

  /* ---------------- v8 : saisie des doses reçues et du produit reçu (écran 1) ---------------- */
  console.log('Parcours 11 quinquies — écran 1 en 3 sections : doses en boutons segmentés, dernière dose, produit reçu, « Protégé »');
  {
    const q = await nouvellePage();
    const p = q.page;
    const ref = aujourdhuiQuebec();
    await p.goto(BASE + '/');
    await etapeProfil(p).waitFor();
    await p.locator('#age-valeur').fill('67 ans');
    await caseSituation(p, 'maladie_chronique').check();
    await caseSituation(p, 'diabete').check();
    const titres = (await p.locator('.ecran-qui h2.titre-section').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim());
    verifier(
      /^1 ?Âge$/.test(titres[0]) && /^2 ?Situations$/.test(titres[1]) && /^3 ?Vaccins déjà reçus/.test(titres[2]),
      `Écran 1 : trois sections numérotées (${titres.join(' | ')})`,
    );
    const ancres = (await p.locator('.ancres-qui button').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim());
    verifier(ancres.length === 3 && /Âge$/.test(ancres[0]) && /Situations$/.test(ancres[1]) && /Vaccins reçus \(0\)$/.test(ancres[2]), `Écran 1 : navigation « Âge · Situations · Vaccins reçus (n) » (${ancres.join(' | ')})`);
    await p.locator('.ancres-qui .ancre-recus').click();
    await p.waitForTimeout(700);
    const haut = await p.locator('#titre-recus').evaluate((el) => el.getBoundingClientRect().top);
    verifier(haut >= 0 && haut < 400, `Ancre « Vaccins reçus » : la section 3 défile en haut de l’écran (${Math.round(haut)} px)`);
    verifier(!new URL(p.url()).hash, 'Ancres : aucune donnée ni ancre dans l’URL');
    verifier(
      (await p.getByRole('button', { name: 'À jour selon le calendrier' }).isVisible()) && (await p.locator('.bloc-recus .case-carnet').isVisible()),
      'Section 3 : « À jour selon le calendrier » et « Pas de carnet » visibles en tête',
    );
    const attendues = await p.locator('.bloc-recus .attendu-recu').allInnerTexts();
    verifier(attendues.length > 0 && attendues.every((t) => /^\d+ doses? attendues?$/.test(t.trim())), `Doses attendues en clair (${attendues.join(' | ')})`);
    verifier((await p.locator('.bloc-recus .compteur-recu, .bloc-recus .lien-date, .bloc-recus input[type="date"]').count()) === 0, 'Plus de compteur « − 0 + », de lien « date » ni de sélecteur de date natif');
    // Clavier : 0 → 1 à la flèche ; les champs apparaissent sans clic supplémentaire.
    await p.locator('#hist-zona-su-dose-0').focus();
    await p.keyboard.press('ArrowRight');
    await p.waitForTimeout(100);
    verifier(
      (await dosesDeclarees(p, 'zona-su')) === '1' && (await p.evaluate(() => document.activeElement?.id)) === 'hist-zona-su-dose-1',
      'Clavier : la flèche → sur les doses de zona choisit « 1 » (focus et sélection)',
    );
    verifier(
      (await p.getByLabel('Dernière dose : Zona').isVisible()) && (await p.locator('#hist-zona-su-details').getByText('Produit reçu').isVisible()),
      'Une dose choisie : « Dernière dose » et « Produit reçu » apparaissent sous la ligne, avec leurs libellés',
    );
    // Cibles de 44 px ou plus dans la section 3.
    const petites = await p
      .locator('.bloc-recus :is(.pastille, .segment-plus, .bouton-option, .petite-case), .ancres-qui button')
      .evaluateAll((els) => els.map((e) => [e.textContent.trim(), e.getBoundingClientRect()]).filter(([, r]) => r.height < 44 || r.width < 44).map(([t, r]) => `${t} ${Math.round(r.width)}×${Math.round(r.height)}`));
    verifier(petites.length === 0, `Section 3 : toutes les cibles mesurent 44 px ou plus ${petites.join(' | ')}`);
    // « cette année » et produit reçu Shingrix.
    await p.locator('#hist-zona-su-details').getByRole('button', { name: 'cette année' }).click();
    verifier((await p.locator('#hist-zona-su-details').getByRole('button', { name: 'cette année' }).getAttribute('aria-pressed')) === 'true', '« cette année » : choix rapide enfoncé');
    const shingrix = p.locator('#hist-zona-su-produit').getByRole('radio', { name: 'Shingrix' });
    await shingrix.click();
    verifier((await shingrix.getAttribute('aria-checked')) === 'true', 'Produit reçu : la pastille Shingrix est choisie');
    // RRO « Protégé » : même concept que l’ancienne case « Déjà protégé contre ».
    const protegeRro = p.locator('.bloc-recus .ligne-recu[data-produit="rro"] #case-protege_rro');
    verifier((await protegeRro.count()) === 1, 'RRO : la pastille « Protégé » est dans la ligne Rougeole, rubéole, oreillons');
    verifier(/^Protégé \(maladie \/ sérologie\)/.test((await p.locator('#question-protege_rro .libelle-case').innerText()).trim()), 'RRO : libellé « Protégé (maladie / sérologie) »');
    verifier((await p.locator('.bloc-protege').count()) === 0, 'Section « Déjà protégé contre » séparée supprimée');
    await protegeRro.check();
    verifier(/Vaccins reçus \(1\)/.test(await p.locator('.ancres-qui .ancre-recus').innerText()), 'Navigation : « Vaccins reçus (1) »');
    await voirPlan(p);
    const zona = rangeePlan(p, 'zona-su');
    verifier(/^Zona — 2e dose/.test(((await zona.locator('.nom-courant').textContent()) ?? '').trim()), `« cette année » : le résultat montre « Zona — 2e dose » (${await zona.locator('.nom-courant').textContent()})`);
    verifier(/Shingrix/.test(await zona.locator('.fait-recu').innerText()), `Produit reçu affiché avec la dose reçue (${await zona.locator('.fait-recu').innerText()})`);
    await onglet(p, 'Synthèse');
    const profilSynthese = p.locator('.vue-synthese .profil-synthese');
    await profilSynthese.waitFor();
    const presents = await profilSynthese.locator('div', { has: p.locator('dt', { hasText: /^Présent$/ }) }).locator('dd').innerText();
    verifier(presents.split(' · ').map((x) => x.trim()).includes(vocMoteur.libelle('protege_rro')), `RRO « Protégé » : le concept protege_rro est enregistré « Présent » (${presents})`);
    await onglet(p, 'Vaccins');
    // Saisie MM/AAAA ou AAAA-MM : fin du mois retenue (par prudence), jamais après aujourd’hui.
    await modifierProfil(p);
    const annee = ref.slice(0, 4);
    const finJanvier = `${annee}-01-31` > ref ? ref : `${annee}-01-31`;
    await p.locator('#hist-zona-su-date').fill(`${annee}-01`);
    verifier(/Compté au/.test(await p.locator('#hist-zona-su-indice').innerText()), `Saisie ${annee}-01 : la date retenue est dite (${await p.locator('#hist-zona-su-indice').innerText()})`);
    await p.locator('#hist-zona-su-date').fill('13/2026');
    await p.locator('#hist-zona-su-date').blur();
    verifier((await p.locator('#hist-zona-su-date').getAttribute('aria-invalid')) === 'true', 'Date invalide (13/2026) : signalée');
    await p.locator('#hist-zona-su-date').fill(`01/${annee}`);
    await voirPlan(p);
    verifier(/^Zona — 2e dose/.test(((await zona.locator('.nom-courant').textContent()) ?? '').trim()), `Saisie 01/${annee} : « Zona — 2e dose »`);
    verifier((await zona.locator('.fait-recu').innerText()).includes(`le ${dateLongue(finJanvier)}`), `Saisie 01/${annee} : dernière dose comptée au ${dateLongue(finJanvier)} (${await zona.locator('.fait-recu').innerText()})`);
    // Mobile : « Vaccins reçus » dans la barre collée en bas.
    await modifierProfil(p);
    await p.setViewportSize({ width: 390, height: 844 });
    await p.evaluate(() => window.scrollTo(0, 0));
    const allerRecus = p.locator('.pied-qui .bouton-aller-recus');
    verifier(await allerRecus.isVisible(), 'Mobile : « Vaccins reçus » dans la barre collée en bas');
    await allerRecus.click();
    await p.waitForTimeout(700);
    const hautMobile = await p.locator('#titre-recus').evaluate((el) => el.getBoundingClientRect().top);
    verifier(hautMobile >= 0 && hautMobile < 300, `Mobile : « Vaccins reçus » amène à la section 3 (${Math.round(hautMobile)} px)`);
    const debord = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    verifier(debord <= 0, `Mobile : écran 1 sans défilement horizontal (${debord}px)`);
    verifier(new URL(p.url()).pathname === '/' && !new URL(p.url()).search && !new URL(p.url()).hash, 'Saisie des doses : rien dans l’URL');
    verifier(q.erreurs.length === 0, `Aucune erreur dans la console ${q.erreurs.join(' | ')}`);
    await confidentialite(p, 'Parcours 11 quinquies', q.journal);
    await q.contexte.close();
  }

  /* ---------------- 320 px ---------------- */
  console.log('Parcours 12 — 320 px sans défilement horizontal');
  {
    const etroit = await nouvellePage({ viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true });
    const p = etroit.page;
    const debord = () => p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    for (const chemin of ['/fiches', '/fiches/hb', '/couverture', '/recherche']) {
      await p.goto(BASE + chemin);
      await p.waitForSelector('h1');
      const d = await debord();
      verifier(d <= 0, `320 px ${chemin} : aucun défilement horizontal (${d}px)`);
    }
    await p.goto(BASE + '/');
    await etapeProfil(p).waitFor();
    await p.locator('#age-valeur').fill('30 ans');
    await p.waitForSelector('.tuile-case');
    let d = await debord();
    verifier(d <= 0, `320 px écran 1 (âge et cases) : aucun défilement horizontal (${d}px)`);
    await caseSituation(p, 'grossesse').check();
    await p.locator('#semaines-grossesse').fill('28');
    await autreSituation(p);
    d = await debord();
    verifier(d <= 0, `320 px écran 1 (enceinte, semaines, autre situation) : aucun défilement horizontal (${d}px)`);
    const fixe = async (sel) => p.locator(sel).evaluate((el) => {
      const r = el.getBoundingClientRect();
      return getComputedStyle(el).position === 'fixed' && Math.abs(r.bottom - window.innerHeight) <= 1;
    });
    verifier(await fixe('.pied-qui'), '320 px écran 1 : « Voir les vaccins » fixé en bas de l’écran');
    await voirPlan(p);
    verifier(await fixe('.ecran-plan .outils-resultat'), '320 px plan : « Imprimer / PDF pour la personne » fixé en bas de l’écran');
    await p.getByRole('button', { name: 'Tout sélectionner' }).click();
    d = await debord();
    verifier(d <= 0, `320 px plan avec calendrier suggéré : aucun défilement horizontal (${d}px)`);
    for (const nom of ['Vaccins', 'Produits', 'Calendrier', 'Synthèse']) {
      await onglet(p, nom);
      await p.waitForTimeout(150);
      d = await debord();
      verifier(d <= 0, `320 px résultat, onglet ${nom} : aucun défilement horizontal (${d}px)`);
    }
    await onglet(p, 'Vaccins');
    await rangeePlan(p, 'dcat-dt').getByRole('button', { name: /Détails/ }).click();
    await p.locator('dialog.tiroir[open]').waitFor();
    d = await debord();
    verifier(d <= 0, `320 px tiroir de détails : aucun défilement horizontal (${d}px)`);
    verifier(etroit.erreurs.length === 0, `Aucune erreur dans la console ${etroit.erreurs.join(' | ')}`);
    await etroit.contexte.close();
  }

  verifier(urlsVues.every((u) => !DONNEES_PROFIL.test(decodeURIComponent(u.replace(BASE, ''))) && !new URL(u).search), 'Toutes les URL visitées sont sans donnée de profil ni paramètre');
} finally {
  await navigateur.close();
  await serveur.close();
}
if (echecs) console.log(`\n${echecs} vérification(s) en échec :\n${enEchec.map((m) => `  - ${m}`).join('\n')}`);
else console.log('\nToutes les vérifications de bout en bout ont réussi.');
process.exit(echecs ? 1 : 0);
