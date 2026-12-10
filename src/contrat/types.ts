/**
 * Contrat de données commun — import, moteur de correspondance, interface et tests.
 *
 * Toute donnée « source » conserve le libellé du PIQ tel que collecté.
 * Les champs « dérivés » sont calculés par l’import (scripts/importer.ts) et
 * restent traçables jusqu’au fichier d’entrée.
 */

/* ------------------------------------------------------------------ */
/* Édition (version des données)                                       */
/* ------------------------------------------------------------------ */

export interface Edition {
  /** Identifiant de l’édition importée, ex. « 2026-12-07 » (date du relevé). */
  id: string;
  /** Date de collecte du corpus (relevé). */
  date_collecte: string;
  /** Date de la copie officielle hors ligne utilisée comme contrôle. */
  date_miroir_officiel: string;
  /** Horodatage de l’import (ISO). */
  genere_le: string;
  /** Empreintes SHA-256 des fichiers d’entrée (chemin relatif → empreinte). */
  empreintes_entrees: Record<string, string>;
  /** Totaux contrôlés par l’import. */
  totaux: {
    fiches_indications: number;
    lignes_indication: number;
    codes: Record<string, number>;
    calendrier_regulier: number;
    conditions_medicales: number;
    milieux_habitudes: number;
    pages: number;
    passages: number;
    feuillets: number;
    regles: number;
  };
  /** Légende officielle des codes G, R et A. */
  legende: Legende;
}

export interface Legende {
  source_url: string;
  titre: string;
  mise_a_jour_affichee: string;
  note_financement: string;
  codes: { code: 'G' | 'R' | 'A'; libelle: string; signification: string; action: string }[];
}

/* ------------------------------------------------------------------ */
/* Fiches et lignes d’indication                                       */
/* ------------------------------------------------------------------ */

export type NatureProduit = 'vaccin' | 'immunoglobulines' | 'anticorps monoclonal' | 'test cutané';

/** Code tel qu’il apparaît dans la source. « À clarifier » = discordance pictogramme/libellé. */
export type CodePIQ = 'G' | 'R' | 'A' | 'À clarifier';

export interface Fiche {
  /** Identifiant stable dérivé de l’URL officielle, ex. « zona-su-vaccin-sous-unitaire-contre-le-zona ». */
  id: string;
  /** Sigle tel qu’il figure avant le deux-points du titre, ex. « Zona-SU ». */
  sigle: string;
  titre: string;
  nature: NatureProduit;
  /** URL de la page officielle (sans ancre). */
  url: string;
  /** URL officielle de la rubrique Indications (avec ancre). */
  url_indications: string;
  mise_a_jour_affichee: string;
  date_collecte: string;
  /** Identifiant de la page du corpus correspondante (si retrouvée). */
  page_id: string | null;
  /** Fragment HTML assaini de la section Indications (tableaux, notes, paragraphes). */
  section_html: string;
  indications: Indication[];
  /** Rubriques de la fiche (ancre officielle et titre), pour le contexte. */
  rubriques: { ancre: string | null; titre: string }[];
}

export interface Indication {
  /** `${fiche_id}#${repere}` */
  id: string;
  fiche_id: string;
  /** Repère local L1, L2… (local à la fiche et à cette collecte). */
  repere: string;
  sous_section: string;
  code_piq: CodePIQ;
  /** Lettre du fichier image du pictogramme (ex. « R » pour indication-R.svg). */
  pictogramme: string;
  /** Texte alternatif du pictogramme. */
  libelle_accessible: string;
  /** Vrai si la lettre du pictogramme et son libellé divergent (code à clarifier). */
  discordance: boolean;
  /** Texte de la cellule, notes comprises, tel que collecté. */
  texte: string;
  /** Lignes de note isolées (« Note : … »). */
  notes: string[];
  liens: { libelle: string; url: string }[];
  source_url: string;
  mise_a_jour_affichee: string;
  /** SHA-256 du texte normalisé, pour détecter une modification de la source. */
  empreinte: string;
}

/* ------------------------------------------------------------------ */
/* Tableaux transversaux (pistes)                                      */
/* ------------------------------------------------------------------ */

export interface ProduitMentionne {
  /** Texte de la source, ex. « HB (si hémodialyse, dialyse péritonéale ou insuffisance rénale chronique) ». */
  texte_source: string;
  /** Sigle extrait, ex. « HB ». « Vaccination de base » est un renvoi au calendrier. */
  sigle: string;
  /** Qualificatif entre parenthèses, tel quel, s’il existe. */
  precision: string | null;
  /** Fiches visées (identifiants). Vide pour « Vaccination de base ». */
  fiches: string[];
  vaccination_de_base: boolean;
}

