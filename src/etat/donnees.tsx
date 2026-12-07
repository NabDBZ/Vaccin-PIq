/** Chargement du paquet de données de l’édition active (fichiers statiques versionnés). */
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Edition, Fiche, LigneCalendrier, LigneProfil, Page, PaquetRegles, Passage } from '../contrat/types';
import type { DonneesMoteur } from '../moteur/moteur';
import { IndexRecherche } from '../moteur/recherche';

export interface Donnees extends DonneesMoteur {
  edition: Edition;
  ficheParId: Map<string, Fiche>;
}

interface EtatDonnees {
  donnees: Donnees | null;
  erreur: string | null;
  /** Corpus et index de recherche, chargés en arrière-plan. */
  corpus: { passages: Passage[]; pages: Page[]; index: IndexRecherche; parId: Map<string, Passage> } | null;
}

const Contexte = createContext<EtatDonnees>({ donnees: null, erreur: null, corpus: null });

const charger = async <T,>(chemin: string): Promise<T> => {
  const r = await fetch(chemin, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`${chemin} : ${r.status}`);
  return (await r.json()) as T;
};

export function FournisseurDonnees({ children }: { children: ReactNode }) {
  const [donnees, setDonnees] = useState<Donnees | null>(null);
  const [corpus, setCorpus] = useState<EtatDonnees['corpus']>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => {
    let annule = false;
    (async () => {
      try {
        const base = import.meta.env.BASE_URL;
        const index = await charger<{ active: string }>(`${base}donnees/index.json`);
        const dossier = `${base}donnees/${index.active}`;
        const [edition, fiches, tableaux, regles] = await Promise.all([
          charger<Edition>(`${dossier}/edition.json`),
          charger<Fiche[]>(`${dossier}/fiches.json`),
          charger<{ lignes_profil: LigneProfil[]; calendrier: LigneCalendrier[] }>(`${dossier}/tableaux.json`),
          charger<PaquetRegles>(`${dossier}/regles.json`),
        ]);
        if (annule) return;
        setDonnees({
          edition,
          fiches,
          lignesProfil: tableaux.lignes_profil,
          calendrier: tableaux.calendrier,
          regles,
          ficheParId: new Map(fiches.map((f) => [f.id, f])),
        });
        const [passages, pages] = await Promise.all([
          charger<Passage[]>(`${dossier}/passages.json`),
          charger<Page[]>(`${dossier}/pages.json`),
        ]);
        if (annule) return;
        // Laisser l’interface s’afficher avant de construire l’index.
        await new Promise((r) => setTimeout(r, 0));
        setCorpus({ passages, pages, index: new IndexRecherche(passages), parId: new Map(passages.map((p) => [p.id, p])) });
      } catch (e) {
        if (!annule) setErreur(`Les données de l’édition n’ont pas pu être chargées (${(e as Error).message}). Lancer « npm run import ».`);
      }
    })();
    return () => {
      annule = true;
    };
  }, []);

  const valeur = useMemo(() => ({ donnees, erreur, corpus }), [donnees, erreur, corpus]);
  return <Contexte.Provider value={valeur}>{children}</Contexte.Provider>;
}

export const useDonnees = () => useContext(Contexte);
