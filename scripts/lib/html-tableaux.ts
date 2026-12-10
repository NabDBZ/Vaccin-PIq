/**
 * Lecture minimale du HTML assaini des passages (liste blanche de balises de l’import) :
 * découpage en blocs (paragraphes, éléments de liste, titres) et en tableaux (grille de cellules
 * avec colspan et rowspan résolus). Aucune dépendance : le HTML est déjà assaini par l’import.
 */

export interface Cellule {
  /** Texte de la cellule, blancs normalisés; paragraphes et éléments de liste séparés par « \n ». */
  texte: string;
  entete: boolean;
}

export interface Tableau {
  legende: string;
  /** Lignes d’en-tête (thead), grille résolue. */
  entetes: Cellule[][];
  /** Lignes du corps (tbody, ou tr hors thead/tfoot), grille résolue. */
  lignes: Cellule[][];
  /** Texte du pied (tfoot) et des lignes pleine largeur du thead qui ne sont pas des en-têtes de colonne. */
  notes: string[];
}

const ENTITES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: '’', nbsp: ' ', rsquo: '’', lsquo: '‘', laquo: '«', raquo: '»' };

export function decoder(s: string): string {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITES[n.toLowerCase()] ?? m);
}

/** Texte d’un fragment HTML : blocs séparés par « \n », blancs normalisés dans chaque bloc. */
export function texteDe(html: string): string {
  const brut = html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|li|h[1-6]|tr|caption|ul|ol)>/gi, '\n')
    .replace(/<li[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, '');
  // Les pictogrammes remplacés par l’import (« [Image du PIQ : … — à consulter sur la page officielle] ») ne font pas partie du texte du passage.
  return decoder(brut)
    .replace(/\s*\[Image du PIQ[^\]]*\]/g, '')
    .split('\n')
    .map((l) => l.replace(/[\s ]+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

/** Texte sur une ligne (blocs joints par une espace). */
export const enLigne = (s: string) => s.replace(/\n+/g, ' ').trim();

function attribut(tag: string, nom: string): string | null {
  const m = new RegExp(`${nom}="([^"]*)"`, 'i').exec(tag);
  return m ? m[1] : null;
}

interface CelluleBrute {
  texte: string;
  entete: boolean;
  colspan: number;
  rowspan: number;
}

function lignesBrutes(html: string): CelluleBrute[][] {
  const lignes: CelluleBrute[][] = [];
  const reTr = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
  let m: RegExpExecArray | null;
  while ((m = reTr.exec(html))) {
    const cellules: CelluleBrute[] = [];
    const reTd = /<(td|th)([^>]*)>([\s\S]*?)<\/\1>/gi;
    let c: RegExpExecArray | null;
    while ((c = reTd.exec(m[1]))) {
      cellules.push({
        texte: texteDe(c[3]),
        entete: c[1].toLowerCase() === 'th',
        colspan: Number(attribut(c[2], 'colspan') ?? 1) || 1,
        rowspan: Number(attribut(c[2], 'rowspan') ?? 1) || 1,
      });
    }
    lignes.push(cellules);
  }
  return lignes;
}

/** Résout colspan et rowspan en une grille rectangulaire (la cellule est recopiée dans chaque case couverte). */
function grille(brutes: CelluleBrute[][]): (Cellule & { plein: boolean })[][] {
  const sortie: (Cellule & { plein: boolean })[][] = [];
  const largeur = Math.max(0, ...brutes.map((l) => l.reduce((s, c) => s + c.colspan, 0)));
  const report: { cellule: Cellule; reste: number }[] = [];
  for (const ligne of brutes) {
    const res: (Cellule & { plein: boolean })[] = [];
    let col = 0;
    let i = 0;
    while (col < largeur || i < ligne.length) {
      if (report[col]?.reste) {
        res[col] = { ...report[col].cellule, plein: false };
        report[col].reste--;
        col++;
        continue;
      }
      const c = ligne[i++];
      if (!c) {
        col++;
        continue;
      }
      for (let k = 0; k < c.colspan; k++) {
        res[col + k] = { texte: c.texte, entete: c.entete, plein: c.colspan >= largeur && largeur > 1 };
        if (c.rowspan > 1) report[col + k] = { cellule: { texte: c.texte, entete: c.entete }, reste: c.rowspan - 1 };
      }
      col += c.colspan;
    }
    sortie.push(res.map((x) => x ?? { texte: '', entete: false, plein: false }));
  }
  return sortie;
}

export function tableaux(html: string): Tableau[] {
  const res: Tableau[] = [];
  const re = /<table[^>]*>([\s\S]*?)<\/table>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const t = m[1];
    const legende = enLigne(texteDe(/<caption[^>]*>([\s\S]*?)<\/caption>/i.exec(t)?.[1] ?? ''));
    const thead = /<thead[^>]*>([\s\S]*?)<\/thead>/i.exec(t)?.[1] ?? '';
    const tfoot = /<tfoot[^>]*>([\s\S]*?)<\/tfoot>/i.exec(t)?.[1] ?? '';
    const corps = t.replace(/<caption[\s\S]*?<\/caption>/i, '').replace(/<thead[\s\S]*?<\/thead>/i, '').replace(/<tfoot[\s\S]*?<\/tfoot>/i, '');
    const notes: string[] = [];
    // Toutes les lignes ensemble pour que les rowspan traversent thead → tbody si besoin.
    const gEntetes = grille(lignesBrutes(thead));
    const entetes: Cellule[][] = [];
    for (const l of gEntetes) {
      if (l.length && l.every((c) => c.plein) && !l[0].entete) notes.push(l[0].texte);
      else entetes.push(l.map(({ texte, entete }) => ({ texte, entete })));
    }
    const lignes: Cellule[][] = [];
    for (const l of grille(lignesBrutes(corps))) {
      if (l.length > 1 && l.every((c) => c.plein)) {
        // Ligne pleine largeur dans le corps : intertitre (ex. « Personnes immunodéprimées »).
        lignes.push([{ texte: l[0].texte, entete: true }]);
        continue;
      }
      lignes.push(l.map(({ texte, entete }) => ({ texte, entete })));
    }
    for (const l of grille(lignesBrutes(tfoot))) if (l[0]?.texte) notes.push(l[0].texte);
    res.push({ legende, entetes, lignes, notes });
  }
  return res;
}

/** Blocs de texte hors tableaux (paragraphes, listes, titres), dans l’ordre. */
export function blocsHorsTableaux(html: string): string[] {
  return texteDe(html.replace(/<table[\s\S]*?<\/table>/gi, '\n')).split('\n').filter(Boolean);
}
