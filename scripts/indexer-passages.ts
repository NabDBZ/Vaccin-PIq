/**
 * Régénère passages-index.json (passages sans HTML) à partir de passages.json, pour une édition
 * déjà importée, et met à jour la liste des fichiers de edition.json.
 * L’import complet (`npm run import`) produit le même fichier.
 *
 * Usage : npx tsx scripts/indexer-passages.ts [identifiant d’édition]   (défaut : édition active)
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Passage } from '../src/contrat/types.ts';
import { NOM_PASSAGES_INDEX, passagesPourIndex } from './lib/passages-index.ts';

const RACINE = resolve(import.meta.dirname, '..');
const id = process.argv[2] ?? (JSON.parse(readFileSync(join(RACINE, 'public/donnees/index.json'), 'utf-8')) as { active: string }).active;
const dossier = join(RACINE, 'public/donnees', id);
const passages = JSON.parse(readFileSync(join(dossier, 'passages.json'), 'utf-8')) as Passage[];
const contenu = JSON.stringify(passagesPourIndex(passages));
writeFileSync(join(dossier, NOM_PASSAGES_INDEX), contenu);

const cheminEdition = join(dossier, 'edition.json');
const edition = JSON.parse(readFileSync(cheminEdition, 'utf-8')) as { fichiers?: { nom: string; octets: number; sha256: string }[] };
const entree = { nom: NOM_PASSAGES_INDEX, octets: contenu.length, sha256: createHash('sha256').update(contenu).digest('hex') };
const fichiers = (edition.fichiers ?? []).filter((f) => f.nom !== NOM_PASSAGES_INDEX);
const rang = fichiers.findIndex((f) => f.nom === 'passages.json');
fichiers.splice(rang < 0 ? fichiers.length : rang + 1, 0, entree);
writeFileSync(cheminEdition, JSON.stringify({ ...edition, fichiers }, null, 2));
process.stdout.write(`${NOM_PASSAGES_INDEX} : ${passages.length} passages, ${(contenu.length / 1024).toFixed(0)} Kio (édition ${id})\n`);
