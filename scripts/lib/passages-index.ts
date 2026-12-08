/**
 * Fichier allégé pour la recherche plein texte : les passages sans leur HTML source.
 * Chargé par l’application pour construire l’index (le HTML n’est lu qu’à l’affichage d’un passage,
 * depuis passages.json). Utilisé par l’import et par scripts/indexer-passages.ts.
 */
import type { Passage } from '../../src/contrat/types.ts';
import type { PassageIndexe } from '../../src/moteur/recherche.ts';

export const NOM_PASSAGES_INDEX = 'passages-index.json';

export function passagesPourIndex(passages: Passage[]): PassageIndexe[] {
  return passages.map(({ html: _html, ...reste }) => reste);
}
