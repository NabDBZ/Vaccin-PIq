/** Normalisation commune à l’import, à la recherche et aux tests : casse, accents, ligatures, apostrophes. */
export function normaliser(texte: string): string {
  return texte
    .toLowerCase()
    .replace(/æ/g, 'ae')
    .replace(/œ/g, 'oe')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[’‘`´]/g, "'")
    .replace(/[‐‑‒–—]/g, '-');
}

/** Normalise les blancs (utilisé pour les empreintes de texte source). */
export function normaliserBlancs(texte: string): string {
  return texte.replace(/\s+/g, ' ').trim();
}
