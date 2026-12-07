/**
 * Affiche les lignes d’indication d’une fiche avec leur identifiant et leur empreinte,
 * pour rédiger ou réviser une règle.   npm run lignes -- zona-su [édition]
 */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Fiche } from '../src/contrat/types.ts';

const RACINE = resolve(import.meta.dirname, '..');
const [id, ed] = process.argv.slice(2);
const edition = ed ?? JSON.parse(readFileSync(join(RACINE, 'public/donnees/index.json'), 'utf-8')).active;
const fiches: Fiche[] = JSON.parse(readFileSync(join(RACINE, 'public/donnees', edition, 'fiches.json'), 'utf-8'));
const choix = id ? fiches.filter((f) => f.id === id) : fiches;
if (!choix.length) {
  console.error(`Fiche inconnue. Identifiants : ${fiches.map((f) => f.id).join(', ')}`);
  process.exit(1);
}
for (const f of choix) {
  console.log(`\n## ${f.titre}  [${f.id}] — ${f.nature} — mise à jour ${f.mise_a_jour_affichee}\n   ${f.url_indications}`);
  for (const i of f.indications) {
    console.log(`\n- ${i.id}  code ${i.code_piq}${i.sous_section ? `  (${i.sous_section})` : ''}\n  empreinte ${i.empreinte}`);
    console.log(i.texte.split('\n').map((l) => `    ${l}`).join('\n'));
  }
}
