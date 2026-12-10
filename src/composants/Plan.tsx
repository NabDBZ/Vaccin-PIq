/**
 * Écran 2 : « Plan vaccinal », en liste à cocher.
 *
 * - « À faire » : une rangée par vaccin, avec une case « Donner aujourd’hui » (active seulement si une dose est
 *   possible aujourd’hui selon le plan), le nom en langage courant, le quand et le pourquoi en une ligne grise,
 *   « Gratuit » (code G) et un chevron vers le tiroir de détails. « Déjà reçu… » ouvre l’éditeur des doses reçues.
 * - « Calendrier suggéré » : le plan recalculé en comptant les vaccins cochés comme reçus aujourd’hui
 *   (`usePlanCourant().planApres`, même moteur `construirePlan`) : prochaines visites, doses et intervalles.
 * - « À préciser » : une seule carte, questions Oui/Non intégrées. « Après la grossesse », « Déjà reçus » : repliés.
 *
 * Formulation : jamais « dû » ni « à administrer » ; « Possible aujourd’hui », « Donné aujourd’hui »,
 * « à partir du … ». Rien n’est conservé hors de la mémoire.
 */
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Etat3, Fiche, ResultatProduit } from '../contrat/types';
import { aujourdhuiQuebec, useConsultation } from '../etat/consultation';
import { useDonnees } from '../etat/donnees';
import { decrireAge } from '../moteur/age';
import type { Vocabulaire } from '../moteur/logique';
import { AVERTISSEMENT_PLAN, type ElementPlan, type PlanVaccinal } from '../moteur/plan';
import { LienOfficiel, PictoNature } from './communs';
import { Icone, type NomIcone } from './icones/Icone';
import { ChampSemaines } from './ChampSemaines';
import {
  CONCEPTS_SEMAINES,
  dateAbregee,
  dateFr,
  inclusDans,
  nomCourant,
  possibleAujourdhui,
  pourquoiCourt,
  produitsCommerciaux,
  quandCourt,
  rangDose,
  recuEnClair,
  useSemainesGrossesse,
  usePlanCourant,
  visitesSuggerees,
  nomBref,
  nomDose,
  sigleVaccin,
} from './planCommun';
import { libelleTuile } from './libelles';
import { construireQuestionnaire, type QuestionProfil } from '../moteur/questionnaire';
import { TiroirProduit, nomCourt } from './Tiroir';
import '../styles/plan.css';

const URL_SANS_PREUVE =
  'https://msss.gouv.qc.ca/professionnels/vaccination/piq-calendriers-de-vaccination/personnes-qui-ne-peuvent-pas-prouver-leur-statut-vaccinal/';
const PASSAGE_SANS_PREUVE = 'piq-calendriers-de-vaccination__personnes-qui-ne-peuvent-pas-prouver-leur-statut-vaccinal';

const EXPLICATION_VERIFIER =
  'Ce lien entre le vaccin et la situation vient d’une règle en cours de validation clinique : lire le texte du PIQ (Détails) avant de décider.';

/** Sigles d’un produit (« DCaT-HB-VPI-Hib, DCaT-VPI-Hib et DCaT-VPI » → 3 sigles). */
const siglesDe = (x: ElementPlan) => x.sigle.split(/,\s*|\s+et\s+/).map((t) => t.trim());

/** Produits inclus dans un combiné (ex. HB et Hib dans DCaT-HB-VPI-Hib) : affichés sous le combiné, pas comme vaccins séparés. */
function separerInclus(plan: PlanVaccinal) {
  const sous = new Map<string, ElementPlan[]>();
  const restants: ElementPlan[] = [];
  for (const e of plan.elements) {
    const cible = inclusDans(e);
    const hote = cible ? plan.elements.find((x) => x !== e && (x.produitId === cible || x.sigle === cible || siglesDe(x).includes(cible))) : null;
    if (hote) sous.set(hote.produitId, [...(sous.get(hote.produitId) ?? []), e]);
    else restants.push(e);
  }
  return { elements: restants, inclus: sous };
}

const pluriel = (n: number, s: string, p = `${s}s`) => `${n} ${n > 1 ? p : s}`;

/** Contrôle de l’éditeur « Déjà reçu » qui avait le focus : rétabli si la rangée change de groupe. */
let controleActif: string | null = null;

/**
 * Nom courant raccourci pour un titre (au plus 2 lignes sur mobile) : au-delà de 40 caractères, les deux premières
 * maladies, « … » et le sigle (« Diphtérie, coqueluche… (DCaT-HB-VPI-Hib) »). Le nom complet reste en infobulle.
 */
function nomTitre(e: ElementPlan): string {
  const nom = nomCourant(e);
  const m = nom.length > 40 ? /^(.*?)\s*\(([^()]+)\)$/.exec(nom) : null;
  if (!m) return nom;
  const parties = m[1].split(/,\s*/);
  return parties.length > 2 ? `${parties.slice(0, 2).join(', ')}… (${m[2]})` : nom;
}

