/**
 * État de la consultation, conservé UNIQUEMENT en mémoire (état React).
 * Aucune donnée de profil dans l’URL, le stockage du navigateur, les journaux ou une analytique.
 */
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import type { CategoriePage, Etat3, Profil, SaisieAge } from '../contrat/types';

export function aujourdhuiQuebec(): string {
  // Date civile au Québec (fuseau de l’Est), au format AAAA-MM-JJ.
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', year: 'numeric', month: '2-digit', day: '2-digit' }).format(
    new Date(),
  );
}

export const profilVide = (): Profil => ({
  date_reference: aujourdhuiQuebec(),
  age: { mode: 'age', valeur: null, unite: 'ans', date_naissance: null },
  concepts: {},
});

export interface FiltresLecture {
  natures: string[];
  niveaux: string[];
  codes: string[];
}
export const filtresVides = (): FiltresLecture => ({ natures: [], niveaux: [], codes: [] });

/** Nombre de passages affichés par tranche dans la recherche documentaire. */
export const PAR_PAGE_RECHERCHE = 20;

interface EtatRecherche {
  texte: string;
  elargie: boolean;
  categories: CategoriePage[];
  /** Passages affichés (« Afficher plus »), conservé au retour du navigateur. */
  nombre: number;
}
export const rechercheVide = (): EtatRecherche => ({
  texte: '',
  elargie: false,
  categories: ['courant', 'feuillet', 'historique', 'bibliographie'],
  nombre: PAR_PAGE_RECHERCHE,
});

/** Vue de la colonne de résultats (en mémoire seulement). */
export type VueResultats = 'produits' | 'calendrier' | 'synthese';

interface Consultation {
  profil: Profil;
  vue: VueResultats;
  setVue: (v: VueResultats) => void;
  modeEssai: boolean;
  /** Profil de démonstration chargé, le cas échéant (libellé). */
  demo: string | null;
  filtres: FiltresLecture;
  recherche: EtatRecherche;
  /** Numéro de consultation : change à chaque « Nouveau profil » (réinitialise les composants). */
  numero: number;
  setAge: (a: Partial<SaisieAge>) => void;
  setDateReference: (d: string) => void;
  setConcept: (id: string, e: Etat3) => void;
  setConcepts: (c: Record<string, Etat3>) => void;
  retirerConcept: (id: string) => void;
  setModeEssai: (v: boolean) => void;
  chargerDemo: (libelle: string, p: Omit<Profil, 'date_reference'> & { date_reference?: string }) => void;
  setFiltres: (f: FiltresLecture) => void;
  setRecherche: (r: Partial<EtatRecherche>) => void;
  nouveauProfil: () => void;
}

const Contexte = createContext<Consultation | null>(null);

export function FournisseurConsultation({ children }: { children: ReactNode }) {
  const [profil, setProfil] = useState<Profil>(profilVide);
  const [modeEssai, setModeEssai] = useState(false);
  const [demo, setDemo] = useState<string | null>(null);
  const [filtres, setFiltres] = useState<FiltresLecture>(filtresVides);
  const [recherche, setRechercheEtat] = useState<EtatRecherche>(rechercheVide);
  const [numero, setNumero] = useState(1);
  const [vue, setVue] = useState<VueResultats>('produits');

  const setAge = useCallback((a: Partial<SaisieAge>) => setProfil((p) => ({ ...p, age: { ...p.age, ...a } })), []);
  const setDateReference = useCallback((d: string) => setProfil((p) => ({ ...p, date_reference: d })), []);
  const setConcept = useCallback(
    (id: string, e: Etat3) => setProfil((p) => ({ ...p, concepts: { ...p.concepts, [id]: e } })),
    [],
  );
  const setConcepts = useCallback(
    (c: Record<string, Etat3>) => setProfil((p) => ({ ...p, concepts: { ...p.concepts, ...c } })),
    [],
  );
  const retirerConcept = useCallback(
    (id: string) =>
      setProfil((p) => {
        const concepts = { ...p.concepts };
        delete concepts[id];
        return { ...p, concepts };
      }),
    [],
  );
  const chargerDemo = useCallback((libelle: string, p: Omit<Profil, 'date_reference'> & { date_reference?: string }) => {
    setProfil({ ...profilVide(), ...p, date_reference: p.date_reference ?? aujourdhuiQuebec() });
    setDemo(libelle);
    setModeEssai(true);
    setFiltres(filtresVides());
  }, []);
  const setRecherche = useCallback((r: Partial<EtatRecherche>) => setRechercheEtat((x) => ({ ...x, ...r })), []);
  const nouveauProfil = useCallback(() => {
    setProfil(profilVide());
    setDemo(null);
    setModeEssai(false);
    setFiltres(filtresVides());
    setRechercheEtat(rechercheVide());
    setVue('produits');
    setNumero((n) => n + 1);
  }, []);

  const valeur = useMemo(
    () => ({
      profil, modeEssai, demo, filtres, recherche, numero, vue, setVue,
      setAge, setDateReference, setConcept, setConcepts, retirerConcept, setModeEssai, chargerDemo, setFiltres, setRecherche, nouveauProfil,
    }),
    [profil, modeEssai, demo, filtres, recherche, numero, vue, setAge, setDateReference, setConcept, setConcepts, retirerConcept, chargerDemo, setRecherche, nouveauProfil],
  );
  return <Contexte.Provider value={valeur}>{children}</Contexte.Provider>;
}

export function useConsultation(): Consultation {
  const c = useContext(Contexte);
  if (!c) throw new Error('FournisseurConsultation manquant');
  return c;
}
