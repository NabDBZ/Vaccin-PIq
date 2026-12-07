/** Analyseur CSV minimal (RFC 4180) : guillemets, sauts de ligne dans les cellules, marqueur BOM. */
export function lireCsv(texte: string, separateur = ';'): Record<string, string>[] {
  const t = texte.replace(/^﻿/, '');
  const lignes: string[][] = [];
  let champ = '';
  let ligne: string[] = [];
  let entreGuillemets = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (entreGuillemets) {
      if (c === '"') {
        if (t[i + 1] === '"') {
          champ += '"';
          i++;
        } else entreGuillemets = false;
      } else champ += c;
    } else if (c === '"') entreGuillemets = true;
    else if (c === separateur) {
      ligne.push(champ);
      champ = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++;
      ligne.push(champ);
      champ = '';
      if (ligne.length > 1 || ligne[0] !== '') lignes.push(ligne);
      ligne = [];
    } else champ += c;
  }
  if (champ !== '' || ligne.length) {
    ligne.push(champ);
    lignes.push(ligne);
  }
  const [entetes, ...reste] = lignes;
  return reste.map((l) => Object.fromEntries(entetes.map((e, j) => [e, l[j] ?? ''])));
}
