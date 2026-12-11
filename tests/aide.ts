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

/**
 * Termes du plan (décision du client du 10 décembre 2026) : « dû » et « à administrer » sont permis, mais
 * « à administrer » ne figure que dans la section « À faire » du texte, sur la ligne d’un élément de lettre G
 * (« Code G (À administrer — gratuit) »); jamais « aucun vaccin recommandé ». Renvoie les lignes fautives.
 */
export function lignesTermesInterdits(texte: string): string[] {
  const fautes: string[] = [];
  let section = '';
  for (const l of texte.split('\n')) {
    const entete = /^(À faire|À préciser|Après la grossesse|À vérifier|Inclus dans un vaccin combiné|Déjà reçu \/ complet) \(\d+\)$/.exec(l);
    if (entete) section = entete[1];
    if (/aucun vaccin recommandé/i.test(l)) fautes.push(l);
    if (/à administrer/i.test(l) && !(section === 'À faire' && /Code G \(À administrer — gratuit\)/.test(l) && (l.match(/à administrer/gi) ?? []).length === 1))
      fautes.push(l);
  }
  return fautes;
}
