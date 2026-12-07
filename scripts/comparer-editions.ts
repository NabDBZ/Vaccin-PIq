/**
 * Compare deux éditions importées et liste les règles à réviser.
 *
 *   npm run comparer -- <ancienne> <nouvelle>      ex. npm run comparer -- 2026-12-07 2027-03-15
 *
 * Produit rapports/comparaison-<ancienne>-<nouvelle>.md et un résumé dans le terminal.
 * Code de sortie 2 si des règles dépendent d’un passage modifié (à réviser avant publication).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Edition, Fiche, LigneCalendrier, LigneProfil, Page, PaquetRegles } from '../src/contrat/types.ts';

const RACINE = resolve(import.meta.dirname, '..');
const [a, b] = process.argv.slice(2);
if (!a || !b) {
  console.error('Usage : npm run comparer -- <ancienne-edition> <nouvelle-edition>');
  process.exit(1);
}
const lire = <T>(ed: string, f: string): T => {
  const p = join(RACINE, 'public/donnees', ed, f);
  if (!existsSync(p)) {
    console.error(`Fichier introuvable : ${p}. Importer d’abord l’édition (npm run import -- ${ed}).`);
    process.exit(1);
  }
  return JSON.parse(readFileSync(p, 'utf-8')) as T;
};
const charger = (ed: string) => ({
  edition: lire<Edition>(ed, 'edition.json'),
  fiches: lire<Fiche[]>(ed, 'fiches.json'),
  tableaux: lire<{ lignes_profil: LigneProfil[]; calendrier: LigneCalendrier[] }>(ed, 'tableaux.json'),
  pages: lire<Page[]>(ed, 'pages.json'),
  regles: lire<PaquetRegles>(ed, 'regles.json'),
});
const A = charger(a);
const B = charger(b);
const L: string[] = [];
const titre = (t: string) => L.push('', `## ${t}`, '');

L.push(`# Comparaison des éditions ${a} → ${b}`, '', `Généré le ${new Date().toISOString().slice(0, 10)}.`);

titre('Totaux');
L.push('| Unité | ' + a + ' | ' + b + ' |', '|---|---:|---:|');
for (const k of ['fiches_indications', 'lignes_indication', 'calendrier_regulier', 'conditions_medicales', 'milieux_habitudes', 'pages', 'passages', 'feuillets', 'regles'] as const)
  L.push(`| ${k} | ${A.edition.totaux[k]} | ${B.edition.totaux[k]} |`);
L.push(`| codes | ${JSON.stringify(A.edition.totaux.codes)} | ${JSON.stringify(B.edition.totaux.codes)} |`);

titre('Fichiers d’entrée modifiés');
for (const k of new Set([...Object.keys(A.edition.empreintes_entrees), ...Object.keys(B.edition.empreintes_entrees)])) {
  const x = A.edition.empreintes_entrees[k];
  const y = B.edition.empreintes_entrees[k];
  if (x !== y) L.push(`- \`${k}\` : ${!x ? 'ajouté' : !y ? 'retiré' : 'modifié'}`);
}

/* Lignes d’indication */
titre('Lignes d’indication');
const indA = new Map(A.fiches.flatMap((f) => f.indications.map((i) => [i.id, i] as const)));
const indB = new Map(B.fiches.flatMap((f) => f.indications.map((i) => [i.id, i] as const)));
const modifiees = new Set<string>();
let n = 0;
for (const [id, i] of indA) {
  const j = indB.get(id);
  if (!j) {
    const deplacee = [...indB.values()].find((x) => x.fiche_id === i.fiche_id && x.empreinte === i.empreinte);
    L.push(`- **Retirée** ${id}${deplacee ? ` (même texte retrouvé en ${deplacee.id} : ligne déplacée)` : ''} — « ${i.texte.slice(0, 120)}… »`);
    modifiees.add(id);
    n++;
    continue;
  }
  const changements: string[] = [];
  if (i.code_piq !== j.code_piq) changements.push(`code ${i.code_piq} → ${j.code_piq}`);
  if (i.pictogramme !== j.pictogramme || i.libelle_accessible !== j.libelle_accessible)
    changements.push(`pictogramme/libellé ${i.pictogramme}/${i.libelle_accessible} → ${j.pictogramme}/${j.libelle_accessible}`);
  if (i.empreinte !== j.empreinte) changements.push('texte ou note modifié');
  if (i.mise_a_jour_affichee !== j.mise_a_jour_affichee) changements.push(`date de la fiche ${i.mise_a_jour_affichee} → ${j.mise_a_jour_affichee}`);
  if (changements.length) {
    n++;
    if (changements.some((c) => !c.startsWith('date'))) modifiees.add(id);
    L.push(`- **Modifiée** ${id} : ${changements.join('; ')}`);
    if (i.empreinte !== j.empreinte) L.push(`  - avant : « ${i.texte.replace(/\n/g, ' ')} »`, `  - après : « ${j.texte.replace(/\n/g, ' ')} »`);
  }
}
for (const [id, j] of indB) if (!indA.has(id)) (n++, L.push(`- **Ajoutée** ${id} (code ${j.code_piq}) — « ${j.texte.slice(0, 160)}… »`));
if (!n) L.push('Aucun changement.');

