import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';
import type { Concept, Etat3, Profil, SaisieAge as Saisie, UniteAge } from '../contrat/types';
import { decrireAge, intervalleNaissance } from '../moteur/age';
import { Vocabulaire } from '../moteur/logique';
import { rechercherConcepts } from '../moteur/recherche';
import { aujourdhuiQuebec, profilVide, useConsultation } from '../etat/consultation';
import { useDonnees } from '../etat/donnees';
import { PROFILS_DEMO } from '../demo/profils';
import { estQuestionFermee } from './communs';
import { Icone, type NomIcone } from './icones/Icone';

const UNITES: { v: UniteAge; l: string }[] = [
  { v: 'jours', l: 'jours' },
  { v: 'semaines', l: 'semaines' },
  { v: 'mois', l: 'mois' },
  { v: 'ans', l: 'ans' },
];

const GROUPES_LISTES = ['Conditions médicales', 'Milieux et habitudes de vie', 'Situations'];

/** Pictogrammes des catégories de condition (docs/marque/assets.md). */
export type CategorieCondition =
  | 'grossesse'
  | 'maladie-chronique'
  | 'immunosuppression'
  | 'rein'
  | 'foie'
  | 'coeur-poumon'
  | 'diabete'
  | 'voyage'
  | 'milieu-travail'
  | 'milieu-vie'
  | 'exposition';

/** Correspondance simple identifiant → catégorie (premier motif qui s’applique). Décoratif : le libellé porte le sens. */
const MOTIFS_CATEGORIE: [RegExp, CategorieCondition][] = [
  [/grossesse/, 'grossesse'],
  [/^voyage/, 'voyage'],
  [/renal|dialyse|nephro/, 'rein'],
  [/hepat|cirrhose|porteur_h/, 'foie'],
  [/diabete|metabolique/, 'diabete'],
  [/immuno|hemato|tumeur|deficience|transplant|greffe|car_t|vih|gcsh|asplenie|hemoglobin|thrombocyt|lupus|coeliaque|^mii$|eculizumab|sanguin|hemophilie|arthrite/, 'immunosuppression'],
  [/cardi|pulmonaire|asthme|mpoc|fibrose|bronch|htap|evacuation/, 'coeur-poumon'],
  [/travail|etudiant|benevole|^recherche_|^labo_|services_essentiels/, 'milieu-travail'],
  [/exposition|contact|agression|eclosion|iim|population_risque|^mere_|souhait|harsah|partenaire|drogues/, 'exposition'],
  [/chsld|rpa|detenu|itinerance|pensionnaire|communaute|garderie|vit_dans|famille|menage|eleve/, 'milieu-vie'],
];
const CATEGORIE_GROUPE: Record<string, CategorieCondition> = {
  'Conditions médicales': 'maladie-chronique',
  'Milieux et habitudes de vie': 'milieu-vie',
  Situations: 'exposition',
};

/** Catégorie d’un concept : son identifiant, puis celui de ses parents, puis son groupe d’affichage. */
export function categorieConcept(voc: Vocabulaire, id: string): CategorieCondition {
  for (const cle of [id, ...voc.ancetres(id)]) {
    const m = MOTIFS_CATEGORIE.find(([re]) => re.test(cle));
    if (m) return m[1];
  }
  return CATEGORIE_GROUPE[voc.parId.get(id)?.groupe ?? ''] ?? 'maladie-chronique';
}

/** Pictogramme de catégorie dans une pastille teintée (décoratif). */
export function PastilleCategorie({ nom, taille = 16 }: { nom: NomIcone; taille?: number }) {
  return (
    <span className="pastille-categorie" aria-hidden="true">
      <Icone nom={nom} taille={taille} />
    </span>
  );
}

/** Numéro éditorial « 01 » (décoratif) devant un surtitre. */
function Numero({ n }: { n: number }) {
  return (
    <span className="numero-section" aria-hidden="true">
      {String(n).padStart(2, '0')}
    </span>
  );
}

