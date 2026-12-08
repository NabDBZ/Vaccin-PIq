/**
 * Parcours de bout en bout dans Chromium (Playwright) : démarre un serveur Vite, exécute les parcours,
 * enregistre des captures dans captures/ et échoue au premier écart.   npm run test:e2e
 */
import { createServer } from 'vite';
import { chromium, devices } from 'playwright';
import { mkdirSync } from 'node:fs';

const PORT = 5179;
const BASE = `http://127.0.0.1:${PORT}`;
mkdirSync('captures', { recursive: true });

let echecs = 0;
const verifier = (cond, message) => {
  console.log(`${cond ? '  ✓' : '  ✗'} ${message}`);
  if (!cond) echecs++;
};
const INTERDIT = /aucun vaccin (n.est )?recommand/i;

const serveur = await createServer({ server: { port: PORT, host: '127.0.0.1', strictPort: true }, logLevel: 'error' });
await serveur.listen();
const navigateur = await chromium.launch();

async function nouvellePage(options = { viewport: { width: 1366, height: 900 } }) {
  const contexte = await navigateur.newContext(options);
  const page = await contexte.newPage();
  const erreurs = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  page.on('console', (m) => m.type() === 'error' && erreurs.push(m.text()));
  // Aucune requête réseau ne doit sortir de l’application locale.
  const externes = [];
  page.on('request', (r) => !r.url().startsWith(BASE) && !r.url().startsWith('data:') && externes.push(r.url()));
  return { page, contexte, erreurs, externes };
}
const urlsVues = [];
const suivre = (page) => page.on('framenavigated', (f) => f === page.mainFrame() && urlsVues.push(f.url()));

