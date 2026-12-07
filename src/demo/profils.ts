/**
 * Profils FICTIFS de démonstration. Leur chargement active le mode d’essai (règles candidates),
 * toujours identifié dans l’interface. Aucune donnée réelle.
 */
import type { Etat3, Profil } from '../contrat/types';
import recette from '../../sources/edition-2026-12-07/recette-zona-su.json';

export interface ProfilDemo {
  id: string;
  groupe: string;
  libelle: string;
  profil: Omit<Profil, 'date_reference'> & { date_reference?: string };
  aEssayer: string;
}

const ans = (valeur: number) => ({ mode: 'age' as const, valeur, unite: 'ans' as const, date_naissance: null });

/** Conditions de la note de la ligne A de Zona-SU (fiche Zona-SU, Indications). */
export const CONDITIONS_NOTE_ZONA = ['arthrite_rhumatoide', 'lupus', 'mii', 'mpoc', 'asthme', 'renale_chronique', 'diabete_insulinodependant'];

export function conceptsRecette(immuno: boolean | null, note: boolean | null): Record<string, Etat3> {
  const c: Record<string, Etat3> = {};
  if (immuno !== null) c.immunodepression = immuno ? 'present' : 'absent';
  if (note === true) c.asthme = 'present';
  if (note === false) for (const id of CONDITIONS_NOTE_ZONA) c[id] = 'absent';
  return c;
}

const decrire = (v: boolean | null, oui: string, non: string) => (v === null ? `${oui} inconnu(e)` : v ? oui : non);

export const PROFILS_DEMO: ProfilDemo[] = [
  {
    id: 'renal-46',
    groupe: 'Parcours cliniques',
    libelle: '46 ans, maladie rénale chronique (type non précisé)',
    profil: { age: ans(46), concepts: { renale_chronique: 'present' } },
    aEssayer: 'Carte HB : la précision « si hémodialyse, dialyse péritonéale ou insuffisance rénale chronique » est demandée.',
  },
  {
    id: 'asthme-46',
    groupe: 'Parcours cliniques',
    libelle: '46 ans, asthme bronchique, sans immunodépression',
    profil: { age: ans(46), concepts: { asthme: 'present', immunodepression: 'absent' } },
    aEssayer: 'Zona-SU ressort avec la ligne A (18 à 49 ans avec condition de la note).',
  },
  {
    id: 'immuno-46',
    groupe: 'Parcours cliniques',
    libelle: '46 ans, immunodépression documentée',
    profil: { age: ans(46), concepts: { immunodepression: 'present' } },
    aEssayer: 'Zona-SU ressort avec la ligne G des personnes immunodéprimées; plusieurs qualificatifs à préciser (GCSH, CAR-T…).',
  },
  {
    id: 'diabete-46',
    groupe: 'Parcours cliniques',
    libelle: '46 ans, diabète (insulinodépendance inconnue)',
    profil: { age: ans(46), concepts: { diabete: 'present' } },
    aEssayer: 'Zona-SU ligne A « À préciser » : le caractère insulinodépendant est demandé.',
  },
  {
    id: 'age-70',
    groupe: 'Parcours cliniques',
    libelle: '70 ans, aucun autre critère connu',
    profil: { age: ans(70), concepts: {} },
    aEssayer: 'Zona-SU : ligne R « 50 ans et plus »; la ligne G « 71 ans et plus » ne s’applique pas encore.',
  },
  {
    id: 'age-71',
    groupe: 'Parcours cliniques',
    libelle: '71 ans, aucun autre critère connu',
    profil: { age: ans(71), concepts: {} },
    aEssayer: 'Zona-SU : lignes G (71 ans et plus) et R (50 ans et plus), un seul produit avec deux preuves.',
  },
  {
    id: 'asthme-veille-50',
    groupe: 'Bornes d’âge',
    libelle: 'Veille du 50e anniversaire, asthme assez grave pour suivi médical',
    profil: {
      date_reference: '2026-12-07',
      age: { mode: 'naissance', valeur: null, unite: 'ans', date_naissance: '1976-12-08' },
      concepts: { asthme_grave_suivi: 'present' },
    },
    aEssayer: 'Qualificatif « Pneu-C (personnes âgées de 50 ans et plus) » : non rempli la veille.',
  },
  {
    id: 'asthme-jour-50',
    groupe: 'Bornes d’âge',
    libelle: 'Jour du 50e anniversaire, asthme assez grave pour suivi médical',
    profil: {
      date_reference: '2026-12-07',
      age: { mode: 'naissance', valeur: null, unite: 'ans', date_naissance: '1976-12-07' },
      concepts: { asthme_grave_suivi: 'present' },
    },
    aEssayer: 'Qualificatif Pneu-C rempli le jour même.',
  },
  {
    id: 'nourrisson-20-sem',
    groupe: 'Bornes d’âge',
    libelle: 'Nourrisson de 20 semaines, aucune dose connue',
    profil: { age: { mode: 'age', valeur: 20, unite: 'semaines', date_naissance: null }, concepts: {} },
    aEssayer: 'Rota : lire le paragraphe qui suit le tableau (commencer avant 20 semaines).',
  },
  {
    id: 'grossesse-30',
    groupe: 'Parcours cliniques',
    libelle: '30 ans, grossesse en cours',
    profil: { age: ans(30), concepts: { grossesse: 'present' } },
    aEssayer: 'Calendrier régulier : ligne « Femme enceinte » (dcaT).',
  },
  {
    id: 'rpa-78',
    groupe: 'Parcours cliniques',
    libelle: '78 ans, résident d’une RPA',
    profil: { age: ans(78), concepts: { rpa: 'present' } },
    aEssayer: 'VRS : « certaines personnes âgées de 75 ans et plus » reste à préciser selon la fiche.',
  },
  ...recette.profils.map((p, i) => ({
    id: `recette-zona-${i + 1}`,
    groupe: 'Recette Zona-SU (9 cas synthétiques)',
    libelle: `Cas ${i + 1} — ${p.age_ans_revolus} ans, ${decrire(p.immunodepression_selon_PIQ, 'immunodépression', 'sans immunodépression')}, ${decrire(
      p.au_moins_une_condition_de_la_note_ligne_4,
      'condition de la note',
      'aucune condition de la note',
    )}`,
    profil: { age: ans(p.age_ans_revolus), concepts: conceptsRecette(p.immunodepression_selon_PIQ, p.au_moins_une_condition_de_la_note_ligne_4) },
    aEssayer: `Lignes attendues : ${p.lignes_correspondantes.length ? p.lignes_correspondantes.map((l) => `L${l}`).join(', ') : 'aucune'}; à préciser : ${
      p.lignes_a_preciser.length ? p.lignes_a_preciser.map((l) => `L${l}`).join(', ') : 'aucune'
    }.`,
  })),
];
