import type { Profil } from '../contrat/types';

/** Clé de l’âge saisi (et de la date de référence) : la mémoire d’affichage des cases repart à zéro quand elle change. */
export function cleAgeQuestionnaire(p: Profil): string {
  const a = p.age;
  return `${a.mode}|${a.valeur}|${a.unite}|${a.date_naissance ?? ''}|${p.date_reference}`;
}
