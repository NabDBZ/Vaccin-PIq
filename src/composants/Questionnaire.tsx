/**
 * Étape ② du parcours : questionnaire adaptatif (plan v5, §3).
 * Les questions viennent du moteur (`construireQuestionnaire`) : seules celles qui changent le résultat pour ce
 * profil sont posées. Oui / Non / Je ne sais pas en un clic, « Non à tout » par groupe, sous-questions sous un Oui.
 * Les questions sans réponse restent « à préciser » : rien ne bloque l’accès au plan.
 */
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { Etat3 } from '../contrat/types';
import type { Donnees } from '../etat/donnees';
import { useConsultation } from '../etat/consultation';
import { Vocabulaire } from '../moteur/logique';
import {
  construireQuestionnaire,
  nonATout,
  questionsVisibles,
  type GroupeQuestions,
  type IdGroupeQuestions,
  type QuestionProfil,
  type Questionnaire as TypeQuestionnaire,
} from '../moteur/questionnaire';
import { Icone, type NomIcone } from './icones/Icone';
import { ElementsProfil, SelecteurConcepts, contradictions } from './PanneauProfil';

const ICONE_GROUPE: Record<IdGroupeQuestions, NomIcone> = {
  sante: 'maladie-chronique',
  milieux: 'milieu-vie',
  expositions: 'exposition',
  antecedents: 'vaccin',
  autres: 'liste',
};

