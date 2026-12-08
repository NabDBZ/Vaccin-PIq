# Rapport — règles candidates (lot « structuration clinique »)

Édition : relevé du 7 décembre 2026. Rédaction : Agent de structuration (première version), 2026-12-07.
Toutes les règles sont à l’état **candidate** : elles ne s’exercent qu’en mode d’essai tant qu’un réviseur clinique ne les a pas validées.

## Synthèse

- 17 fiches traitées, 76 lignes d’indication examinées : **73 lignes encodées**, **3 lignes non encodées** (hahb#L3, hahb#L4, rro-var#L1).
- 92 nouveaux concepts ajoutés à `regles/concepts.json` (63 → 155). Aucun concept existant n’a été modifié, renommé ni supprimé.
- Total après import : 77 règles (73 nouvelles + 4 règles Zona-SU existantes), 0 suspendue. Les 280 cas d’essai des nouvelles règles sont rejoués sans écart par `npm run -s import`.
- Les lignes ej#L2 et ej#L3 (code à clarifier) n’ont pas été touchées; aucune autre fiche que celles demandées n’a été visée.

Conventions appliquées :

- `exceptions` : seulement pour les exclusions écrites dans la ligne ou dans un paragraphe de la section Indications (voir les points 1 à 3 de la révision). Une exception non renseignée donne « à préciser ».
- Les critères « souhaitent réduire leur risque » (lignes A) sont demandés **par maladie** (concepts `souhait_protection_*`), regroupés sous un parent `souhait_reduire_risque` : répondre « non » au parent rend tous les souhaits absents.
- L’historique vaccinal, la réceptivité, les produits, les précautions et les contre-indications ne sont pas encodés (rappel dans `non_encode` de chaque règle), sauf lorsque la ligne en fait un critère explicite (ex. « n’ayant jamais reçu de dose d’Ac-VRS », « non vaccinées », « n’ayant pas reçu 2 doses »).
- Critères de date (saison du VRS, cohortes de naissance, programme temporaire) : demandés comme précisions, car l’âge seul ne permet pas de les déduire indépendamment de la date de consultation.

## Lignes par fiche

### HB (hb)

| Ligne | Code | Encodée | Encodage ou raison |
|---|---|---|---|
| L1 | G | Oui | Âge < 2 ans (« nourrissons », convention provisoire de `pistes.json`) |
| L2 | G | Oui | `eleve_3e_secondaire` |
| L3 | G | Oui | Âge < 18 ans OU 1re dose reçue avant 18 ans (`hb_serie_commencee_avant_18_ans`) |
| L4 | G | Oui | `un_parmi` des 22 populations; branche foie = porteur HC, cirrhose, ou maladie hépatique chronique sauf porteur HB |
| L5 | R | Oui | Voyage (région ciblée), risque professionnel d’exposition au sang, recherche VHB |
| L6 | A | Oui | `souhait_protection_hb` |
| L7 | G | Oui | Situations du nouveau-né (mère AgHBs+, hépatite B aiguë, statut inconnu et < 2 000 g), contacts d’un cas aigu, agression sexuelle |
| L8 | G | Oui | Statut maternel inconnu et poids ≥ 2 000 g (négation de « < 2 000 g »); partenaire sexuel d’une personne atteinte d’hépatite B chronique |
| L9 | G | Oui | `exposition_sang_vhb` (verbe « Envisager »; conduite selon l’algorithme) |

### Pneu-C (pneu-c)

| Ligne | Code | Encodée | Encodage ou raison |
|---|---|---|---|
| L1 | G | Oui | 2 à 59 mois |
| L2 | G | Oui | 65 ans et plus |
| L3 | G | Oui | Risque très élevé d’IIP (tout âge) OU risque élevé ET (50–64 ans OU < 18 ans sans primovaccination adéquate) |
| L4 | G | Oui | Communauté visée du Nunavik ou des Terres-Cries ET (50 ans et plus OU 18–49 ans avec risque élevé ou très élevé) |
| L5 | A | Oui | 2 mois et plus ET souhait; borne du Pneu-C-21 (18 ans) laissée en note |

### Inf injectable (inf-injectable)

| Ligne | Code | Encodée | Encodage ou raison |
|---|---|---|---|
| L1 | G | Oui | 75 ans et plus; 6 mois–74 ans avec condition de la liste; CHSLD/RI-SAPA; RPA; grossesse ≥ 13 semaines. Exception : moins de 6 mois |
| L2 | G | Oui | 65–74 ans (« en bonne santé » non encodé, voir point 6) |
| L3 | G | Oui | Travailleur de la santé OU entourage (même toit ou aidant naturel) d’une personne à risque élevé. Exception : moins de 6 mois |
| L4 | G | Oui | Communauté éloignée et isolée. Exception : moins de 6 mois |
| L5 | R | Oui | Services essentiels. Exception : moins de 6 mois |
| L6 | R | Oui | Voyage vers une région où l’influenza circule. Exception : moins de 6 mois |
| L7 | A | Oui | Souhait. Exception : moins de 6 mois |

### Inf intranasal (inf-intranasal)

| Ligne | Code | Encodée | Encodage ou raison |
|---|---|---|---|
| L1 | R | Oui | 2–17 ans ET condition de la liste (sans cancer ni immunodépression, comme la fiche) |
| L2 | R | Oui | 2–17 ans ET vit sous le même toit qu’une personne à risque élevé |
| L3 | R | Oui | 2–17 ans ET communauté éloignée et isolée |
| L4 | A | Oui | 2–59 ans ET souhait (« en bonne santé » non encodé) |

### VRS (vrs)

| Ligne | Code | Encodée | Encodage ou raison |
|---|---|---|---|
| L1 | G | Oui | CHSLD/RI-SAPA et 60 ans+; RPA cat. 3–4 et 75 ans+; 18 ans+ avec GCSH ou CAR-T < 2 ans, greffe pulmonaire ou en prévision |
| L2 | G | Oui | Programme pilote en vigueur ET 75 ans+ ET (RPA cat. 1–2 OU vit dans la communauté) |
| L3 | R | Oui | 75 ans+ ET maladie chronique (liste interprétée, voir point 9) |
| L4 | A | Oui | 60 ans et plus |
| L5 | A | Oui | 18–59 ans ET risque accru de complications dues au VRS |
| L6 | A | Oui | Grossesse 32e–36e semaine. Exception : vaccin reçu lors d’une grossesse antérieure (note de la ligne) |

### Ac-VRS (ac-vrs) — anticorps monoclonal

| Ligne | Code | Encodée | Encodage ou raison |
|---|---|---|---|
| L1 | G | Oui | Naissance pendant la saison du VRS |
| L2 | G | Oui | Moins de 6 mois au début de la saison ET NON dose d’Ac-VRS antérieure |
| L3 | G | Oui | 6 ou 7 mois au début de la saison ET NON dose antérieure ET (naissance < 37 sem. OU communauté éloignée OU condition de vulnérabilité) |
| L4 | G | Oui | Moins de 19 mois au début de la saison ET condition de vulnérabilité (limite des 2 premières saisons laissée en note) |

### Rota (rota)

| Ligne | Code | Encodée | Encodage ou raison |
|---|---|---|---|
| L1 | G | Oui | 2–7 mois ET (moins de 20 semaines OU série déjà commencée) — intègre le paragraphe « entreprise avant 20 semaines, complétée avant 8 mois » (cas 4 du dossier : 20 semaines sans dose → non applicable) |

### dcaT, dcaT-VPI et dT (dcat-dt)

| Ligne | Code | Encodée | Encodage ou raison |
|---|---|---|---|
| L1 | G | Oui | 4 ans et plus |
| L2 | G | Oui | Grossesse (à chaque grossesse) |

### HA (ha)

| Ligne | Code | Encodée | Encodage ou raison |
|---|---|---|---|
| L1 | G | Oui | `eleve_4e_primaire` |
| L2 | G | Oui | 9–17 ans ET NON vacciné contre l’hépatite A en 4e année |
| L3 | G | Oui | 6 mois+ ET maladie hépatique chronique (porteur HB ou HC, cirrhose compris) |
| L4 | G | Oui | 6 mois+ ET (HARSAH, drogues en conditions non hygiéniques, détenu provincial, communauté HA, contact d’un enfant adopté) |
| L5 | R | Oui | 6 mois+ ET (voyage, recherche VHA ou production, primates, eaux usées) |
| L6 | A | Oui | Souhait de réduire la transmission au travail |
| L7 | A | Oui | 1 an+ ET souhait |
| L8 | G | Oui | 6 mois+ ET exposition significative ≤ 14 jours ET NON protégé |

### VPH (vph)

| Ligne | Code | Encodée | Encodage ou raison |
|---|---|---|---|
| L1 | G | Oui | `eleve_4e_primaire` |
| L2 | G | Oui | 9–20 ans |
| L3 | G | Oui | 21–45 ans ET (immunodépression OU VIH) |
| L4 | G | Oui | HARSAH ET 26 ans révolus au plus |
| L5 | R | Oui | 21–45 ans |
| L6 | A | Oui | 46 ans et plus (« plus de 45 ans », voir point 10) ET souhait |

### Men-B (men-b)

| Ligne | Code | Encodée | Encodage ou raison |
|---|---|---|---|
| L1 | G | Oui | 2 mois+ ET (asplénie avérée, déficience en complément…, éculizumab, déficience congénitale en anticorps) |
| L2 | G | Oui | 2 mois+ ET (contact étroit IIM B ou sérogroupe non couvert/inconnu, désigné par la santé publique). Exception : antécédent d’IIM sans condition médicale |
| L3 | R | Oui | 2 mois+ ET (laboratoire, population à risque, voyage). Même exception |
| L4 | A | Oui | Souhait. Même exception |

### Men-C-ACWY (men-c-acwy)

| Ligne | Code | Encodée | Encodage ou raison |
|---|---|---|---|
| L1 | G | Oui | 1–9 ans. Exception : antécédent d’IIM sans condition médicale |
| L2 | G | Oui | 10–17 ans. Même exception |
| L3 | G | Oui | 2 mois+ ET conditions médicales (même liste que Men-B) — sans exception, conformément au « sauf si » |
| L4 | G | Oui | 2 mois+ ET contact étroit IIM A, C, W, Y. Même exception |
| L5 | R | Oui | 2 mois+ ET (laboratoire, population à risque, voyage dont hadj et Omra). Même exception |
| L6 | A | Oui | Souhait. Même exception |

### Hib (hib)

| Ligne | Code | Encodée | Encodage ou raison |
|---|---|---|---|
| L1 | G | Oui | 2 à 59 mois |
| L2 | G | Oui | 5 ans+ ET NON déjà vacciné contre Hib ET (asplénie, immunodépression, implant cochléaire) |

### COVID-19 (covid-19)

| Ligne | Code | Encodée | Encodage ou raison |
|---|---|---|---|
| L1 | G | Oui | CHSLD/RI-SAPA; RPA; 75 ans+; 6 mois–74 ans immunodéprimé, dialysé ou avec maladie chronique de la liste; 18 ans+ en communauté isolée; grossesse; travailleur de la santé |
| L2 | G | Oui | 65–74 ans (« en bonne santé » non encodé) |
| L3 | A | Oui | 6 mois+ ET souhait |

### HAHB (hahb)

| Ligne | Code | Encodée | Encodage ou raison |
|---|---|---|---|
| L1 | G | Oui | Né à partir du 1er juin 2019 (précision) ET 18 mois et plus |
| L2 | G | Oui | `eleve_3e_secondaire` |
| L3 | G | **Non** | La ligne renvoie aux indications gratuites des fiches HA et HB (« risque accru d’exposition au VHA et au VHB… voir le vaccin HA et le vaccin HB »). L’encoder exigerait de recopier et de croiser les listes des deux fiches (dont les formulations diffèrent, ex. drogues), ce qui créerait une troisième version non synchronisée. Le moteur affichera les règles HA et HB; à traiter par une règle composée si le format l’autorise un jour. |
| L4 | R | **Non** | « Personnes présentant une indication à la fois pour le vaccin HA et pour le vaccin HB » : critère défini par d’autres règles, non exprimable par l’âge et des concepts sans dupliquer les deux fiches. |
| L5 | A | Oui | Souhait (hépatite A) ET souhait (hépatite B) |

### RRO-Var (rro-var)

| Ligne | Code | Encodée | Encodage ou raison |
|---|---|---|---|
| L1 | G | **Non** | « Vacciner les enfants le jour de leur 1er anniversaire ou le plus tôt possible après cette date » décrit un moment du calendrier pour des « enfants » sans borne supérieure. Encoder « 1 an et plus » rendrait la ligne applicable aux adultes (déformation); toute autre borne serait inventée. Le repère « 1 an » est déjà couvert par la fenêtre du calendrier régulier (`pistes.json`). |
| L2 | G | Oui | NON protégé contre la varicelle ET NON protégé contre la rougeole, la rubéole ou les oreillons |

### Var (var)

| Ligne | Code | Encodée | Encodage ou raison |
|---|---|---|---|
| L1 | G | Oui | Né à partir du 1er avril 2009 (précision) ET NON 2 doses reçues |
| L2 | G | Oui | 1 an+ ET NON protégé contre la varicelle |

## Nouveaux concepts (92)

Type « situation » (groupe « Situations ») pour les faits sur la personne, son milieu, son travail, ses voyages ou ses expositions; type « précision » (groupe « Précisions ») pour les sous-catégories, l’historique et les critères de date. Chaque concept a une `question` reprenant le libellé du PIQ et une `source` (fiche concernée).

| Identifiant | Type | Libellé | Parents |
|---|---|---|---|
| `eleve_4e_primaire` | situation | Élève en 4e année du primaire | — |
| `eleve_3e_secondaire` | situation | Élève en 3e année du secondaire | — |
| `ne_depuis_2019_06_01` | precision | Enfant né à partir du 1er juin 2019 | — |
| `ne_depuis_2009_04_01` | precision | Enfant né à partir du 1er avril 2009 | — |
| `hb_serie_commencee_avant_18_ans` | precision | 1re dose de vaccin contre l’hépatite B reçue avant l’âge de 18 ans | — |
| `pneu_primovaccination_adequate` | precision | Primovaccination adéquate contre le pneumocoque | — |
| `rota_dose_anterieure` | precision | Dose antérieure de vaccin contre le rotavirus | — |
| `ha_vaccine_4e_primaire` | precision | Vacciné contre l’hépatite A en 4e année du primaire | — |
| `protege_ha` | precision | Considérée comme protégée contre l’hépatite A | — |
| `hib_vaccine_anterieurement` | precision | Déjà vacciné contre Hæmophilus influenzæ de type b | — |
| `protege_varicelle` | precision | Considérée comme protégée contre la varicelle | — |
| `protege_rro` | precision | Considérée comme protégée contre la rougeole, la rubéole et les oreillons | — |
| `var_2_doses_recues` | precision | 2 doses de vaccin contre la varicelle reçues | — |
| `dose_ac_vrs_anterieure` | precision | Dose antérieure d’Ac-VRS | — |
| `vrs_recu_grossesse_anterieure` | precision | Vaccin VRS reçu lors d’une grossesse antérieure | — |
| `grossesse_13_semaines_plus` | precision | Grossesse au 2e ou au 3e trimestre (13 semaines et plus) | `grossesse` |
| `grossesse_32_36_semaines` | precision | Grossesse entre la 32e et la 36e semaine | `grossesse` |
| `naissance_moins_37_semaines` | precision | Naissance à moins de 37 semaines de grossesse | — |
| `naissance_moins_32_semaines` | precision | Naissance à moins de 32 semaines de grossesse | `naissance_moins_37_semaines`, `condition_vulnerabilite_vrs` |
| `mere_aghbs_positive` | situation | Nouveau-né dont la mère est AgHBs positif | — |
| `mere_hb_aigue_3e_trimestre` | situation | Nouveau-né dont la mère a souffert d’une hépatite B aiguë au cours du 3e trimestre de la grossesse | — |
| `mere_hb_aigue_post_partum` | situation | Nouveau-né dont la mère présente une hépatite B aiguë après l’accouchement (contagiosité non exclue à l’accouchement) | — |
| `mere_statut_aghbs_inconnu` | situation | Nouveau-né dont la mère a un statut inconnu au regard de l’AgHBs | — |
| `poids_naissance_moins_2000g` | precision | Poids à la naissance inférieur à 2 000 g | — |
| `attente_transplantation_organe` | precision | En attente d’une transplantation d’organe plein | — |
| `cardiaque_grave_suivi` | precision | Trouble cardiaque chronique assez grave pour nécessiter un suivi médical régulier ou des soins hospitaliers | `cardiaque_chronique` |
| `pulmonaire_grave_suivi` | precision | Trouble pulmonaire chronique (dont la dysplasie bronchopulmonaire et la fibrose kystique) assez grave pour nécessiter un suivi médical régulier ou des soins hospitaliers | `pulmonaire_chronique` |
| `trisomie_21` | precision | Trisomie 21 (syndrome de Down) | `condition_vulnerabilite_vrs` |
| `risque_tres_eleve_iip` | precision | Condition à risque très élevé d’infection invasive à pneumocoque (Liste des conditions de la fiche Pneu-C) | — |
| `risque_eleve_iip` | precision | Condition à risque élevé d’infection invasive à pneumocoque (Liste des conditions de la fiche Pneu-C) | — |
| `gcsh_moins_2_ans` | precision | GCSH reçue dans les 2 années précédentes | `gcsh` |
| `car_t_moins_2_ans` | precision | Thérapie CAR-T reçue dans les 2 années précédentes | `car_t` |
| `prevision_gcsh_car_t_greffe_pulmonaire` | precision | En prévision d’une GCSH, d’une thérapie CAR-T ou d’une greffe pulmonaire | — |
| `maladie_chronique_vrs` | precision | Maladie chronique (ligne R de la fiche VRS : personnes de 75 ans et plus avec maladies chroniques) | — |
| `risque_accru_complications_vrs` | precision | Risque accru de complications dues au VRS | — |
| `prise_eculizumab` | precision | Prise d’éculizumab | — |
| `antecedent_iim` | precision | Antécédent d’infection invasive à méningocoque | — |
| `condition_vulnerabilite_vrs` | precision | Condition de vulnérabilité au VRS (liste de la fiche Ac-VRS) | — |
| `maladie_pulmonaire_chronique_vrs` | precision | Maladie pulmonaire chronique (liste de vulnérabilité au VRS) | `condition_vulnerabilite_vrs`, `pulmonaire_chronique` |
| `cardiopathie_hemodynamique` | precision | Cardiopathie congénitale ou cardiomyopathie significative sur le plan hémodynamique | `condition_vulnerabilite_vrs`, `cardiaque_chronique` |
| `htap_moderee_grave` | precision | Hypertension artérielle pulmonaire modérée ou grave | `condition_vulnerabilite_vrs` |
| `entrave_evacuation_secretions_vrs` | precision | Entrave importante à l’évacuation des sécrétions des voies aériennes (trouble neuromusculaire ou anomalie congénitale des voies aériennes supérieures) | `condition_vulnerabilite_vrs`, `evacuation_secretions` |
| `naissance_pendant_saison_vrs` | situation | Nouveau-né qui naît pendant la saison du VRS | — |
| `debut_saison_vrs_moins_19_mois` | precision | Âgé de moins de 19 mois au début de la saison du VRS | — |
| `debut_saison_vrs_moins_6_mois` | precision | Âgé de moins de 6 mois au début de la saison du VRS | `debut_saison_vrs_moins_19_mois` |
| `debut_saison_vrs_6_7_mois` | precision | Âgé de 6 ou 7 mois au début de la saison du VRS | `debut_saison_vrs_moins_19_mois` |
| `rpa_categorie_3_4` | precision | Résident d’une RPA de catégorie 3 ou 4 | `rpa` |
| `rpa_categorie_1_2` | precision | Résident d’une RPA de catégorie 1 ou 2 | `rpa` |
| `vit_dans_communaute` | situation | Personne vivant dans la communauté | — |
| `programme_pilote_vrs_en_vigueur` | precision | Programme pilote fédéral temporaire (VRS, mRESVIA) en vigueur | — |
| `communaute_eloignee_isolee` | situation | Personne vivant dans une communauté éloignée et isolée | — |
| `communaute_nunavik_terres_cries` | situation | Personne vivant dans une communauté autochtone du Nunavik ou des Terres-Cries-de-la-Baie-James visée par la fiche Pneu-C | — |
| `communaute_prevalence_hb` | situation | Membre d’une communauté où la prévalence de l’hépatite B est élevée (selon les autorités de santé publique) | — |
| `contact_sexuel_recent_hb_aigue` | precision | Contacts sexuels récents avec un sujet atteint d’hépatite B aiguë | `contact_hb` |
| `contact_domiciliaire_sang_hb_aigue` | precision | Vit sous le même toit qu’un cas d’hépatite B aiguë avec exposition possible à son sang | `contact_hb` |
| `partenaire_sexuel_hb_chronique` | precision | Partenaire sexuel d’une personne atteinte d’hépatite B chronique | `contact_hb` |
| `agression_sexuelle` | situation | Victime d’agression sexuelle | — |
| `exposition_sang_vhb` | situation | Exposition (percutanée, muqueuse ou cutanée) à du sang contaminé par le VHB ou susceptible de l’être | — |
| `exposition_significative_ha_14_jours` | situation | Exposition significative à un cas d’hépatite A dans les 14 derniers jours | — |
| `contact_etroit_iim_b` | situation | Contact étroit d’un cas d’IIM de sérogroupe B (ou de sérogroupe non couvert, non sérogroupable ou indéterminé) | — |
| `contact_etroit_iim_acwy` | situation | Contact étroit d’un cas d’IIM de sérogroupe A, C, W ou Y (ou de sérogroupe inconnu ou indéterminé) | — |
| `risque_eclosion_men_b` | situation | Considérée par les autorités de santé publique à risque accru d’IIM de sérogroupe B (éclosion ou émergence) | — |
| `population_risque_iim` | situation | Population reconnue à risque accru d’IIM (ex. : recrues militaires) | — |
| `voyage_region_hb` | situation | Séjour prévu dans une région ciblée par le Guide d’intervention santé-voyage (hépatite B) | — |
| `voyage_region_ha` | situation | Séjour prévu dans une région où la prévalence de l’hépatite A est de modérée à très élevée | — |
| `voyage_influenza` | situation | Voyage hors du Canada vers une région où les virus de l’influenza circulent | — |
| `voyage_men_b` | situation | Séjour dans une région d’endémie ou d’épidémie d’IIM de sérogroupe B | — |
| `voyage_men_acwy` | situation | Séjour dans une région d’endémie ou d’épidémie d’IIM de sérogroupe A, C, W ou Y | — |
| `travailleur_sante` | situation | Travailleur de la santé | — |
| `etudiant_risque_sang` | situation | Étudiant qui courra un risque professionnel d’exposition au sang | — |
| `benevole_risque_sang` | situation | Bénévole à risque d’exposition au sang (avec preuve d’affiliation) | — |
| `travailleur_communautaire_risque_sang` | situation | Travailleur d’un organisme communautaire à risque d’exposition au sang (avec preuve d’affiliation) | — |
| `travail_risque_sang` | situation | Risque professionnel d’exposition au sang (ex. : certains travailleurs de la santé, policiers, pompiers, ambulanciers, embaumeurs) | — |
| `recherche_vhb` | situation | Travail en recherche sur le VHB | — |
| `recherche_vha_production` | situation | Travail en recherche sur le VHA ou en production de vaccins HA | — |
| `travail_primates` | situation | Gardien de zoo, vétérinaire ou chercheur travaillant auprès de primates non humains | — |
| `travail_eaux_usees` | situation | Travailleur des eaux usées | — |
| `labo_neisseria` | situation | Travail en laboratoire avec manipulation régulière de cultures positives de Neisseria meningitidis | — |
| `services_essentiels` | situation | Personne qui rend des services essentiels dans la communauté | — |
| `contact_risque_eleve_influenza` | situation | Vit sous le même toit qu’une personne à risque élevé de complications de la grippe ou en prend soin à domicile (aidant naturel) | — |
| `menage_risque_eleve_influenza` | precision | Vit sous le même toit qu’une personne à risque élevé de complications de la grippe | `contact_risque_eleve_influenza` |
| `drogues_non_hygieniques` | situation | Utilise des drogues par voie orale, par inhalation ou par injection dans des conditions non hygiéniques | — |
| `souhait_reduire_risque` | situation | Souhaite réduire son risque (indications « personnes qui souhaitent réduire leur risque ») | — |
| `souhait_protection_hb` | precision | Souhaite réduire son risque de contracter l’hépatite B | `souhait_reduire_risque` |
| `souhait_protection_ha` | precision | Souhaite réduire son risque de contracter l’hépatite A | `souhait_reduire_risque` |
| `souhait_transmission_ha_travail` | precision | Souhaite réduire son risque de transmettre l’hépatite A dans le cadre de son travail (ex. : manipulateur d’aliments) | `souhait_reduire_risque` |
| `souhait_protection_pneumocoque` | precision | Souhaite réduire son risque de contracter une infection à pneumocoque | `souhait_reduire_risque` |
| `souhait_protection_influenza` | precision | Souhaite réduire son risque de contracter la grippe ou de la transmettre | `souhait_reduire_risque` |
| `souhait_protection_vph` | precision | Souhaite réduire son risque de nouvelles infections par des VPH inclus dans les vaccins | `souhait_reduire_risque` |
| `souhait_protection_men_b` | precision | Souhaite réduire son risque d’IIM de sérogroupe B | `souhait_reduire_risque` |
| `souhait_protection_men_acwy` | precision | Souhaite réduire son risque d’IIM des sérogroupes A, C, W et Y | `souhait_reduire_risque` |
| `souhait_protection_covid` | precision | Souhaite réduire son risque de complications dues à la COVID-19 | `souhait_reduire_risque` |

Remarques sur le vocabulaire :

- Les concepts `naissance_moins_32_semaines`, `maladie_pulmonaire_chronique_vrs`, `cardiopathie_hemodynamique`, `htap_moderee_grave`, `entrave_evacuation_secretions_vrs` et `trisomie_21` n’apparaissent dans aucune expression : ils agissent par leur parent `condition_vulnerabilite_vrs` (un enfant présent rend le parent présent). De même, `souhait_reduire_risque` n’agit que par propagation (« absent » rend tous les souhaits absents).
- Certains nouveaux concepts précisent un concept existant par `parents` (ex. `cardiaque_grave_suivi` → `cardiaque_chronique`, `rpa_categorie_3_4` → `rpa`, `contact_sexuel_recent_hb_aigue` → `contact_hb`, `gcsh_moins_2_ans` → `gcsh`). La relation inverse (ex. rendre `dysplasie_bronchopulmonaire` enfant de `condition_vulnerabilite_vrs`) aurait exigé de modifier des concepts existants; ces concepts sont plutôt listés explicitement dans les règles.
- Synonymes qu’il serait utile d’ajouter aux concepts existants (non fait, pour ne pas modifier l’existant) : « trisomie 21 » et « lésion médullaire » pour `evacuation_secretions`.

## Points précis à soumettre au réviseur clinique

1. **Exception « antécédent d’IIM » (Men-B L2–L4, Men-C-ACWY L1, L2, L4–L6).** Tirée du paragraphe « Une personne qui a eu une infection invasive à méningocoque n’a pas à être vaccinée, sauf si elle présente l’une des conditions médicales… ». Encodée comme « antécédent ET NON (asplénie, déficience en complément…, éculizumab, déficience en anticorps) ». Conséquence : tant que l’antécédent n’est pas renseigné, même la vaccination de routine des 1 à 9 ans et des 10 à 17 ans reste « à préciser ». Confirmer que ce comportement est voulu ou retirer l’exception des lignes de routine.
2. **Exception « moins de 6 mois » (Inf injectable L1, L3–L7).** La note n’est écrite que dans la cellule L1 (« les enfants âgés de moins de 6 mois… le vaccin n’est pas indiqué pour eux »); elle a été appliquée aux autres lignes du même produit, sans borne d’âge propre. Confirmer. Elle n’a pas été appliquée à COVID-19 (aucune phrase équivalente dans les Indications; seuls les produits visent 6 mois et plus).
3. **Exception VRS L6 (vaccin reçu lors d’une grossesse antérieure).** Tirée de la note de la ligne (« utiliser l’Ac-VRS… »). Confirmer qu’il s’agit bien d’une exclusion de l’indication.
4. **Réceptivité HB non encodée.** Le paragraphe avant le tableau exclut les personnes ayant des marqueurs d’infection ou d’immunité, mais précise qu’il est inoffensif de vacciner si le statut est inconnu : l’encoder en exception aurait rendu toutes les lignes « à préciser ». Seule la branche « maladie chronique du foie » de L4 exclut le porteur de l’hépatite B (qualificatif « sauf pour porteurs de l’hépatite B » du tableau transversal). Un porteur de l’hépatite B qui appartient aussi à une autre population de L4 (ex. HARSAH) obtient « applicable » : valider.
5. **HB L4 — interprétations.** (a) Insuffisance rénale chronique retenue comme branche (exemple de « dialyse prévisible » et qualificatif du tableau transversal); (b) seuls les détenus d’établissements provinciaux sont encodés; (c) la ligne « drogues dures… avec détérioration » du tableau transversal n’est pas reprise, la fiche ne visant que l’injection et l’inhalation avec partage; (d) « en attente d’une transplantation » est un concept distinct, sans parent.
6. **« En bonne santé » (Inf injectable L2, COVID-19 L2, Inf intranasal L4) et « voyageurs en bonne santé » (Inf injectable L6).** Non encodé : les personnes présentant une condition relèvent d’une autre ligne du même produit. Une personne de 70 ans diabétique obtient donc L1 et L2 « applicables ». Confirmer que cette simplification ne déforme pas la ligne.
7. **Listes de conditions de la grippe et de la COVID-19.** (a) Seuls les troubles cardiaques et pulmonaires « assez graves pour nécessiter un suivi médical régulier ou des soins hospitaliers » sont retenus (nouveaux concepts de précision); une maladie cardiaque chronique cochée seule donne « à préciser ». (b) « Troubles hématologiques » : anémie (maladie du système sanguin ou lymphatique), asplénie avérée, hémoglobinopathie, **thrombocythémie essentielle** et **hémophilie** — les deux dernières sont une interprétation. (c) Trisomie 21 ajoutée comme concept distinct. (d) Les femmes enceintes avec condition et les voyageurs avec condition sont couverts par la branche des conditions.
8. **Pneu-C L3 et L4.** Le niveau de risque d’IIP (élevé ou très élevé) est demandé globalement en renvoyant à la « Liste des conditions » de la fiche, sans lien avec les concepts de conditions médicales (asplénie, implant cochléaire, etc.). Décider si la liste doit être reliée concept par concept. Vérifier aussi l’interprétation « moins de 18 ans qui n’ont pas reçu une primovaccination adéquate ».
9. **VRS.** (a) L3 « maladies chroniques » : non défini dans la ligne; retenus les concepts chroniques du tableau des conditions médicales (cardiaques, pulmonaires, rénales, hépatiques, diabète, métaboliques, sanguines ou lymphatiques) plus un concept général. (b) L2 : un concept « programme pilote fédéral en vigueur » est demandé, faute de période dans la ligne; « vivant dans la communauté » est interprété comme hors CHSLD, RI-SAPA et RPA. (c) L5 : « risque accru de complications » demandé globalement. (d) L6 : inclusion des semaines limites (32e et 36e) laissée au libellé.
10. **Bornes d’âge à confirmer.** VPH L6 « plus de 45 ans » encodé comme **46 ans et plus** (continuité avec « 21 à 45 ans »); VPH L4 « 26 ans et moins » = 26 ans révolus au plus; HB L1 « nourrissons » = moins de 2 ans (convention provisoire); HAHB L1 « à l’âge de 18 mois » = 18 mois et plus, sans borne supérieure; Rota « 2 à 7 mois » = 7 mois révolus au plus (moins de 8 mois).
11. **Ac-VRS.** (a) L’âge au début de la saison est demandé (trois précisions emboîtées : moins de 6 mois, 6 ou 7 mois → moins de 19 mois); l’âge actuel n’est pas utilisé. (b) La liste de vulnérabilité combine un concept général et des concepts existants (dysplasie bronchopulmonaire, fibrose kystique, GCSH, transplantation d’organe plein); répondre « non » au concept général ne rend pas ces concepts existants absents (le résultat reste « à préciser » tant qu’ils ne sont pas renseignés). (c) « Maladie pulmonaire chronique » est un concept propre au nourrisson, pour ne pas inclure les troubles cognitifs ou convulsifs du tableau transversal. (d) La limite « 2 premières saisons » (L4) et l’absence de borne d’âge pour L1 restent en note.
12. **Rota.** Le paragraphe « entreprise avant 20 semaines, complétée avant 8 mois » est intégré : moins de 20 semaines, ou série déjà commencée. L’âge réel à la 1re dose n’est pas vérifié.
13. **HA L4.** Formulation « drogues par voie orale, par inhalation ou par injection dans des conditions non hygiéniques » : nouveau concept; l’usage oral non hygiénique (concept existant) est accepté directement, mais l’injection ou l’inhalation avec partage (concept existant) donne « à préciser ».
14. **Hib L2 « non vaccinées »** interprété comme « jamais vacciné contre Hib ».
15. **Souhait par maladie (lignes A).** Concepts distincts par maladie sous un parent commun; HAHB L5 exige les deux souhaits (hépatite A et hépatite B). Valider l’ergonomie (nombre de questions) et le principe.
16. **Lignes non encodées** : hahb#L3, hahb#L4 (renvoi aux indications d’autres fiches) et rro-var#L1 (moment du calendrier sans borne supérieure). Confirmer que la recherche documentaire et les pistes suffisent pour ces lignes.
17. **Cohortes de naissance** (HAHB L1 : à partir du 1er juin 2019; Var L1 : à partir du 1er avril 2009) demandées comme précisions; elles pourraient être calculées si la date de naissance est saisie, ce que le format actuel ne permet pas.

## Corrections de l’audit 03 (8 décembre 2026)

Détail et passages cités : `docs/audit/decisions-cliniques-en-attente.md`. Tous ces choix sont candidats.

- **Concepts** : `tumeur_solide` n’a plus `immunodepression` pour parent. Nouveaux concepts : `tumeur_solide_immunodepression`, `asthme_grave_ci`, `detenu_federal`, `detenu_federal_ligne_confirmee` et `travailleur_sante_risque_sang`. Champ facultatif `demande_si` : la précision est demandée quand l’un de ces concepts est présent. Synonymes de `evacuation_secretions` : « lésion médullaire », « trouble cognitif », « trouble neuromusculaire ».
- **Qualificatifs** (`pistes.json`) : champ facultatif `fiche` (qualificatif propre à une fiche du sigle, ex. Inf → Inf intranasal), champ `libelle` (qualificatif rédigé sans parenthèses dans la source), et qualificatifs sur les lignes du calendrier (Rota moins de 8 mois, Ac-VRS « en saison »). VRS RPA : catégories 3 et 4, ou catégories 1 et 2 avec le programme pilote.
- **Règles** : Inf intranasal L1 à L4, contre-indications en exceptions (immunodépression, asthme grave ou respiration sifflante active, grossesse) et « en bonne santé » pour L4. Ac-VRS L1 à L4 : borne de plausibilité de 2 ans révolus au plus. HB L4 et HA L4 : branche « détenu fédéral », à préciser. Men-C-ACWY L1 et L2 : inchangées (exception IIM conservée en attente de décision).

## Sortie du dernier import

```
Édition 2026-12-07 importée dans public/donnees/2026-12-07/
  132 lignes d’indication sur 40 fiches — 82 G, 20 A, 28 R, 2 À clarifier
  12 entrées du calendrier régulier, 13 conditions médicales, 17 milieux ou habitudes de vie
  359 pages inventoriées (24 alias au contenu identique), 1518 passages indexés, 45 feuillets
  160 concepts, 12 fenêtres de calendrier, 33 qualificatifs, 77 règles (0 suspendue(s) pour source modifiée)
  fiches.json       312 Kio
  tableaux.json     106 Kio
  pages.json        270 Kio
  passages.json    5799 Kio
  regles.json       201 Kio
```