export type TableauProfil = 'conditions' | 'milieux';

export interface LigneProfil {
  /** Ex. « conditions-03 ». */
  id: string;
  tableau: TableauProfil;
  titre_tableau: string;
  /** Première ligne de la cellule (libellé principal). */
  libelle: string;
  /** Texte complet de la cellule « profil ». */
  texte: string;
  produits: ProduitMentionne[];
  note_de_tableau: string;
  source_url: string;
  mise_a_jour_affichee: string;
  rang: number;
}

export interface LigneCalendrier {
  /** Ex. « calendrier-07 ». */
  id: string;
  age_ou_moment: string;
  produits: ProduitMentionne[];
  precisions: string;
  note_de_tableau: string;
  source_url: string;
  mise_a_jour_affichee: string;
  rang: number;
}

/* ------------------------------------------------------------------ */
/* Corpus documentaire et recherche                                    */
/* ------------------------------------------------------------------ */

export type CategoriePage = 'courant' | 'historique' | 'bibliographie' | 'feuillet';

export interface Page {
  id: string;
  url: string;
  url_finale: string;
  redirection: boolean;
  titre: string;
  chapitre: string;
  chapitre_libelle: string;
  date_affichee: string;
  date_collecte: string;
  origine: string;
  categorie: CategoriePage;
  sha256: string;
}

export interface Passage {
  id: string;
  page_id: string;
  titre_page: string;
  chapitre_libelle: string;
  /** Chemin des titres (h2 › h3 › h4). */
  rubrique: string[];
  /** Ancre officielle (id présent dans la page) de la rubrique ou de son parent le plus proche, sinon null. */
  ancre: string | null;
  /** Vrai si l’ancre désigne exactement cette rubrique; sinon, repérer le titre dans la page. */
  ancre_exacte: boolean;
  url_page: string;
  /** URL officielle à ouvrir : page#ancre si ancre fiable, sinon page. */
  url_officielle: string;
  categorie: CategoriePage;
  date_affichee: string;
  texte: string;
  html: string;
}

/* ------------------------------------------------------------------ */
/* Profil (en mémoire seulement)                                       */
/* ------------------------------------------------------------------ */

export type Etat3 = 'present' | 'absent' | 'inconnu';
export type UniteAge = 'jours' | 'semaines' | 'mois' | 'ans';

export interface SaisieAge {
  mode: 'age' | 'naissance';
  valeur: number | null;
  unite: UniteAge;
  /** Date de naissance (AAAA-MM-JJ) si mode « naissance ». Jamais transmise. */
  date_naissance: string | null;
}

export interface Profil {
  /** Date de référence (AAAA-MM-JJ). */
  date_reference: string;
  age: SaisieAge;
  /** Réponses explicites. Une clé absente vaut « inconnu ». */
  concepts: Record<string, Etat3>;
}

/* ------------------------------------------------------------------ */
/* Vocabulaire et règles (fichiers rédigés dans regles/)               */
/* ------------------------------------------------------------------ */

export type TypeConcept = 'condition' | 'milieu' | 'situation' | 'precision';

export interface Concept {
  id: string;
  libelle: string;
  type: TypeConcept;
  /** Ligne d’un tableau transversal que ce concept sélectionne (piste). */
  ligne_profil?: string;
  /** Concepts plus généraux : un enfant « présent » rend le parent « présent »; un parent « absent » rend l’enfant « absent ». */
  parents?: string[];
  synonymes?: string[];
  /** Question posée quand la précision devient pertinente. */
  question?: string;
  /** Texte source qui définit le concept. */
  source?: string;
  /** Groupe d’affichage dans le sélecteur. */
  groupe?: string;
}

export interface Borne {
  valeur: number;
  unite: UniteAge;
  inclusif: boolean;
}

export type Expr =
  | { tous: Expr[] }
  | { un_parmi: Expr[] }
  | { non: Expr }
  | { age: { min?: Borne; max?: Borne } }
  | { concept: string };

export type EtatValidation = 'candidate' | 'validee' | 'suspendue' | 'retiree';

export interface CasEssai {
  description: string;
  age?: { valeur: number; unite: UniteAge };
  concepts?: Record<string, Etat3>;
  attendu: EtatEffet;
}

