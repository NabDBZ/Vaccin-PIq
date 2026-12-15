/**
 * État de la consultation, conservé UNIQUEMENT en mémoire (état React).
 * Aucune donnée de profil dans l’URL, le stockage du navigateur, les journaux ou une analytique.
 */
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import type { CategoriePage, ChangementsReponses, Etat3, EtapeParcours, Profil, SaisieAge, VaccinRecu } from '../contrat/types';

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

export type { EtapeParcours, VaccinRecu, ChangementsReponses };

/** Profil et réponses déduites (de l’âge), modifiés ensemble pour rester cohérents. */
export interface EtatProfil {
  profil: Profil;
  /** Réponses appliquées par déduction (ex. de l’âge) : retirées dès que l’âge ou la date de référence change. */
  deduites: Record<string, Etat3>;
}

/**
 * Applique des changements de réponses à un profil (fonction pure, utilisée par `appliquerReponses`).
 * `null` retire la réponse. Avec `deduites`, les réponses sont notées comme déduites; sinon, une réponse
 * donnée remplace la déduction.
 */
export function appliquerChangements(
  e: EtatProfil,
  changements: ChangementsReponses,
  options: { deduites?: boolean } = {},
): EtatProfil {
  const concepts = { ...e.profil.concepts };
  const deduites = { ...e.deduites };
  for (const [id, v] of Object.entries(changements)) {
    if (v === null) {
      delete concepts[id];
      delete deduites[id];
      continue;
    }
    concepts[id] = v;
    if (options.deduites) deduites[id] = v;
    else delete deduites[id];
  }
  return { profil: { ...e.profil, concepts }, deduites };
}

/** Retire les réponses déduites encore inchangées (l’âge ou la date de référence a changé). */
function sansDeduites(e: EtatProfil): EtatProfil {
  if (!Object.keys(e.deduites).length) return e;
  const concepts = { ...e.profil.concepts };
  for (const [id, v] of Object.entries(e.deduites)) if (concepts[id] === v) delete concepts[id];
  return { profil: { ...e.profil, concepts }, deduites: {} };
}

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
  /**
   * Applique plusieurs réponses en un seul rendu (ex. « Non à tout », déductions de l’âge).
   * `null` retire une réponse. `{ deduites: true }` : réponses déduites, retirées si l’âge change.
   */
  appliquerReponses: (changements: ChangementsReponses, options?: { deduites?: boolean }) => void;
  /** Réponses actuellement déduites (concept → état), pour les distinguer des réponses données. */
  deduites: Record<string, Etat3>;
  /** Étape du parcours guidé. */
  etape: EtapeParcours;
  setEtape: (e: EtapeParcours) => void;
  /** Vaccins déjà reçus, par produit (identifiant de fiche). Jamais hors de la mémoire. */
  recus: Record<string, VaccinRecu>;
  /** Déclare un produit reçu (`null` : retire la déclaration). */
  setRecu: (produitId: string, val: VaccinRecu | null) => void;
  /** « Je ne connais pas l’historique vaccinal ». */
  historiqueInconnu: boolean;
  setHistoriqueInconnu: (v: boolean) => void;
  /** Semaines de grossesse révolues saisies (nombre entier), null si non saisies. Voir `deductionsSemaines`. */
  semainesGrossesse: number | null;
  setSemainesGrossesse: (n: number | null) => void;
  /** Vaccins ajoutés à la main au plan (identifiants de fiche). */
  ajoutsPlan: string[];
  ajouterAuPlan: (produitId: string) => void;
  retirerDuPlan: (produitId: string) => void;
  /** Vaccins cochés « Donner aujourd’hui » (identifiants de fiche) : servent au calendrier suggéré. Mémoire seulement. */
  donnesAujourdhui: string[];
  basculerDonneAujourdhui: (produitId: string, oui?: boolean) => void;
  setDonnesAujourdhui: (ids: string[]) => void;
  /** Produit commercial choisi par vaccin (identifiant de fiche → nom du produit). Mémoire seulement. */
  produitsChoisis: Record<string, string>;
  /** Choisit un produit pour un vaccin (`null` : « Produit au choix »). */
  choisirProduit: (produitId: string, nom: string | null) => void;
  /** Produit commercial déjà reçu, déclaré à l’écran 1 (identifiant de fiche → nom). Facultatif, mémoire seulement. */
  produitsRecus: Record<string, string>;
  /** Déclare le produit reçu pour un vaccin (`null` : non précisé). */
  choisirProduitRecu: (produitId: string, nom: string | null) => void;
}

const Contexte = createContext<Consultation | null>(null);