/** Nom affiché d’une rangée : « Zona — 2e dose ». */
function titreRangee(e: ElementPlan): string {
  const p1 = e.prochaines[0];
  const rang = p1 && e.statut === 'a_faire' ? rangDose(p1.numero) : '';
  return rang ? `${nomTitre(e)} — ${rang}` : nomTitre(e);
}

/* ------------------------------------------------------------------ */
/* Vue                                                                  */
/* ------------------------------------------------------------------ */

export function VuePlan() {
  const c = useConsultation();
  const { donnees } = useDonnees();
  const pc = usePlanCourant();
  const [tiroir, setTiroir] = useState<string | null>(null);
  const [editeur, setEditeur] = useState<string | null>(null);
  const plan = pc.plan;

  if (!donnees) return null;

  const separe = plan ? separerInclus(plan) : null;
  const elements = separe?.elements ?? [];
  const ref = plan?.dateReference ?? c.profil.date_reference;
  const de = (s: ElementPlan['statut']) => elements.filter((e) => e.statut === s);
  const aFaire = de('a_faire');
  // Possibles aujourd’hui d’abord (suggérés), puis les autres par date.
  const ordonnes = [
    ...aFaire.filter((e) => possibleAujourdhui(e, ref)),
    ...aFaire
      .filter((e) => !possibleAujourdhui(e, ref))
      .sort((a, b) => (a.prochaines[0]?.aPartirDu ?? '9999').localeCompare(b.prochaines[0]?.aPartirDu ?? '9999')),
  ];
  const possibles = ordonnes.filter((e) => possibleAujourdhui(e, ref));
  const commun = { editeur, setEditeur, ouvrirDetails: setTiroir, manuels: pc.manuels, inclus: separe?.inclus ?? new Map<string, ElementPlan[]>() };
  const aValider = !!plan?.elements.some((e) => e.regleCandidate);
  const produitTiroir = tiroir ? pc.produit(tiroir) : null;
  const elementTiroir = tiroir ? plan?.elements.find((e) => e.produitId === tiroir) : null;
  const tousCoches = possibles.length > 0 && possibles.every((e) => c.donnesAujourdhui.includes(e.produitId));

  return (
    <section className="vue-plan" aria-labelledby="titre-plan">
      <h2 id="titre-plan" className="sr-only">
        Vaccins du plan
      </h2>

      {plan && c.historiqueInconnu && <Amorcer plan={plan} />}

      {!pc.saisi ? (
        <div className="vide-plan">
          <p className="titre-vide-plan">Saisir un âge</p>
        </div>
      ) : !plan ? (
        <div className="vide-plan">
          <p className="titre-vide-plan">Le plan ne peut pas être calculé</p>
          <p>Vérifier l’âge et la date de référence.</p>
        </div>
      ) : (
        <>
          {aFaire.length > 0 ? (
            <section className="groupe-plan statut-a_faire" aria-labelledby="plan-a-faire">
              <div className="tete-liste">
                <h3 id="plan-a-faire" className="titre-liste">
                  À faire
                </h3>
                {possibles.length > 1 && (
                  <button
                    type="button"
                    className="lien-discret tout-selectionner"
                    onClick={() => c.setDonnesAujourdhui(tousCoches ? [] : possibles.map((e) => e.produitId))}
                  >
                    {tousCoches ? 'Tout désélectionner' : 'Tout sélectionner'}
                  </button>
                )}
              </div>
              <p className="aide-liste">{possibles.length ? 'Cochez les vaccins donnés aujourd’hui.' : 'Aucun vaccin possible aujourd’hui.'}</p>
              <ul className="checklist">
                {ordonnes.map((e) => (
                  <RangeePlan key={e.produitId} e={e} dateReference={ref} {...commun} />
                ))}
              </ul>
            </section>
          ) : (
            <div className="vide-plan">
              <p className="titre-vide-plan">Aucun vaccin à faire selon les tableaux du PIQ</p>
              <p>Voir le calendrier régulier (Détail du PIQ › Calendrier) ou ajouter un vaccin.</p>
            </div>
          )}

          <CalendrierSuggere />

          <CarteAPreciser elements={de('a_preciser')} onDetails={setTiroir} />

          <GroupeReplie statut="a_verifier" titre="À vérifier dans le carnet" elements={de('a_verifier')} ouvert {...commun} dateReference={ref} />
          <GroupeReplie statut="reporte" titre="Après la grossesse" elements={de('reporte')} {...commun} dateReference={ref} />
          <GroupeReplie
            statut="recu_complet"
            titre="Déjà reçus"
            elements={[...de('recu_complet'), ...de('inclus')]}
            {...commun}
            dateReference={ref}
          />

          <PiedPlan plan={plan} aValider={aValider} />
        </>
      )}

      {tiroir && produitTiroir && (
        <TiroirProduit
          key={tiroir}
          produit={produitTiroir}
          element={elementTiroir}
          manuel={pc.manuels.has(tiroir)}
          voc={pc.voc}
          dateReference={c.profil.date_reference}
          onFermer={() => setTiroir(null)}
        />
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Calendrier suggéré                                                   */
/* ------------------------------------------------------------------ */

/** Prochaines visites selon les vaccins cochés « Donner aujourd’hui » (plan recalculé, mêmes règles). */
function CalendrierSuggere() {
  const pc = usePlanCourant();
  const plan = pc.planApres;
  const base = pc.plan;
  if (!plan || !base) return null;
  const ref = plan.dateReference;
  const visites = visitesSuggerees(plan);
  const donnes = pc.donnes.map((id) => base.elements.find((e) => e.produitId === id)).filter((e): e is ElementPlan => !!e);
  const restants = plan.elements.filter((e) => possibleAujourdhui(e, ref) && !pc.donnes.includes(e.produitId));
  if (!visites.length && !donnes.length) return null;
  return (
    <section className="calendrier-suggere" aria-labelledby="titre-calendrier-suggere">
      <h3 id="titre-calendrier-suggere" className="titre-liste">
        Calendrier suggéré
      </h3>
      {donnes.length > 0 ? (
        <p className="donnes-aujourdhui">
          <Icone nom="coche" taille={14} epaisseur={2.6} />
          Donné aujourd’hui : {donnes.map(nomBref).join(', ')}
        </p>
      ) : (
        <p className="aide-liste">Selon les vaccins cochés ci-dessus.</p>
      )}
      {visites.length > 0 && (
        <ol className="visites-suggerees">
          {visites.map((v) => (
            <li key={v.date} className="visite-suggeree" data-date={v.date}>
              <span className="date-visite">à partir du {dateAbregee(v.date)}</span>
              <ul className="doses-visite">
                {v.doses.map((d) => {
                  const e = plan.elements.find((x) => x.produitId === d.produitId);
                  const p = e?.prochaines.find((x) => x.numero === d.numero);
                  const iv = p?.intervalleLibelle?.replace(/ selon le PIQ/g, '');
                  return (
                    <li key={`${d.produitId}-${d.numero}`} className="dose-visite">
                      <strong>{nomDose(e, d.numero, d.sigle)}</strong>
                      <span className="detail-dose">
                        {[rangDose(d.numero), iv].filter(Boolean).join(' · ')}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
        </ol>
      )}
      {donnes.length > 0 && restants.length > 0 && (
        <p className="restants-suggeres">À prévoir dès que possible : {restants.map(nomBref).join(', ')}</p>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* À préciser : une seule carte                                         */
/* ------------------------------------------------------------------ */

/** Situation rare = concept de niveau « complementaire » dans le questionnaire du moteur pour ce profil (`construireQuestionnaire`). */
function useConceptsRares(): Set<string> {
  const { donnees } = useDonnees();
  const c = useConsultation();
  const pc = usePlanCourant();
  return useMemo(() => {
    const rares = new Set<string>();
    if (!donnees) return rares;
    const q = construireQuestionnaire(donnees, c.profil, pc.voc, { inclureCandidates: c.modeEssai });
    const parcourir = (qs: QuestionProfil[]) => {
      for (const x of qs) {
        if (x.niveau === 'complementaire') rares.add(x.concept);
        parcourir(x.sousQuestions);
      }
    };
    for (const g of [...q.groupes, ...q.complementaires]) parcourir(g.questions);
    return rares;
  }, [donnees, c.profil, c.modeEssai, pc.voc]);
}

type QuestionVaccins = { q: Question; vaccins: ElementPlan[] };

function ListeQuestions({ items, onDetails }: { items: QuestionVaccins[]; onDetails: (id: string) => void }) {
  const pc = usePlanCourant();
  return (
    <ul className="questions-preciser">
      {items.map(({ q, vaccins }) => (
        <li key={q.cle} className="question-preciser">
          <QuestionRapide question={{ ...q, court: libelleTuile(pc.voc, q.cle) }} />
          <span className="vaccins-preciser">
            {vaccins.map((e, i) => (
              <span key={e.produitId} id={`plan-${e.produitId}`}>
                {i > 0 && ', '}
                <button type="button" className="lien-vaccin" onClick={() => onDetails(e.produitId)}>
                  {nomCourant(e)}
                </button>
              </span>
            ))}
          </span>
        </li>
      ))}
    </ul>
  );
}

/**
 * Vaccins « à préciser » : les questions fréquentes (Oui / Non) d’emblée ; les situations rares (traitement, greffe,
 * implant…) repliées en une ligne « N situations rares à vérifier ». Si tout est rare, la carte se réduit à cette ligne.
 */
function CarteAPreciser({ elements, onDetails }: { elements: ElementPlan[]; onDetails: (id: string) => void }) {
  const pc = usePlanCourant();
  const rares = useConceptsRares();
  const [voirRares, setVoirRares] = useState(false);
  const idRares = useId();
  if (!elements.length) return null;
  // Une question par concept manquant ; les vaccins qui en dépendent sont nommés dessous.
  const parQuestion = new Map<string, QuestionVaccins>();
  const sansQuestion: ElementPlan[] = [];
  for (const e of elements) {
    const p = pc.produit(e.produitId);
    const q = p ? questionAPreciser(p, pc.voc, pc.proches) : null;
    if (!q) sansQuestion.push(e);
    else parQuestion.set(q.cle, { q, vaccins: [...(parQuestion.get(q.cle)?.vaccins ?? []), e] });
  }
  const toutes = [...parQuestion.values()];
  const frequentes = toutes.filter((x) => !rares.has(x.q.cle));
  const situationsRares = toutes.filter((x) => rares.has(x.q.cle));
  const seulementRares = frequentes.length === 0 && sansQuestion.length === 0;
  const nbFrequents = frequentes.reduce((n, x) => n + x.vaccins.length, 0) + sansQuestion.length;

  const ligneRares = situationsRares.length > 0 && (
    <div className="rares-preciser">
      <p className="ligne-rares">
        <span id={seulementRares ? 'plan-a_preciser' : undefined}>
          {pluriel(situationsRares.length, 'situation rare', 'situations rares')} à vérifier
        </span>
        <button type="button" className="lien-discret" aria-expanded={voirRares} aria-controls={idRares} onClick={() => setVoirRares(!voirRares)}>
          {voirRares ? 'Masquer' : 'Afficher'}
        </button>
      </p>
      <div id={idRares} hidden={!voirRares}>
        <ListeQuestions items={situationsRares} onDetails={onDetails} />
      </div>
    </div>
  );

  return (
    <section
      className={`carte-preciser groupe-plan statut-a_preciser${seulementRares ? ' seulement-rares' : ''}`}
      aria-labelledby="plan-a_preciser"
    >
      {!seulementRares && (
        <>
          <h3 id="plan-a_preciser" className="titre-liste">
            {pluriel(nbFrequents, 'vaccin dépend', 'vaccins dépendent')} d’une réponse
          </h3>
          {frequentes.length > 0 && <ListeQuestions items={frequentes} onDetails={onDetails} />}
          {sansQuestion.length > 0 && (
            <p className="autres-preciser">
              Selon la situation :{' '}
              {sansQuestion.map((e, i) => (
                <span key={e.produitId} id={`plan-${e.produitId}`}>
                  {i > 0 && ', '}
                  <button type="button" className="lien-vaccin" onClick={() => onDetails(e.produitId)}>
                    {nomCourant(e)}
                  </button>
                </span>
              ))}
            </p>
          )}
        </>
      )}
      {ligneRares}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Groupes repliés                                                      */
/* ------------------------------------------------------------------ */

interface Commun {
  editeur: string | null;
  setEditeur: (id: string | null) => void;
  ouvrirDetails: (id: string) => void;
  manuels: Set<string>;
  inclus: Map<string, ElementPlan[]>;
  dateReference: string;
}

function GroupeReplie({ statut, titre, elements, ouvert, ...p }: Commun & { statut: string; titre: string; elements: ElementPlan[]; ouvert?: boolean }) {
  if (!elements.length) return null;
  return (
    <details className={`groupe-plan groupe-replie statut-${statut}`} open={ouvert}>
      <summary>
        <span id={`plan-${statut === 'recu_complet' ? 'recus' : statut}`} className="titre-replie">
          {titre}
        </span>
        <span className="compte">{elements.length}</span>
        <Icone nom="chevron-bas" taille={16} className="chevron-replie" />
      </summary>
      <ul className="checklist compacte">
        {elements.map((e) => (
          <RangeePlan key={e.produitId} e={e} {...p} />
        ))}
      </ul>
    </details>
  );
}

/* ------------------------------------------------------------------ */
/* Rangée                                                               */
/* ------------------------------------------------------------------ */

function RangeePlan({ e, editeur, setEditeur, ouvrirDetails, manuels, inclus, dateReference }: Commun & { e: ElementPlan }) {
  const c = useConsultation();
  const [semaines] = useSemainesGrossesse();
  const recu = c.recus[e.produitId];
  const ouvert = editeur === e.produitId;
  const statut = e.statut;
  const aFaire = statut === 'a_faire';
  const possible = possibleAujourdhui(e, dateReference);
  const donne = possible && c.donnesAujourdhui.includes(e.produitId);
  const p1 = e.prochaines[0];
  const remarqueCle = e.remarques.find((r) => /dépassé|au-delà|reprendre/.test(r));
  const fenetre = e.schema?.fenetre_grossesse;
  const semainesInconnues = CONCEPTS_SEMAINES.every((x) => c.profil.concepts[x] === 'inconnu');
  const demanderSemaines =
    !!fenetre && fenetre.debut_semaines !== null && c.profil.concepts.grossesse === 'present' && statut !== 'recu_complet' && semaines === null && !semainesInconnues;
  const titreId = `plan-${e.produitId}`;
  const sousInclus = inclus.get(e.produitId) ?? [];
  const commerciaux = produitsCommerciaux(e);
  const gratuit = e.code === 'G' && statut !== 'recu_complet';

  let quand: string;
  if (statut === 'recu_complet') quand = recuEnClair(recu) ?? 'Série complète';
  else if (statut === 'inclus') quand = `Inclus dans ${inclusDans(e) ?? 'un vaccin combiné'}`;
  else if (statut === 'reporte') quand = 'Après la grossesse';
  else if (statut === 'a_verifier') quand = c.historiqueInconnu ? 'Aucune preuve : selon le PIQ' : 'Vérifier le carnet';
  else if (donne) quand = 'Donné aujourd’hui';
  else if (possible) {
    const q = quandCourt(p1, dateReference);
    quand = q.startsWith('aujourd’hui') ? `Possible aujourd’hui${q.slice('aujourd’hui'.length)}` : 'Possible aujourd’hui';
  } else quand = quandCourt(p1, dateReference);
  const pourquoi = statut === 'recu_complet' || statut === 'inclus' ? null : pourquoiCourt(e);

  return (
    <li className={`rangee-plan statut-${statut}${possible ? ' possible' : ''}${donne ? ' donne' : ''}${ouvert ? ' edition' : ''}`}>
      <article aria-labelledby={titreId} className="corps-rangee">
        {aFaire ? (
          <label className="case-donner" title={possible ? 'Donner aujourd’hui' : 'Pas encore possible aujourd’hui'}>
            <input
              type="checkbox"
              id={`donner-${e.produitId}`}
              checked={donne}
              disabled={!possible}
              onChange={(ev) => c.basculerDonneAujourdhui(e.produitId, ev.target.checked)}
            />
            <span className="sr-only">
              Donner aujourd’hui : {nomCourant(e)}
              {!possible && ` (pas avant : ${quand})`}
            </span>
            <span className="coche-case" aria-hidden="true">
              <Icone nom="coche" taille={14} epaisseur={2.6} />
            </span>
          </label>
        ) : (
          <span className={`puce-statut statut-${statut}`} aria-hidden="true" />
        )}
        <div className="texte-rangee">
          <h4 id={titreId} className={`nom-plan${titreRangee(e).length > 18 ? ' nom-long' : ''}`}>
            <span className="nom-courant" title={nomTitre(e) !== nomCourant(e) ? nomCourant(e) : undefined}>
              {/^(.*) (\([^()]+\))(.*)$/.test(titreRangee(e)) ? (
                <>
                  {titreRangee(e).replace(/ (\([^()]+\))(.*)$/, '')}{' '}
                  <span className="insecable">{/ (\([^()]+\))(.*)$/.exec(titreRangee(e))![1]}</span>
                  {/ (\([^()]+\))(.*)$/.exec(titreRangee(e))![2]}
                </>
              ) : (
                titreRangee(e)
              )}
              {nomTitre(e) !== nomCourant(e) && <span className="sr-only"> ({nomCourant(e)})</span>}
              {e.regleCandidate && <MarqueValidation sigle={e.sigle} />}
            </span>
            {commerciaux && <span className="nom-commercial">{commerciaux}</span>}
          </h4>
          <p className="ligne-2">
            <span className={`fait-quand${possible ? ' possible' : ''}`}>
              {/^(Possible aujourd’hui) (\(.+\))$/.test(quand) ? (
                <>
                  Possible aujourd’hui <span className="precision-quand">{quand.slice('Possible aujourd’hui '.length)}</span>
                </>
              ) : (
                quand
              )}
            </span>
            {gratuit && (
<span className="gratuit gratuit-ligne">Gratuit</span>
            )}
            {pourquoi && (
              <span className="fait-pourquoi">
                <span className="sr-only">Pourquoi : </span>
                {pourquoi}
              </span>
            )}
            {recu && statut !== 'recu_complet' && <span className="fait-recu">{recuEnClair(recu)}</span>}
            {statut !== 'reporte' && statut !== 'inclus' && (
              <button
                type="button"
                className={`lien-recu${recu ? ' renseigne' : ''}`}
                aria-expanded={ouvert}
                aria-controls={`editeur-${e.produitId}`}
                onClick={() => {
                  if (ouvert) setEditeur(null);
                  else {
                    if (!recu) c.setRecu(e.produitId, { doses: 1, derniere: null });
                    controleActif = `recu-${e.produitId}-plus`;
                    setEditeur(e.produitId);
                  }
                }}
              >
                {recu ? 'Modifier' : 'Déjà reçu…'}
                <span className="sr-only"> : {sigleVaccin(e)}</span>
              </button>
            )}
          </p>
          {(remarqueCle || demanderSemaines || sousInclus.length > 0) && (
            <div className="ligne-3">
              {sousInclus.length > 0 && <p className="inclus-plan">Inclut aussi {sousInclus.map((x) => x.sigle).join(', ')} : ne pas les donner séparément.</p>}
              {remarqueCle && (
                <p className="remarque-plan">
                  <Icone nom="info" taille={14} />
                  <span>{remarqueCle.replace(/posologie PIQ/g, 'posologie du PIQ')}</span>
                </p>
              )}
              {demanderSemaines && <ChampSemaines variante="plan" />}
            </div>
          )}
        </div>
        {gratuit && <span className="gratuit gratuit-large">Gratuit</span>}
        {manuels.has(e.produitId) && <RetirerManuel id={e.produitId} sigle={e.sigle} />}
        <button type="button" className="bouton-details" onClick={() => ouvrirDetails(e.produitId)} title="Détails">
          <span className="sr-only">Détails : {sigleVaccin(e)}</span>
          <Icone nom="chevron-droite" taille={18} />
        </button>
      </article>
      {ouvert && <EditeurRecu e={e} onFermer={() => setEditeur(null)} />}
    </li>
  );
}

/* ------------------------------------------------------------------ */
/* Pied : une ligne d’information, deux petits liens                    */
/* ------------------------------------------------------------------ */

function PiedPlan({ plan, aValider }: { plan: PlanVaccinal; aValider: boolean }) {
  const [ajout, setAjout] = useState(false);
  const c = useConsultation();
  const id = useId();
  return (
    <footer className="pied-plan">
      <div className="liens-plan">
        <button type="button" className="lien-discret" aria-expanded={ajout} aria-controls={`${id}-ajout`} onClick={() => setAjout(!ajout)}>
          <Icone nom="ajouter" taille={14} />
          Ajouter un vaccin
        </button>
        <div className={`historique-plan${c.historiqueInconnu ? ' actif' : ''}`}>
          <button
            type="button"
            role="switch"
            aria-checked={c.historiqueInconnu}
            className="interrupteur lien-discret"
            onClick={() => c.setHistoriqueInconnu(!c.historiqueInconnu)}
          >
            <span className="piste-interrupteur" aria-hidden="true">
              <span className="bouton-interrupteur" />
            </span>
            Historique inconnu
          </button>
        </div>
      </div>
      {ajout && (
        <div id={`${id}-ajout`}>
          <AjoutManuel plan={plan} />
        </div>
      )}
      <details className="info-plan">
        <summary>
          <Icone nom="info" taille={14} />
          <span>
            Plan indicatif selon le PIQ, à vérifier avant chaque vaccination.
            {aValider && <span className="note-validation"> ◦ : lien en cours de validation clinique.</span>}
          </span>
          <span className="voir-plus">En savoir plus</span>
        </summary>
        <div className="corps-info-plan">
          <p>{AVERTISSEMENT_PLAN}</p>
          <p>
            Les dates sont calculées à partir des intervalles minimaux du PIQ et des doses inscrites. Le calendrier suggéré regroupe les doses
            par date : les intervalles entre vaccins différents (par exemple deux vaccins vivants) ne sont pas vérifiés.
          </p>
          {aValider && <p>{EXPLICATION_VERIFIER} Le réglage « Options » permet de masquer ces liens.</p>}
          <p>Rien n’est conservé : le plan s’efface avec « Nouveau profil » ou à la fermeture de la page.</p>
        </div>
      </details>
    </footer>
  );
}

/** Passage local « Personnes qui ne peuvent pas prouver leur statut vaccinal » (enfant ou adulte). */
function usePassageSansPreuve(): string {
  const c = useConsultation();
  const { corpus } = useDonnees();
  const age = decrireAge(c.profil.age, c.profil.date_reference) ?? '';
  const adulte = /\bans?\b/.test(age) && !/^(\d|1[0-7]) ans?\b/.test(age);
  const idPassage = `${PASSAGE_SANS_PREUVE}~${adulte ? 2 : 1}`;
  return corpus?.parId.has(idPassage) ? idPassage : corpus?.parId.has(`${PASSAGE_SANS_PREUVE}~0`) ? `${PASSAGE_SANS_PREUVE}~0` : idPassage;
}

/** Historique inconnu : une ligne, avec le texte du PIQ. */
function Amorcer({ plan }: { plan: PlanVaccinal }) {
  const local = usePassageSansPreuve();
  void plan;
  return (
    <p className="amorcer-plan" role="note">
      <Icone nom="vaccin" taille={16} />
      <span>
        Pas de carnet : <strong>Amorcer la vaccination selon le PIQ</strong> (considérer la personne comme non vaccinée).{' '}
        <Link to={`/passages/${encodeURIComponent(local)}`}>Texte du PIQ</Link>
        {' · '}
        <LienOfficiel href={URL_SANS_PREUVE}>page officielle</LienOfficiel>
      </span>
    </p>
  );
}

function MarqueValidation({ sigle }: { sigle: string }) {
  const [ouvert, setOuvert] = useState(false);
  const id = useId();
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!ouvert) return;
    const ailleurs = (ev: MouseEvent) => {
      if (!ref.current?.contains(ev.target as Node)) setOuvert(false);
    };
    const echap = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.stopPropagation();
        setOuvert(false);
      }
    };
    document.addEventListener('mousedown', ailleurs);
    document.addEventListener('keydown', echap, true);
    return () => {
      document.removeEventListener('mousedown', ailleurs);
      document.removeEventListener('keydown', echap, true);
    };
  }, [ouvert]);
  return (
    <span className="marque-validation" ref={ref}>
      <button type="button" aria-expanded={ouvert} aria-controls={id} onClick={() => setOuvert(!ouvert)} title="Lien en cours de validation clinique">
        <span aria-hidden="true">◦</span>
        <span className="sr-only">{sigle} : lien en cours de validation clinique (explication)</span>
      </button>
      <span id={id} role="note" className="bulle-verifier" hidden={!ouvert}>
        {EXPLICATION_VERIFIER}
      </span>
    </span>
  );
}

function RetirerManuel({ id, sigle }: { id: string; sigle: string }) {
  const { retirerDuPlan: retirer, setRecu } = useConsultation();
  return (
    <button
      type="button"
      className="bouton-retirer"
      onClick={() => {
        retirer(id);
        setRecu(id, null);
      }}
    >
      <Icone nom="fermer" taille={16} />
      <span className="sr-only">Retirer {sigle} du plan</span>
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Éditeur « Déjà reçu »                                                */
/* ------------------------------------------------------------------ */

function EditeurRecu({ e, onFermer }: { e: ElementPlan; onFermer: () => void }) {
  const c = useConsultation();
  const r = c.recus[e.produitId] ?? { doses: 1, derniere: null };
  const ref = useRef<HTMLDivElement>(null);
  const id = e.produitId;
  const max = Math.max(e.schema?.doses ?? 0, (r.doses ?? 0) + 1, 6);
  const aujourdhui = aujourdhuiQuebec();
  const maj = (x: Partial<typeof r>) => c.setRecu(id, { ...r, ...x });
  const [annonce, setAnnonce] = useState('');
  const total = e.schema?.doses ?? null;

  // La rangée peut changer de groupe (ex. série complète) : rétablir le focus sur le même contrôle.
  useEffect(() => {
    if (controleActif?.startsWith(`recu-${id}-`)) document.getElementById(controleActif)?.focus({ preventScroll: false });
  }, [id]);
  const suivre = (ev: React.FocusEvent) => {
    if ((ev.target as HTMLElement).id) controleActif = (ev.target as HTMLElement).id;
  };
  const dire = (t: string) => setAnnonce(t);

  return (
    <div className="editeur-recu" id={`editeur-${id}`} ref={ref} onFocus={suivre} role="group" aria-label={`Doses déjà reçues : ${e.sigle}`}>
      <div className="champ-editeur">
        <span className="etiquette-editeur" id={`recu-${id}-etiquette`}>
          Doses reçues{total ? <span className="facultatif"> (série de {total})</span> : null}
        </span>
        <div className="stepper" role="group" aria-labelledby={`recu-${id}-etiquette`}>
          <button
            type="button"
            id={`recu-${id}-moins`}
            disabled={(r.doses ?? 1) <= 1}
            onClick={() => {
              maj({ doses: Math.max(1, (r.doses ?? 1) - 1), complet: false });
              dire(`${Math.max(1, (r.doses ?? 1) - 1)} dose reçue. Plan mis à jour.`);
            }}
          >
            <Icone nom="moins" taille={16} />
            <span className="sr-only">Une dose de moins</span>
          </button>
          <output aria-live="polite">{r.doses ?? '?'}</output>
          <button
            type="button"
            id={`recu-${id}-plus`}
            disabled={(r.doses ?? 0) >= max}
            onClick={() => {
              maj({ doses: (r.doses ?? 0) + 1 });
              dire(`${(r.doses ?? 0) + 1} doses reçues. Plan mis à jour.`);
            }}
          >
            <Icone nom="ajouter" taille={16} />
            <span className="sr-only">Une dose de plus</span>
          </button>
        </div>
      </div>
      <div className="champ-editeur">
        <label className="etiquette-editeur" htmlFor={`recu-${id}-date`}>
          Dernière dose <span className="facultatif">(facultatif)</span>
        </label>
        <div className="date-editeur">
          <input
            type="date"
            lang="fr-CA"
            id={`recu-${id}-date`}
            value={r.derniere ?? ''}
            max={aujourdhui}
            aria-describedby={`recu-${id}-date-lue`}
            onChange={(ev) => maj({ derniere: ev.target.value || null })}
          />
          <button
            type="button"
            id={`recu-${id}-aujourdhui`}
            className="bouton-texte"
            onClick={() => {
              maj({ derniere: c.profil.date_reference });
              dire('Dernière dose : aujourd’hui. Plan mis à jour.');
            }}
          >
            Aujourd’hui
          </button>
        </div>
        <span id={`recu-${id}-date-lue`} className="date-lue" aria-live="polite">
          {r.derniere ? dateFr(r.derniere) : 'année – mois – jour'}
        </span>
      </div>
      <label className="case-editeur">
        <input
          type="checkbox"
          id={`recu-${id}-complet`}
          checked={!!r.complet}
          onChange={(ev) => {
            maj({ complet: ev.target.checked });
            dire(ev.target.checked ? 'Série complète. Plan mis à jour.' : 'Série non complète. Plan mis à jour.');
          }}
        />
        Série complète
      </label>
      <div className="pied-editeur">
        <button
          type="button"
          id={`recu-${id}-effacer`}
          className="bouton-texte"
          onClick={() => {
            c.setRecu(id, null);
            controleActif = null;
            onFermer();
          }}
        >
          Effacer
        </button>
        <button type="button" id={`recu-${id}-ok`} className="bouton-ok" onClick={onFermer}>
          OK
        </button>
      </div>
      <p className="sr-only" role="status" aria-live="polite">
        {annonce}
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Précisions rapides                                                   */
/* ------------------------------------------------------------------ */

interface Question {
  cle: string;
  texte: string;
  /** Libellé court affiché (la question complète reste en info-bulle et pour les lecteurs d’écran). */
  court?: string;
}

/** Première question liée au profil qui reste sans réponse pour ce produit. */
function questionAPreciser(p: ResultatProduit, voc: Vocabulaire, proches: Set<string>): Question | null {
  const cles: string[] = [];
  for (const pi of p.pistes) if (pi.qualificatif?.valeur === 'inconnu') cles.push(...pi.qualificatif.manquants.map((m) => m.cle));
  const evs = p.evaluations.filter((e) => e.etat === 'a_preciser');
  for (const e of evs) for (const m of e.manquants) if (proches.has(m.cle)) cles.push(m.cle);
  for (const e of evs) for (const m of e.manquants) cles.push(m.cle);
  const cle = cles.find((k) => voc.parId.has(k));
  return cle ? { cle, texte: voc.question(cle) } : null;
}

function QuestionRapide({ question }: { question: Question }) {
  const c = useConsultation();
  const valeur: Etat3 = c.profil.concepts[question.cle] ?? 'inconnu';
  const options: { v: Etat3; l: string; i: NomIcone }[] = [
    { v: 'present', l: 'Oui', i: 'coche' },
    { v: 'absent', l: 'Non', i: 'fermer' },
  ];
  return (
    <div className="question-rapide" role="group" aria-label={question.texte}>
      <span className="texte-question" title={question.court ? question.texte : undefined}>
        {question.court ? `${question.court} ?` : question.texte}
      </span>
      <span className="options-rapides">
        {options.map((o) => (
          <button
            key={o.v}
            type="button"
            aria-pressed={valeur === o.v}
            onClick={() => (valeur === o.v ? c.retirerConcept(question.cle) : c.setConcept(question.cle, o.v))}
          >
            <Icone nom={o.i} taille={14} epaisseur={2.25} />
            {o.l}
          </button>
        ))}
      </span>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Ajout manuel                                                         */
/* ------------------------------------------------------------------ */

const SYNONYMES: [RegExp, string][] = [
  [/grippe/, 'influenza'],
  [/shingrix|zoster/, 'zona'],
  [/coqueluche|tetanos|diphterie/, 'dcat'],
  [/pneumo/, 'pneumocoque'],
  [/rougeole|rubeole|oreillons/, 'rro'],
  [/papillome|gardasil/, 'vph'],
  [/hepatite a\b/, 'hepatite a'],
  [/tuberculose/, 'bcg'],
];

const normaliser = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[’']/g, ' ');

function AjoutManuel({ plan }: { plan: PlanVaccinal }) {
  const { donnees } = useDonnees();
  const { ajouterAuPlan: ajouter } = useConsultation();
  const [q, setQ] = useState('');
  const [annonce, setAnnonce] = useState('');
  const id = useId();
  const dans = useMemo(() => new Set(plan.elements.map((e) => e.produitId)), [plan]);
  const resultats = useMemo(() => {
    const t = normaliser(q.trim());
    if (t.length < 2 || !donnees) return [] as Fiche[];
    const termes = [t, ...SYNONYMES.filter(([re]) => re.test(t)).map(([, s]) => s)];
    return donnees.fiches
      .filter((f) => !dans.has(f.id))
      .filter((f) => {
        const h = normaliser(`${f.sigle} ${f.titre}`);
        return termes.some((x) => h.includes(x));
      })
      .slice(0, 6);
  }, [q, donnees, dans]);

  return (
    <section className="ajout-plan" aria-labelledby={`${id}-titre`}>
      <h3 id={`${id}-titre`} className="titre-ajout">
        <Icone nom="ajouter" taille={18} />
        Ajouter un vaccin au plan
      </h3>
      <div className="champ-ajout">
        <label htmlFor={`${id}-champ`} className="sr-only">
          Chercher un vaccin à ajouter au plan
        </label>
        <Icone nom="recherche" taille={18} className="icone-champ" />
        <input
          id={`${id}-champ`}
          type="search"
          autoComplete="off"
          placeholder="Nom ou sigle : grippe, zona, HB…"
          value={q}
          onChange={(ev) => setQ(ev.target.value)}
          aria-describedby={`${id}-aide`}
        />
      </div>
      <p id={`${id}-aide`} className="aide-ajout">
        Pour un vaccin que le profil ne fait pas ressortir. Il sera marqué « ajouté manuellement » dans le plan et le document.
      </p>
      {q.trim().length >= 2 && (
        <ul className="resultats-ajout" aria-label="Vaccins trouvés">
          {resultats.length === 0 && <li className="aucun-ajout">Aucune fiche ne correspond à « {q.trim()} ».</li>}
          {resultats.map((f) => (
            <li key={f.id}>
              <button
                type="button"
                onClick={() => {
                  ajouter(f.id);
                  setQ('');
                  setAnnonce(`${f.sigle} ajouté au plan.`);
                  requestAnimationFrame(() => document.getElementById(`${id}-champ`)?.focus());
                }}
              >
                <PictoNature nature={f.nature} taille={18} className="tuile-plan petite" />
                <span>
                  <strong>{f.sigle}</strong> <span className="nom-long">{nomCourt(f.titre)}</span>
                </span>
                <span className="mot-ajouter">Ajouter</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="sr-only" role="status" aria-live="polite">
        {annonce}
      </p>
    </section>
  );
}
