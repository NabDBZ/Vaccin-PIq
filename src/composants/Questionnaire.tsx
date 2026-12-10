/**
 * Étape ② du parcours : questionnaire adaptatif (plan v5, §3).
 * Les questions viennent du moteur (`construireQuestionnaire`) : seules celles qui changent le résultat pour ce
 * profil sont posées. Oui / Non / Je ne sais pas en un clic, « Non à tout » par groupe, sous-questions sous un Oui.
 * Les questions sans réponse restent « à préciser » : rien ne bloque l’accès au plan.
 *
 * Stabilité (rapport 05, irritant 6) : rien ne bouge au-dessus de la question à laquelle on répond.
 * - L’ordre d’affichage est figé à la première apparition : une nouvelle question s’ajoute en fin de liste.
 * - Une question qui ne change plus le résultat reste à sa place (atténuée) jusqu’à la sortie de l’étape.
 * - Les sous-questions s’ouvrent sous leur parent ; aucun défilement automatique.
 * - Les messages (réponses contradictoires) vont dans la barre du bas, jamais en tête.
 */
import { createContext, useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Etat3 } from '../contrat/types';
import type { Donnees } from '../etat/donnees';
import { useConsultation } from '../etat/consultation';
import { Vocabulaire } from '../moteur/logique';
import {
  construireQuestionnaire,
  nonATout,
  ordreQuestions,
  TITRE_COMPLEMENTAIRES,
  type OrdreQuestions,
  type GroupeQuestions,
  type IdGroupeQuestions,
  type QuestionProfil,
  type Questionnaire as TypeQuestionnaire,
} from '../moteur/questionnaire';
import { Icone, type NomIcone } from './icones/Icone';
import { ElementsProfil, SelecteurConcepts, contradictions } from './PanneauProfil';
import { ChampSemaines } from './ChampSemaines';
import { CONCEPTS_SEMAINES, useSemainesGrossesse } from './planCommun';

const ICONE_GROUPE: Record<IdGroupeQuestions, NomIcone> = {
  sante: 'maladie-chronique',
  milieux: 'milieu-vie',
  expositions: 'exposition',
  antecedents: 'vaccin',
  autres: 'liste',
};

/**
 * Questionnaire du profil courant (mémoïsé; le moteur garde aussi son propre cache). Avec `stable`, l’ordre et
 * le niveau des questions affichées juste avant sont repassés au moteur : elles gardent leur place.
 */
export function useQuestionnaire(donnees: Donnees, voc: Vocabulaire, stable = false): TypeQuestionnaire {
  const { profil, modeEssai } = useConsultation();
  const precedent = useRef<OrdreQuestions | undefined>(undefined);
  return useMemo(() => {
    const opts = { inclureCandidates: modeEssai, ...(stable && precedent.current ? { precedent: precedent.current } : {}) };
    const q = construireQuestionnaire(donnees, profil, voc, opts);
    if (stable) precedent.current = ordreQuestions(q);
    return q;
  }, [donnees, profil, voc, modeEssai, stable]);
}

/** Les questions d’une liste qui s’affichent (une sous-question détachée dont le parent n’est pas à Oui est masquée). */
const affichables = (qs: QuestionProfil[]) => qs.filter((x) => !x.masquee);

/** Demande faite depuis le résultat (« N questions à préciser ») : placer la vue sur la première question sans réponse. */
let viserPremiereSansReponse = false;
export function allerAuxQuestionsSansReponse() {
  viserPremiereSansReponse = true;
}

/* ------------------------------------------------------------------ */
/* Niveau (essentielle / complémentaire) et comptes                     */
/* ------------------------------------------------------------------ */

/** « Autres situations » et « (facultatif) », tirés de `TITRE_COMPLEMENTAIRES`. */
const [, TITRE_AUTRES, MENTION_AUTRES] = /^(.*?)\s*(\([^)]*\))?$/.exec(TITRE_COMPLEMENTAIRES) ?? ['', TITRE_COMPLEMENTAIRES, ''];

