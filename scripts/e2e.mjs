/**
 * Parcours de bout en bout dans Chromium (Playwright) : démarre un serveur Vite, exécute les parcours du
 * parcours guidé v5 (① Profil → ② Questions → ③ Résultat : Plan vaccinal / Produits / Calendrier / Synthèse),
 * enregistre des captures dans captures/ et compte les écarts.   npm run test:e2e
 *
 * Une vérification liée à un bogue connu de l’application porte la mention « BOGUE » dans son message :
 * elle échoue tant que le bogue n’est pas corrigé (aucune vérification n’est affaiblie pour le masquer).
 */
import { createServer } from 'vite';
import { chromium, devices } from 'playwright';
import { mkdirSync } from 'node:fs';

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

/* Formulations interdites dans le plan et la synthèse : « dû », « due » (dose due) et « à administrer ».
 * Seule exception : l’avertissement « … ne suffit pas à déterminer qu’une dose est due ».
 * « dues au VRS » (complications dues à…) n’est pas une dose due : la forme causale « due(s) à / au / aux » est permise. */
const EXCEPTION_DUE = /ne suffit pas à déterminer qu.une dose est due/giu;
const FORMULATIONS = [
  /(?<![\p{L}\p{N}])dû(?:e|s|es)?(?![\p{L}\p{N}])/giu,
  /(?<![\p{L}\p{N}])dues?(?![\p{L}\p{N}])(?!\s+(?:à|au|aux)(?![\p{L}\p{N}]))/giu,
  /(?<![\p{L}\p{N}])à administrer(?![\p{L}\p{N}])/giu,
  /aucun vaccin (?:n.est )?recommand/giu,
];
function formulationsInterdites(texte) {
  const t = (texte ?? '').replace(EXCEPTION_DUE, '');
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

const urlsVues = [];
async function nouvellePage(options = { viewport: { width: 1366, height: 900 } }) {
  const contexte = await navigateur.newContext(options);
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
const etapeProfil = (p) => p.locator('h1#titre-profil');
const etapeQuestions = (p) => p.locator('h1#titre-etape');
const etapeResultat = (p) => p.locator('h1#titre-resultat');
async function choisirUnite(p, unite) {
  await p.locator('.segments-unite label').filter({ has: p.locator(`input[value="${unite}"]`) }).click();
}
/** Réponse cochée d’une question du questionnaire (present / absent / inconnu, ou « - »). */
const reponse = (p, concept) =>
  p.locator(`#question-${concept} > fieldset input:checked`).evaluateAll((a) => a.map((i) => i.value).join(',') || '-');
const repondre = (p, concept, libelle) => p.locator(`#question-${concept} > fieldset`).getByLabel(libelle, { exact: true }).click();
async function voirPlan(p) {
  await p.getByRole('button', { name: /Voir le plan vaccinal/ }).click();
  await etapeResultat(p).waitFor({ state: 'attached' });
  await p.locator('#titre-plan').waitFor();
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
/** Nombre de pages d’un PDF produit par Chromium (objets « /Type /Page »). */
const pagesPdf = (pdf) => (pdf.toString('latin1').match(/\/Type\s*\/Page(?!s)/g) ?? []).length;
/**
 * « Exporter en PDF » puis un format (« Plan pour la personne » ou « Dossier clinique ») : vérifie l’appel à
 * l’impression, rend le document en mode « print » et le produit en PDF (format Lettre).
 */
async function exporterPdf(p, format, chemin) {
  const avant = await p.evaluate(() => window.__impressions);
  await p.getByRole('button', { name: /Exporter en PDF/ }).first().click();
  await p.locator('.choix-export', { hasText: format === 'personne' ? 'Plan pour la personne' : 'Dossier clinique' }).click();
  const imprime = (await p.evaluate(() => window.__impressions)) === avant + 1;
  await p.emulateMedia({ media: 'print' });
  const doc = p.locator('.zone-impression .document-synthese');
  const visible = await doc.isVisible();
  const texte = visible ? await doc.innerText() : '';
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
    'État initial : étape Profil seule (ni onglets de résultat, ni recherche de condition)',
  );

  // « 46 » seul ne fixe pas l’âge : l’unité est demandée (Entrée = Continuer).
  await page.locator('#age-valeur').focus();
  await page.keyboard.type('46');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(150);
  verifier(
    (await etapeQuestions(page).count()) === 0 && (await page.locator('#age-question-unite').isVisible()),
    '« 46 » sans unité puis Entrée : on reste au profil, l’unité est demandée',
  );
  await choisirUnite(page, 'ans');
  await page.locator('#age-valeur').press('Enter');
  await etapeQuestions(page).waitFor();
  verifier(true, 'Unité « ans » choisie, Entrée dans l’âge : étape Questions');

  // Condition ajoutée au clavier depuis l’étape Questions.
  await page.locator('#recherche-concept').focus();
  await page.keyboard.type('renale chro');
  await page.waitForSelector('#liste-concepts [role=option]');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(150);
  verifier(/rénale/i.test(await page.locator('.profil-en-cours').textContent()), 'Condition « maladie rénale chronique » ajoutée au clavier');
  await voirPlan(page);
  verifier((await page.locator('#onglet-plan').getAttribute('aria-selected')) === 'true', 'Résultat : l’onglet Plan vaccinal est ouvert par défaut');
  verifier(
    (await page.getByRole('tab').allTextContents()).map((t) => t.replace(/\d+$/, '').trim()).join('|') === 'Plan vaccinal|Produits|Calendrier|Synthèse',
    'Ordre des onglets : Plan vaccinal, Produits, Calendrier, Synthèse',
  );
  verifier((await rangeePlan(page, 'hb').count()) === 1, 'Plan vaccinal : HB figure dans le plan');

  await onglet(page, 'Produits');
  const hb = page.locator('article', { has: page.locator('#produit-hb') });
  await hb.waitFor();
  verifier(await hb.locator('.badge.etat-carte').getByText('À préciser', { exact: true }).isVisible(), 'Produits : HB marqué « À préciser »');
  verifier(
    await hb.locator('fieldset', { hasText: 'hémodialyse ou en dialyse' }).getByLabel('Oui', { exact: true }).isVisible(),
    'Produits : la question HB sur l’hémodialyse est visible sans clic (Oui / Non / Inconnu)',
  );
  for (const id of ['inf-injectable', 'pneu-c', 'covid-19']) verifier(await page.locator(`#produit-${id}`).isVisible(), `Produit de la ligne affiché : ${id}`);
  await page.screenshot({ path: 'captures/01-profil-renal.png', fullPage: false });

  let t = await tiroirProduit(page, 'hb');
  verifier(await t.getByText('si hémodialyse, dialyse péritonéale ou insuffisance rénale chronique', { exact: false }).first().isVisible(), 'Tiroir HB : la précision du tableau est affichée');
  verifier(await t.getByText('Aucun statut n’est attribué', { exact: false }).isVisible(), 'Tiroir HB : aucun statut attribué à partir de la seule case cochée');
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

  // Répondre à la précision HB.
  await hb.locator('fieldset', { hasText: 'hémodialyse ou en dialyse' }).getByLabel('Oui', { exact: true }).click();
  await page.waitForTimeout(200);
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
  await onglet(page, 'Plan vaccinal');
  verifier((await rangeePlan(page, 'zona-su').locator('.marque-validation button').count()) === 1, 'Plan : Zona-SU porte la marque ◦ (bouton d’explication)');
  const entete = (await page.locator('.info-plan > summary').innerText()).replace(/\s+/g, ' ');
  verifier(
    /Certains liens viennent de règles en cours de validation clinique \(marqués ◦\)/.test(entete),
    `Plan : phrase d’en-tête qui explique la marque ◦ (${entete.slice(0, 160)})`,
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
  await page.locator('#age-valeur').press('Enter');
  await etapeQuestions(page).waitFor();
  verifier(!/rénale|hémodialyse/i.test(await page.locator('.profil-en-cours').textContent()) && (await reponse(page, 'maladie_chronique')) === '-', 'Nouveau profil : conditions et réponses effacées');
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
      await z.page.selectOption('#profil-demo', id);
      await etapeResultat(z.page).waitFor({ state: 'attached' });
      await onglet(z.page, 'Produits');
      const tz = await tiroirProduit(z.page, 'zona-su');
      const applicables = await tz.locator('.ligne-indication.etat-applicable .repere').allTextContents();
      verifier(JSON.stringify(applicables.map((x) => x.replace('Ligne ', '')).sort()) === JSON.stringify(lignes), `${id} : lignes correspondantes ${applicables.join(', ')}`);
      await fermerTiroir(z.page);
    }

    const ids = await z.page.locator('#profil-demo option').evaluateAll((os) => os.map((o) => o.value).filter(Boolean));
    verifier(ids.length === 20, `20 profils fictifs proposés (${ids.length})`);
    const vides = [];
    const formulations = [];
    const accords = [];
    for (const id of ids) {
      await z.page.selectOption('#profil-demo', id);
      await etapeResultat(z.page).waitFor({ state: 'attached' });
      await onglet(z.page, 'Plan vaccinal');
      await z.page.locator('#titre-plan').waitFor();
      const plan = await z.page.locator('.vue-plan').innerText();
      if (/Le plan ne peut pas être calculé|Saisir un âge ou ajouter une condition/.test(plan)) vides.push(id);
      for (const m of plan.matchAll(/\b(\d+) autre doses\b/g)) accords.push(`${id} : « ${m[0]} »`);
      formulations.push(...formulationsInterdites(plan).map((x) => `${id} (plan) ${x}`));
      await onglet(z.page, 'Synthèse');
      await z.page.locator('.vue-synthese .document-synthese').waitFor();
      formulations.push(...formulationsInterdites(await z.page.locator('.vue-synthese .document-synthese').innerText()).map((x) => `${id} (synthèse) ${x}`));
    }
    verifier(vides.length === 0, `20 profils : un plan est calculé pour chacun ${vides.join(', ')}`);
    verifier(formulations.length === 0, `20 profils : jamais « dû », « due » (dose due) ni « à administrer » dans le plan ou la synthèse ${formulations.slice(0, 5).join(' | ')}`);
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
    await m.page.selectOption('#profil-demo', 'renal-46');
    await m.page.locator('#titre-plan').waitFor();
    let debord = await m.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    verifier(debord <= 1, `${nom} : plan sans défilement horizontal (${debord}px)`);
    if (nom === 'telephone') verifier(await m.page.locator('.resume-profil').isVisible(), 'téléphone : résumé compact du profil visible');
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
    await o.page.selectOption('#profil-demo', 'age-71');
    await onglet(o.page, 'Calendrier');
    verifier(await o.page.locator('.repere.statut-actuel h3', { hasText: '71 ans' }).isVisible(), 'Calendrier : repère « 71 ans » correspondant au profil');
    verifier(await o.page.locator('.reperes-passes summary', { hasText: 'repères dépassés' }).isVisible(), 'Calendrier : repères dépassés regroupés');
    await o.page.selectOption('#profil-demo', 'renal-46');
    await onglet(o.page, 'Calendrier');
    verifier(await o.page.locator('.repere.statut-a_venir', { hasText: '50 ans' }).locator('.etat-repere', { hasText: /entre le/ }).isVisible(), 'Calendrier : échéance du repère « 50 ans » à venir');
    verifier(await o.page.locator('.produit-situation', { hasText: 'HB' }).getByText(/Posologie et calendrier/).first().isVisible(), 'Calendrier propre au produit : lien vers la posologie et le calendrier du produit');
    await onglet(o.page, 'Synthèse');
    verifier(await o.page.locator('.vue-synthese .document-synthese').isVisible(), 'Synthèse affichée');
    const docSynthese = await o.page.locator('.vue-synthese .document-synthese').innerText();
    verifier(formulationsInterdites(docSynthese).length === 0, `Synthèse : aucune formulation interdite ${formulationsInterdites(docSynthese).join(' | ')}`);
    await o.page.getByRole('button', { name: /Copier la synthèse/ }).click();
    await o.page.waitForFunction(() => document.querySelector('.message-copie')?.textContent?.includes('copiée'));
    const presse = await o.page.evaluate(() => navigator.clipboard.readText());
    verifier(presse.includes('Âge : 46 ans') && presse.includes('hémodialyse') && presse.includes('LÉGENDE OFFICIELLE'), 'Copier : synthèse texte dans le presse-papiers');
    verifier(presse.includes('PLAN VACCINAL INDICATIF'), 'Copier : le plan vaccinal est intégré à la synthèse copiée');
    verifier(formulationsInterdites(presse).length === 0, `Copier : aucune formulation interdite (« aucun vaccin recommandé », « dû », « à administrer ») ${formulationsInterdites(presse).join(' | ')}`);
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
    verifier((await actifId()) === 'onglet-plan', 'Onglets au clavier : → depuis Synthèse revient à Plan vaccinal');
    await o.page.keyboard.press('End');
    verifier((await actifId()) === 'onglet-synthese', 'Onglets au clavier : Fin → Synthèse');
    await o.page.keyboard.press('Home');
    verifier((await actifId()) === 'onglet-plan' && (await o.page.locator('#vue-plan').count()) === 1, 'Onglets au clavier : Début → Plan vaccinal (panneau affiché)');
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
      await p.getByRole('button', { name: /Continuer/ }).click();
      await p.waitForTimeout(100);
      verifier(
        (await etapeQuestions(p).count()) === 0 && (await p.locator('.manque-age').isVisible()) && (await p.getByRole('button', { name: /Copier la synthèse|Exporter en PDF/ }).count()) === 0,
        `Âge « ${v} » : Continuer refusé (« Corrigez l’âge »), ni résultat, ni copie, ni export`,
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
    await p.getByRole('button', { name: /Continuer/ }).click();
    await p.waitForTimeout(100);
    verifier(
      (await p.locator('#date-naissance').getAttribute('aria-invalid')) === 'true' && (await etapeQuestions(p).count()) === 0 && (await p.getByRole('button', { name: /Copier la synthèse/ }).count()) === 0,
      'Bascule vers une date de naissance vide : erreur sur le champ, aucun résultat ni export',
    );
    await p.getByRole('button', { name: 'Saisir l’âge en nombre' }).click();

    // Contradiction : immunodépression « Non » puis VIH ajouté.
    await age.fill('46 ans');
    await age.press('Enter');
    await etapeQuestions(p).waitFor();
    await repondre(p, 'immunodepression', 'Non');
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

    // Clavier : « 65 ans », Entrée, Maj+Tab, Entrée, Alt+Maj+C → synthèse copiée en 5 actions.
    await p.getByRole('button', { name: 'Nouveau profil' }).first().click();
    await etapeProfil(p).waitFor();
    await age.focus();
    await p.keyboard.type('65 ans');
    await p.keyboard.press('Enter');
    await etapeQuestions(p).waitFor();
    await p.waitForTimeout(100);
    await p.keyboard.press('Shift+Tab');
    verifier((await actif()).includes('Plan vaccinal'), 'Clavier : depuis le titre des questions, Maj+Tab atteint l’étape « Plan vaccinal »');
    await p.keyboard.press('Enter');
    await etapeResultat(p).waitFor({ state: 'attached' });
    await p.keyboard.press('Alt+Shift+KeyC');
    await p.waitForFunction(() => document.querySelector('.message-copie')?.textContent?.includes('copiée'), null, { timeout: 5000 }).catch(() => {});
    const copie = await p.evaluate(() => navigator.clipboard.readText().catch(() => ''));
    verifier(copie.includes('65 ans') && copie.includes('PLAN VACCINAL INDICATIF'), 'Clavier : « 65 ans », Entrée, Maj+Tab, Entrée, Alt+Maj+C → plan et synthèse copiés (5 actions)');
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
    verifier((await p.locator('.tuile-puce').count()) === 0, '« 2 » sans unité : aucune puce (l’âge n’est pas fixé)');
    verifier((await p.locator('.fil-etapes button', { hasText: /Questions|Plan vaccinal/ }).count()) === 0, '« 2 » sans unité : ni Questions ni Plan accessibles depuis le fil des étapes');
    await p.getByRole('button', { name: /Continuer/ }).click();
    await p.waitForTimeout(150);
    verifier(
      (await etapeQuestions(p).count()) === 0 && (await etapeResultat(p).count()) === 0 && (await p.locator('#age-question-unite[role=alert]').isVisible()),
      '« 2 » sans unité, Continuer : aucun résultat, l’unité est exigée',
    );
    verifier((await p.evaluate(() => document.activeElement?.getAttribute('name'))) === 'age-unite', '« 2 » sans unité, Continuer : focus sur le choix de l’unité');
    await p.locator('#age-valeur').press('Enter');
    await p.waitForTimeout(100);
    verifier((await etapeQuestions(p).count()) === 0, '« 2 » sans unité, Entrée : toujours aucun résultat');
    await choisirUnite(p, 'mois');
    await p.getByRole('button', { name: /Continuer/ }).click();
    await etapeQuestions(p).waitFor();
    verifier(/2 mois/.test(await p.locator('.profil-en-cours').textContent()), 'Unité « mois » choisie : profil « 2 mois », questions affichées');
    verifier(u.erreurs.length === 0, `Aucune erreur dans la console ${u.erreurs.join(' | ')}`);
    await u.contexte.close();
  }

  /* ---------------- v5 : questionnaire ---------------- */
  console.log('Parcours 9 — questionnaire : « Non à tout » et sous-questions');
  {
    const q = await nouvellePage();
    const p = q.page;
    await p.goto(BASE + '/');
    await etapeProfil(p).waitFor();
    await p.locator('#age-valeur').fill('46 ans');
    await p.getByRole('button', { name: /Continuer/ }).click();
    await etapeQuestions(p).waitFor();
    verifier((await p.locator('#question-asthme').count()) === 0, 'Avant tout Oui : la question sur l’asthme (sous-question) n’est pas posée');
    await repondre(p, 'maladie_chronique', 'Oui');
    // L’asthme est une précision complémentaire (moteur : niveau « complementaire ») : sous la question, dans le
    // bloc replié « Autres précisions (facultatif) », qui ne s’ajoute pas aux questions affichées d’emblée.
    const precisions = p.locator('#question-maladie_chronique > .sous-questions > .autres-precisions');
    await precisions.waitFor();
    verifier(!(await p.locator('#question-asthme').isVisible()), 'Après « Oui » à maladie chronique : la précision sur l’asthme est repliée (facultative)');
    await precisions.locator('summary').click();
    await p.locator('#question-asthme').waitFor();
    verifier(await p.locator('#question-maladie_chronique .sous-questions #question-asthme').isVisible(), 'Après « Oui » à maladie chronique : la sous-question sur l’asthme est sous la question, dans « Autres précisions »');
    await repondre(p, 'asthme', 'Oui');
    await p.locator('#question-asthme_grave_suivi').waitFor();
    verifier(/assez grave/.test(await p.locator('#question-asthme_grave_suivi').textContent()), 'Après « Oui » à l’asthme : la question de gravité est posée');
    await repondre(p, 'asthme_grave_suivi', 'Oui');
    await repondre(p, 'immunodepression', 'Je ne sais pas');
    await repondre(p, 'diabete', 'Oui');
    const sante = p.locator('section.carte-groupe', { has: p.locator('h2', { hasText: 'Santé' }) });
    await sante.getByRole('button', { name: 'Non à tout' }).click();
    await p.waitForTimeout(150);
    const apres = {};
    for (const c of ['maladie_chronique', 'asthme', 'asthme_grave_suivi', 'immunodepression', 'diabete', 'renale_chronique', 'grossesse'])
      apres[c] = (await p.locator(`#question-${c}`).count()) ? await reponse(p, c) : 'absente';
    verifier(
      apres.maladie_chronique === 'present' && apres.asthme === 'present' && apres.asthme_grave_suivi === 'present' && apres.diabete === 'present' && apres.immunodepression === 'inconnu',
      `« Non à tout » ne modifie aucune réponse donnée (Oui, Je ne sais pas) ${JSON.stringify(apres)}`,
    );
    verifier(apres.renale_chronique === 'absent' && apres.grossesse === 'absent', '« Non à tout » répond Non aux questions restées sans réponse');
    verifier((await p.locator('.alerte-contradiction').count()) === 0, '« Non à tout » ne crée aucune contradiction avec un Oui');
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
    await p.locator('.tuile-puce', { hasText: 'Enceinte' }).click();
    await p.getByRole('button', { name: /Continuer/ }).click();
    await etapeQuestions(p).waitFor();
    const champ = p.locator('#semaines-grossesse');
    await champ.click();
    // Frappe lente, chiffre par chiffre : le champ ne doit pas être remplacé entre « 2 » et « 8 ».
    await champ.pressSequentially('28', { delay: 250 });
    verifier((await champ.inputValue()) === '28', `Semaines : « 28 » reste « 28 » pendant la saisie (${await champ.inputValue()})`);
    await champ.press('Tab');
    await p.waitForTimeout(150);
    verifier((await champ.inputValue()) === '28', `Semaines : « 28 » conservé après la sortie du champ (${await champ.inputValue()})`);
    await voirPlan(p);
    const dcat = rangeePlan(p, 'dcat-dt');
    const texte = (await dcat.count()) === 1 ? await dcat.innerText() : '';
    verifier(/actuellement 28 semaines/.test(texte), `Semaines : le dcaT est situé à 28 semaines dans le plan (${texte.replace(/\s+/g, ' ').slice(0, 160)})`);
    verifier(/Dose 1 dès aujourd’hui/.test(texte), 'Semaines : à 28 semaines, la dose de dcaT est possible dès aujourd’hui');
    verifier(g.erreurs.length === 0, `Aucune erreur dans la console ${g.erreurs.join(' | ')}`);
    await g.contexte.close();
  }

  /* ---------------- v5 : grossesse de 28 semaines (cible ≤ 6 actions) ---------------- */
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
    await action(() => p.locator('#age-valeur').fill('30'));
    await action(() => choisirUnite(p, 'ans'));
    await action(() => p.locator('.tuile-puce', { hasText: 'Enceinte' }).click());
    await action(() => p.getByRole('button', { name: /Continuer/ }).click());
    await etapeQuestions(p).waitFor();
    verifier((await reponse(p, 'grossesse')) === 'present', 'Tuile « Enceinte » : la grossesse est répondue Oui dans le questionnaire');
    // Le champ des semaines remplace les questions « 2e ou 3e trimestre » et « 32e à 36e semaine ».
    verifier(
      (await p.locator('#question-grossesse_13_semaines_plus, #question-grossesse_32_36_semaines').count()) === 0,
      'Questionnaire : plus de questions « trimestre » ni « 32e à 36e semaine » (remplacées par le champ des semaines)',
    );
    verifier(await p.locator('#question-grossesse .sous-questions #semaines-grossesse').isVisible(), 'Questionnaire : champ « Semaines de grossesse » sous « Enceinte : Oui »');
    await action(() => p.locator('#semaines-grossesse').fill('28'));
    await action(() => voirPlan(p));
    const actionsPlan = actions;

    const dcat = rangeePlan(p, 'dcat-dt');
    const inf = rangeePlan(p, 'inf-injectable');
    const texteDcat = (await dcat.count()) === 1 ? (await dcat.innerText()).replace(/\s+/g, ' ') : '';
    verifier(/actuellement 28 semaines/.test(texteDcat), `Plan : dcaT situé à 28 semaines (sortie du champ en cliquant « Voir le plan ») (${texteDcat.slice(0, 160)})`);
    verifier(/Dose 1 dès aujourd’hui/.test(texteDcat), 'Plan : à 28 semaines, la dose de dcaT est possible dès aujourd’hui');
    verifier(
      (await inf.count()) === 1 && /grossesse|trimestre/i.test(await inf.locator('.ligne-2').innerText()),
      'Plan : influenza (Inf injectable) listé, relié à la grossesse (2e ou 3e trimestre déduit des 28 semaines)',
    );
    verifier((await p.locator('.vue-plan .champ-semaines').count()) === 0, 'Plan : semaines connues, le champ n’est pas redemandé dans le plan');

    // Vaccins vivants et VPH : jamais « À faire » ni « dès aujourd’hui » pendant la grossesse; sinon sous « Après la grossesse ».
    const aFaire = p.locator('.vue-plan section.groupe-plan.statut-a_faire');
    let presentsApres = 0;
    for (const { id, sigle } of REPORTES_GROSSESSE) {
      const r = rangeePlan(p, id);
      const n = await r.count();
      verifier((await aFaire.locator(`#plan-${id}`).count()) === 0, `Grossesse : ${sigle} n’est pas dans « À faire »`);
      const texte = n ? (await r.innerText()).replace(/\s+/g, ' ') : '';
      verifier(!/dès aujourd’hui|à partir du/.test(texte), `Grossesse : ${sigle} n’est pas proposé « dès aujourd’hui » ni à une date (${texte.slice(0, 120) || 'absent du plan'})`);
      if (n) {
        presentsApres++;
        verifier(
          (await p.locator('.vue-plan section.groupe-plan.statut-reporte', { has: p.locator(`#plan-${id}`) }).count()) === 1,
          `Grossesse : ${sigle} figure sous « Après la grossesse »`,
        );
      }
    }
    verifier(presentsApres > 0 && /Après la grossesse/.test(await p.locator('#plan-reporte').innerText()), `Grossesse : un groupe « Après la grossesse » est affiché (${presentsApres} vaccin(s))`);
    const textePlan = await p.locator('.vue-plan').innerText();
    verifier(formulationsInterdites(textePlan).length === 0, `Plan : aucune formulation interdite ${formulationsInterdites(textePlan).join(' | ')}`);
    await p.screenshot({ path: 'captures/10-plan-grossesse.png', fullPage: true });

    // PDF « Dossier clinique ».
    actions++;
    const clinique = await exporterPdf(p, 'clinique', 'captures/10-plan-grossesse.pdf');
    verifier(clinique.imprime, 'PDF dossier clinique : « Exporter en PDF › Dossier clinique » lance l’impression');
    verifier(clinique.visible, 'PDF dossier clinique : la synthèse est rendue pour l’impression');
    verifier(/dcaT/.test(clinique.texte) && /Inf injectable/.test(clinique.texte) && /Plan vaccinal/i.test(clinique.texte), 'PDF dossier clinique : le plan vaccinal (dcaT, Inf injectable) est dans le document');
    verifier(formulationsInterdites(clinique.texte).length === 0, `PDF dossier clinique : aucune formulation interdite ${formulationsInterdites(clinique.texte).join(' | ')}`);
    verifier(clinique.pdf.length > 10000 && clinique.pdf.subarray(0, 5).toString() === '%PDF-', `PDF dossier clinique généré (${clinique.pdf.length} octets, ${clinique.pages} pages)`);
    // PDF « Plan pour la personne ».
    const personne = await exporterPdf(p, 'personne', 'captures/10-plan-grossesse-personne.pdf');
    verifier(personne.imprime && personne.visible, 'PDF pour la personne : « Exporter en PDF › Plan pour la personne » lance l’impression du plan simplifié');
    verifier(/Votre plan vaccinal/.test(personne.texte) && /dcaT/.test(personne.texte), 'PDF pour la personne : titre « Votre plan vaccinal » et dcaT');
    verifier(!/https?:\/\/|msss\.gouv|Code [GRA]\b/.test(personne.texte), 'PDF pour la personne : ni adresse web ni code G/R/A');
    verifier(formulationsInterdites(personne.texte).length === 0, `PDF pour la personne : aucune formulation interdite ${formulationsInterdites(personne.texte).join(' | ')}`);
    verifier(personne.pages === 1, `PDF pour la personne : tient sur 1 page pour le cas grossesse (${personne.pages} page(s))`);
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

    // Même grossesse, sans carnet : la conduite « statut non prouvé » ajoute RRO et Var (calendrier des adultes);
    // pendant la grossesse, ils restent « Après la grossesse », à l’écran et dans les deux PDF.
    await p.locator('.historique-plan .interrupteur').click();
    await p.waitForTimeout(150);
    for (const { id, sigle } of REPORTES_GROSSESSE.filter((x) => x.id === 'rro' || x.id === 'var')) {
      verifier(
        (await p.locator('.vue-plan section.groupe-plan.statut-reporte', { has: p.locator(`#plan-${id}`) }).count()) === 1 &&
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
      actionsPlan <= 6,
      `Grossesse : plan affiché en ${actionsPlan} actions, cible ≤ 6 (${actions} avec l’export PDF, ${Math.round(duree / 100) / 10} s)`,
    );
    verifier(duree < 30000, `Grossesse : plan exporté en moins de 30 s (${Math.round(duree / 100) / 10} s)`);
    verifier(new URL(p.url()).pathname === '/' && !new URL(p.url()).search && !new URL(p.url()).hash, 'Grossesse : aucune donnée de profil dans l’URL');
    verifier(g.erreurs.length === 0, `Aucune erreur dans la console ${g.erreurs.join(' | ')}`);
    await confidentialite(p, 'Parcours 10', g.journal);
    await g.contexte.close();
  }

  /* ---------------- v5 (intégration E + F) : questionnaire court, bébé, préposée sans carnet, tabac ---------------- */
  console.log('Parcours 10 ter — questionnaire : au plus 10 questions essentielles d’emblée (4 profils)');
  for (const [age, unite, puces] of [
    ['30', 'ans', ['Enceinte']],
    ['67', 'ans', ['Maladie chronique']],
    ['2', 'mois', []],
    ['45', 'ans', ['Travaille en santé']],
  ]) {
    const q = await nouvellePage();
    const p = q.page;
    await p.goto(BASE + '/');
    await etapeProfil(p).waitFor();
    await p.locator('#age-valeur').fill(age);
    await choisirUnite(p, unite);
    for (const x of puces) await p.locator('.tuile-puce', { hasText: x }).click();
    await p.getByRole('button', { name: /Continuer/ }).click();
    await etapeQuestions(p).waitFor();
    const nom = `${age} ${unite}${puces.length ? ` + ${puces.join(', ')}` : ''}`;
    const essentielles = await p.locator('.etape-questions .carte-groupe:not(.autres-situations) fieldset.question').filter({ visible: true }).count();
    verifier(essentielles > 0 && essentielles <= 10, `Questionnaire (${nom}) : ${essentielles} questions essentielles affichées d’emblée (au plus 10)`);
    const autres = p.locator('details.autres-situations');
    if (await autres.count())
      verifier(
        !(await autres.evaluate((d) => d.open)) && /Autres situations\s*\(facultatif\)/.test(await autres.locator('summary').innerText()),
        `Questionnaire (${nom}) : les questions complémentaires sont repliées sous « Autres situations (facultatif) »`,
      );
    const jauge = await p.locator('#jauge-questions [role=progressbar]').getAttribute('aria-valuemax');
    verifier(Number(jauge) <= 11, `Questionnaire (${nom}) : la jauge compte les questions essentielles seulement (${jauge})`);
    verifier(q.erreurs.length === 0, `Aucune erreur dans la console ${q.erreurs.join(' | ')}`);
    await q.contexte.close();
  }

  console.log('Parcours 10 quater — bébé de 2 mois : pas d’HB ni de Hib séparés, visites aux repères de 4 mois et 1 an');
  {
    const b = await nouvellePage();
    const p = b.page;
    await p.goto(BASE + '/');
    await etapeProfil(p).waitFor();
    await p.locator('#age-valeur').fill('2');
    await choisirUnite(p, 'mois');
    await p.getByRole('button', { name: /Continuer/ }).click();
    await etapeQuestions(p).waitFor();
    await voirPlan(p);
    const aFaire = p.locator('.vue-plan section.groupe-plan.statut-a_faire');
    verifier((await rangeePlan(p, 'dcat-hb-vpi-hib').count()) === 1 && (await aFaire.locator('#plan-dcat-hb-vpi-hib').count()) === 1, 'Bébé : DCaT-HB-VPI-Hib à faire');
    for (const [id, sigle] of [
      ['hb', 'HB'],
      ['hib', 'Hib'],
    ]) {
      verifier((await aFaire.locator(`#plan-${id}`).count()) === 0, `Bébé : ${sigle} ne figure pas comme vaccin séparé à faire`);
      const suivantes = await aFaire.locator('.dose-suivante .sigle').allTextContents();
      verifier(!suivantes.includes(sigle), `Bébé : aucune dose de ${sigle} séparée dans les visites suivantes (${suivantes.join(', ')})`);
    }
    verifier(
      /Inclut aussi[^.]*\bHB\b[^.]*\bHib\b/.test(await rangeePlan(p, 'dcat-hb-vpi-hib').innerText()),
      'Bébé : la rangée DCaT-HB-VPI-Hib indique qu’elle inclut HB et Hib (ne pas les donner séparément)',
    );
    const ref = aujourdhuiQuebec();
    const naissance = moinsMois(ref, 2);
    const attendues = [`à partir du ${dateLongue(moinsMois(naissance, -4))}`, `à partir du ${dateLongue(moinsMois(naissance, -12))}`];
    const dates = (await aFaire.locator('.visite-plan .date-visite').allTextContents()).map((t) => t.trim());
    verifier(dates[0] === 'aujourd’hui', `Bébé : visite 1 aujourd’hui (${dates[0]})`);
    verifier(
      JSON.stringify(dates.slice(1).filter((d) => d.startsWith('à partir du'))) === JSON.stringify(attendues),
      `Bébé : prochaines visites aux repères de 4 mois et 1 an (${attendues.join(', ')}) — affiché : ${dates.slice(1).join(', ')}`,
    );
    verifier(b.erreurs.length === 0, `Aucune erreur dans la console ${b.erreurs.join(' | ')}`);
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
    await p.locator('.tuile-puce', { hasText: 'Travaille en santé' }).click();
    await p.getByRole('button', { name: /Continuer/ }).click();
    await etapeQuestions(p).waitFor();
    await p.locator('.case-carnet input').check();
    await voirPlan(p);
    verifier(/Amorcer la vaccination/.test(await p.locator('.amorcer-plan').innerText()), 'Sans carnet : « Amorcer la vaccination selon le PIQ » en tête du plan');
    const aFaire = p.locator('.vue-plan section.groupe-plan.statut-a_faire');
    for (const [id, sigle] of [
      ['rro', 'RRO'],
      ['dcat-dt', 'dcaT'],
    ]) {
      const r = rangeePlan(p, id);
      verifier((await aFaire.locator(`#plan-${id}`).count()) === 1, `Sans carnet : ${sigle} figure à faire`);
      const motif = (await r.count()) ? (await r.locator('.fait-pourquoi').innerText()).replace(/\s+/g, ' ') : '';
      verifier(/statut vaccinal non prouvé/i.test(motif), `Sans carnet : ${sigle} avec le motif « statut vaccinal non prouvé » (${motif.trim()})`);
    }
    verifier(!/Vérifier le carnet/.test(await aFaire.innerText()), 'Sans carnet : aucune ligne à faire ne demande de « vérifier le carnet »');
    // Détails du RRO (ajouté par la conduite du PIQ, sans produit du moteur) : le tiroir s’ouvre et cite le PIQ.
    await rangeePlan(p, 'rro').getByRole('button', { name: /Détails/ }).click();
    const t = p.locator('dialog.tiroir[open]');
    await t.waitFor();
    verifier(/Statut vaccinal non prouvé/i.test(await t.innerText()), 'Sans carnet : le tiroir du RRO s’ouvre et donne le motif du PIQ');
    await fermerTiroir(p);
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
    await p.getByRole('button', { name: /Continuer/ }).click();
    await etapeQuestions(p).waitFor();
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

  /* ---------------- v5 : vaccins reçus ---------------- */
  console.log('Parcours 11 — vaccins reçus : Zona-SU, 1 dose il y a 11 mois');
  {
    const v = await nouvellePage({ viewport: { width: 1366, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] });
    const p = v.page;
    await p.goto(BASE + '/');
    await etapeProfil(p).waitFor();
    await p.locator('#age-valeur').fill('67');
    await choisirUnite(p, 'ans');
    await p.locator('.tuile-puce', { hasText: 'Maladie chronique' }).click();
    await p.getByRole('button', { name: /Continuer/ }).click();
    await etapeQuestions(p).waitFor();
    verifier((await reponse(p, 'maladie_chronique')) === 'present', 'Tuile « Maladie chronique » : répondue Oui');
    await repondre(p, 'diabete', 'Oui');
    await voirPlan(p);
    const zona = rangeePlan(p, 'zona-su');
    verifier((await zona.count()) === 1, 'Plan : Zona-SU figure dans le plan (67 ans, diabète)');

    const ref = aujourdhuiQuebec();
    const derniere = moinsMois(ref, 11);
    // Intervalle minimal du PIQ entre les doses 1 et 2 de Zona-SU : 4 semaines; jamais avant la date de référence.
    const attendue = [plusJours(derniere, 28), ref].sort().at(-1);
    await zona.getByRole('button', { name: /Déjà reçu/ }).click();
    const editeur = p.locator('#editeur-zona-su');
    await editeur.waitFor();
    verifier(((await editeur.locator('output').textContent()) ?? '').trim() === '1', '« Déjà reçu » : 1 dose inscrite par défaut');
    await p.locator('#recu-zona-su-date').fill(derniere);
    await p.waitForTimeout(200);
    const ligne = await zona.locator('.ligne-2').innerText();
    verifier(ligne.includes(`1 dose reçue · le ${dateLongue(derniere)}`), `Plan : « 1 dose reçue le ${dateLongue(derniere)} » affiché`);
    verifier(
      ligne.includes(`Dose 2 à partir du ${dateLongue(attendue)}`) || (attendue === ref && ligne.includes('Dose 2 dès aujourd’hui')),
      `Plan : dose 2 au plus tôt le ${dateLongue(attendue)} (dernière dose ${dateLongue(derniere)} + 4 semaines, pas avant aujourd’hui) — affiché : ${ligne.match(/Dose 2[^\n·]*/)?.[0]}`,
    );
    await p.getByRole('button', { name: /Copier la synthèse/ }).click();
    await p.waitForFunction(() => document.querySelector('.message-copie')?.textContent?.includes('copiée'));
    let presse = await p.evaluate(() => navigator.clipboard.readText());
    const blocZona = presse.split('\n- ').find((b) => b.startsWith('Zona-SU')) ?? '';
    verifier(blocZona.includes(`Dose 2 à partir du ${dateLongue(attendue)}`), `Copier : « Dose 2 à partir du ${dateLongue(attendue)} » dans le texte copié`);
    verifier(presse.includes(`Zona-SU : 1 dose reçue · le ${dateLongue(derniere)}`), 'Copier : la dose reçue est déclarée dans le texte copié');
    verifier(formulationsInterdites(presse).length === 0, `Copier : aucune formulation interdite ${formulationsInterdites(presse).join(' | ')}`);

    // Même saisie avec une dose récente : la date minimale tombe dans le futur et s’affiche « à partir du ».
    const recente = plusJours(ref, -14);
    const attendue2 = plusJours(recente, 28);
    await p.locator('#recu-zona-su-date').fill(recente);
    await p.waitForTimeout(200);
    const ligne2 = await rangeePlan(p, 'zona-su').locator('.ligne-2').innerText();
    verifier(ligne2.includes(`Dose 2 à partir du ${dateLongue(attendue2)}`), `Dose reçue il y a 14 jours : « Dose 2 à partir du ${dateLongue(attendue2)} » (intervalle minimal 4 semaines)`);
    verifier(
      (await p.locator('.visite-plan', { hasText: `à partir du ${dateLongue(attendue2)}` }).count()) === 1,
      `Plan : visite « à partir du ${dateLongue(attendue2)} » pour la dose 2 de Zona-SU`,
    );
    await p.getByRole('button', { name: /Copier la synthèse/ }).click();
    await p.waitForTimeout(300);
    presse = await p.evaluate(() => navigator.clipboard.readText());
    verifier(presse.includes(`Dose 2 à partir du ${dateLongue(attendue2)}`), `Copier : « Dose 2 à partir du ${dateLongue(attendue2)} » dans le texte copié`);
    const textePlan = await p.locator('.vue-plan').innerText();
    verifier(formulationsInterdites(textePlan).length === 0, `Plan : aucune formulation interdite ${formulationsInterdites(textePlan).join(' | ')}`);
    await p.screenshot({ path: 'captures/11-vaccins-recus.png', fullPage: true });
    verifier(new URL(p.url()).pathname === '/' && !new URL(p.url()).search && !new URL(p.url()).hash, 'Vaccins reçus : aucune donnée dans l’URL');
    verifier(v.erreurs.length === 0, `Aucune erreur dans la console ${v.erreurs.join(' | ')}`);
    await confidentialite(p, 'Parcours 11', v.journal);
    // Nouveau profil : les doses reçues sont effacées.
    await p.getByRole('button', { name: 'Nouveau profil' }).first().click();
    await p.locator('#age-valeur').fill('67 ans');
    await p.getByRole('button', { name: /Continuer/ }).click();
    await etapeQuestions(p).waitFor();
    await voirPlan(p);
    verifier((await p.locator('.vue-plan').innerText()).includes('reçue') === false, 'Nouveau profil : aucune dose reçue conservée');
    await v.contexte.close();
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
    await p.waitForSelector('.tuile-puce');
    let d = await debord();
    verifier(d <= 0, `320 px étape Profil (âge et puces) : aucun défilement horizontal (${d}px)`);
    await p.locator('.tuile-puce', { hasText: 'Enceinte' }).click();
    await p.getByRole('button', { name: /Continuer/ }).click();
    await etapeQuestions(p).waitFor();
    d = await debord();
    verifier(d <= 0, `320 px étape Questions : aucun défilement horizontal (${d}px)`);
    await voirPlan(p);
    for (const nom of ['Plan vaccinal', 'Produits', 'Calendrier', 'Synthèse']) {
      await onglet(p, nom);
      await p.waitForTimeout(150);
      d = await debord();
      verifier(d <= 0, `320 px résultat, onglet ${nom} : aucun défilement horizontal (${d}px)`);
    }
    await onglet(p, 'Plan vaccinal');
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
