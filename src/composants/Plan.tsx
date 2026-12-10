/**
 * Onglet « Plan vaccinal » (PLAN-v5 §4) : liste des vaccins à faire, regroupés par visite, puis à préciser,
 * à vérifier et déjà reçus. Chaque rangée tient sur deux lignes ; le texte du PIQ est dans le tiroir de détail.
 *
 * Formulation : le plan ne dit jamais qu’une dose est « due » ; il indique « à partir du … » selon le PIQ.
 * Rien n’est conservé hors de la mémoire.
 */
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { Etat3, Fiche, ResultatProduit } from '../contrat/types';
import { aujourdhuiQuebec, useConsultation } from '../etat/consultation';
import { useDonnees } from '../etat/donnees';
import { decrireAge } from '../moteur/age';
import type { Vocabulaire } from '../moteur/logique';
import { AVERTISSEMENT_PLAN, type ElementPlan, type PlanVaccinal, type StatutPlan } from '../moteur/plan';
import { LienOfficiel, PictoNature } from './communs';
import { Icone, type NomIcone } from './icones/Icone';
import {
  dateFr,
  doseEnClair,
  gratuiteEnClair,
  momentEnClair,
  quandReference,
  recuEnClair,
  schemaEnClair,
  useEtatLocalPlan,
  usePlanCourant,
  pourquoiEnClair,
} from './planCommun';
import { TiroirProduit, nomCourt } from './Tiroir';
import '../styles/plan.css';

const URL_SANS_PREUVE =
  'https://msss.gouv.qc.ca/professionnels/vaccination/piq-calendriers-de-vaccination/personnes-qui-ne-peuvent-pas-prouver-leur-statut-vaccinal/';
const PASSAGE_SANS_PREUVE = 'piq-calendriers-de-vaccination__personnes-qui-ne-peuvent-pas-prouver-leur-statut-vaccinal';

const EXPLICATION_VERIFIER =
  'Ce lien entre le vaccin et la situation vient d’une règle qui n’est pas encore validée par un clinicien ; vérifier la ligne du PIQ.';

const pluriel = (n: number, s: string, p = `${s}s`) => `${n} ${n > 1 ? p : s}`;

