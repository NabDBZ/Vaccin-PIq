/**
 * Libellés courts (2 à 5 mots) et pictogrammes des cases à cocher de l’écran « Qui vaccinez-vous ? ».
 * La question complète du moteur reste accessible (info-bulle, lecteur d’écran) : ces libellés ne changent rien
 * au sens clinique, seulement la longueur du texte affiché. Un concept absent d’ici prend le libellé du vocabulaire.
 */
import type { Etat3 } from '../contrat/types';
import type { Vocabulaire } from '../moteur/logique';
import type { NomIcone } from './icones/Icone';

export const LIBELLES_COURTS: Record<string, { l: string; i?: NomIcone }> = {
  grossesse: { l: 'Enceinte', i: 'grossesse' },
  naissance_moins_37_semaines: { l: 'Né prématurément', i: 'nouveau-ne' },
  poids_naissance_moins_2000g: { l: 'Moins de 2 000 g à la naissance', i: 'nouveau-ne' },
  maladie_chronique: { l: 'Maladie chronique', i: 'maladie-chronique' },
  diabete: { l: 'Diabète', i: 'diabete' },
  diabete_insulinodependant: { l: 'Sous insuline' },
  cardiaque_chronique: { l: 'Maladie du cœur', i: 'coeur-poumon' },
  cardiaque_grave_suivi: { l: 'Suivi médical régulier' },
  cardiopathie_hemodynamique: { l: 'Cardiopathie congénitale' },
  pulmonaire_chronique: { l: 'Maladie des poumons', i: 'coeur-poumon' },
  mpoc: { l: 'MPOC' },
  asthme: { l: 'Asthme' },
  fibrose_kystique: { l: 'Fibrose kystique' },
  dysplasie_bronchopulmonaire: { l: 'Dysplasie bronchopulmonaire' },
  evacuation_secretions: { l: 'Difficulté à dégager les sécrétions' },
  entrave_evacuation_secretions_vrs: { l: 'Sécrétions difficiles à dégager' },
  pulmonaire_grave_suivi: { l: 'Suivi médical régulier' },
  maladie_pulmonaire_chronique_vrs: { l: 'Maladie pulmonaire du nourrisson' },
  renale_chronique: { l: 'Maladie des reins', i: 'rein' },
  dialyse: { l: 'Dialyse' },
  insuffisance_renale_chronique: { l: 'Insuffisance rénale' },
  syndrome_nephrotique: { l: 'Syndrome néphrotique' },
  hepatique_chronique: { l: 'Maladie du foie', i: 'foie' },
  porteur_hb: { l: 'Porteur de l’hépatite B' },
  porteur_hc: { l: 'Porteur de l’hépatite C' },
  cirrhose: { l: 'Cirrhose' },
  ligne_asplenie: { l: 'Rate absente ou malade', i: 'immunosuppression' },
  asplenie: { l: 'Asplénie avérée' },
  lupus: { l: 'Lupus' },
  mii: { l: 'Maladie inflammatoire de l’intestin' },
  hemoglobinopathie: { l: 'Hémoglobinopathie' },
  thrombocythemie: { l: 'Thrombocythémie' },
  maladie_coeliaque: { l: 'Maladie cœliaque' },
  immunodepression: { l: 'Immunodépression', i: 'immunosuppression' },
  vih: { l: 'VIH' },
  traitement_immunodepresseur: { l: 'Chimio ou traitement immunodépresseur' },
  hemato_malin: { l: 'Cancer du sang' },
  transplantation_organe: { l: 'Greffe d’organe' },
  autre_maladie_immunodepression: { l: 'Autre déficit immunitaire' },
  deficience_anticorps: { l: 'Déficit en anticorps' },
  tumeur_solide: { l: 'Cancer (tumeur solide)' },
  trisomie_21: { l: 'Trisomie 21' },
  travail_milieu_risque: { l: 'Travail ou études à risque', i: 'milieu-travail' },
  travailleur_sante: { l: 'Travaille en santé' },
  travailleur_sante_risque_sang: { l: 'Contact avec le sang' },
  milieu_vie_collectif: { l: 'Vit en milieu collectif', i: 'milieu-vie' },
  chsld: { l: 'CHSLD ou RI' },
  rpa: { l: 'RPA' },
  rpa_categorie_3_4: { l: 'RPA catégorie 3 ou 4' },
  rpa_categorie_1_2: { l: 'RPA catégorie 1 ou 2' },
  detenu_provincial: { l: 'Détention provinciale' },
  pensionnaire_di: { l: 'Établissement DI' },
  communaute_particuliere: { l: 'Communauté visée', i: 'milieu-vie' },
  communaute_eloignee_isolee: { l: 'Communauté éloignée' },
  communaute_ha: { l: 'Éclosions d’hépatite A' },
  communaute_prevalence_hb: { l: 'Hépatite B fréquente' },
  habitudes_risque_its: { l: 'Risque d’ITS ou drogues', i: 'exposition' },
  harsah: { l: 'HARSAH' },
  drogues_deterioration: { l: 'Drogues dures régulières' },
  drogues_injection_partage: { l: 'Drogues injectées ou partagées' },
  partenaires_multiples_its: { l: 'Plusieurs partenaires ou ITS' },
  drogues_orales: { l: 'Drogues orales non hygiéniques' },
  drogues_non_hygieniques: { l: 'Drogues non hygiéniques' },
  exposition_recente: { l: 'Exposition récente', i: 'exposition' },
  contact_hb: { l: 'Contact avec l’hépatite B' },
  contact_sexuel_recent_hb_aigue: { l: 'Contact sexuel récent (hépatite B)' },
  contact_domiciliaire_sang_hb_aigue: { l: 'Même toit (hépatite B aiguë)' },
  partenaire_sexuel_hb_chronique: { l: 'Partenaire porteur de l’hépatite B' },
  agression_sexuelle: { l: 'Agression sexuelle' },
  exposition_sang_vhb: { l: 'Exposition au sang' },
  exposition_significative_ha_14_jours: { l: 'Contact hépatite A (14 jours)' },
  contact_etroit_iim_acwy: { l: 'Contact méningocoque' },
  entourage_a_risque: { l: 'Entourage à risque', i: 'milieu-vie' },
  contact_adopte_hb: { l: 'Enfant adopté (hépatite B)' },
  contact_adopte_ha: { l: 'Enfant adopté (hépatite A)' },
  contact_risque_eleve_influenza: { l: 'Proche à risque (grippe)' },
  menage_risque_eleve_influenza: { l: 'Même toit (grippe)' },
  enfant_menage_vih_vhc_udi: { l: 'Ménage : VIH, VHC, drogues' },
  famille_elargie_hb: { l: 'Famille d’origine à hépatite B' },
  garderie_vhb: { l: 'Garderie (hépatite B)' },
  voyage_prevu: { l: 'Voyage prévu', i: 'voyage' },
  mere_hepatite_b: { l: 'Mère avec hépatite B', i: 'nouveau-ne' },
  mere_aghbs_positive: { l: 'Mère AgHBs positive' },
  mere_hb_aigue_3e_trimestre: { l: 'Hépatite B aiguë au 3e trimestre' },
  mere_hb_aigue_post_partum: { l: 'Hépatite B aiguë après l’accouchement' },
  naissance_pendant_saison_vrs: { l: 'Né en saison VRS', i: 'nourrisson' },
  debut_saison_vrs_moins_19_mois: { l: 'Moins de 19 mois (VRS)', i: 'nourrisson' },
  risque_tres_eleve_iip: { l: 'Très haut risque de pneumocoque' },
  debut_saison_vrs_moins_6_mois: { l: 'Moins de 6 mois en saison VRS' },
  debut_saison_vrs_6_7_mois: { l: '6 ou 7 mois en saison VRS' },
  eleve_4e_primaire: { l: 'En 4e année du primaire', i: 'ecole' },
  eleve_3e_secondaire: { l: 'En 3e secondaire', i: 'ecole' },
  // Antécédents : « Déjà protégé contre… »
  protege_rro: { l: 'Rougeole (RRO)' },
  protege_varicelle: { l: 'Varicelle' },
  protege_ha: { l: 'Hépatite A' },
  var_2_doses_recues: { l: '2 doses de varicelle' },
  hb_serie_commencee_avant_18_ans: { l: 'HB commencée avant 18 ans' },
  dose_ac_vrs_anterieure: { l: 'Ac-VRS déjà reçu' },
  vrs_recu_grossesse_anterieure: { l: 'VRS reçu (grossesse antérieure)' },
  hib_vaccine_anterieurement: { l: 'Hib déjà reçu' },
  pneu_primovaccination_adequate: { l: 'Pneumocoque : série complète' },
  rota_dose_anterieure: { l: 'Rotavirus déjà reçu' },
  ha_vaccine_4e_primaire: { l: 'HA reçu en 4e année' },
  antecedent_iim: { l: 'Méningocoque déjà eu' },
};

