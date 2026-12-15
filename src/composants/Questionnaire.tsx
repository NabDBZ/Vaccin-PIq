/**
 * Écran 1 : « Patient » (âge, situations et vaccins déjà reçus réunis sur une page).
 *
 * - L’âge, puis des cases à cocher générées à partir des questions ESSENTIELLES du moteur pour cet âge
 *   (`construireQuestionnaire`) : une case cochée = Oui ; ses sous-questions essentielles s’ouvrent dessous.
 *   Le champ des semaines de grossesse remplace les questions « trimestre » et « 32e à 36e semaine ».
 * - « Voir les vaccins » enregistre comme Non les cases essentielles visibles non cochées (la phrase le dit).
 *   Les questions complémentaires restent sans réponse (« à préciser » dans le plan), sans rappel ici.
 * - Les cas rares : lien « Autre situation… » (recherche et liste repliée des questions complémentaires).
 *
 * Garantie : chaque question essentielle visible du moteur a sa case (aucun filtre autre que les semaines,
 * remplacées par leur champ). Vérifié par l’e2e sur les 4 cas de référence.
 */
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import type { Etat3 } from '../contrat/types';
import type { Donnees } from '../etat/donnees';
import { useConsultation } from '../etat/consultation';
import { Vocabulaire } from '../moteur/logique';
import { cleAgeQuestionnaire } from './cleAge';
import {
  construireQuestionnaire,
  nonATout,
  ordreQuestions,
  type GroupeQuestions,
  type IdGroupeQuestions,
  type OrdreQuestions,
  type QuestionProfil,
  type Questionnaire as TypeQuestionnaire,
} from '../moteur/questionnaire';
import { Icone } from './icones/Icone';
import { ChoixExemple, SaisieAge, SelecteurConcepts, categorieConcept, contradictions, etatAge } from './PanneauProfil';
import { ChampSemaines } from './ChampSemaines';
import { CONCEPTS_SEMAINES } from './planCommun';
import { LIBELLES_COURTS, libelleTuile } from './libelles';
import { VaccinsRecus } from './VaccinsRecus';

/**
 * Questionnaire du profil courant. Avec `stable`, l’ordre et le niveau des questions affichées juste avant sont
 * repassés au moteur (elles gardent leur place) ; la mémoire repart à zéro quand l’âge change.
 */
export function useQuestionnaire(donnees: Donnees, voc: Vocabulaire, stable = false): TypeQuestionnaire {
  const { profil, modeEssai } = useConsultation();
  const precedent = useRef<{ cle: string; ordre: OrdreQuestions } | undefined>(undefined);
  return useMemo(() => {
    const cle = cleAgeQuestionnaire(profil);
    const avant = stable && precedent.current?.cle === cle ? precedent.current.ordre : undefined;
    const q = construireQuestionnaire(donnees, profil, voc, { inclureCandidates: modeEssai, ...(avant ? { precedent: avant } : {}) });
    if (stable) precedent.current = { cle, ordre: ordreQuestions(q) };
    return q;
  }, [donnees, profil, voc, modeEssai, stable]);
}

/* ------------------------------------------------------------------ */
/* Cases essentielles                                                   */
/* ------------------------------------------------------------------ */

const sansSemaines = (qs: QuestionProfil[]) => qs.filter((x) => !CONCEPTS_SEMAINES.includes(x.concept));
const estEssentielle = (q: QuestionProfil) => q.niveau !== 'complementaire' && !q.masquee;

/** Questions essentielles de premier niveau, par famille : situations, puis antécédents (pastilles des lignes de « Vaccins déjà reçus »). */
function racines(q: TypeQuestionnaire) {
  const situations: QuestionProfil[] = [];
  const antecedents: QuestionProfil[] = [];
  for (const g of q.groupes) for (const x of sansSemaines(g.questions).filter(estEssentielle)) (g.id === 'antecedents' ? antecedents : situations).push(x);
  return { situations, antecedents };
}