/* Tableaux transversaux */
titre('Calendrier régulier et tableaux des populations');
const lignesModifiees = new Set<string>();
const comparerLignes = (xa: (LigneProfil | LigneCalendrier)[], xb: (LigneProfil | LigneCalendrier)[]) => {
  const mb = new Map(xb.map((l) => [l.id, l]));
  for (const l of xa) {
    const m = mb.get(l.id);
    const sa = JSON.stringify({ ...l, mise_a_jour_affichee: undefined });
    const sb = m ? JSON.stringify({ ...m, mise_a_jour_affichee: undefined }) : null;
    if (!m) (lignesModifiees.add(l.id), L.push(`- **Retirée** ${l.id}`));
    else if (sa !== sb) (lignesModifiees.add(l.id), L.push(`- **Modifiée** ${l.id} (${'libelle' in l ? l.libelle : l.age_ou_moment})`));
  }
  for (const m of xb) if (!xa.some((l) => l.id === m.id)) (lignesModifiees.add(m.id), L.push(`- **Ajoutée** ${m.id}`));
};
comparerLignes(A.tableaux.calendrier, B.tableaux.calendrier);
comparerLignes(A.tableaux.lignes_profil, B.tableaux.lignes_profil);
if (!lignesModifiees.size) L.push('Aucun changement.');

/* Pages */
titre('Pages du corpus');
const pa = new Map(A.pages.map((p) => [p.url, p]));
const pb = new Map(B.pages.map((p) => [p.url, p]));
const pagesMod = [...pa].filter(([u, p]) => pb.has(u) && pb.get(u)!.sha256 !== p.sha256);
const pagesAj = [...pb.keys()].filter((u) => !pa.has(u));
const pagesRet = [...pa.keys()].filter((u) => !pb.has(u));
L.push(`${pagesMod.length} modifiée(s), ${pagesAj.length} ajoutée(s), ${pagesRet.length} retirée(s).`, '');
for (const [u, p] of pagesMod) L.push(`- Modifiée : [${p.titre}](${u}) — date affichée ${p.date_affichee} → ${pb.get(u)!.date_affichee}`);
for (const u of pagesAj) L.push(`- Ajoutée : [${pb.get(u)!.titre}](${u})`);
for (const u of pagesRet) L.push(`- Retirée : [${pa.get(u)!.titre}](${u})`);

/* Règles à réviser */
titre('Règles et pistes à réviser');
const aReviser: string[] = [];
for (const r of B.regles.regles) {
  if (r.source_modifiee || modifiees.has(r.indication)) aReviser.push(`- Règle **${r.id}** (${r.indication}) : passage modifié — suspendue jusqu’à révision.`);
}
for (const f of B.regles.fenetres_calendrier) if (lignesModifiees.has(f.ligne)) aReviser.push(`- Fenêtre de calendrier **${f.ligne}** : ligne modifiée.`);
for (const q of B.regles.qualificatifs) if (lignesModifiees.has(q.ligne)) aReviser.push(`- Qualificatif **${q.ligne} / ${q.sigle}** : ligne modifiée.`);
for (const c of B.regles.concepts) if (c.ligne_profil && lignesModifiees.has(c.ligne_profil)) aReviser.push(`- Concept **${c.id}** : ligne ${c.ligne_profil} modifiée (libellé ou définition à revoir).`);
if (A.edition.legende.mise_a_jour_affichee !== B.edition.legende.mise_a_jour_affichee)
  aReviser.push('- **Légende G/R/A** : date de la page modifiée — toutes les règles dépendent de cette légende.');
L.push(...(aReviser.length ? aReviser : ['Aucune règle touchée.']));

mkdirSync(join(RACINE, 'rapports'), { recursive: true });
const sortie = join(RACINE, 'rapports', `comparaison-${a}-${b}.md`);
writeFileSync(sortie, L.join('\n') + '\n');
console.log(`Comparaison ${a} → ${b}`);
console.log(`  Lignes d’indication : ${n} changement(s); tableaux : ${lignesModifiees.size}; pages : ${pagesMod.length} modifiée(s), ${pagesAj.length} ajoutée(s), ${pagesRet.length} retirée(s)`);
console.log(`  Règles, pistes et concepts à réviser : ${aReviser.length}`);
console.log(`  Rapport : ${sortie}`);
process.exit(aReviser.length ? 2 : 0);
