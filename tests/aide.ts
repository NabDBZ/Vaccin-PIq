import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Edition, Fiche, LigneCalendrier, LigneProfil, PaquetRegles, Passage, Profil } from '../src/contrat/types';
import type { DonneesMoteur } from '../src/moteur/moteur';

export const RACINE = resolve(import.meta.dirname, '..');
const actif = JSON.parse(readFileSync(join(RACINE, 'public/donnees/index.json'), 'utf-8')).active as string;
const lire = <T,>(f: string): T => JSON.parse(readFileSync(join(RACINE, 'public/donnees', actif, f), 'utf-8')) as T;

export const edition = lire<Edition>('edition.json');
export const fiches = lire<Fiche[]>('fiches.json');
const tableaux = lire<{ lignes_profil: LigneProfil[]; calendrier: LigneCalendrier[] }>('tableaux.json');
export const regles = lire<PaquetRegles>('regles.json');
export const passages = (() => {
  let cache: Passage[] | null = null;
  return () => (cache ??= lire<Passage[]>('passages.json'));
})();

export const donnees: DonneesMoteur = { fiches, lignesProfil: tableaux.lignes_profil, calendrier: tableaux.calendrier, regles };

export const profil = (p: Partial<Profil> & { ans?: number }): Profil => ({
  date_reference: p.date_reference ?? '2026-12-07',
  age: p.age ?? { mode: 'age', valeur: p.ans ?? null, unite: 'ans', date_naissance: null },
  concepts: p.concepts ?? {},
});