/** Cases essentielles visibles (racines et sous-questions d’une case cochée), hors semaines. */
function visibles(qs: QuestionProfil[]): QuestionProfil[] {
  return sansSemaines(qs)
    .filter(estEssentielle)
    .flatMap((x) => [x, ...(x.reponse === 'present' ? visibles(x.sousQuestions) : [])]);
}

/**
 * Réponses « Non » pour les cases de SITUATION essentielles visibles non cochées (sans réponse donnée ni déduite).
 * Jamais pour les semaines de grossesse ni pour les antécédents (« Déjà protégé contre ») : une protection non
 * cochée reste inconnue (« à préciser » dans le plan), car l’absence de coche ne prouve pas l’absence de protection.
 */
export function nonCocheesANon(q: TypeQuestionnaire, profil: Parameters<typeof nonATout>[0], voc: Vocabulaire): Record<string, Etat3> {
  const ch: Record<string, Etat3> = {};
  for (const g of q.groupes) {
    if (g.id === 'antecedents') continue;
    const questions = sansSemaines(g.questions).filter(estEssentielle);
    Object.assign(ch, nonATout(profil, { id: g.id, titre: g.titre, questions } as GroupeQuestions, voc));
  }
  for (const x of CONCEPTS_SEMAINES) delete ch[x];
  return ch;
}

/** Racines déjà montrées : gardées à leur place (même si elles ne changent plus le plan) tant que l’âge ne change pas. */
function useRacinesStables(cle: string, liste: QuestionProfil[]): QuestionProfil[] {
  const memoire = useRef<{ cle: string; vues: Map<string, QuestionProfil> }>({ cle, vues: new Map() });
  if (memoire.current.cle !== cle) memoire.current = { cle, vues: new Map() };
  const vues = memoire.current.vues;
  const courantes = new Map(liste.map((x) => [x.concept, x]));
  for (const x of liste) vues.set(x.concept, x);
  return [...vues.keys()].map((id) => courantes.get(id) ?? { ...vues.get(id)!, reponse: 'inconnu', repondue: false, sousQuestions: [] });
}

/* ------------------------------------------------------------------ */
/* Écran                                                                */
/* ------------------------------------------------------------------ */

/**
 * Le clic sur « Voir les vaccins » ne retire pas le focus du champ en cours au moment où le bouton est enfoncé :
 * sinon la validation du champ (ex. semaines → vaccins de grossesse ajoutés à la liste) déplacerait le bouton
 * entre l’appui et le relâchement, et le clic serait perdu. Le champ est validé au début de `voir`.
 */
const garderFocus = (e: { preventDefault: () => void }) => e.preventDefault();

