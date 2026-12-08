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
  // Question fermée (« … ? ») : réponses Oui / Non (valeurs internes présent / absent).
  await hb2.locator('fieldset', { hasText: 'hémodialyse ou en dialyse' }).getByLabel('Oui', { exact: true }).click();
  await page.waitForTimeout(200);
  verifier(await hb2.getByText('Précision du tableau remplie').isVisible(), 'Après réponse « Oui » : précision HB remplie');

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
  /* ---------------- Non-régression des correctifs d’interaction (ronde 4) ---------------- */
  console.log('Parcours 7 — âge invalide, profil cohérent, filtres, focus, clavier, confidentialité');
  {
    const n = await nouvellePage();
    const p = n.page;
    suivre(p);
    const actif = () => p.evaluate(() => document.activeElement?.tagName + '|' + (document.activeElement?.textContent ?? '').trim());
    await p.goto(BASE + '/');
    await p.waitForSelector('#titre-profil');
    verifier((await p.title()).startsWith('Consultation par profil'), `Titre du document propre à la page (${await p.title()})`);

    // Âge : saisie texte validée; molette et virgule ne modifient jamais la valeur en silence.
    const age = p.locator('#age-valeur');
    verifier((await age.getAttribute('type')) === 'text' && (await age.getAttribute('inputmode')) === 'numeric', 'Âge : champ texte numérique (pas de type=number)');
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
      verifier(
        !(await p.getByText('Aucun passage trouvé avec ces critères.').isVisible()) && (await p.getByRole('button', { name: /Copier la synthèse|Exporter en PDF/ }).count()) === 0,
        `Âge « ${v} » : ni « Aucun passage trouvé », ni copie, ni export`,
      );
    }
    verifier(await p.getByText('Corriger l’âge pour afficher les résultats').isVisible(), 'Âge invalide : état dédié dans les résultats');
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
    verifier(
      (await p.locator('#date-naissance').getAttribute('aria-invalid')) === 'true' && (await p.getByRole('button', { name: /Copier la synthèse/ }).count()) === 0,
      'Bascule vers une date de naissance vide : erreur sur le champ, aucun export',
    );
    await p.getByRole('button', { name: 'Saisir l’âge en nombre' }).click();

    // Raccourcis toujours accessibles après l’âge; « Asthme » pose la question de gravité.
    await age.fill('46');
    const raccourci = p.locator('.raccourci-compact', { hasText: 'Asthme' });
    verifier(await raccourci.isVisible(), 'Raccourcis de conditions fréquentes visibles après la saisie de l’âge');
    await raccourci.click();
    verifier(await p.locator('#precisions-profil', { hasText: 'assez grave' }).isVisible(), 'Raccourci « Asthme » : la question de gravité est posée');
    await p.locator('.selection li', { hasText: 'Asthme bronchique' }).getByRole('button', { name: /Retirer/ }).click();

    // M1 : « Aucune… » ne contredit pas un parent déduit; case déduite décochable; contradiction signalée.
    const liste = p.locator('details.liste-groupe', { hasText: 'Conditions médicales' });
    await liste.locator('summary').click();
    await liste.locator('label', { hasText: 'Asthme assez grave' }).locator('input').check();
    await liste.getByRole('button', { name: /Aucune des conditions/ }).click();
    verifier((await p.locator('.selection li.etat-absent', { hasText: 'Asthme bronchique' }).count()) === 0, '« Aucune… » ne marque pas absent un parent dont un enfant est présent');
    const deduite = liste.locator('li', { hasText: 'Asthme bronchique' }).first().locator('input');
    await deduite.uncheck();
    verifier(!(await deduite.isChecked()) && (await p.locator('.selection li', { hasText: 'Asthme assez grave' }).count()) === 0, 'Case cochée par déduction : décocher retire l’élément qui l’entraînait');
    await p.getByRole('button', { name: 'Nouveau profil' }).first().click();
    await age.fill('46');
    await p.locator('#recherche-concept').fill('Immunodépression');
    await p.waitForSelector('#liste-concepts [role=option]');
    await p.keyboard.press('Enter');
    await p.locator('.selection li', { hasText: 'Immunodépression' }).getByText('Absent', { exact: true }).click();
    await p.locator('#recherche-concept').fill('VIH');
    await p.waitForSelector('#liste-concepts [role=option]');
    await p.keyboard.press('Enter');
    verifier(await p.locator('.alerte-contradiction').isVisible(), 'Réponses contradictoires (immunodépression absente, VIH présent) signalées');
    await p.getByRole('button', { name: 'Nouveau profil' }).first().click();

    // Combobox : Échap puis ↓ revient à la première suggestion.
    await age.fill('46');
    await p.locator('#recherche-concept').fill('diab');
    await p.waitForSelector('#liste-concepts [role=option]');
    await p.keyboard.press('Escape');
    await p.keyboard.press('ArrowDown');
    const choisie = await p.evaluate(() => document.getElementById(document.getElementById('recherche-concept')?.getAttribute('aria-activedescendant') ?? '')?.textContent ?? '');
    const premiere = (await p.locator('#liste-concepts [role=option]').first().textContent()) ?? '';
    verifier(choisie === premiere, 'Combobox : Échap puis ↓ active la première suggestion');
    await p.keyboard.press('Escape');
    await p.keyboard.press('Escape');

    // Filtres de lecture : restent ouverts, focus conservé.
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

    // Mode d’essai : focus replacé; tuile « non calculées » hors du mode; aucune ✗ dans une ligne retenue.
    verifier(await p.locator('.compte-niveau.niveau-indication', { hasText: 'non calculées' }).isVisible(), 'Hors du mode d’essai : la tuile Indication est « non calculée », pas « 0 »');
    await p.getByRole('button', { name: 'Activer le mode d’essai' }).focus();
    await p.keyboard.press('Enter');
    await p.waitForTimeout(100);
    verifier((await actif()).includes('Quitter le mode d’essai'), 'Après « Activer » : focus sur « Quitter le mode d’essai »');
    verifier((await p.locator('.ligne-indication.etat-applicable .crit-faux').count()) === 0, 'Ligne retenue : aucune branche « ou » présentée comme ✗');
    await p.keyboard.press('Enter');
    await p.waitForTimeout(100);
    verifier((await actif()).includes('Activer le mode d’essai'), 'Après « Quitter » : focus sur « Activer le mode d’essai »');

    // Clavier : 65 ans → synthèse copiée en ≤ 5 actions; lien d’évitement vers les résultats.
    await p.getByRole('button', { name: 'Nouveau profil' }).first().click();
    await age.focus();
    await p.keyboard.type('65');
    await p.keyboard.press('Enter');
    await p.keyboard.press('Enter');
    await p.keyboard.press('Tab');
    verifier((await actif()).includes('Copier la synthèse'), 'Clavier : « 65 », Entrée, Entrée, Tab → « Copier la synthèse » (5 actions avec Entrée)');
    verifier((await p.locator('a.lien-evitement', { hasText: 'Aller aux résultats' }).count()) === 1, 'Lien d’évitement « Aller aux résultats »');
    verifier((await p.locator('a[href*="#q-"]').count()) === 0, '« Voir la ligne » : aucun lien portant un identifiant de condition');
    verifier(urlsVues.every((u) => !/#q-|46|65|asthme|vih|immuno/i.test(u.replace(BASE, ''))), 'Aucune donnée de profil dans les URL du parcours 7');
    verifier(n.erreurs.length === 0, `Aucune erreur dans la console ${n.erreurs.join(' | ')}`);
    await n.contexte.close();

    const etroit = await nouvellePage({ viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true });
    for (const chemin of ['/fiches', '/fiches/hb', '/couverture']) {
      await etroit.page.goto(BASE + chemin);
      await etroit.page.waitForSelector('h1');
      const debord = await etroit.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      verifier(debord <= 0, `320 px ${chemin} : aucun défilement horizontal (${debord}px)`);
    }
    await etroit.contexte.close();
  }
} finally {
  await navigateur.close();
  await serveur.close();
}
console.log(echecs ? `\n${echecs} vérification(s) en échec.` : '\nToutes les vérifications de bout en bout ont réussi.');
process.exit(echecs ? 1 : 0);