const estComplementaire = (q: QuestionProfil) => q.niveau === 'complementaire';

/** Retire les questions de semaines (remplacées par le champ « Semaines de grossesse »). */
const sansSemaines = (qs: QuestionProfil[], ouverts: string[] = []) =>
  qs.filter((x) => !CONCEPTS_SEMAINES.includes(x.concept) || ouverts.includes(x.concept));

/** Après 36 semaines, le PIQ permet encore le VRS jusqu’à la fin de la grossesse : la question reste posée. */
const semainesOuvertes = (semaines: number | null) => (semaines !== null && semaines > 36 ? ['grossesse_32_36_semaines'] : []);

/** Questions visibles d’une liste (et sous-questions d’un Oui), sans celles des semaines. */
function visiblesDe(qs: QuestionProfil[], ouverts: string[] = []): QuestionProfil[] {
  return sansSemaines(qs, ouverts).flatMap((q) => [q, ...(q.reponse === 'present' ? visiblesDe(q.sousQuestions, ouverts) : [])]);
}

function toutesDe(qs: QuestionProfil[]): QuestionProfil[] {
  return qs.flatMap((q) => [q, ...toutesDe(q.sousQuestions)]);
}

/** « Non à tout » sur une liste, sans jamais toucher aux semaines de grossesse. */
function changementsNon(profil: Parameters<typeof nonATout>[0], id: IdGroupeQuestions, titre: string, qs: QuestionProfil[], voc: Vocabulaire) {
  const ch = nonATout(profil, { id, titre, questions: qs } as GroupeQuestions, voc);
  for (const x of CONCEPTS_SEMAINES) delete ch[x];
  return ch;
}

/* ------------------------------------------------------------------ */
/* Ordre stable                                                         */
/* ------------------------------------------------------------------ */

interface Rendu {
  q: QuestionProfil;
  /** Question affichée plus tôt qui ne change plus le résultat : gardée à sa place, atténuée. */
  fantome: boolean;
}

/**
 * Mémoire d’affichage d’une étape : pour chaque liste (groupe, sous-questions d’un parent), les questions
 * déjà montrées, dans l’ordre de leur première apparition.
 */
function useOrdreStable() {
  const memoire = useRef(new Map<string, Map<string, QuestionProfil>>());
  return {
    stabiliser(cle: string, liste: QuestionProfil[], presents: Set<string>): Rendu[] {
      let m = memoire.current.get(cle);
      if (!m) memoire.current.set(cle, (m = new Map()));
      const parId = new Map(liste.map((x) => [x.concept, x]));
      for (const x of liste) m.set(x.concept, parId.get(x.concept)!);
      const res: Rendu[] = [];
      for (const [id, vu] of m) {
        const courant = parId.get(id);
        if (courant) res.push({ q: courant, fantome: false });
        else if (!presents.has(id)) res.push({ q: vu, fantome: true });
        else m.delete(id); // la question a changé de place (ex. devenue sous-question) : elle s’affiche là-bas.
      }
      return res;
    },
    oublier(cle: string) {
      memoire.current.delete(cle);
    },
  };
}
type OrdreStable = ReturnType<typeof useOrdreStable>;

/* ------------------------------------------------------------------ */
/* Jauge                                                                */
/* ------------------------------------------------------------------ */