export function EcranQui({ donnees, voc, onVoirPlan }: { donnees: Donnees; voc: Vocabulaire; onVoirPlan: () => void }) {
  const c = useConsultation();
  const q = useQuestionnaire(donnees, voc, true);
  const age = etatAge(c.profil);
  const [manque, setManque] = useState<string | null>(null);
  const [annonce, setAnnonce] = useState('');
  const uniteRef = useRef<{ demander: () => void; aUnite: () => boolean; nombreSansUnite: () => boolean }>(null);
  const cle = cleAgeQuestionnaire(c.profil);
  const { situations, antecedents } = racines(q);
  const tuiles = useRacinesStables(`${cle}|s`, age.valide ? situations : []);
  const tuilesAnte = useRacinesStables(`${cle}|a`, age.valide ? antecedents : []);
  const conflits = useMemo(() => contradictions(voc, c.profil.concepts), [voc, c.profil.concepts]);

  const voir = (e?: FormEvent) => {
    e?.preventDefault();
    // Un champ encore actif (ex. semaines de grossesse) est validé avant de lire le profil : voir `garderFocus`.
    const actif = document.activeElement;
    if (actif instanceof HTMLElement && e?.currentTarget instanceof HTMLElement && e.currentTarget.contains(actif) && actif.matches('input')) actif.blur();
    if (c.profil.age.mode === 'age' && uniteRef.current?.nombreSansUnite()) {
      uniteRef.current.demander();
      return;
    }
    if (!age.valide) {
      setManque(age.invalide ? 'Corrigez l’âge.' : 'Indiquez l’âge.');
      requestAnimationFrame(() => (document.getElementById('age-valeur') ?? document.getElementById('date-naissance'))?.focus());
      return;
    }
    setManque(null);
    const ch = nonCocheesANon(q, c.profil, voc);
    if (Object.keys(ch).length) c.appliquerReponses(ch);
    onVoirPlan();
  };

  const cocher = (question: QuestionProfil, oui: boolean) => {
    if (oui) c.appliquerReponses({ [question.concept]: 'present' });
    else {
      // Décocher retire aussi les précisions cochées dessous (aucune contradiction possible).
      const ch: Record<string, Etat3 | null> = { [question.concept]: null };
      for (const d of voc.descendants(question.concept)) if (c.profil.concepts[d] !== undefined && c.deduites[d] === undefined) ch[d] = null;
      if (question.concept === 'grossesse') {
        c.setSemainesGrossesse(null);
        for (const x of CONCEPTS_SEMAINES) ch[x] = null;
      }
      c.appliquerReponses(ch);
    }
    setAnnonce(`${libelleTuile(voc, question.concept)} : ${oui ? 'coché' : 'décoché'}.`);
  };

  const carnet = (oui: boolean) => {
    c.setHistoriqueInconnu(oui);
    // Sans carnet, les antécédents restent inconnus (jamais « Non ») : la conduite du PIQ s’applique.
    const ch: Record<string, Etat3 | null> = {};
    for (const x of visibles(antecedents)) if (c.deduites[x.concept] === undefined && c.profil.concepts[x.concept] !== 'present') ch[x.concept] = oui ? 'inconnu' : null;
    if (Object.keys(ch).length) c.appliquerReponses(ch);
  };

  const nRecus = c.historiqueInconnu ? 0 : Object.keys(c.recus).length;
  const allerA = (id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    // Focus sur le titre de la section (sans défilement supplémentaire) pour le clavier et les lecteurs d’écran.
    (el.querySelector('h2, legend [tabindex]') as HTMLElement | null)?.focus({ preventScroll: true });
  };

  return (
    <form className="ecran-qui" onSubmit={voir} noValidate aria-labelledby="titre-profil">
      <header className="tete-qui">
        <h1 id="titre-profil" className="titre-qui" tabIndex={-1}>
          Patient
        </h1>
        <p className="sous-titre-qui">Âge, situations et vaccins déjà reçus : un seul écran.</p>
        {age.valide && (
          <nav className="ancres-qui" aria-label="Sections de l’écran Patient">
            <button type="button" onClick={() => allerA('section-age')}>
              <span className="numero-ancre" aria-hidden="true">1</span>
              Âge
            </button>
            <button type="button" onClick={() => allerA('section-situations')}>
              <span className="numero-ancre" aria-hidden="true">2</span>
              Situations
            </button>
            <button type="button" className="ancre-recus" onClick={() => allerA('section-recus')}>
              <span className="numero-ancre" aria-hidden="true">3</span>
              Vaccins reçus ({nRecus})
            </button>
          </nav>
        )}
      </header>

      <section className="section-qui section-age" id="section-age" aria-labelledby="titre-section-age">
        <h2 id="titre-section-age" className="titre-section" tabIndex={-1}>
          <span className="numero-section" aria-hidden="true">
            1
          </span>
          Âge
        </h2>
        <SaisieAge refUnite={uniteRef} onSaisie={() => setManque(null)} />
        {manque && (
          <p className="manque-age" role="alert">
            {manque}
          </p>
        )}
      </section>

      {age.valide && (
        <>
          <section className="section-qui" id="section-situations" aria-labelledby="titre-section-situations">
            <h2 id="titre-section-situations" className="titre-section" tabIndex={-1}>
              <span className="numero-section" aria-hidden="true">
                2
              </span>
              Situations
            </h2>
            <fieldset className="bloc-cases" aria-describedby="phrase-non-coche">
              <legend className="aide-section">Cochez ce qui s’applique.</legend>
              <ul className="grille-cases">
                {tuiles.map((x) => (
                  <Case key={x.concept} q={x} voc={voc} onCocher={cocher} niveau={0} />
                ))}
              </ul>
              <AjoutsRecherche voc={voc} exclus={new Set(visibles(q.groupes.flatMap((g) => g.questions)).map((x) => x.concept))} onCocher={cocher} />
              <div className="ligne-discrete">
                <AutreSituation voc={voc} q={q} onCocher={cocher} onAnnonce={setAnnonce} />
              </div>
            </fieldset>
          </section>

          <VaccinsRecus
            onCarnet={carnet}
            antecedents={tuilesAnte}
            rendreAntecedent={(x, libelle, nomVaccin) => (
              <Case key={x.concept} q={x} voc={voc} onCocher={cocher} niveau={0} compacte libelleForce={libelle} contexte={nomVaccin} />
            )}
          />
        </>
      )}

      {conflits.length > 0 && (
        <div className="alerte-contradiction" role="alert">
          <Icone nom="alerte" taille={16} />
          <ul>
            {conflits.map((x) => (
              <li key={`${x.parent}-${x.enfant}`}>
                « {libelleTuile(voc, x.parent)} » est à Non, mais « {libelleTuile(voc, x.enfant)} » est cochée.{' '}
                <button type="button" className="lien-bouton" onClick={() => c.appliquerReponses({ [x.parent]: null })}>
                  Retirer le Non
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="pied-qui">
        <div className="pied-qui-interieur">
          {age.valide && (
            <p id="phrase-non-coche" className="phrase-non-coche">
              Les situations non cochées seront considérées comme absentes.
            </p>
          )}
          <div className="boutons-pied-qui">
            {age.valide && (
              <button type="button" className="bouton secondaire bouton-aller-recus" onClick={() => allerA('section-recus')}>
                Vaccins reçus{nRecus > 0 ? ` (${nRecus})` : ''}
              </button>
            )}
            <button type="submit" className="bouton bouton-principal bouton-voir-plan" onMouseDown={garderFocus}>
              Voir les vaccins
              <Icone nom="fleche-droite" taille={18} />
            </button>
          </div>
        </div>
      </div>
      <div className="exemple-qui">
        <ChoixExemple />
      </div>
      <p className="sr-only" role="status" aria-live="polite">
        {annonce}
      </p>
    </form>
  );
}

/* ------------------------------------------------------------------ */
/* Case                                                                 */
/* ------------------------------------------------------------------ */

function Case({
  q,
  voc,
  onCocher,
  niveau,
  compacte,
  libelleForce,
  contexte,
}: {
  q: QuestionProfil;
  voc: Vocabulaire;
  onCocher: (q: QuestionProfil, oui: boolean) => void;
  niveau: number;
  compacte?: boolean;
  /** Libellé affiché à la place du libellé court (pastille d’antécédent dans une ligne de vaccin). */
  libelleForce?: string | null;
  /** Nom du vaccin, ajouté au nom accessible de la case (« Protégé (maladie / sérologie) : Varicelle »). */
  contexte?: string;
}) {
  const c = useConsultation();
  const idDetail = useId();
  const coche = q.reponse === 'present';
  // Réponse déduite (de l’âge ou d’une autre réponse) : affichée, non modifiable ici.
  const deduite = !!q.deduite && c.profil.concepts[q.concept] === undefined;
  const sous = coche ? sansSemaines(q.sousQuestions).filter(estEssentielle) : [];
  const libelle = libelleForce ?? libelleTuile(voc, q.concept);
  const icone = niveau === 0 && !compacte ? (LIBELLES_COURTS[q.concept]?.i ?? categorieConcept(voc, q.concept)) : null;
  const detail = [q.libelle, q.aide].filter(Boolean).join(' ');
  if (deduite && q.reponse === 'absent') return null;
  return (
    <li className={`item-case niveau-${niveau}${coche ? ' cochee' : ''}`} id={`question-${q.concept}`} data-concept={q.concept}>
      <label className={niveau === 0 && !compacte ? 'tuile-case' : 'petite-case'} title={detail}>
        <input
          type="checkbox"
          id={`case-${q.concept}`}
          checked={coche}
          disabled={deduite}
          aria-describedby={idDetail}
          onChange={(e) => onCocher(q, e.target.checked)}
        />
        {icone && (
          <span className="picto-case" aria-hidden="true">
            <Icone nom={icone} taille={20} />
          </span>
        )}
        <span className="libelle-case">
          {libelle}
          {contexte && libelleForce && <span className="sr-only"> : {contexte}</span>}
        </span>
        <span className="coche-case" aria-hidden="true">
          <Icone nom="coche" taille={14} epaisseur={2.6} />
        </span>
      </label>
      <span id={idDetail} className="detail-case">
        {detail}
      </span>
      {(sous.length > 0 || (coche && q.concept === 'grossesse')) && (
        <ul className="sous-cases">
          {coche && q.concept === 'grossesse' && (
            <li className="item-semaines">
              <ChampSemaines id="semaines-grossesse" />
            </li>
          )}
          {sous.map((x) => (
            <Case key={x.concept} q={x} voc={voc} onCocher={onCocher} niveau={niveau + 1} compacte={compacte} />
          ))}
        </ul>
      )}
    </li>
  );
}

/** Conditions ajoutées par la recherche (hors cases affichées) : visibles, décochables. */
function AjoutsRecherche({ voc, exclus, onCocher }: { voc: Vocabulaire; exclus: Set<string>; onCocher: (q: QuestionProfil, oui: boolean) => void }) {
  const c = useConsultation();
  const ajoutes = Object.entries(c.profil.concepts)
    .filter(([id, e]) => e === 'present' && c.deduites[id] === undefined && !exclus.has(id) && !/^grossesse_/.test(id))
    .map(([id]) => id);
  if (!ajoutes.length) return null;
  return (
    <ul className="ajouts-recherche" aria-label="Autres situations cochées">
      {ajoutes.map((id) => (
        <li key={id}>
          <label className="petite-case">
            <input
              type="checkbox"
              checked
              onChange={() => onCocher({ concept: id, libelle: voc.libelle(id), reponse: 'present', repondue: true, sousQuestions: [], impact: 0, niveau: 'complementaire' }, false)}
            />
            <span className="libelle-case">{libelleTuile(voc, id)}</span>
            <span className="coche-case" aria-hidden="true">
              <Icone nom="coche" taille={14} epaisseur={2.6} />
            </span>
          </label>
        </li>
      ))}
    </ul>
  );
}

/** Lien « Autre situation… » : recherche (combobox) et liste repliée des situations plus rares. */
function AutreSituation({
  voc,
  q,
  onCocher,
  onAnnonce,
}: {
  voc: Vocabulaire;
  q: TypeQuestionnaire;
  onCocher: (q: QuestionProfil, oui: boolean) => void;
  onAnnonce: (t: string) => void;
}) {
  const [ouvert, setOuvert] = useState(false);
  const id = useId();
  const champ = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ouvert) champ.current?.focus();
  }, [ouvert]);
  const rares = q.complementaires.flatMap((g) => g.questions.filter((x) => !x.masquee && !CONCEPTS_SEMAINES.includes(x.concept)));
  return (
    <div className="autre-situation">
      <button type="button" className="lien-discret" aria-expanded={ouvert} aria-controls={id} onClick={() => setOuvert(!ouvert)}>
        Autre situation…
      </button>
      {ouvert && (
        <div id={id} className="panneau-autre">
          <label htmlFor="recherche-concept" className="sr-only">
            Chercher une situation
          </label>
          <SelecteurConcepts voc={voc} entree={champ} onAjout={(x) => onAnnonce(`${x.libelle} : coché.`)} placeholder="Chercher : asthme, dialyse, VIH…" />
          {rares.length > 0 && (
            <details className="liste-rares">
              <summary>Situations plus rares ({rares.length})</summary>
              <ul className="grille-cases compacte">
                {rares.map((x) => (
                  <Case key={x.concept} q={x} voc={voc} onCocher={onCocher} niveau={1} />
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
    </div>
  );
}

export type { IdGroupeQuestions };
