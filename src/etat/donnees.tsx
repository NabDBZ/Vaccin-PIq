/**
 * Chargement du paquet de données de l’édition active (fichiers statiques versionnés).
 *
 * Seules les données du profil (édition, fiches, tableaux, règles) sont chargées au démarrage.
 * - L’index de recherche plein texte est construit à la demande (`demanderIndex`, appelé par la page
 *   Recherche), à partir de `passages-index.json` (passages sans HTML), par petites tranches qui
 *   cèdent la main entre elles : la saisie n’est jamais bloquée et la consultation par profil
 *   n’attend jamais l’index.
 * - Le corpus complet (`passages.json` avec le HTML, `pages.json`) n’est chargé qu’à la première
 *   lecture de `corpus` (page Passage, fiche, couverture, liens de posologie du calendrier).
 * - Les schémas de doses (`schemas.json`, produit par scripts/extraire-schemas.ts) sont chargés au
 *   démarrage avec le reste; s’ils sont absents ou illisibles, `schemas` vaut null et le plan affiche
 *   « Schéma : voir la posologie PIQ » (repli propre, jamais d’erreur bloquante).
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Edition, Fiche, LigneCalendrier, LigneProfil, Page, PaquetRegles, Passage } from '../contrat/types';
import type { DonneesMoteur } from '../moteur/moteur';
import type { FichierSchemas, SchemaDoses } from '../moteur/plan';
import { IndexRecherche, type PassageIndexe } from '../moteur/recherche';
import { ceder } from './ceder';

export interface Donnees extends DonneesMoteur {
  edition: Edition;
  ficheParId: Map<string, Fiche>;
  /** Schémas de doses de l’édition; null si le fichier est absent (édition ancienne, extraction non lancée). */
  schemas: FichierSchemas | null;
}

/** Liste des schémas (vide si le fichier est absent), pour `construirePlan`. */
export const schemasDe = (d: Donnees | null): SchemaDoses[] => d?.schemas?.schemas ?? [];

export interface Corpus {
  passages: Passage[];
  pages: Page[];
  parId: Map<string, Passage>;
}

interface EtatDonnees {
  donnees: Donnees | null;
  erreur: string | null;
  /** Corpus complet (passages avec HTML, pages) : son chargement commence à la première lecture. */
  readonly corpus: Corpus | null;
  /** Index de recherche plein texte, null tant qu’il n’est pas prêt (voir `demanderIndex`). */
  indexRecherche: IndexRecherche | null;
  erreurIndex: string | null;
  /** Lance (une seule fois) le chargement et la construction de l’index de recherche. */
  demanderIndex: () => void;
}

const Contexte = createContext<EtatDonnees>({
  donnees: null,
  erreur: null,
  corpus: null,
  indexRecherche: null,
  erreurIndex: null,
  demanderIndex: () => {},
});

const charger = async <T,>(chemin: string): Promise<T> => {
  const r = await fetch(chemin, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`${chemin} : ${r.status}`);
  return (await r.json()) as T;
};

const messageErreur = (e: unknown) =>
  `Les données de l’édition n’ont pas pu être chargées (${(e as Error).message}). Lancer « npm run import ».`;

export function FournisseurDonnees({ children }: { children: ReactNode }) {
  const [donnees, setDonnees] = useState<Donnees | null>(null);
  const [corpus, setCorpus] = useState<Corpus | null>(null);
  const [indexRecherche, setIndexRecherche] = useState<IndexRecherche | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [erreurIndex, setErreurIndex] = useState<string | null>(null);
  const actif = useRef(true);
  const dossier = useRef<Promise<string> | null>(null);
  const corpusDemande = useRef(false);
  const indexDemande = useRef(false);

  /** Dossier de l’édition active (index.json lu une seule fois). */
  const obtenirDossier = useCallback(() => {
    const base = import.meta.env.BASE_URL;
    dossier.current ??= charger<{ active: string }>(`${base}donnees/index.json`).then((i) => `${base}donnees/${i.active}`);
    return dossier.current;
  }, []);

  useEffect(() => {
    actif.current = true;
    let annule = false;
    (async () => {
      try {
        const d = await obtenirDossier();
        const [edition, fiches, tableaux, regles, schemas] = await Promise.all([
          charger<Edition>(`${d}/edition.json`),
          charger<Fiche[]>(`${d}/fiches.json`),
          charger<{ lignes_profil: LigneProfil[]; calendrier: LigneCalendrier[] }>(`${d}/tableaux.json`),
          charger<PaquetRegles>(`${d}/regles.json`),
          // Facultatif : repli sur null si le fichier manque ou n’a pas la forme attendue.
          charger<FichierSchemas>(`${d}/schemas.json`)
            .then((s) => (Array.isArray(s?.schemas) ? s : null))
            .catch(() => null),
        ]);
        if (annule) return;
        setDonnees({
          edition,
          fiches,
          lignesProfil: tableaux.lignes_profil,
          calendrier: tableaux.calendrier,
          regles,
          ficheParId: new Map(fiches.map((f) => [f.id, f])),
          schemas,
        });
      } catch (e) {
        if (!annule) setErreur(messageErreur(e));
      }
    })();
    return () => {
      annule = true;
      actif.current = false;
    };
  }, [obtenirDossier]);

  const chargerCorpus = useCallback(() => {
    if (corpusDemande.current) return;
    corpusDemande.current = true;
    // Différé : la lecture de `corpus` peut avoir lieu pendant un rendu.
    setTimeout(async () => {
      try {
        const d = await obtenirDossier();
        const [passages, pages] = await Promise.all([charger<Passage[]>(`${d}/passages.json`), charger<Page[]>(`${d}/pages.json`)]);
        if (actif.current) setCorpus({ passages, pages, parId: new Map(passages.map((p) => [p.id, p])) });
      } catch (e) {
        corpusDemande.current = false;
        if (actif.current) setErreur(messageErreur(e));
      }
    }, 0);
  }, [obtenirDossier]);

  const demanderIndex = useCallback(() => {
    if (indexDemande.current) return;
    indexDemande.current = true;
    (async () => {
      try {
        const d = await obtenirDossier();
        // Fichier allégé (sans HTML); repli sur le corpus complet pour une édition plus ancienne.
        const passages = await charger<PassageIndexe[]>(`${d}/passages-index.json`).catch(() => charger<PassageIndexe[]>(`${d}/passages.json`));
        await ceder();
        const index = new IndexRecherche(passages, { differe: true });
        await index.indexerParTranches(ceder, 8, () => !actif.current);
        if (actif.current && index.pret) setIndexRecherche(index);
        else indexDemande.current = false;
      } catch (e) {
        indexDemande.current = false;
        if (actif.current) setErreurIndex(`L’index de recherche n’a pas pu être construit (${(e as Error).message}).`);
      }
    })();
  }, [obtenirDossier]);

  const valeur = useMemo<EtatDonnees>(
    () => ({
      donnees,
      erreur,
      indexRecherche,
      erreurIndex,
      demanderIndex,
      get corpus() {
        chargerCorpus();
        return corpus;
      },
    }),
    [donnees, erreur, corpus, indexRecherche, erreurIndex, demanderIndex, chargerCorpus],
  );
  return <Contexte.Provider value={valeur}>{children}</Contexte.Provider>;
}

export const useDonnees = () => useContext(Contexte);