/** Jauge graduée « 6 sur 9 répondues » (graduations : motif de la marque, réservé aux jauges). */
export function JaugeReponses({ repondues, total, id }: { repondues: number; total: number; id?: string }) {
  const pct = total ? Math.round((repondues / total) * 100) : 100;
  return (
    <div className="jauge-reponses" id={id}>
      <p className="libelle-jauge">
        <strong>{repondues}</strong> sur {total} répondue{repondues > 1 ? 's' : ''}
      </p>
      <div
        className="piste-jauge"
        role="progressbar"
        aria-label="Questions répondues"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={repondues}
        aria-valuetext={`${repondues} sur ${total} répondues`}
      >
        <span className="remplissage-jauge" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Étape                                                                */
/* ------------------------------------------------------------------ */

export function Questionnaire({
  donnees,
  voc,
  onVoirPlan,
  onModifierProfil,
}: {
  donnees: Donnees;
  voc: Vocabulaire;
  onVoirPlan: () => void;
  onModifierProfil: () => void;
}) {
  const c = useConsultation();
  const q = useQuestionnaire(donnees, voc, true);
  const [semaines] = useSemainesGrossesse();
  const ordre = useOrdreStable();
  const [annonce, setAnnonce] = useState('');
  const [ajout, setAjout] = useState<string | null>(null);
  const conflits = useMemo(() => contradictions(voc, c.profil.concepts), [voc, c.profil.concepts]);

  const groupesComp = q.complementaires;
  const presents = useMemo(
    () => new Set([...q.groupes, ...q.complementaires].flatMap((g) => toutesDe(affichables(g.questions))).map((x) => x.concept)),
    [q.groupes, q.complementaires],
  );
  const essentielles = q.groupes.map((g) => ({ g, qs: sansSemaines(affichables(g.questions)).filter((x) => !estComplementaire(x)) }));
  const toutesComplementaires = [
    ...q.groupes.flatMap((g) => sansSemaines(affichables(g.questions)).filter(estComplementaire)),
    ...groupesComp.flatMap((g) => sansSemaines(affichables(g.questions))),
  ];
  // Sous-question complémentaire dont le parent (affiché) est répondu Oui : sous ce parent, dans un bloc replié
  // « Autres précisions (facultatif) », plutôt que dans « Autres situations ». Repliée, elle ne compte pas parmi
  // les questions essentielles affichées d’emblée.
  const visiblesBase = essentielles.flatMap((x) => visiblesDe(x.qs, semainesOuvertes(semaines)));
  const parentsOui = new Set(visiblesBase.filter((x) => x.reponse === 'present').map((x) => x.concept));
  const rattachees = new Map<string, QuestionProfil[]>();
  for (const x of toutesComplementaires) if (x.parent && parentsOui.has(x.parent)) rattachees.set(x.parent, [...(rattachees.get(x.parent) ?? []), x]);
  const complementaires = toutesComplementaires.filter((x) => !(x.parent && parentsOui.has(x.parent)));

  // Comptes : questions visibles hors semaines, plus le champ des semaines sous « Enceinte : Oui ».
  const visibles = visiblesBase;
  const grossesseOui = visibles.some((x) => x.concept === 'grossesse' && x.reponse === 'present');
  const semainesRepondues = semaines !== null || CONCEPTS_SEMAINES.every((x) => c.profil.concepts[x] !== undefined);
  const total = visibles.length + (grossesseOui ? 1 : 0);
  const repondues = visibles.filter((x) => x.repondue).length + (grossesseOui && semainesRepondues ? 1 : 0);
  const restantes = total - repondues;

  // Questions qui apparaissent après une réponse : mises en évidence brièvement et annoncées (sans déplacer le reste).
  const cleVisibles = visibles.map((x) => x.concept).join('|');
  const precedentes = useRef<Set<string> | null>(null);
  const [nouvelles, setNouvelles] = useState<Set<string>>(() => new Set());
  useEffect(() => {
    const avant = precedentes.current;
    precedentes.current = new Set(visibles.map((x) => x.concept));
    if (!avant) return;
    const apparues = visibles.filter((x) => !avant.has(x.concept));
    if (!apparues.length) return;
    setNouvelles(new Set(apparues.map((x) => x.concept)));
    setAnnonce(apparues.length === 1 ? `Nouvelle question : ${apparues[0].libelle}` : `${apparues.length} nouvelles questions, dont : ${apparues[0].libelle}`);
    const t = window.setTimeout(() => setNouvelles(new Set()), 2400);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cleVisibles]);

  // Arrivée depuis « N questions à préciser » : première question sans réponse.
  useEffect(() => {
    if (!viserPremiereSansReponse) return;
    viserPremiereSansReponse = false;
    const id = requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const cible = document.querySelector<HTMLElement>(
          '.etape-questions .carte-groupe:not(.autres-situations) .item-question:not(.repondue):not(.fantome):not(.item-semaines)',
        );
        if (!cible) return;
        cible.scrollIntoView({ block: 'start' });
        cible.querySelector<HTMLInputElement>('input')?.focus({ preventScroll: true });
      }),
    );
    return () => cancelAnimationFrame(id);
  }, []);

  const repondre = (question: QuestionProfil, e: Etat3) => c.appliquerReponses({ [question.concept]: e });
  const toutNon = (id: IdGroupeQuestions, titre: string, qs: QuestionProfil[]) => {
    const ch = changementsNon(c.profil, id, titre, qs, voc);
    const n = Object.keys(ch).length;
    if (!n) return;
    c.appliquerReponses(ch);
    setAnnonce(`${titre} : ${n} réponse${n > 1 ? 's' : ''} « Non » ajoutée${n > 1 ? 's' : ''}.`);
  };
  const commun = { nouvelles, onRepondre: repondre, ordre, presents };
  const aucunGroupeAntecedents = !essentielles.some((x) => x.g.id === 'antecedents');

  return (
    <section className="etape etape-questions" aria-labelledby="titre-etape">
      <header className="tete-etape tete-questions">
        <h1 id="titre-etape" className="titre-etape" tabIndex={-1}>
          Quelques questions pour ne rien oublier
        </h1>
        <p className="profil-en-cours">
          <span className="sr-only">Profil : </span>
          <ElementsProfil voc={voc} />
          <button type="button" className="lien-discret" onClick={onModifierProfil}>
            <Icone nom="fleche-gauche" taille={14} />
            Modifier le profil
          </button>
        </p>
        <div className="ligne-jauge">
          <JaugeReponses repondues={repondues} total={total} id="jauge-questions" />
          <details className="info-etape">
            <summary>
              <Icone nom="info" taille={16} />
              Pourquoi ces questions&nbsp;?
            </summary>
            <p>
              Seules les questions qui changent le plan à cet âge sont posées. Une question sans réponse reste «&nbsp;à préciser&nbsp;» : vous
              pouvez voir le plan à tout moment.
            </p>
          </details>
        </div>
      </header>

      {q.groupes.length === 0 && <p className="aucune-question">Aucune autre question ne change le résultat pour ce profil.</p>}

      <ContexteRattachees.Provider value={rattachees}>
      <div className="groupes-questions">
        {essentielles.map(({ g, qs }) => {
          const rendus = ordre.stabiliser(`groupe:${g.id}`, qs, presents);
          if (!rendus.length && g.id !== 'antecedents') return null;
          return (
            <CarteGroupe
              key={g.id}
              id={g.id}
              titre={g.titre}
              icone={ICONE_GROUPE[g.id]}
              rendus={rendus}
              onToutNon={() => toutNon(g.id, g.titre, qs)}
              nReste={Object.keys(changementsNon(c.profil, g.id, g.titre, qs, voc)).length}
              {...commun}
            >
              {g.id === 'antecedents' && <QuestionCarnet questions={qs} />}
            </CarteGroupe>
          );
        })}
        {aucunGroupeAntecedents && (
          <CarteGroupe id="antecedents" titre="Antécédents de vaccination" icone="vaccin" rendus={[]} {...commun}>
            <QuestionCarnet questions={[]} />
          </CarteGroupe>
        )}
        {complementaires.length > 0 && (
          <AutresSituations
            key="complementaires"
            rendus={ordre.stabiliser('complementaires', complementaires, presents)}
            nReste={Object.keys(changementsNon(c.profil, 'autres', TITRE_AUTRES, complementaires, voc)).length}
            onToutNon={() => toutNon('autres', TITRE_AUTRES, complementaires)}
            {...commun}
          />
        )}
      </div>
      </ContexteRattachees.Provider>

      <div className="autre-condition">
        <label htmlFor="recherche-concept" className="libelle-autre">
          Autre condition non listée&nbsp;?
        </label>
        <SelecteurConcepts
          voc={voc}
          onAjout={(concept) => {
            setAjout(concept.libelle);
            setAnnonce(`${concept.libelle} : ajouté comme Oui.`);
          }}
          placeholder="Chercher : asthme, dialyse, VIH…"
        />
        {ajout && (
          <p className="confirmation-ajout">
            <Icone nom="ok" taille={14} /> « {ajout} » ajouté comme Oui.
          </p>
        )}
      </div>

      <div className="barre-action">
        <div className="barre-action-interieur">
          {conflits.length > 0 && (
            <div className="alerte-contradiction" role="alert">
              <Icone nom="alerte" taille={16} />
              <ul>
                {conflits.map((x) => (
                  <li key={`${x.parent}-${x.enfant}`}>
                    <span>
                      « {voc.libelle(x.parent)} » est à Non, mais « {voc.libelle(x.enfant)} » est à Oui.
                    </span>{' '}
                    <button type="button" className="lien-bouton" onClick={() => c.appliquerReponses({ [x.parent]: null })}>
                      Retirer le Non
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <p className="etat-action" aria-hidden="true">
            {restantes > 0 ? (
              <>
                <strong>{restantes}</strong> sans réponse : elles resteront «&nbsp;à préciser&nbsp;».
              </>
            ) : (
              <>
                <Icone nom="ok" taille={16} /> Toutes les questions sont répondues.
              </>
            )}
          </p>
          <button type="button" className="bouton bouton-principal" onClick={onVoirPlan}>
            Voir le plan vaccinal
            <Icone nom="fleche-droite" taille={18} />
          </button>
        </div>
      </div>
      <p className="sr-only" role="status" aria-live="polite">
        {annonce}
      </p>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Groupes                                                              */
/* ------------------------------------------------------------------ */

/** Sous-questions complémentaires rattachées à leur parent répondu Oui (concept parent → questions). */
const ContexteRattachees = createContext<Map<string, QuestionProfil[]>>(new Map());

interface Commun {
  nouvelles: Set<string>;
  onRepondre: (q: QuestionProfil, e: Etat3) => void;
  ordre: OrdreStable;
  presents: Set<string>;
}

function Compte({ rendus }: { rendus: Rendu[] }) {
  const actifs = visiblesDe(rendus.filter((r) => !r.fantome).map((r) => r.q));
  const n = actifs.filter((x) => x.repondue).length;
  if (!actifs.length) return null;
  const complet = n === actifs.length;
  return (
    <span className={`compte-questions${complet ? ' complet' : ''}`}>
      {complet && <Icone nom="coche" taille={12} epaisseur={2.4} />}
      {n}/{actifs.length}
      <span className="sr-only"> répondues</span>
    </span>
  );
}

function CarteGroupe({
  id,
  titre,
  icone,
  rendus,
  onToutNon,
  nReste = 0,
  children,
  ...commun
}: Commun & {
  id: string;
  titre: string;
  icone: NomIcone;
  rendus: Rendu[];
  onToutNon?: () => void;
  nReste?: number;
  children?: ReactNode;
}) {
  const idTitre = `titre-groupe-${id}`;
  return (
    <section className="carte-groupe" aria-labelledby={idTitre}>
      <header className="tete-carte-groupe">
        <span className="picto-groupe" aria-hidden="true">
          <Icone nom={icone} taille={18} />
        </span>
        <h2 id={idTitre} className="titre-groupe">
          {titre}
        </h2>
        <Compte rendus={rendus} />
        {onToutNon && rendus.length > 0 && (
          <button type="button" className="bouton secondaire petit non-a-tout" onClick={onToutNon} disabled={nReste === 0} aria-describedby={idTitre}>
            Non à tout
          </button>
        )}
      </header>
      <ul className="liste-questions">
        {rendus.map((r) => (
          <ItemQuestion key={r.q.concept} rendu={r} {...commun} />
        ))}
        {children}
      </ul>
    </section>
  );
}

/** Questions complémentaires (moteur : `niveau: 'complementaire'`) : un seul groupe replié, facultatif. */
function AutresSituations({ rendus, nReste, onToutNon, ...commun }: Commun & { rendus: Rendu[]; nReste: number; onToutNon: () => void }) {
  const { profil } = useConsultation();
  const unOui = rendus.some((r) => profil.concepts[r.q.concept] === 'present');
  const [ouvert, setOuvert] = useState(unOui);
  const actifs = visiblesDe(rendus.filter((r) => !r.fantome).map((r) => r.q));
  const n = actifs.filter((x) => x.repondue).length;
  return (
    <details className="carte-groupe autres-situations" open={ouvert} onToggle={(e) => setOuvert(e.currentTarget.open)}>
      <summary className="tete-carte-groupe">
        <span className="picto-groupe" aria-hidden="true">
          <Icone nom="liste" taille={18} />
        </span>
        <span className="titre-groupe" id="titre-groupe-complementaires">
          {TITRE_AUTRES} {MENTION_AUTRES && <span className="facultatif">{MENTION_AUTRES}</span>}
        </span>
        <span className="resume-autres">
          {n > 0 ? `${n} sur ${actifs.length} répondue${n > 1 ? 's' : ''}` : `${actifs.length} question${actifs.length > 1 ? 's' : ''} plus rares`}
        </span>
        <Icone nom="chevron-bas" taille={18} className="chevron-autres" />
      </summary>
      <div className="corps-autres">
        <p className="aide-autres">
          Situations moins fréquentes : répondez seulement si l’une d’elles s’applique, ou mettez «&nbsp;Non&nbsp;» à toutes.
          <button type="button" className="bouton secondaire petit non-a-tout" onClick={onToutNon} disabled={nReste === 0} aria-describedby="titre-groupe-complementaires">
            Non à tout
          </button>
        </p>
        <ul className="liste-questions">
          {rendus.map((r) => (
            <ItemQuestion key={r.q.concept} rendu={r} {...commun} />
          ))}
        </ul>
      </div>
    </details>
  );
}

/* ------------------------------------------------------------------ */
/* Question                                                             */
/* ------------------------------------------------------------------ */

const OPTIONS: { v: Etat3; l: string; i: NomIcone }[] = [
  { v: 'present', l: 'Oui', i: 'coche' },
  { v: 'absent', l: 'Non', i: 'fermer' },
  { v: 'inconnu', l: 'Je ne sais pas', i: 'question' },
];

function ItemQuestion({ rendu, nouvelles, onRepondre, ordre, presents }: Commun & { rendu: Rendu }) {
  const c = useConsultation();
  const nom = useId();
  const { q: question, fantome } = rendu;
  const explicite = c.profil.concepts[question.concept];
  const choisie: Etat3 | undefined = fantome ? explicite : (explicite ?? (question.deduite ? question.reponse : undefined));
  const oui = !fantome && question.reponse === 'present';
  const cleSous = `sous:${question.concept}`;
  const [semaines] = useSemainesGrossesse();
  let sous: Rendu[] = [];
  if (oui) sous = ordre.stabiliser(cleSous, sansSemaines(question.sousQuestions, semainesOuvertes(semaines)), presents);
  else ordre.oublier(cleSous);
  const rattachees = useContext(ContexteRattachees).get(question.concept) ?? [];
  const cleRattachees = `rattachees:${question.concept}`;
  let precisions: Rendu[] = [];
  if (oui && rattachees.length) precisions = ordre.stabiliser(cleRattachees, sansSemaines(rattachees, semainesOuvertes(semaines)), presents);
  else ordre.oublier(cleRattachees);
  const avecSemaines = oui && question.concept === 'grossesse';
  const deduite = !fantome && question.deduite && explicite === undefined;
  const classes = ['item-question', nouvelles.has(question.concept) && 'nouvelle', choisie && 'repondue', fantome && 'fantome'].filter(Boolean).join(' ');
  return (
    <li className={classes} id={`question-${question.concept}`} title={fantome ? 'Cette réponse ne change plus le plan.' : undefined}>
      <fieldset className="question">
        <legend className="libelle-question">{question.libelle}</legend>
        {question.aide && <p className="aide-question">{question.aide}</p>}
        <div className="reponses">
          {OPTIONS.map((o) => (
            <label key={o.v} className={`reponse reponse-${o.v}${choisie === o.v ? ' choisie' : ''}`}>
              <input type="radio" name={nom} value={o.v} checked={choisie === o.v} onChange={() => onRepondre(question, o.v)} />
              <Icone nom={o.i} taille={14} epaisseur={2.2} />
              {o.l}
            </label>
          ))}
        </div>
        {deduite && <span className="deduite">selon une autre réponse</span>}
      </fieldset>
      {(sous.length > 0 || avecSemaines || precisions.length > 0) && (
        <ul className="sous-questions">
          {avecSemaines && (
            <li className="item-question item-semaines">
              <ChampSemaines id="semaines-grossesse" />
            </li>
          )}
          {sous.map((s) => (
            <ItemQuestion key={s.q.concept} rendu={s} nouvelles={nouvelles} onRepondre={onRepondre} ordre={ordre} presents={presents} />
          ))}
          {precisions.length > 0 && (
            <AutresPrecisions rendus={precisions} nouvelles={nouvelles} onRepondre={onRepondre} ordre={ordre} presents={presents} />
          )}
        </ul>
      )}
    </li>
  );
}

/** Précisions complémentaires d’une question répondue Oui : repliées, facultatives, sous la question. */
function AutresPrecisions({ rendus, ...commun }: Commun & { rendus: Rendu[] }) {
  const { profil } = useConsultation();
  const [ouvert, setOuvert] = useState(() => rendus.some((r) => profil.concepts[r.q.concept] !== undefined));
  const n = rendus.filter((r) => !r.fantome).length;
  return (
    <li className="item-question autres-precisions">
      <details className="details-precisions" open={ouvert} onToggle={(e) => setOuvert(e.currentTarget.open)}>
        <summary>
          <Icone nom="chevron-bas" taille={16} className="chevron-precisions" />
          Autres précisions <span className="facultatif">(facultatif)</span>
          <span className="compte-precisions">
            {n} question{n > 1 ? 's' : ''}
          </span>
        </summary>
        <ul className="sous-questions">
          {rendus.map((r) => (
            <ItemQuestion key={r.q.concept} rendu={r} {...commun} />
          ))}
        </ul>
      </details>
    </li>
  );
}

/**
 * « Pas de carnet ni de preuve » : historique vaccinal inconnu (le plan applique alors la conduite du PIQ pour
 * les personnes qui ne peuvent pas prouver leur statut vaccinal). Les antécédents sans réponse passent à « Je ne sais pas ».
 */
function QuestionCarnet({ questions }: { questions: QuestionProfil[] }) {
  const c = useConsultation();
  const cocher = (oui: boolean) => {
    c.setHistoriqueInconnu(oui);
    if (!oui) return;
    const ch: Record<string, Etat3> = {};
    for (const x of visiblesDe(questions)) if (!x.repondue && c.profil.concepts[x.concept] === undefined) ch[x.concept] = 'inconnu';
    if (Object.keys(ch).length) c.appliquerReponses(ch);
  };
  return (
    <li className="item-question item-carnet">
      <label className={`case-carnet${c.historiqueInconnu ? ' cochee' : ''}`}>
        <input type="checkbox" checked={c.historiqueInconnu} onChange={(e) => cocher(e.target.checked)} />
        <span>
          <span className="libelle-question">Pas de carnet ni de preuve de vaccination</span>
          <span className="aide-question">Le plan suivra la conduite du PIQ pour une personne sans preuve de vaccination.</span>
        </span>
      </label>
    </li>
  );
}