/** Date AAAA-MM-JJ affichée en toutes lettres (ex. 7 décembre 2026, 1er mars 2025). Présentation seulement. */
export function dateLisible(iso: string): string {
  const d = new Date(`${iso}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('fr-CA', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
    .format(d)
    .replace(/^1 /, '1er ');
}

/** « révolu » s’accorde avec le nombre qui ouvre la description (0 an révolu, 1 an révolu, 2 ans révolus). */
export function revolus(ageDecrit: string): string {
  const n = Number(/^\d+/.exec(ageDecrit)?.[0] ?? 0);
  return n >= 2 ? 'révolus' : 'révolu';
}

export interface QuestionEnAttente {
  cle: string;
  question: string;
  /** Ancre de la question dans les résultats (absente si la question n’est posée que dans le profil). */
  ancre?: string;
}

/** Raccourcis de conditions fréquentes (ids de regles/concepts.json, libellé court). */
export const RACCOURCIS: { id: string; court: string }[] = [
  { id: 'grossesse', court: 'Grossesse en cours' },
  { id: 'diabete', court: 'Diabète' },
  { id: 'renale_chronique', court: 'Maladie rénale chronique' },
  { id: 'immunodepression', court: 'Immunodépression' },
  { id: 'asthme', court: 'Asthme' },
  { id: 'cardiaque_chronique', court: 'Maladie cardiaque chronique' },
  { id: 'chsld', court: 'Résidence en CHSLD' },
  { id: 'travailleur_sante', court: 'Travailleur de la santé' },
];

/**
 * Libellé du profil fictif seulement tant que le profil n’a pas été modifié depuis son chargement :
 * dès qu’un âge, une date ou une condition change, le profil n’est plus « le » profil fictif.
 */
export function useDemoEffectif(): string | null {
  const { demo, profil } = useConsultation();
  return useMemo(() => {
    if (!demo) return null;
    const d = PROFILS_DEMO.find((p) => p.libelle === demo);
    if (!d) return null;
    const attendu: Profil = { ...profilVide(), ...d.profil, date_reference: d.profil.date_reference ?? aujourdhuiQuebec() };
    const memeAge = (a: Saisie, b: Saisie) =>
      a.mode === b.mode && (a.mode === 'age' ? a.valeur === b.valeur && a.unite === b.unite : a.date_naissance === b.date_naissance);
    const ca = Object.entries(attendu.concepts);
    const memesConcepts = ca.length === Object.keys(profil.concepts).length && ca.every(([k, v]) => profil.concepts[k] === v);
    return memeAge({ ...profilVide().age, ...attendu.age }, profil.age) && memesConcepts && attendu.date_reference === profil.date_reference ? demo : null;
  }, [demo, profil]);
}

export interface Contradiction {
  parent: string;
  enfant: string;
}

/** Réponses incompatibles : un élément marqué absent alors qu’un élément qui en fait partie est présent. */
export function contradictions(voc: Vocabulaire, concepts: Record<string, Etat3>): Contradiction[] {
  const out: Contradiction[] = [];
  for (const [id, e] of Object.entries(concepts)) {
    if (e !== 'absent') continue;
    for (const d of voc.descendants(id)) if (concepts[d] === 'present') out.push({ parent: id, enfant: d });
  }
  return out;
}

/** État de la saisie de l’âge : valide, absent ou invalide (avec message). */
export function etatAge(profil: Profil): { valide: boolean; invalide: boolean } {
  const iv = intervalleNaissance(profil.age, profil.date_reference);
  const valide = !!iv && !('erreur' in iv);
  if (valide) return { valide, invalide: false };
  if (iv && 'erreur' in iv) return { valide, invalide: true };
  // Valeur non numérique (NaN) en mode âge, ou bascule vers une date de naissance laissée vide.
  if (profil.age.mode === 'age') return { valide, invalide: profil.age.valeur !== null && Number.isNaN(profil.age.valeur) };
  return { valide, invalide: profil.age.valeur !== null && !profil.age.date_naissance };
}

/** Fait défiler jusqu’à la question dans les résultats, sans jamais modifier l’URL. */
export function allerAQuestion(e: MouseEvent | null, ancre: string, avant?: () => void) {
  e?.preventDefault();
  const aller = () => {
    const el = document.getElementById(ancre);
    if (!el) return;
    el.scrollIntoView({ block: 'center' });
    el.querySelector<HTMLInputElement>('input')?.focus({ preventScroll: true });
  };
  if (document.getElementById(ancre)) return aller();
  avant?.();
  requestAnimationFrame(() => requestAnimationFrame(aller));
}

/** Statut d’une section du profil, à droite du titre (icône + mot). */
function Statut({ genre, children }: { genre: 'ok' | 'vide' | 'precis'; children: ReactNode }) {
  return (
    <span className={`statut-section statut-${genre}`}>
      <Icone nom={genre === 'ok' ? 'coche' : genre === 'precis' ? 'a-preciser' : 'moins'} taille={14} />
      {children}
    </span>
  );
}

export function PanneauProfil({
  questionsEnAttente,
  id,
  replieMobile = false,
  onVoirResultats,
  nResultats,
}: {
  questionsEnAttente: QuestionEnAttente[];
  id?: string;
  /** Sur petit écran : panneau masqué derrière le résumé du profil. */
  replieMobile?: boolean;
  /** Sur petit écran : masquer le panneau et aller aux résultats. */
  onVoirResultats?: () => void;
  nResultats?: number;
}) {
  const { donnees } = useDonnees();
  const c = useConsultation();
  const { profil } = c;
  const voc = useMemo(() => new Vocabulaire(donnees?.regles.concepts ?? []), [donnees]);
  const selectionnes = Object.entries(profil.concepts);
  const nPresents = selectionnes.filter(([, e]) => e === 'present').length;
  const nAbsents = selectionnes.length - nPresents;
  const recherche = useRef<HTMLInputElement>(null);
  const [annonce, setAnnonce] = useState('');

  const changerEtat = (cid: string, e: Etat3) => {
    if (e === 'inconnu') {
      c.retirerConcept(cid);
      setAnnonce(`${voc.libelle(cid)} : retiré du profil.`);
      recherche.current?.focus();
    } else {
      c.setConcept(cid, e);
      setAnnonce(`${voc.libelle(cid)} : ${e === 'present' ? 'présent' : 'absent'}.`);
    }
  };

  const repondre = (q: QuestionEnAttente, e: Etat3, i: number) => {
    c.setConcept(q.cle, e);
    const fermee = estQuestionFermee(q.question);
    setAnnonce(`${voc.libelle(q.cle)} : ${e === 'present' ? (fermee ? 'oui' : 'présent') : fermee ? 'non' : 'absent'}. Résultats mis à jour.`);
    // Le focus passe à la précision suivante, sinon à la recherche de conditions.
    requestAnimationFrame(() => {
      const boutons = document.querySelectorAll<HTMLButtonElement>('.precisions-profil .reponse-precision:first-child');
      (boutons[Math.min(i, boutons.length - 1)] ?? recherche.current)?.focus();
    });
  };

  const conflits = contradictions(voc, profil.concepts);
  // Numérotation éditoriale des sections visibles (01 · Âge, 02 · Précisions, 03 · Conditions).
  const numConditions = questionsEnAttente.length > 0 ? 3 : 2;

  return (
    <section id={id} className={`panneau-profil${replieMobile ? ' replie-mobile' : ''}`} aria-labelledby="titre-profil">
      <div className="entete-panneau">
        <span className="icone-panneau" aria-hidden="true">
          <Icone nom="profil" taille={20} />
        </span>
        <div>
          <p className="surtitre-panneau" aria-hidden="true">
            Consultation
          </p>
          <h2 id="titre-profil">Profil</h2>
        </div>
      </div>
      <div className="reglette-profil" aria-hidden="true" />

      <SaisieAge rechercheRef={recherche} />

      {questionsEnAttente.length > 0 && (
        <section className="section-profil precisions-profil" id="precisions-profil" aria-labelledby="titre-questions" tabIndex={-1}>
          <div className="tete-section">
            <h3 id="titre-questions" className="surtitre-section">
              <Numero n={2} />
              Précisions demandées
            </h3>
            <Statut genre="precis">
              {questionsEnAttente.length} à préciser
            </Statut>
          </div>
          <p className="aide-section">Une réponse peut changer les passages à examiner.</p>
          <ul className="liste-precisions">
            {questionsEnAttente.map((q, i) => (
              <li key={q.cle}>
                <p className="texte-precision" id={`precision-${q.cle}`}>
                  {q.question}
                </p>
                <div className="actions-precision" role="group" aria-labelledby={`precision-${q.cle}`}>
                  <button type="button" className="reponse-precision" onClick={() => repondre(q, 'present', i)}>
                    <Icone nom="coche" taille={16} />
                    {estQuestionFermee(q.question) ? 'Oui' : 'Présent'}
                  </button>
                  <button type="button" className="reponse-precision" onClick={() => repondre(q, 'absent', i)}>
                    <Icone nom="moins" taille={16} />
                    {estQuestionFermee(q.question) ? 'Non' : 'Absent'}
                  </button>
                  {q.ancre && (
                    // Bouton (et non lien) : l’ancre contient un identifiant de condition, qui ne doit jamais aller dans une URL.
                    <button
                      type="button"
                      className="voir-precision"
                      onClick={() => q.ancre && allerAQuestion(null, q.ancre, () => c.setVue('produits'))}
                    >
                      Voir la ligne<span className="sr-only"> du PIQ concernée</span>
                      <Icone nom="fleche-droite" taille={16} />
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="section-profil section-conditions" aria-labelledby="titre-conditions">
        <div className="tete-section">
          <h3 id="titre-conditions" className="surtitre-section">
            <Numero n={numConditions} />
            <label htmlFor="recherche-concept">Conditions et situations</label>
          </h3>
          {selectionnes.length ? (
            <Statut genre="ok">
              {nPresents > 0 && `${nPresents} présent${nPresents > 1 ? 's' : ''}`}
              {nPresents > 0 && nAbsents > 0 && ' · '}
              {nAbsents > 0 && `${nAbsents} absent${nAbsents > 1 ? 's' : ''}`}
            </Statut>
          ) : (
            <Statut genre="vide">Non précisé</Statut>
          )}
        </div>
        <SelecteurConcepts voc={voc} entree={recherche} onAjout={(l) => setAnnonce(`${l} : ajouté comme présent.`)} />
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
                    « {voc.libelle(x.parent)} » est marqué absent, alors que « {voc.libelle(x.enfant)} », qui en fait partie, est présent.
                  </span>
                  <span className="actions-contradiction">
                    <button
                      type="button"
                      className="lien-bouton"
                      onClick={() => {
                        c.retirerConcept(x.parent);
                        setAnnonce(`${voc.libelle(x.parent)} : réponse « absent » retirée.`);
                      }}
                    >
                      Retirer « absent » pour {voc.libelle(x.parent)}
                    </button>
                    <button
                      type="button"
                      className="lien-bouton"
                      onClick={() => {
                        c.retirerConcept(x.enfant);
                        setAnnonce(`${voc.libelle(x.enfant)} : retiré du profil.`);
                      }}
                    >
                      Retirer {voc.libelle(x.enfant)}
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {selectionnes.length > 0 && (
          <ul className="selection" aria-label="Éléments précisés dans le profil">
            {selectionnes.map(([cid, etat]) => (
              <PuceConcept
                key={cid}
                libelle={voc.libelle(cid)}
                categorie={categorieConcept(voc, cid)}
                etat={etat}
                onChange={(e) => changerEtat(cid, e)}
              />
            ))}
          </ul>
        )}
        {selectionnes.length === 0 && (profil.age.valeur !== null || !!profil.age.date_naissance) && (
          <RaccourcisProfil voc={voc} onAjout={(l) => setAnnonce(`${l} : ajouté comme présent.`)} />
        )}
        <p className="sr-only" role="status" aria-live="polite">
          {annonce}
        </p>
        <ParcourirListes voc={voc} annoncer={setAnnonce} />
      </section>

      {onVoirResultats && (
        <button type="button" className="bouton-discret voir-resultats" onClick={onVoirResultats}>
          Voir les résultats{nResultats !== undefined && ` (${nResultats})`}
          <Icone nom="fleche-droite" taille={16} />
        </button>
      )}

      <div className="pied-panneau">
        <ChoixDemo />
        <p className="mention">
          <Icone nom="cadenas" taille={14} />
          <span>Profil anonyme, en mémoire seulement; « Nouveau profil » efface tout.</span>
        </p>
      </div>
    </section>
  );
}

/** Âge à partir duquel un avertissement (non bloquant) invite à vérifier la saisie. */
const PLAUSIBLE_ANS = 120;
const EN_ANS: Record<UniteAge, number> = { jours: 365.25, semaines: 365.25 / 7, mois: 12, ans: 1 };

/** Lecture explicite de la saisie : chiffres seulement (la virgule et le point sont refusés, jamais ignorés). */
function lireAge(texte: string): { valeur: number | null; erreur: string | null } {
  const t = texte.trim();
  if (!t) return { valeur: null, erreur: null };
  if (/^\d+$/.test(t)) return { valeur: Number(t), erreur: null };
  if (/^\d*[.,]\d*$/.test(t)) return { valeur: Number.NaN, erreur: 'Entrer un nombre entier d’unités révolues (ex. 6 mois, et non 6,5 ans).' };
  if (/^-/.test(t)) return { valeur: Number.NaN, erreur: 'L’âge ne peut pas être négatif.' };
  return { valeur: Number.NaN, erreur: 'Entrer l’âge en chiffres seulement (ex. 65).' };
}

/** Âge : valeur + unité (ou date de naissance), date de référence repliée. Entrée passe aux conditions. */
function SaisieAge({ rechercheRef }: { rechercheRef: React.RefObject<HTMLInputElement | null> }) {
  const c = useConsultation();
  const { profil } = c;
  const [texte, setTexte] = useState(profil.age.valeur === null || Number.isNaN(profil.age.valeur) ? '' : String(profil.age.valeur));
  // Erreur affichée à la sortie du champ ou après une courte pause, pas à chaque frappe.
  const [montrer, setMontrer] = useState(false);
  const minuterie = useRef<number | undefined>(undefined);
  // Valeur changée ailleurs (profil fictif, retrait de la puce d’âge) : resynchroniser le texte.
  useEffect(() => {
    const v = profil.age.valeur;
    if (!Object.is(lireAge(texte).valeur, v) && !(v !== null && Number.isNaN(v))) setTexte(v === null ? '' : String(v));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profil.age.valeur]);
  useEffect(() => () => window.clearTimeout(minuterie.current), []);

  const lu = lireAge(texte);
  const ivAge = intervalleNaissance(profil.age, profil.date_reference);
  const erreurMoteur = ivAge && 'erreur' in ivAge ? ivAge.erreur : null;
  const naissanceVide = profil.age.mode === 'naissance' && !profil.age.date_naissance && profil.age.valeur !== null;
  const erreurAge =
    profil.age.mode === 'age'
      ? (lu.erreur ?? erreurMoteur)
      : (erreurMoteur ?? (naissanceVide ? 'Saisir la date de naissance, ou revenir à l’âge en nombre : aucun résultat sans âge valide.' : null));
  const erreurVisible = erreurAge && (montrer || profil.age.mode === 'naissance') ? erreurAge : null;
  const ageDecrit = decrireAge(profil.age, profil.date_reference);
  const renseigne = !!ageDecrit && !erreurAge;
  const enAns = profil.age.mode === 'age' && lu.valeur !== null && !Number.isNaN(lu.valeur) ? lu.valeur / EN_ANS[profil.age.unite] : 0;
  const avertissement = renseigne && enAns > PLAUSIBLE_ANS ? `Plus de ${PLAUSIBLE_ANS} ans : vérifier la valeur et l’unité.` : null;
  const decrit = [erreurVisible && 'age-erreur', avertissement && 'age-avertissement', 'age-aide'].filter(Boolean).join(' ');
  const versConditions = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      setMontrer(true);
      if (!erreurAge) rechercheRef.current?.focus();
    }
  };
  const changer = (t: string) => {
    setTexte(t);
    setMontrer(false);
    window.clearTimeout(minuterie.current);
    minuterie.current = window.setTimeout(() => setMontrer(true), 800);
    c.setAge({ valeur: lireAge(t).valeur });
  };

  return (
    <section className="section-profil section-age" aria-labelledby="titre-age">
      <div className="tete-section">
        <h3 id="titre-age" className="surtitre-section">
          <Numero n={1} />
          Âge
        </h3>
        {renseigne ? (
          <Statut genre="ok">Renseigné</Statut>
        ) : erreurVisible ? (
          <Statut genre="precis">À corriger</Statut>
        ) : (
          <Statut genre="vide">Non précisé</Statut>
        )}
      </div>

      {profil.age.mode === 'age' ? (
        <div className="ligne-age">
          <label htmlFor="age-valeur" className="sr-only">
            Âge (nombre entier)
          </label>
          <input
            id="age-valeur"
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete="off"
            spellCheck={false}
            placeholder="ex. 65"
            value={texte}
            aria-invalid={!!erreurVisible}
            aria-describedby={decrit}
            onKeyDown={versConditions}
            onBlur={() => texte && setMontrer(true)}
            onChange={(e) => changer(e.target.value)}
          />
          <label htmlFor="age-unite" className="sr-only">
            Unité de l’âge
          </label>
          <select
            id="age-unite"
            value={profil.age.unite}
            onChange={(e) => c.setAge({ unite: e.target.value as UniteAge })}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !erreurAge) {
                e.preventDefault();
                rechercheRef.current?.focus();
              }
            }}
          >
            {UNITES.map((u) => (
              <option key={u.v} value={u.v}>
                {u.l}
              </option>
            ))}
          </select>
        </div>
      ) : (
        <div className="ligne-age naissance">
          <label htmlFor="date-naissance" className="sr-only">
            Date de naissance
          </label>
          <input
            id="date-naissance"
            type="date"
            value={profil.age.date_naissance ?? ''}
            aria-invalid={!!erreurVisible}
            aria-describedby={decrit}
            onKeyDown={versConditions}
            onChange={(e) => c.setAge({ date_naissance: e.target.value || null })}
          />
        </div>
      )}
      <p id="age-erreur" className="erreur-champ" role="alert">
        {erreurVisible}
      </p>
      {avertissement && (
        <p id="age-avertissement" className="avertissement-champ">
          <Icone nom="alerte" taille={14} />
          {avertissement}
        </p>
      )}
      <p id="age-aide" className="aide-section">
        {renseigne ? (
          <>
            <strong>{ageDecrit}</strong> {revolus(ageDecrit!)} au {dateLisible(profil.date_reference)}
          </>
        ) : profil.age.mode === 'naissance' ? (
          'Calcul local; la date n’est jamais transmise.'
        ) : (
          'Nombre entier, en unités révolues. Entrée : passer aux conditions.'
        )}
      </p>
      <div className="options-age">
        <button
          type="button"
          className="lien-discret"
          onClick={() => {
            const versNaissance = profil.age.mode === 'age';
            c.setAge({ mode: versNaissance ? 'naissance' : 'age' });
            requestAnimationFrame(() => document.getElementById(versNaissance ? 'date-naissance' : 'age-valeur')?.focus());
          }}
        >
          {profil.age.mode === 'age' ? 'Saisir la date de naissance' : 'Saisir l’âge en nombre'}
        </button>
        <details className="date-reference avec-chevron">
          <summary>
            <span className="lien-discret">Date de référence</span>
          </summary>
          <label htmlFor="date-reference">Âge calculé au</label>
          <input
            id="date-reference"
            type="date"
            value={profil.date_reference}
            onChange={(e) => e.target.value && c.setDateReference(e.target.value)}
          />
        </details>
      </div>
    </section>
  );
}

/** Élément précisé : libellé, Présent / Absent compact, retrait. */
function PuceConcept({
  libelle,
  categorie,
  etat,
  onChange,
}: {
  libelle: string;
  categorie: CategorieCondition;
  etat: Etat3;
  onChange: (e: Etat3) => void;
}) {
  const nom = useId();
  const options: { v: Etat3; l: string }[] = [
    { v: 'present', l: 'Présent' },
    { v: 'absent', l: 'Absent' },
  ];
  return (
    <li className={`puce-profil etat-${etat}`}>
      <PastilleCategorie nom={categorie} />
      <span className="puce-libelle" id={`${nom}-l`}>
        {libelle}
      </span>
      <div className="bascule-etat" role="radiogroup" aria-labelledby={`${nom}-l`}>
        {options.map((o) => (
          <label key={o.v} className={etat === o.v ? 'choisi' : undefined}>
            <input type="radio" name={nom} value={o.v} checked={etat === o.v} onChange={() => onChange(o.v)} />
            {etat === o.v && <Icone nom={o.v === 'present' ? 'coche' : 'moins'} taille={14} />}
            {o.l}
          </label>
        ))}
      </div>
      <button type="button" className="retirer" onClick={() => onChange('inconnu')} aria-label={`Retirer : ${libelle}`} title="Retirer du profil">
        <Icone nom="fermer" taille={16} />
      </button>
    </li>
  );
}

function ChoixDemo() {
  const c = useConsultation();
  const groupes = [...new Set(PROFILS_DEMO.map((p) => p.groupe))];
  const demo = useDemoEffectif();
  const actif = PROFILS_DEMO.find((p) => p.libelle === demo);
  return (
    <div className="demo">
      <label htmlFor="profil-demo">
        <Icone nom="essai" taille={16} />
        Profil fictif
      </label>
      <select
        id="profil-demo"
        value={actif?.id ?? ''}
        aria-describedby="demo-aide"
        onChange={(e) => {
          const p = PROFILS_DEMO.find((x) => x.id === e.target.value);
          if (p) c.chargerDemo(p.libelle, p.profil);
        }}
      >
        <option value="">Choisir (active le mode d’essai)</option>
        {groupes.map((g) => (
          <optgroup key={g} label={g}>
            {PROFILS_DEMO.filter((p) => p.groupe === g).map((p) => (
              <option key={p.id} value={p.id}>
                {p.libelle}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
      <p id="demo-aide" className="aide-section">
        {actif ? <>À observer : {actif.aEssayer}</> : 'Démonstration seulement; aucune donnée réelle.'}
      </p>
    </div>
  );
}

/** Sélecteur avec recherche (combobox accessible au clavier). Entrée = Présent. */
function SelecteurConcepts({
  voc,
  entree,
  onAjout,
}: {
  voc: Vocabulaire;
  entree: React.RefObject<HTMLInputElement | null>;
  onAjout: (libelle: string) => void;
}) {
  const c = useConsultation();
  const [texte, setTexte] = useState('');
  const [actif, setActif] = useState(0);
  const [ouvert, setOuvert] = useState(false);
  const saisie = texte.trim();
  const suggestions = useMemo(() => (saisie ? rechercherConcepts(voc.concepts, saisie).slice(0, 12) : []), [voc, saisie]);
  const choisir = (concept: Concept) => {
    c.setConcept(concept.id, 'present');
    onAjout(concept.libelle);
    setTexte('');
    setOuvert(false);
    entree.current?.focus();
  };
  const clavier = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!saisie) return;
      // Liste fermée : ↓ la rouvre sur la première suggestion, sans en sauter une.
      if (!ouvert) {
        setOuvert(true);
        setActif(0);
      } else setActif((a) => Math.max(0, Math.min(a + 1, suggestions.length - 1)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActif((a) => Math.max(a - 1, 0));
    } else if (e.key === 'Enter') {
      if (!saisie) {
        // Champ vide : Entrée mène aux résultats (onglet actif), comme Entrée dans l’âge mène ici.
        e.preventDefault();
        allerAuxResultats();
        return;
      }
      // Liste ouverte : suggestion active; liste fermée (Échap, retour dans le champ) : première suggestion.
      const choix = ouvert ? suggestions[actif] : suggestions[0];
      if (choix) {
        e.preventDefault();
        choisir(choix);
      }
    } else if (e.key === 'Escape') {
      if (ouvert) setOuvert(false);
      else setTexte('');
    }
  };
  return (
    <div className="combobox">
      <div className="champ-recherche">
        <Icone nom="recherche" taille={18} className="loupe" />
        <input
          id="recherche-concept"
          ref={entree}
          type="text"
          role="combobox"
          autoComplete="off"
          aria-autocomplete="list"
          aria-expanded={ouvert && !!saisie}
          aria-controls="liste-concepts"
          aria-activedescendant={ouvert && suggestions[actif] ? `concept-${suggestions[actif].id}` : undefined}
          aria-describedby="aide-concept"
          placeholder="Chercher : diabète, dialyse, RPA…"
          value={texte}
          onChange={(e) => {
            setTexte(e.target.value);
            setActif(0);
            setOuvert(!!e.target.value.trim());
          }}
          onKeyDown={clavier}
          onBlur={() => setTimeout(() => setOuvert(false), 150)}
        />
        {ouvert && saisie && (
          <ul id="liste-concepts" role="listbox" className="suggestions" aria-label="Suggestions">
            {suggestions.length === 0 && (
              <li className="vide" role="option" aria-selected={false} aria-disabled="true">
                Aucun terme du vocabulaire ne correspond. Essayer la recherche dans le texte du PIQ.
              </li>
            )}
            {suggestions.map((s, i) => (
              <li
                key={s.id}
                id={`concept-${s.id}`}
                role="option"
                aria-selected={i === actif}
                className={i === actif ? 'actif' : undefined}
                onMouseDown={(e) => {
                  e.preventDefault();
                  choisir(s);
                }}
              >
                <span className="libelle-suggestion">{s.libelle}</span>
                <span className="groupe-suggestion">
                  {s.groupe}
                  {s.parents?.length ? ` · précise : ${s.parents.map((p) => voc.libelle(p)).join(', ')}` : ''}
                  {c.profil.concepts[s.id] ? ' · déjà précisé' : ''}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <p id="aide-concept" className="aide-section aide-clavier">
        <Icone nom="entree" taille={14} />
        <span>Entrée : ajouter comme « présent » · champ vide : aller aux résultats</span>
      </p>
    </div>
  );
}

/** Parcours des listes du PIQ avec cases à cocher et « Aucune des conditions de cette liste ». */
function ParcourirListes({ voc, annoncer }: { voc: Vocabulaire; annoncer: (t: string) => void }) {
  const c = useConsultation();
  // Cases rendues à la première ouverture seulement (allège chaque recalcul).
  const [ouverts, setOuverts] = useState<Set<string>>(() => new Set());
  return (
    <div className="listes">
      <p className="sur-titre" id="titre-parcourir">
        Parcourir les listes
      </p>
      <ul className="listes-groupes" aria-labelledby="titre-parcourir">
        {GROUPES_LISTES.map((g, i) => {
          const items = voc.concepts.filter((x) => x.groupe === g);
          if (!items.length) return null;
          const etats = items.map((x) => voc.resoudre(x.id, c.profil.concepts).etat);
          const nPresents = etats.filter((e) => e === 'present').length;
          const nAbsents = etats.filter((e) => e === 'absent').length;
          const aucune = () => {
            // Seulement les éléments encore inconnus : un élément déduit (présent par un élément plus précis, ou absent par
            // un élément plus général) n’est jamais contredit.
            const maj: Record<string, Etat3> = {};
            for (const x of items) if (voc.resoudre(x.id, c.profil.concepts).etat === 'inconnu') maj[x.id] = 'absent';
            c.setConcepts(maj);
            const n = Object.keys(maj).length;
            annoncer(`${n} élément${n > 1 ? 's' : ''} marqué${n > 1 ? 's' : ''} absent${n > 1 ? 's' : ''}.`);
          };
          return (
            <li key={g}>
              <details
                className="avec-chevron liste-groupe"
                onToggle={(e) => {
                  const o = e.currentTarget.open;
                  if (o && !ouverts.has(g)) setOuverts((s) => new Set(s).add(g));
                }}
              >
                <summary>
                  <span className="nom-liste">{g}</span>
                  <span className="meta-liste">
                    {nPresents > 0 && <span className="marque-present">{nPresents} présent{nPresents > 1 ? 's' : ''}</span>}
                    {nAbsents > 0 && <span className="marque-absent">{nAbsents} absent{nAbsents > 1 ? 's' : ''}</span>}
                    <span className="total">
                      {items.length}
                      <span className="sr-only"> éléments</span>
                    </span>
                  </span>
                </summary>
                {ouverts.has(g) && <ul className="liste-cases">
                  {items.map((x) => {
                    const r = voc.resoudre(x.id, c.profil.concepts);
                    const decocher = () => {
                      if (c.profil.concepts[x.id]) {
                        c.retirerConcept(x.id);
                        annoncer(`${x.libelle} : retiré du profil.`);
                        return;
                      }
                      // Coché par déduction : décocher retire les éléments plus précis qui l’entraînent.
                      const sources = voc.descendants(x.id).filter((d) => c.profil.concepts[d] === 'present');
                      sources.forEach((d) => c.retirerConcept(d));
                      annoncer(`${sources.map((d) => voc.libelle(d)).join(', ')} : retiré du profil (entraînait « ${x.libelle} »).`);
                    };
                    const idAide = `deduit-${x.id}`;
                    return (
                      <li key={x.id} className={`etat-${r.etat}`}>
                        <label>
                          <input
                            type="checkbox"
                            checked={r.etat === 'present'}
                            aria-describedby={r.par ? idAide : undefined}
                            onChange={(e) => (e.target.checked ? c.setConcept(x.id, 'present') : decocher())}
                          />
                          <span>
                            {x.libelle}
                            {r.etat === 'absent' && <span className="etiquette-absent">Absent</span>}
                            {r.par && (
                              <span className="deduit-de" id={idAide}>
                                {' '}
                                (déduit de : {voc.libelle(r.par)}
                                {r.etat === 'present' ? ' — décocher retire cet élément' : ''})
                              </span>
                            )}
                          </span>
                        </label>
                      </li>
                    );
                  })}
                </ul>}
                <div className="action-liste">
                  <button type="button" className="bouton-discret" onClick={aucune} aria-describedby={`aide-aucune-${i}`}>
                    Aucune des conditions de cette liste
                  </button>
                  <p className="aide-section" id={`aide-aucune-${i}`}>
                    Marque « absent » les éléments non encore précisés (ni cochés, ni déduits).
                  </p>
                </div>
              </details>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function resumeProfil(voc: Vocabulaire, concepts: Record<string, Etat3>, ageDecrit: string | null, dateRef: string): string {
  const parties: string[] = [];
  parties.push(ageDecrit ? `${ageDecrit} au ${dateLisible(dateRef)}` : 'âge non saisi');
  const presents = Object.entries(concepts).filter(([, e]) => e === 'present').map(([id]) => voc.libelle(id));
  const absents = Object.entries(concepts).filter(([, e]) => e === 'absent').length;
  if (presents.length) parties.push(presents.join(' · '));
  if (absents) parties.push(`${absents} élément(s) absent(s)`);
  return parties.join(' — ');
}

/** Focus sur l’onglet actif des résultats (évite de traverser tout le profil au clavier). */
export function allerAuxResultats() {
  const onglet = document.querySelector<HTMLElement>('.onglets-vues [role="tab"][aria-selected="true"]');
  const cible = onglet && onglet.getClientRects().length ? onglet : document.getElementById('colonne-resultats');
  cible?.scrollIntoView({ block: 'nearest' });
  cible?.focus({ preventScroll: true });
}

/** Conditions fréquentes, en puces compactes sous la recherche : toujours accessibles après la saisie de l’âge. */
function RaccourcisProfil({ voc, onAjout }: { voc: Vocabulaire; onAjout: (l: string) => void }) {
  const c = useConsultation();
  const liste = RACCOURCIS.filter((r) => voc.parId.has(r.id));
  return (
    <div className="raccourcis-profil">
      <p className="sur-titre" id="titre-raccourcis-profil">
        Conditions fréquentes
      </p>
      <ul aria-labelledby="titre-raccourcis-profil">
        {liste.map((r) => (
          <li key={r.id}>
            <button
              type="button"
              className="raccourci-compact"
              title={voc.libelle(r.id)}
              onClick={() => {
                c.setConcept(r.id, 'present');
                onAjout(voc.libelle(r.id));
              }}
            >
              <Icone nom={categorieConcept(voc, r.id)} taille={16} className="picto" />
              {r.court}
              <Icone nom="ajouter" taille={14} className="icone-ajout" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