export interface Regle {
  id: string;
  /** Ligne d’indication visée : `${fiche_id}#${repere}`. */
  indication: string;
  /** Empreinte du texte source au moment de la rédaction. */
  empreinte_source: string;
  /** Résumé lisible de ce que la règle encode. */
  resume: string;
  applicabilite: Expr;
  /** Exceptions : la règle vaut « applicabilite ET NON(exception) ». */
  exceptions?: { expr: Expr; libelle: string }[];
  /** Éléments que la règle n’encode pas et qui restent à lire dans la source. */
  non_encode?: string[];
  validation: {
    etat: EtatValidation;
    redige_par: string;
    redige_le: string;
    revise_par: string | null;
    revise_le: string | null;
    note: string;
  };
  cas_essai: CasEssai[];
}

/** Pistes du calendrier régulier : fenêtre d’âge (rédigée) associée à une ligne. */
export interface FenetreCalendrier {
  ligne: string;
  /** Condition qui rend la ligne pertinente (âge et/ou concept). */
  condition: Expr;
  libelle: string;
  validation: Regle['validation'];
}

/** Qualificatif entre parenthèses d’un produit dans un tableau transversal. */
export interface Qualificatif {
  ligne: string;
  sigle: string;
  condition: Expr;
  validation: Regle['validation'];
}

/* ------------------------------------------------------------------ */
/* Résultats du moteur                                                 */
/* ------------------------------------------------------------------ */

export type Valeur3 = 'vrai' | 'faux' | 'inconnu';
export type EtatEffet = 'applicable' | 'non_applicable' | 'a_preciser' | 'non_documente' | 'conflit';

export interface Critere {
  libelle: string;
  valeur: Valeur3;
  /** Concept à préciser, ou « age » pour l’âge. */
  cle: string;
  question?: string;
}

/** Règle telle que publiée dans le paquet d’une édition (champs calculés par l’import). */
export interface RegleCompilee extends Regle {
  /** Vrai si le texte source a changé depuis la rédaction (empreinte différente) : la règle est suspendue. */
  source_modifiee: boolean;
}

export interface PaquetRegles {
  concepts: Concept[];
  fenetres_calendrier: FenetreCalendrier[];
  qualificatifs: Qualificatif[];
  regles: RegleCompilee[];
  /** Règles du plan vaccinal (regles/plan.json, enrichies par l’import). Absent dans les anciens paquets. */
  plan?: ReglesPlan;
}

/* ------------------------------------------------------------------ */
/* Règles du plan vaccinal (regles/plan.json)                          */
/* ------------------------------------------------------------------ */

/** Extrait du PIQ cité par une règle du plan : vérifié mot pour mot dans le passage à l’import. */
export interface CitationPIQ {
  passage_id: string;
  /** Extrait exact du texte du passage. */
  extrait: string;
  /** Rempli par l’import : adresse officielle et rubrique du passage. */
  url?: string;
  rubrique?: string;
}

/** Fiche visée par une règle du plan (sigle, titre et adresse remplis par l’import). */
export interface FichePlan {
  fiche: string;
  sigle?: string;
  titre?: string;
  url?: string;
}

/**
 * Conduite pendant la grossesse énoncée dans la fiche du produit (Contre-indications, Précautions) :
 * « reporte » → après la grossesse; « precaution » → à préciser (évaluation au cas par cas).
 */
export interface ConduiteGrossesse extends FichePlan {
  conduite: 'reporte' | 'precaution';
  citation: CitationPIQ;
}

/** Vaccin combiné du calendrier régulier qui couvre les lignes d’un produit monovalent. */
export interface CouvertureCombine {
  /** Fiche du vaccin combiné (ex. « dcat-hb-vpi-hib »). */
  combine: string;
  /** Vaccin nommé dans le libellé (ex. « DCaT-HB-VPI-Hib »). */
  vaccin: string;
  couvre: (FichePlan & { lignes: string[]; citation: CitationPIQ })[];
}

/** Repères du calendrier régulier du nourrisson pour un produit (calculé par l’import depuis tableaux.json). */
export interface ReperesCalendrier {
  fiche: string;
  /** Âges des repères, dans l’ordre (ex. 2 mois, 4 mois, 1 an). */
  reperes: { libelle: string; valeur: number; unite: 'mois' | 'ans'; ligne: string }[];
}