/** Questionnaire du profil courant (mémoïsé; le moteur garde aussi son propre cache). */
export function useQuestionnaire(donnees: Donnees, voc: Vocabulaire): TypeQuestionnaire {
  const { profil, modeEssai } = useConsultation();
  return useMemo(() => construireQuestionnaire(donnees, profil, voc, { inclureCandidates: modeEssai }), [donnees, profil, voc, modeEssai]);
}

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
  const q = useQuestionnaire(donnees, voc);
  const [annonce, setAnnonce] = useState('');
  const conflits = useMemo(() => contradictions(voc, c.profil.concepts), [voc, c.profil.concepts]);

  // Questions qui apparaissent après une réponse : mises en évidence brièvement et annoncées.
  const visibles = useMemo(() => q.groupes.flatMap((g) => questionsVisibles(g.questions)), [q.groupes]);
  const cleVisibles = visibles.map((x) => x.concept).join('|');
  const precedentes = useRef<Set<string> | null>(null);
  const [nouvelles, setNouvelles] = useState<Set<string>>(() => new Set());
  useEffect(() => {
    const avant = precedentes.current;
    const maintenant = new Set(visibles.map((x) => x.concept));
    precedentes.current = maintenant;
    if (!avant) return;
    const ajout = visibles.filter((x) => !avant.has(x.concept));
    if (!ajout.length) return;
    setNouvelles(new Set(ajout.map((x) => x.concept)));
    setAnnonce(
      ajout.length === 1
        ? `Nouvelle question : ${ajout[0].libelle}`
        : `${ajout.length} nouvelles questions, dont : ${ajout[0].libelle}`,
    );
    const t = window.setTimeout(() => setNouvelles(new Set()), 2400);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cleVisibles]);

  const repondre = (question: QuestionProfil, e: Etat3) => {
    c.appliquerReponses({ [question.concept]: e });
  };
  const toutNon = (g: GroupeQuestions) => {
    const changements = nonATout(c.profil, g, voc);
    const n = Object.keys(changements).length;
    if (!n) return;
    c.appliquerReponses(changements);
    setAnnonce(`${g.titre} : ${n} réponse${n > 1 ? 's' : ''} « Non » ajoutée${n > 1 ? 's' : ''}.`);
  };
  const restantes = q.total - q.repondues;
  const aucunGroupeAntecedents = !q.groupes.some((g) => g.id === 'antecedents');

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
        <JaugeReponses repondues={q.repondues} total={q.total} id="jauge-questions" />
        <details className="info-etape">
          <summary>
            <Icone nom="info" taille={16} />
            Pourquoi ces questions&nbsp;?
          </summary>
          <p>
            Seules les questions qui changent le résultat à cet âge sont posées. Une question laissée sans réponse reste «&nbsp;à
            préciser&nbsp;» dans le plan : vous pouvez voir le plan à tout moment.
          </p>
        </details>
      </header>

      {conflits.length > 0 && (
        <div className="alerte-contradiction" role="alert">
          <p className="titre-contradiction">
            <Icone nom="alerte" taille={16} />
            Réponses contradictoires
          </p>
          <ul>
            {conflits.map((x) => (
              <li key={`${x.parent}-${x.enfant}`}>
                <span>
                  « {voc.libelle(x.parent)} » est à Non, alors que « {voc.libelle(x.enfant)} », qui en fait partie, est à Oui.
                </span>{' '}
                <button type="button" className="lien-bouton" onClick={() => c.appliquerReponses({ [x.parent]: null })}>
                  Retirer le Non
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {q.groupes.length === 0 && (
        <p className="aucune-question">Aucune autre question ne change le résultat pour ce profil.</p>
      )}

      <div className="groupes-questions">
        {q.groupes.map((g) => (
          <CarteGroupe key={g.id} groupe={g} nouvelles={nouvelles} onRepondre={repondre} onToutNon={() => toutNon(g)} voc={voc}>
            {g.id === 'antecedents' && <QuestionCarnet />}
          </CarteGroupe>
        ))}
        {aucunGroupeAntecedents && (
          <section className="carte-groupe" aria-labelledby="titre-groupe-carnet">
            <header className="tete-carte-groupe">
              <span className="picto-groupe" aria-hidden="true">
                <Icone nom="vaccin" taille={20} />
              </span>
              <h2 id="titre-groupe-carnet" className="titre-groupe">
                Antécédents de vaccination
              </h2>
            </header>
            <QuestionCarnet />
          </section>
        )}
      </div>

      <AutreCondition voc={voc} onAjout={(id, libelle) => {
        setAnnonce(`${libelle} : ajouté comme Oui.`);
        requestAnimationFrame(() =>
          requestAnimationFrame(() => document.getElementById(`question-${id}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' })),
        );
      }} />

      <div className="barre-action">
        <div className="barre-action-interieur">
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

function CarteGroupe({
  groupe,
  nouvelles,
  onRepondre,
  onToutNon,
  voc,
  children,
}: {
  groupe: GroupeQuestions;
  nouvelles: Set<string>;
  onRepondre: (q: QuestionProfil, e: Etat3) => void;
  onToutNon: () => void;
  voc: Vocabulaire;
  children?: React.ReactNode;
}) {
  const c = useConsultation();
  const visibles = questionsVisibles(groupe.questions);
  const repondues = visibles.filter((x) => x.repondue).length;
  const reste = nonATout(c.profil, groupe, voc);
  const nReste = Object.keys(reste).length;
  const idTitre = `titre-groupe-${groupe.id}`;
  return (
    <section className="carte-groupe" aria-labelledby={idTitre}>
      <header className="tete-carte-groupe">
        <span className="picto-groupe" aria-hidden="true">
          <Icone nom={ICONE_GROUPE[groupe.id]} taille={20} />
        </span>
        <h2 id={idTitre} className="titre-groupe">
          {groupe.titre}
        </h2>
        <span className={`compte-questions${repondues === visibles.length ? ' complet' : ''}`}>
          {repondues === visibles.length && <Icone nom="coche" taille={14} epaisseur={2.2} />}
          {repondues}/{visibles.length}
          <span className="sr-only"> répondues</span>
        </span>
        <button
          type="button"
          className="bouton secondaire petit non-a-tout"
          onClick={onToutNon}
          disabled={nReste === 0}
          aria-describedby={idTitre}
        >
          Non à tout
        </button>
      </header>
      <ul className="liste-questions">
        {groupe.questions.map((x) => (
          <ItemQuestion key={x.concept} question={x} nouvelles={nouvelles} onRepondre={onRepondre} />
        ))}
        {children}
      </ul>
    </section>
  );
}

const OPTIONS: { v: Etat3; l: string; i: NomIcone }[] = [
  { v: 'present', l: 'Oui', i: 'coche' },
  { v: 'absent', l: 'Non', i: 'fermer' },
  { v: 'inconnu', l: 'Je ne sais pas', i: 'question' },
];

function ItemQuestion({
  question,
  nouvelles,
  onRepondre,
}: {
  question: QuestionProfil;
  nouvelles: Set<string>;
  onRepondre: (q: QuestionProfil, e: Etat3) => void;
}) {
  const c = useConsultation();
  const nom = useId();
  const explicite = c.profil.concepts[question.concept];
  const choisie: Etat3 | undefined = explicite ?? (question.deduite ? question.reponse : undefined);
  const sous = question.reponse === 'present' ? question.sousQuestions : [];
  return (
    <li className={`item-question${nouvelles.has(question.concept) ? ' nouvelle' : ''}${choisie ? ' repondue' : ''}`} id={`question-${question.concept}`}>
      <fieldset className="question">
        <legend className="libelle-question">{question.libelle}</legend>
        {question.aide && <p className="aide-question">{question.aide}</p>}
        <div className="reponses">
          {OPTIONS.map((o) => (
            <label key={o.v} className={`reponse reponse-${o.v}${choisie === o.v ? ' choisie' : ''}`}>
              <input type="radio" name={nom} value={o.v} checked={choisie === o.v} onChange={() => onRepondre(question, o.v)} />
              <Icone nom={o.i} taille={16} epaisseur={2.2} />
              {o.l}
            </label>
          ))}
        </div>
        {question.deduite && explicite === undefined && <p className="deduite">Déduit d’une autre réponse.</p>}
      </fieldset>
      {sous.length > 0 && (
        <ul className="sous-questions">
          {sous.map((s) => (
            <ItemQuestion key={s.concept} question={s} nouvelles={nouvelles} onRepondre={onRepondre} />
          ))}
        </ul>
      )}
    </li>
  );
}

/** « Pas de carnet ni de preuve » : historique vaccinal inconnu (le plan renvoie alors aux personnes sans preuve). */
function QuestionCarnet() {
  const c = useConsultation();
  return (
    <li className="item-question item-carnet">
      <label className={`case-carnet${c.historiqueInconnu ? ' cochee' : ''}`}>
        <input type="checkbox" checked={c.historiqueInconnu} onChange={(e) => c.setHistoriqueInconnu(e.target.checked)} />
        <span>
          <span className="libelle-question">Pas de carnet ni de preuve de vaccination</span>
          <span className="aide-question">Les vaccins reçus sont inconnus. Vous pourrez aussi noter les vaccins reçus dans le plan.</span>
        </span>
      </label>
    </li>
  );
}

/** Champ discret pour ajouter une condition qui ne figure pas dans les questions. */
function AutreCondition({ voc, onAjout }: { voc: Vocabulaire; onAjout: (id: string, libelle: string) => void }) {
  return (
    <div className="autre-condition">
      <label htmlFor="recherche-concept" className="libelle-autre">
        Autre condition non listée&nbsp;?
      </label>
      <SelecteurConcepts voc={voc} onAjout={(concept) => onAjout(concept.id, concept.libelle)} placeholder="Chercher : asthme, dialyse, VIH…" />
    </div>
  );
}