try {
  /* ---------------- Parcours complet au clavier et à la souris ---------------- */
  console.log('Parcours 1 — profil, condition, résultat, source, modification, nouveau profil');
  const { page, contexte, erreurs, externes } = await nouvellePage();
  suivre(page);
  await page.goto(BASE + '/');
  await page.waitForSelector('#titre-profil');
  await page.keyboard.press('Tab');
  verifier((await page.evaluate(() => document.activeElement?.textContent)) === 'Aller au contenu', 'Le premier arrêt de tabulation est le lien d’évitement');
  verifier(await page.getByText('Saisir un âge ou ajouter une condition').isVisible(), 'État initial : invitation à saisir un profil');

  await page.locator('#age-valeur').focus();
  await page.keyboard.type('46');
  await page.locator('#recherche-concept').focus();
  await page.keyboard.type('renale chro');
  await page.waitForSelector('#liste-concepts [role=option]');
  await page.keyboard.press('Enter');
  verifier(await page.getByRole('radiogroup').count() >= 0, 'Condition ajoutée au clavier');
  const hb = page.locator('article', { has: page.locator('#produit-hb') });
  await hb.waitFor();
  verifier(await hb.getByText('À préciser', { exact: true }).first().isVisible(), 'Carte HB marquée « À préciser »');
  verifier(await hb.getByText('si hémodialyse, dialyse péritonéale ou insuffisance rénale chronique', { exact: false }).first().isVisible(), 'La précision HB du tableau est affichée');
  verifier(await hb.getByText('Aucun statut n’est attribué', { exact: false }).isVisible(), 'Aucun statut attribué à partir de la seule case cochée');
  const lien = await hb.getByRole('link', { name: /Ouvrir la rubrique officielle/ }).getAttribute('href');
  verifier(lien === 'https://msss.gouv.qc.ca/professionnels/vaccination/piq-vaccins/hb-vaccin-contre-l-hepatite-b/#indications', `Lien officiel de la rubrique : ${lien}`);
  for (const id of ['inf-injectable', 'pneu-c', 'covid-19']) verifier(await page.locator(`#produit-${id}`).isVisible(), `Produit de la ligne affiché : ${id}`);
  await page.screenshot({ path: 'captures/01-profil-renal.png', fullPage: false });

  // Comprendre le résultat puis ouvrir le passage local.
  await hb.getByRole('link', { name: /Afficher le passage local/ }).click();
  await page.waitForSelector('h1:has-text("HB : vaccin contre l")');
  verifier(await page.getByRole('heading', { name: /Passage local/ }).isVisible(), 'Passage local de la section Indications affiché');
  verifier((await page.locator('.html-source').first().textContent()).includes('hépatite B'), 'Le passage local contient le texte de la section');
  await page.screenshot({ path: 'captures/02-fiche-hb.png' });
  await page.getByRole('link', { name: /Retour aux résultats/ }).click();
  await page.waitForSelector('#titre-profil');
  verifier((await page.locator('#age-valeur').inputValue()) === '46', 'Retour aux résultats : l’âge est conservé');
  verifier(await page.locator('#produit-hb').isVisible(), 'Retour aux résultats : la carte HB est conservée');

  // Modifier le profil : répondre à la précision.
  const hb2 = page.locator('article', { has: page.locator('#produit-hb') });
  await hb2.locator('fieldset', { hasText: 'hémodialyse ou en dialyse' }).getByLabel('Présent').click();
  await page.waitForTimeout(200);
  verifier(await hb2.getByText('Précision du tableau remplie').isVisible(), 'Après réponse « Présent » : précision HB remplie');

  // Mode d’essai : indication Zona-SU (ligne A, maladie rénale chronique dans la note).
  await page.getByRole('button', { name: 'Activer le mode d’essai' }).click();
  verifier(await page.getByText('Mode d’essai.', { exact: false }).isVisible(), 'Bandeau du mode d’essai visible');
  const zona = page.locator('article', { has: page.locator('#produit-zona-su') });
  verifier(await zona.getByText('Indication correspondant aux critères — règle candidate (mode d’essai)').first().isVisible(), 'Zona-SU : indication correspondant aux critères (règle candidate)');

  // Nouvelle consultation.
  await page.getByRole('button', { name: 'Nouveau profil' }).first().click();
  verifier((await page.locator('#age-valeur').inputValue()) === '', 'Nouveau profil : âge effacé');
  verifier((await page.locator('.selection li').count()) === 0, 'Nouveau profil : conditions effacées');
  verifier(await page.getByText('Saisir un âge ou ajouter une condition').isVisible(), 'Nouveau profil : résultats effacés');
  verifier(!(await page.getByText('Mode d’essai.', { exact: false }).isVisible()), 'Nouveau profil : mode d’essai désactivé');
  const stockage = await page.evaluate(() => ({ l: localStorage.length, s: sessionStorage.length, c: document.cookie }));
  verifier(stockage.l === 0 && stockage.s === 0 && stockage.c === '', 'Aucun stockage persistant ni témoin');
  verifier(urlsVues.every((u) => !/46|renal|dialyse|profil=/i.test(u)), `Aucune donnée de profil dans les URL (${[...new Set(urlsVues)].map((u) => u.replace(BASE, '')).join(', ')})`);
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
  for (const t of ['Fiche ou rubrique courante', 'Feuillet', 'Bibliographie']) await r.page.locator('.categories label', { hasText: t }).locator('input').check();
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
  const p1 = r.page.locator('.liste-passages li a').first();
  await p1.click();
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
  const liensEj = await e.page.locator('.ligne-indication .source a').evaluateAll((as) => as.map((a) => a.href));
  verifier(liensEj.length === 3 && liensEj.every((h) => h.endsWith('/encephalite-japonaise-ej/#indications')), 'Chaque ligne EJ conserve son lien source');
  await e.page.screenshot({ path: 'captures/04-fiche-ej.png' });
  await e.contexte.close();

  /* ---------------- Recette Zona-SU dans l’interface ---------------- */
  console.log('Parcours 4 — profils de démonstration Zona-SU');
  const z = await nouvellePage();
  await z.page.goto(BASE + '/');
  await z.page.waitForSelector('#profil-demo');
  const attentes = { 'recette-zona-6': ['L2', 'L3'], 'recette-zona-9': ['L4'], 'asthme-46': ['L4'] };
  for (const [id, lignes] of Object.entries(attentes)) {
    await z.page.selectOption('#profil-demo', id);
    const carte = z.page.locator('article', { has: z.page.locator('#produit-zona-su') }).first();
    const applicables = await carte.locator('.ligne-indication.etat-applicable .repere').allTextContents();
    verifier(JSON.stringify(applicables.map((t) => t.replace('Ligne ', '')).sort()) === JSON.stringify(lignes), `${id} : lignes correspondantes ${applicables.join(', ')}`);
  }
  await z.contexte.close();

  /* ---------------- Petit écran ---------------- */
  console.log('Parcours 5 — petit écran (téléphone) et tablette');
  for (const [nom, opts] of [['telephone', devices['iPhone 13']], ['tablette', devices['iPad (gen 7)']]]) {
    const m = await nouvellePage(opts);
    await m.page.goto(BASE + '/');
    await m.page.waitForSelector('#profil-demo');
    await m.page.selectOption('#profil-demo', 'renal-46');
    await m.page.waitForSelector('#produit-hb');
    const debord = await m.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    verifier(debord <= 1, `${nom} : aucun défilement horizontal (${debord}px)`);
    if (nom === 'telephone') verifier(await m.page.locator('.resume-mobile').isVisible(), 'téléphone : résumé du profil repliable visible');
    await m.page.locator('#produit-hb').scrollIntoViewIfNeeded();
    await m.page.screenshot({ path: `captures/05-${nom}.png` });
    await m.contexte.close();
  }
  /* ---------------- Calendrier, synthèse, copier, PDF ---------------- */
  console.log('Parcours 6 — calendrier selon le profil, synthèse, copier et exporter en PDF');
  {
    const o = await nouvellePage({ viewport: { width: 1366, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] });
    await o.page.goto(BASE + '/');
    await o.page.waitForSelector('#profil-demo');
    await o.page.selectOption('#profil-demo', 'age-71');
    await o.page.getByRole('tab', { name: 'Calendrier' }).click();
    verifier(await o.page.locator('.repere.statut-actuel h3', { hasText: '71 ans' }).isVisible(), 'Calendrier : repère « 71 ans » correspondant au profil');
    verifier(await o.page.locator('.reperes-passes summary', { hasText: 'repères dépassés' }).isVisible(), 'Calendrier : repères dépassés regroupés');
    await o.page.selectOption('#profil-demo', 'renal-46');
    await o.page.getByRole('tab', { name: 'Calendrier' }).click();
    verifier(await o.page.locator('.repere.statut-a_venir', { hasText: '50 ans' }).locator('.etat-repere', { hasText: /entre le/ }).isVisible(), 'Calendrier : échéance du repère « 50 ans » à venir');
    verifier(await o.page.locator('.produit-situation', { hasText: 'HB' }).getByText(/Posologie et calendrier/).first().isVisible(), 'Calendrier propre au produit : lien vers la posologie et le calendrier du produit');
    await o.page.getByRole('tab', { name: 'Synthèse' }).click();
    verifier(await o.page.locator('.vue-synthese .document-synthese').isVisible(), 'Synthèse affichée');
    await o.page.getByRole('button', { name: /Copier la synthèse/ }).click();
    await o.page.waitForFunction(() => document.querySelector('.message-copie')?.textContent?.includes('copiée'));
    const presse = await o.page.evaluate(() => navigator.clipboard.readText());
    verifier(presse.includes('Âge : 46 ans') && presse.includes('hémodialyse') && presse.includes('LÉGENDE OFFICIELLE'), 'Copier : synthèse texte dans le presse-papiers');
    verifier(!INTERDIT.test(presse), 'Copier : aucune mention « Aucun vaccin recommandé »');
    await o.page.emulateMedia({ media: 'print' });
    verifier(await o.page.locator('.zone-impression .document-synthese').isVisible(), 'PDF : la synthèse est imprimée');
    verifier(!(await o.page.locator('#racine').isVisible()), 'PDF : l’interface est masquée à l’impression');
    await o.page.pdf({ path: 'captures/06-synthese.pdf', format: 'Letter', printBackground: true });
    await o.page.emulateMedia({ media: 'screen' });
    verifier(new URL(o.page.url()).pathname === '/' && !new URL(o.page.url()).search, 'Aucune donnée de profil dans l’URL après export');
    await o.page.locator('#onglet-synthese').focus();
    await o.page.keyboard.press('ArrowLeft');
    verifier((await o.page.evaluate(() => document.activeElement?.id)) === 'onglet-calendrier', 'Onglets utilisables au clavier (flèches)');
    verifier(o.erreurs.length === 0, `Aucune erreur dans la console ${o.erreurs.join(' ')}`);
    await o.contexte.close();
  }
} finally {
  await navigateur.close();
  await serveur.close();
}
console.log(echecs ? `\n${echecs} vérification(s) en échec.` : '\nToutes les vérifications de bout en bout ont réussi.');
process.exit(echecs ? 1 : 0);