/** Libellé court d’un concept : table ci-dessus, sinon libellé du vocabulaire sans parenthèse finale. */
export function libelleTuile(voc: Vocabulaire, id: string): string {
  const x = LIBELLES_COURTS[id]?.l;
  if (x) return x;
  const l = voc.libelle(id);
  return l.replace(/\s*\([^)]*\)\s*$/, '').replace(/^Considérée? comme protégée? contre (la |l’)?/i, '');
}

/**
 * Conditions présentes en langage courant (sans les réponses déduites, sans répéter un parent quand une précision
 * est cochée) : « Diabète », « enceinte de 28 semaines ».
 */
export function conditionsEnClair(
  voc: Vocabulaire,
  concepts: Record<string, Etat3>,
  deduites: Record<string, Etat3>,
  semaines: number | null,
): string[] {
  const presents = Object.entries(concepts)
    .filter(([id, e]) => e === 'present' && deduites[id] !== e)
    .map(([id]) => id)
    // Semaines de grossesse : décrites par « enceinte de N semaines ».
    .filter((id) => !/^grossesse_/.test(id));
  const gardes = presents.filter((id) => !presents.some((x) => x !== id && voc.ancetres(x).includes(id)));
  return gardes.map((id) => {
    if (id === 'grossesse') return semaines !== null ? `enceinte de ${semaines} semaines` : 'enceinte';
    return libelleTuile(voc, id);
  });
}