export function FournisseurConsultation({ children }: { children: ReactNode }) {
  const [etatProfil, setEtatProfil] = useState<EtatProfil>(() => ({ profil: profilVide(), deduites: {} }));
  const { profil, deduites } = etatProfil;
  const [etape, setEtape] = useState<EtapeParcours>('profil');
  const [recus, setRecus] = useState<Record<string, VaccinRecu>>({});
  const [historiqueInconnu, setHistoriqueInconnu] = useState(false);
  const [semainesGrossesse, setSemainesGrossesse] = useState<number | null>(null);
  const [ajoutsPlan, setAjoutsPlan] = useState<string[]>([]);
  const [donnesAujourdhui, setDonnesAujourdhui] = useState<string[]>([]);
  const [produitsChoisis, setProduitsChoisis] = useState<Record<string, string>>({});
  const [produitsRecus, setProduitsRecus] = useState<Record<string, string>>({});
  const [modeEssai, setModeEssai] = useState(false);
  const [demo, setDemo] = useState<string | null>(null);
  const [filtres, setFiltres] = useState<FiltresLecture>(filtresVides);
  const [recherche, setRechercheEtat] = useState<EtatRecherche>(rechercheVide);
  const [numero, setNumero] = useState(1);
  const [vue, setVue] = useState<VueResultats>('produits');

  // L’âge ou la date de référence change : les réponses déduites de l’ancien âge sont retirées.
  const setAge = useCallback(
    (a: Partial<SaisieAge>) => setEtatProfil((e) => {
      const x = sansDeduites(e);
      return { ...x, profil: { ...x.profil, age: { ...x.profil.age, ...a } } };
    }),
    [],
  );
  const setDateReference = useCallback(
    (d: string) => setEtatProfil((e) => {
      const x = sansDeduites(e);
      return { ...x, profil: { ...x.profil, date_reference: d } };
    }),
    [],
  );
  const appliquerReponses = useCallback(
    (changements: ChangementsReponses, options?: { deduites?: boolean }) => setEtatProfil((e) => appliquerChangements(e, changements, options)),
    [],
  );
  const setConcept = useCallback((id: string, e: Etat3) => appliquerReponses({ [id]: e }), [appliquerReponses]);
  const setConcepts = useCallback((c: Record<string, Etat3>) => appliquerReponses(c), [appliquerReponses]);
  const retirerConcept = useCallback((id: string) => appliquerReponses({ [id]: null }), [appliquerReponses]);
  const setRecu = useCallback((produitId: string, val: VaccinRecu | null) => {
    setRecus((r) => {
      const x = { ...r };
      if (val === null) delete x[produitId];
      else x[produitId] = val;
      return x;
    });
    // Plus aucune dose déclarée : le produit reçu n’a plus d’objet.
    if (val === null) setProduitsRecus((x) => (produitId in x ? Object.fromEntries(Object.entries(x).filter(([k]) => k !== produitId)) : x));
  }, []);
  const chargerDemo = useCallback((libelle: string, p: Omit<Profil, 'date_reference'> & { date_reference?: string }) => {
    setEtatProfil({ profil: { ...profilVide(), ...p, date_reference: p.date_reference ?? aujourdhuiQuebec() }, deduites: {} });
    setDemo(libelle);
    setModeEssai(true);
    setFiltres(filtresVides());
    // Nouvelle personne : les vaccins reçus déclarés pour la précédente ne s’appliquent plus.
    setRecus({});
    setHistoriqueInconnu(false);
    setSemainesGrossesse(null);
    setAjoutsPlan([]);
    setDonnesAujourdhui([]);
    setProduitsChoisis({});
    setProduitsRecus({});
  }, []);
  const basculerDonneAujourdhui = useCallback(
    (id: string, oui?: boolean) =>
      setDonnesAujourdhui((a) => {
        const dedans = a.includes(id);
        const voulu = oui ?? !dedans;
        if (voulu === dedans) return a;
        return voulu ? [...a, id] : a.filter((x) => x !== id);
      }),
    [],
  );
  const choisirProduit = useCallback(
    (id: string, nom: string | null) =>
      setProduitsChoisis((x) => {
        const y = { ...x };
        if (nom === null) delete y[id];
        else y[id] = nom;
        return y;
      }),
    [],
  );
  const choisirProduitRecu = useCallback(
    (id: string, nom: string | null) =>
      setProduitsRecus((x) => {
        const y = { ...x };
        if (nom === null) delete y[id];
        else y[id] = nom;
        return y;
      }),
    [],
  );
  const ajouterAuPlan = useCallback((id: string) => setAjoutsPlan((a) => (a.includes(id) ? a : [...a, id])), []);
  const retirerDuPlan = useCallback((id: string) => setAjoutsPlan((a) => a.filter((x) => x !== id)), []);
  const setRecherche = useCallback((r: Partial<EtatRecherche>) => setRechercheEtat((x) => ({ ...x, ...r })), []);
  const nouveauProfil = useCallback(() => {
    setEtatProfil({ profil: profilVide(), deduites: {} });
    setRecus({});
    setHistoriqueInconnu(false);
    setSemainesGrossesse(null);
    setAjoutsPlan([]);
    setDonnesAujourdhui([]);
    setProduitsChoisis({});
    setProduitsRecus({});
    setEtape('profil');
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
      appliquerReponses, deduites, etape, setEtape, recus, setRecu, historiqueInconnu, setHistoriqueInconnu,
      semainesGrossesse, setSemainesGrossesse, ajoutsPlan, ajouterAuPlan, retirerDuPlan,
      donnesAujourdhui, basculerDonneAujourdhui, setDonnesAujourdhui, produitsChoisis, choisirProduit, produitsRecus, choisirProduitRecu,
    }),
    [
      profil, modeEssai, demo, filtres, recherche, numero, vue, setAge, setDateReference, setConcept, setConcepts, retirerConcept, chargerDemo,
      setRecherche, nouveauProfil, appliquerReponses, deduites, etape, recus, setRecu, historiqueInconnu,
      semainesGrossesse, ajoutsPlan, ajouterAuPlan, retirerDuPlan, donnesAujourdhui, basculerDonneAujourdhui,
      produitsChoisis, choisirProduit, produitsRecus, choisirProduitRecu,
    ],
  );
  return <Contexte.Provider value={valeur}>{children}</Contexte.Provider>;
}

export function useConsultation(): Consultation {
  const c = useContext(Contexte);
  if (!c) throw new Error('FournisseurConsultation manquant');
  return c;
}
