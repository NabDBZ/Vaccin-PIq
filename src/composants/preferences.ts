/**
 * Préférences d’affichage de la session (en mémoire seulement, jamais dans le stockage ni l’URL).
 * Aucune donnée de profil : uniquement des choix de présentation.
 */
let masquerNonValidees = false;

/** Vrai si l’utilisateur a choisi de masquer les règles non encore validées cliniquement (menu Options). */
export function masquerReglesNonValidees(): boolean {
  return masquerNonValidees;
}

export function setMasquerReglesNonValidees(v: boolean): void {
  masquerNonValidees = v;
}