/** Contrôle de l’éditeur « Déjà reçu » qui avait le focus : rétabli si la rangée change de groupe. */
let controleActif: string | null = null;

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
  const age = decrireAge(c.profil.age, c.profil.date_reference);

  if (!donnees) return null;

  const ouvrirDetails = (id: string) => setTiroir(id);
  const commun = { plan, manuels: pc.manuels, editeur, setEditeur, ouvrirDetails, produit: pc.produit, voc: pc.voc, proches: pc.proches };
  const produitTiroir = tiroir ? pc.produit(tiroir) : null;
  const elementTiroir = tiroir ? plan?.elements.find((e) => e.produitId === tiroir) : null;

  return (
    <section className="vue-plan" aria-labelledby="titre-plan">
      <header className="tete-plan">
        <div>
          <h2 id="titre-plan">Plan vaccinal</h2>
          <p className="sous-titre-plan">
            {age ? `${age} · ` : ''}au {dateFr(c.profil.date_reference)}
          </p>
        </div>
        {plan && plan.elements.length > 0 && <Compteurs plan={plan} />}
      </header>

      <details className="info-plan">
        <summary>
          <Icone nom="info" taille={18} />
          <span>Plan indicatif selon le PIQ, à vérifier avant chaque vaccination.</span>
          <span className="voir-plus" aria-hidden="true">
            En savoir plus
          </span>
        </summary>
        <div className="corps-info-plan">
          <p>{AVERTISSEMENT_PLAN}</p>
          <p>
            Les dates sont calculées à partir des intervalles minimaux du PIQ et des doses déjà reçues que vous inscrivez. Les vaccins
            regroupés dans une même visite le sont seulement par date : les intervalles entre vaccins différents (par exemple deux
            vaccins vivants) ne sont pas vérifiés.
          </p>
          <p>Rien n’est conservé : le plan s’efface avec « Nouveau profil » ou à la fermeture de la page.</p>
        </div>
      </details>

      <HistoriqueInconnu />

      {!pc.saisi ? (
        <div className="vide-plan">
          <p className="titre-vide-plan">Saisir un âge ou ajouter une condition</p>
          <p>Le plan vaccinal s’établit dès que l’âge est connu.</p>
        </div>
      ) : !plan ? (
        <div className="vide-plan">
          <p className="titre-vide-plan">Le plan ne peut pas être calculé</p>
          <p>Vérifier l’âge et la date de référence du profil.</p>
        </div>
      ) : (
        <>
          {plan.elements.length === 0 && (
            <div className="vide-plan">
              <p className="titre-vide-plan">Aucun vaccin ne ressort des tableaux du PIQ pour ce profil</p>
              <p>
                Cela ne veut pas dire qu’aucun vaccin n’est indiqué. Ajouter un vaccin au plan ci-dessous, ou consulter le calendrier
                régulier dans l’onglet Calendrier.
              </p>
            </div>
          )}
          <GroupesAFaire {...commun} plan={plan} />
          {(['a_preciser', 'a_verifier', 'recu_complet'] as StatutPlan[]).map((s) => (
            <GroupeStatut key={s} statut={s} {...commun} plan={plan} />
          ))}
          <AjoutManuel plan={plan} />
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

function Compteurs({ plan }: { plan: PlanVaccinal }) {
  const n = (s: StatutPlan) => plan.elements.filter((e) => e.statut === s).length;
  const morceaux = ([
    { s: 'a_faire', t: `${n('a_faire')} à faire` },
    { s: 'a_preciser', t: `${n('a_preciser')} à préciser` },
    { s: 'a_verifier', t: `${n('a_verifier')} à vérifier` },
    { s: 'recu_complet', t: `${n('recu_complet')} déjà reçu${n('recu_complet') > 1 ? 's' : ''}` },
  ] as { s: StatutPlan; t: string }[]).filter((x) => n(x.s) > 0);
  return (
    <p className="compteurs-plan" aria-live="polite">
      {morceaux.map((m, i) => (
        <span key={m.s} className={`compteur-plan statut-${m.s}`}>
          {i > 0 && <span className="sep" aria-hidden="true" />}
          {m.t}
        </span>
      ))}
    </p>
  );
}

/** Interrupteur « Historique vaccinal inconnu » et renvoi vers la rubrique du PIQ. */
function HistoriqueInconnu() {
  const c = useConsultation();
  const id = useId();
  const { corpus } = useDonnees();
  const adulte = /\bans?\b/.test(decrireAge(c.profil.age, c.profil.date_reference) ?? '') && !/^(\d|1[0-7]) ans?\b/.test(decrireAge(c.profil.age, c.profil.date_reference) ?? '');
  const idPassage = `${PASSAGE_SANS_PREUVE}~${adulte ? 2 : 1}`;
  const local = corpus?.parId.has(idPassage) ? idPassage : corpus?.parId.has(`${PASSAGE_SANS_PREUVE}~0`) ? `${PASSAGE_SANS_PREUVE}~0` : idPassage;
  return (
    <div className={`historique-plan${c.historiqueInconnu ? ' actif' : ''}`}>
      <button
        type="button"
        role="switch"
        aria-checked={c.historiqueInconnu}
        aria-describedby={`${id}-aide`}
        className="interrupteur"
        onClick={() => c.setHistoriqueInconnu(!c.historiqueInconnu)}
      >
        <span className="piste-interrupteur" aria-hidden="true">
          <span className="bouton-interrupteur" />
        </span>
        <span className="libelle-interrupteur">Historique vaccinal inconnu</span>
      </button>
      <p id={`${id}-aide`} className="aide-interrupteur">
        {c.historiqueInconnu ? (
          <>
            Les vaccins sans dose inscrite passent « à vérifier ». Voir{' '}
            <Link to={`/passages/${encodeURIComponent(local)}`}>Personnes qui ne peuvent pas prouver leur statut vaccinal</Link>{' '}
            (texte du PIQ dans l’outil) ou la <LienOfficiel href={URL_SANS_PREUVE}>page officielle</LienOfficiel>.
          </>
        ) : (
          'Pas de carnet ni de registre ? Activer pour faire passer les vaccins sans dose inscrite « à vérifier ».'
        )}
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Groupes                                                              */
/* ------------------------------------------------------------------ */

interface Commun {
  plan: PlanVaccinal;
  manuels: Set<string>;
  editeur: string | null;
  setEditeur: (id: string | null) => void;
  ouvrirDetails: (id: string) => void;
  produit: (id: string) => ResultatProduit | null;
  voc: Vocabulaire;
  proches: Set<string>;
}

/** « À faire » : une sous-section par visite (date indicative commune), puis les doses sans date calculée. */
function GroupesAFaire(p: Commun) {
  const { plan } = p;
  const aFaire = plan.elements.filter((e) => e.statut === 'a_faire');
  if (!aFaire.length) return null;
  const visiteDe = new Map(plan.visites.map((v) => [v.date, v]));
  const premiere = (e: ElementPlan) => {
    const d = e.prochaines[0]?.aPartirDu;
    return d ? visiteDe.get(d)?.numero ?? null : null;
  };
  const sansDate = aFaire.filter((e) => premiere(e) === null);
  const ref = plan.dateReference;
  return (
    <section className="groupe-plan statut-a_faire" aria-labelledby="plan-a-faire">
      <h3 id="plan-a-faire" className="titre-groupe-plan">
        <span className="pastille-statut" aria-hidden="true" />À faire <span className="compte">{aFaire.length}</span>
      </h3>
      {plan.visites.map((v) => {
        const principaux = aFaire.filter((e) => premiere(e) === v.numero);
        const suivantes = v.doses.filter((d) => {
          const e = aFaire.find((x) => x.produitId === d.produitId);
          return e && premiere(e) !== v.numero;
        });
        return (
          <div key={v.numero} className="visite-plan">
            <h4 className="titre-visite">
              <span className="numero-visite">Visite {v.numero}</span>
              <span className="date-visite">{v.date === ref ? quandReference(ref) : `à partir du ${dateFr(v.date)}`}</span>
            </h4>
            <ul className="rangees-plan">
              {principaux.map((e) => (
                <RangeePlan key={e.produitId} e={e} {...p} niveauTitre={5} />
              ))}
              {suivantes.map((d) => {
                const e = aFaire.find((x) => x.produitId === d.produitId)!;
                return <DoseSuivante key={`${d.produitId}-${d.numero}`} e={e} numero={d.numero} onDetails={() => p.ouvrirDetails(e.produitId)} produit={p.produit(e.produitId)} />;
              })}
            </ul>
          </div>
        );
      })}
      {sansDate.length > 0 && (
        <div className="visite-plan">
          <h4 className="titre-visite">
            <span className="numero-visite">{plan.visites.length ? 'Moment à préciser' : 'À faire'}</span>
            <span className="date-visite">selon le PIQ</span>
          </h4>
          <ul className="rangees-plan">
            {sansDate.map((e) => (
              <RangeePlan key={e.produitId} e={e} {...p} niveauTitre={5} />
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

const TITRES_GROUPE: Record<StatutPlan, string> = {
  a_faire: 'À faire',
  a_preciser: 'À préciser',
  a_verifier: 'À vérifier',
  recu_complet: 'Déjà reçus',
};
const AIDES_GROUPE: Partial<Record<StatutPlan, string>> = {
  a_preciser: 'Une réponse manque pour conclure.',
  a_verifier: 'Vérifier le carnet ou le registre de vaccination avant de planifier.',
};

function GroupeStatut({ statut, ...p }: Commun & { statut: StatutPlan }) {
  const es = p.plan.elements.filter((e) => e.statut === statut);
  if (!es.length) return null;
  return (
    <section className={`groupe-plan statut-${statut}`} aria-labelledby={`plan-${statut}`}>
      <h3 id={`plan-${statut}`} className="titre-groupe-plan">
        <span className="pastille-statut" aria-hidden="true" />
        {TITRES_GROUPE[statut]} <span className="compte">{es.length}</span>
        {AIDES_GROUPE[statut] && <span className="aide-groupe-plan">{AIDES_GROUPE[statut]}</span>}
      </h3>
      <ul className="rangees-plan">
        {es.map((e) => (
          <RangeePlan key={e.produitId} e={e} {...p} />
        ))}
      </ul>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Rangée                                                               */
/* ------------------------------------------------------------------ */

function RangeePlan({
  e,
  plan,
  manuels,
  editeur,
  setEditeur,
  ouvrirDetails,
  produit,
  voc,
  proches,
  niveauTitre = 4,
}: Commun & { e: ElementPlan; niveauTitre?: 4 | 5 }) {
  const Titre = niveauTitre === 5 ? 'h5' : 'h4';
  const c = useConsultation();
  const local = useEtatLocalPlan();
  const prod = produit(e.produitId);
  const manuel = manuels.has(e.produitId);
  const recu = c.recus[e.produitId];
  const ouvert = editeur === e.produitId;
  const schema = schemaEnClair(e, !!recu);
  const gratuite = gratuiteEnClair(e.code);
  const p1 = e.prochaines[0];
  const autres = e.prochaines.length - 1;
  const remarqueCle = e.remarques.find((r) => /dépassé|au-delà|reprendre/.test(r));
  const fenetre = e.schema?.fenetre_grossesse;
  const demanderSemaines = !!fenetre && fenetre.debut_semaines !== null && c.profil.concepts.grossesse === 'present' && e.statut !== 'recu_complet';
  const question = e.statut === 'a_preciser' && prod ? questionAPreciser(prod, voc, proches) : null;
  const titreId = `plan-${e.produitId}`;

  let quand: ReactNode = null;
  if (e.statut === 'recu_complet') quand = <span className="fait-recu">{recuEnClair(recu) ?? 'Série complète'}</span>;
  else if (p1) {
    quand = (
      <span className="fait-dose">
        <Icone nom="calendrier-dose" taille={16} />
        <span>
          {doseEnClair(p1, plan.dateReference)}
          {momentEnClair(p1) && <span className="moment"> · {momentEnClair(p1)}</span>}
          {autres > 0 && <span className="moment"> · puis {pluriel(autres, 'autre dose')}</span>}
        </span>
      </span>
    );
  } else if (e.statut === 'a_verifier') {
    quand = <span className="fait-dose">Vérifier le carnet ou le registre</span>;
  }

  return (
    <li className={`rangee-plan statut-${e.statut}${ouvert ? ' edition' : ''}`}>
      <article aria-labelledby={titreId} className="corps-rangee">
        {prod ? <PictoNature nature={prod.fiche.nature} taille={22} className="tuile-plan" /> : <span className="tuile-plan picto-nature" aria-hidden="true" />}
        <div className="ligne-1">
          <Titre id={titreId} className="nom-plan">
            <span className="sigle">{e.sigle}</span>
            <span className="nom-long">{nomCourt(e.nom)}</span>
          </Titre>
          {e.regleCandidate && <BadgeVerifier />}
          {e.code && (
            <span className="code-plan" title={gratuite ?? undefined}>
              <span className="codes-plan" aria-hidden="true">
                {e.code.split('/').map((x) => (
                  <span key={x} className={`lettre-seule code-${x}`}>
                    {x}
                  </span>
                ))}
              </span>
              <span className="sr-only">Code {e.code} : </span>
              <span className="mot-code">{gratuite}</span>
            </span>
          )}
        </div>
        <p className="ligne-2">
          <span className="fait-pourquoi">
            <span className="sr-only">Pourquoi : </span>
            {pourquoiEnClair(e)}
          </span>
          <span className="fait-schema">
            <Icone nom="intervalle" taille={16} />
            {schema ? (
              <span>{schema}</span>
            ) : (
              <span>
                Schéma : <LienOfficiel href={e.source.url}>voir la posologie du PIQ</LienOfficiel>
              </span>
            )}
          </span>
          {quand}
          {recu && e.statut !== 'recu_complet' && <span className="fait-recu">{recuEnClair(recu)}</span>}
        </p>
        {(remarqueCle || question || demanderSemaines) && (
          <div className="ligne-3">
            {remarqueCle && (
              <p className="remarque-plan">
                <Icone nom="info" taille={16} />
                <span>{remarqueCle.replace(/posologie PIQ/g, 'posologie du PIQ')}</span>
              </p>
            )}
            {demanderSemaines && <ChampSemaines valeur={local.semaines} onChange={local.setSemaines} sigle={e.sigle} />}
            {question && <QuestionRapide question={question} />}
          </div>
        )}
        <div className="actions-rangee">
          <button
            type="button"
            className={`bouton-recu${recu ? ' renseigne' : ''}`}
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
            <Icone nom={recu ? 'ok' : 'coche'} taille={16} />
            {recu ? 'Reçu' : 'Déjà reçu'}
            <span className="sr-only"> : {e.sigle}</span>
          </button>
          <button type="button" className="bouton-details" onClick={() => ouvrirDetails(e.produitId)}>
            Détails<span className="sr-only"> : {e.sigle}</span>
            <Icone nom="chevron-droite" taille={16} />
          </button>
          {manuel && <RetirerManuel id={e.produitId} sigle={e.sigle} />}
        </div>
      </article>
      {ouvert && <EditeurRecu e={e} onFermer={() => setEditeur(null)} />}
    </li>
  );
}

/** Dose suivante d’un vaccin déjà listé dans une visite précédente (ligne compacte). */
function DoseSuivante({ e, numero, onDetails, produit }: { e: ElementPlan; numero: number; onDetails: () => void; produit: ResultatProduit | null }) {
  const p = e.prochaines.find((x) => x.numero === numero);
  return (
    <li className="dose-suivante">
      {produit && <PictoNature nature={produit.fiche.nature} taille={18} className="tuile-plan petite" />}
      <span className="texte-suivante">
        <strong className="sigle">{e.sigle}</strong> <span>dose {numero}</span>
        {p?.intervalleLibelle && <span className="moment"> · {p.intervalleLibelle.replace(/ selon le PIQ/g, '')}</span>}
      </span>
      <button type="button" className="bouton-details" onClick={onDetails}>
        Détails<span className="sr-only"> : {e.sigle}</span>
        <Icone nom="chevron-droite" taille={16} />
      </button>
    </li>
  );
}

/** Badge discret « à vérifier » (règle candidate), expliqué au clic. */
function BadgeVerifier() {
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
    <span className="badge-verifier" ref={ref}>
      <button type="button" aria-expanded={ouvert} aria-controls={id} onClick={() => setOuvert(!ouvert)}>
        <Icone nom="question" taille={12} epaisseur={2.5} />à vérifier
      </button>
      <span id={id} role="note" className="bulle-verifier" hidden={!ouvert}>
        {EXPLICATION_VERIFIER}
      </span>
    </span>
  );
}

function RetirerManuel({ id, sigle }: { id: string; sigle: string }) {
  const { retirer } = useEtatLocalPlan();
  const { setRecu } = useConsultation();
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
          Doses reçues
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
            id={`recu-${id}-date`}
            value={r.derniere ?? ''}
            max={aujourdhui}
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
      <span className="texte-question">{question.texte}</span>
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

function ChampSemaines({ valeur, onChange, sigle }: { valeur: number | null; onChange: (n: number | null) => void; sigle: string }) {
  const id = useId();
  return (
    <p className="champ-semaines">
      <label htmlFor={id}>Semaines de grossesse</label>
      <input
        id={id}
        type="number"
        inputMode="numeric"
        min={0}
        max={45}
        value={valeur ?? ''}
        placeholder="ex. 28"
        aria-describedby={`${id}-aide`}
        onChange={(ev) => {
          const n = ev.target.value === '' ? null : Math.round(Number(ev.target.value));
          onChange(n === null || Number.isNaN(n) || n < 0 || n > 45 ? null : n);
        }}
      />
      <span id={`${id}-aide`} className="aide-semaines">
        {valeur === null ? `pour situer la dose de ${sigle} dans la période indiquée par le PIQ` : 'semaines révolues aujourd’hui'}
      </span>
    </p>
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
  const { ajouter } = useEtatLocalPlan();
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