/** Dose d’un produit du calendrier des adultes (« amorcer la vaccination »). */
export interface DoseAmorce {
  vaccin: string;
  /** Moment tel qu’écrit dans le PIQ (ex. « 4 semaines à 2 mois après la 1re visite »). */
  moment: string;
  /** Délai minimal depuis la dose précédente (borne basse du moment), ex. « 4 semaines ». Null pour la 1re visite. */
  apres_precedente: string | null;
}

export interface ProduitAmorce extends FichePlan {
  /** Ligne d’indication de la fiche qui justifie la dose (code repris de la fiche par l’import). */
  ligne: string;
  code?: CodePIQ;
  /** Âge (années révolues) minimal et maximal, inclus. */
  age_min?: number;
  age_max?: number;
  /** Doses selon l’année de naissance (rougeole); sinon `doses`. */
  selon_naissance?: {
    nes_depuis?: string;
    nes_avant?: string;
    doses: number | null;
    /** Doses si l’un de ces concepts est présent (ex. 2 doses pour les travailleurs de la santé). */
    doses_si?: { concepts: string[]; doses: number };
    libelle: string;
  }[];
  doses?: DoseAmorce[];
  /** Le produit n’est pas ajouté si ce concept est présent (personne protégée selon les critères du PIQ). */
  sauf_si?: string;
  remarques?: string[];
  citations: CitationPIQ[];
}

export interface ConduiteStatutNonProuve {
  id: string;
  age_min?: number;
  age_max_exclu?: number;
  /** Concept requis (ex. travail en santé). */
  concept?: string;
  conduite: 'amorcer' | 'poursuivre';
  libelle: string;
  citation: CitationPIQ;
}

export interface ReglesPlan {
  _description?: string;
  grossesse: ConduiteGrossesse[];
  combines: CouvertureCombine[];
  /** Rubrique « Personnes qui ne peuvent pas prouver leur statut vaccinal ». */
  statut_non_prouve: {
    conduites: ConduiteStatutNonProuve[];
    /** Calendrier pour amorcer la vaccination des adultes âgés de 18 ans et plus. */
    calendrier_adultes: { citation: CitationPIQ; produits: ProduitAmorce[] };
    /** Renvoi pour les moins de 18 ans (calendrier adapté à l’âge, non encodé). */
    renvoi_enfants: CitationPIQ;
  };
  /** Calculé par l’import. */
  reperes_calendrier?: ReperesCalendrier[];
}

export interface EvaluationRegle {
  regle: RegleCompilee;
  indication: Indication;
  etat: EtatEffet;
  /** Vrai si la règle n’est pas validée et n’est exercée qu’en mode d’essai. */
  mode_essai: boolean;
  /** Suspendue parce que la source a changé depuis la rédaction. */
  source_modifiee: boolean;
  satisfaits: Critere[];
  manquants: Critere[];
  contraires: Critere[];
  exceptions: { libelle: string; valeur: Valeur3 }[];
}

export interface Piste {
  origine: 'calendrier' | 'conditions' | 'milieux';
  ligne_id: string;
  /** Libellé de la ligne du tableau (âge, condition ou milieu). */
  libelle_ligne: string;
  /** Concept ou âge qui a fait ressortir la ligne. */
  motif: string;
  produit: ProduitMentionne;
  /** État du qualificatif entre parenthèses s’il y en a un encodé. */
  qualificatif: { valeur: Valeur3; manquants: Critere[] } | null;
  source_url: string;
  mise_a_jour_affichee: string;
}

export interface ResultatProduit {
  fiche: Fiche;
  pistes: Piste[];
  evaluations: EvaluationRegle[];
  /** Synthèse pour le tri et l’affichage. */
  niveau: 'indication' | 'a_preciser' | 'piste';
}

/* ------------------------------------------------------------------ */
/* Parcours guidé et vaccins reçus (en mémoire seulement, plan v5)     */
/* ------------------------------------------------------------------ */

/** Étape du parcours guidé : ① Profil, ② Questions, ③ Résultat et plan. */
export type EtapeParcours = 'profil' | 'questions' | 'resultat';

/** Vaccin déjà reçu pour un produit (fiche) : nombre de doses et date de la dernière (facultatifs). */
export interface VaccinRecu {
  doses: number | null;
  /** Date de la dernière dose (AAAA-MM-JJ). */
  derniere: string | null;
  /** Série déclarée complète. */
  complet?: boolean;
}

/** Changements de réponses appliqués en un seul rendu; `null` retire la réponse. */
export type ChangementsReponses = Record<string, Etat3 | null>;
