import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';
import type { Concept, Etat3, Profil, SaisieAge as Saisie, UniteAge } from '../contrat/types';
import { decrireAge, intervalleNaissance } from '../moteur/age';
import { Vocabulaire } from '../moteur/logique';
import { Link } from 'react-router-dom';
import { informationsConditions, rechercherConcepts, type InformationRecherche } from '../moteur/recherche';
import { useDonnees } from '../etat/donnees';
import { pucesRapides } from '../moteur/questionnaire';
import { aujourdhuiQuebec, profilVide, useConsultation } from '../etat/consultation';
import { PROFILS_DEMO } from '../demo/profils';
import { Icone, type NomIcone } from './icones/Icone';

/* ------------------------------------------------------------------ */
/* Utilitaires partagés (exports conservés pour les autres pages)       */
/* ------------------------------------------------------------------ */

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

/** Date AAAA-MM-JJ affichée en toutes lettres (ex. 7 décembre 2026, 1er mars 2025). Présentation seulement. */
export function dateLisible(iso: string): string {
  const d = new Date(`${iso}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('fr-CA', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
    .format(d)
    .replace(/^1 /, '1er ');
}

/** Date AAAA-MM-JJ abrégée (ex. 7 déc. 2026). Présentation seulement. */
export function dateCourte(iso: string): string {
  const d = new Date(`${iso}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('fr-CA', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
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
  { id: 'chsld', court: 'Réside en CHSLD (usager)' },
  { id: 'travailleur_sante', court: 'Travaille en santé ou en CHSLD' },
];

/**
 * Libellé du profil fictif seulement tant que le profil n’a pas été modifié depuis son chargement :
 * dès qu’un âge, une date ou une condition change, le profil n’est plus « le » profil fictif.
 * Les réponses déduites de l’âge (ajoutées automatiquement) ne comptent pas comme une modification.
 */
export function useDemoEffectif(): string | null {
  const { demo, profil, deduites } = useConsultation();
  return useMemo(() => {
    if (!demo) return null;
    const d = PROFILS_DEMO.find((p) => p.libelle === demo);
    if (!d) return null;
    const attendu: Profil = { ...profilVide(), ...d.profil, date_reference: d.profil.date_reference ?? aujourdhuiQuebec() };
    const memeAge = (a: Saisie, b: Saisie) =>
      a.mode === b.mode && (a.mode === 'age' ? a.valeur === b.valeur && a.unite === b.unite : a.date_naissance === b.date_naissance);
    const ca = Object.entries(attendu.concepts);
    const donnes = Object.entries(profil.concepts).filter(([k, v]) => deduites[k] !== v || k in attendu.concepts);
    const memesConcepts = ca.length === donnes.length && ca.every(([k, v]) => profil.concepts[k] === v);
    return memeAge({ ...profilVide().age, ...attendu.age }, profil.age) && memesConcepts && attendu.date_reference === profil.date_reference ? demo : null;
  }, [demo, profil, deduites]);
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

export function resumeProfil(voc: Vocabulaire, concepts: Record<string, Etat3>, ageDecrit: string | null, dateRef: string): string {
  const parties: string[] = [];
  parties.push(ageDecrit ? `${ageDecrit} au ${dateLisible(dateRef)}` : 'âge non saisi');
  const presents = Object.entries(concepts).filter(([, e]) => e === 'present').map(([id]) => voc.libelle(id));
  const absents = Object.entries(concepts).filter(([, e]) => e === 'absent').length;
  if (presents.length) parties.push(presents.join(' · '));
  if (absents) parties.push(`${absents} élément(s) absent(s)`);
  return parties.join(' — ');
}

/** Focus sur l’onglet actif des résultats (évite de traverser tout l’écran au clavier). */
export function allerAuxResultats() {
  const onglet = document.querySelector<HTMLElement>('.onglets-vues [role="tab"][aria-selected="true"]');
  const cible = onglet && onglet.getClientRects().length ? onglet : document.getElementById('colonne-resultats');
  cible?.scrollIntoView({ block: 'nearest' });
  cible?.focus({ preventScroll: true });
}

/* ------------------------------------------------------------------ */
/* Puces rapides : libellés en langage clair                           */
/* ------------------------------------------------------------------ */

/** Libellé clair, précision et pictogramme des puces rapides (le moteur fournit la liste adaptée à l’âge). */
export const PUCES_CLAIRES: Record<string, { libelle: string; precision?: string; icone: NomIcone }> = {
  grossesse: { libelle: 'Enceinte', icone: 'grossesse' },
  naissance_moins_37_semaines: { libelle: 'Né prématurément', precision: 'avant 37 semaines', icone: 'nouveau-ne' },
  travailleur_sante: { libelle: 'Travaille en santé ou en CHSLD', precision: 'soins, clinique, préposé', icone: 'milieu-travail' },
  voyage_prevu: { libelle: 'Voyage prévu', precision: 'hors du Canada', icone: 'voyage' },
  maladie_chronique: { libelle: 'Maladie chronique', precision: 'cœur, poumons, diabète, reins…', icone: 'maladie-chronique' },
  immunodepression: { libelle: 'Immunité affaiblie', precision: 'immunodépression, traitement', icone: 'immunosuppression' },
  eleve_4e_primaire: { libelle: 'En 4e année du primaire', icone: 'ecole' },
  eleve_3e_secondaire: { libelle: 'En 3e secondaire', icone: 'ecole' },
  milieu_vie_collectif: { libelle: 'Réside en CHSLD ou en RPA', precision: 'ou autre milieu collectif', icone: 'milieu-vie' },
};

/** Libellé court d’un concept pour les résumés (puce claire, sinon libellé du vocabulaire). */
export function libelleCourt(voc: Vocabulaire, id: string): string {
  return PUCES_CLAIRES[id]?.libelle ?? voc.libelle(id);
}

/* ------------------------------------------------------------------ */
/* Étape ① Profil                                                       */
/* ------------------------------------------------------------------ */

export function EtapeProfil({ voc, onContinuer }: { voc: Vocabulaire; onContinuer: () => void }) {
  const c = useConsultation();
  const [annonce, setAnnonce] = useState('');
  const [manque, setManque] = useState<string | null>(null);
  const age = etatAge(c.profil);
  // L’unité est un choix explicite : elle n’est connue du profil qu’une fois choisie.
  const uniteRef = useRef<{ demander: () => void; aUnite: () => boolean; nombreSansUnite: () => boolean }>(null);

  const puces = useMemo(() => (age.valide ? pucesRapides(c.profil, voc, 6) : []), [age.valide, c.profil, voc]);

  const continuer = (e?: FormEvent) => {
    e?.preventDefault();
    if (c.profil.age.mode === 'age' && uniteRef.current?.nombreSansUnite()) {
      uniteRef.current.demander();
      return;
    }
    if (!age.valide) {
      setManque(age.invalide ? 'Corrigez l’âge pour continuer.' : 'Indiquez l’âge pour continuer.');
      requestAnimationFrame(() => (document.getElementById('age-valeur') ?? document.getElementById('date-naissance'))?.focus());
      return;
    }
    setManque(null);
    onContinuer();
  };

  const basculer = (id: string) => {
    const actif = c.profil.concepts[id] === 'present';
    c.appliquerReponses({ [id]: actif ? null : 'present' });
    setAnnonce(`${libelleCourt(voc, id)} : ${actif ? 'retiré' : 'ajouté'}.`);
  };

  return (
    <form className="etape etape-profil" onSubmit={continuer} noValidate aria-labelledby="titre-profil">
      <div className="carte-etape">
        <header className="tete-etape">
          <h1 id="titre-profil" className="titre-etape" tabIndex={-1}>
            Qui vaccinez-vous aujourd’hui&nbsp;?
          </h1>
        </header>

        <SaisieAge refUnite={uniteRef} onSaisie={() => setManque(null)} />
        {manque && (
          <p className="manque-age" role="alert">
            {manque}
          </p>
        )}

        {age.valide && puces.length > 0 && (
          <fieldset className="bloc-puces">
            <legend className="titre-bloc">
              Une situation particulière&nbsp;? <span className="facultatif">Facultatif</span>
            </legend>
            <ul className="tuiles-puces">
              {puces.map((p) => {
                const claire = PUCES_CLAIRES[p.concept];
                const actif = c.profil.concepts[p.concept] === 'present';
                return (
                  <li key={p.concept}>
                    <button type="button" className="tuile-puce" aria-pressed={actif} onClick={() => basculer(p.concept)}>
                      <span className="picto-puce" aria-hidden="true">
                        <Icone nom={claire?.icone ?? categorieConcept(voc, p.concept)} taille={22} />
                      </span>
                      <span className="texte-puce">
                        <span className="libelle-puce">{claire?.libelle ?? p.libelle}</span>
                        {claire?.precision && <span className="precision-puce">{claire.precision}</span>}
                      </span>
                      <span className="coche-puce" aria-hidden="true">
                        <Icone nom={actif ? 'coche' : 'ajouter'} taille={16} epaisseur={2.2} />
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </fieldset>
        )}

        <div className="pied-etape">
          <button type="submit" className="bouton bouton-principal">
            Continuer
            <Icone nom="fleche-droite" taille={18} />
          </button>
          <ChoixExemple />
        </div>
      </div>
      <p className="mention-confidentialite">
        <Icone nom="cadenas" taille={14} />
        Anonyme : rien n’est conservé ni transmis.
      </p>
      <p className="sr-only" role="status" aria-live="polite">
        {annonce}
      </p>
    </form>
  );
}

/** Âge à partir duquel un avertissement (non bloquant) invite à vérifier la saisie. */
const PLAUSIBLE_ANS = 120;
const EN_ANS: Record<UniteAge, number> = { jours: 365.25, semaines: 365.25 / 7, mois: 12, ans: 1 };

const UNITES: { v: UniteAge; l: string; un: string }[] = [
  { v: 'ans', l: 'ans', un: 'an' },
  { v: 'mois', l: 'mois', un: 'mois' },
  { v: 'semaines', l: 'semaines', un: 'semaine' },
  { v: 'jours', l: 'jours', un: 'jour' },
];

const SUFFIXES: [RegExp, UniteAge][] = [
  [/^(a|an|ans)$/, 'ans'],
  [/^(m|mo|mois)$/, 'mois'],
  [/^(s|sem|sems|semaine|semaines)$/, 'semaines'],
  [/^(j|jr|jrs|jour|jours)$/, 'jours'],
];

/**
 * Lecture explicite de la saisie : nombre entier, suivi au besoin d’une unité écrite (« 30 ans », « 2 m »,
 * « 6 sem »). La virgule et le point sont refusés, jamais ignorés.
 */
function lireAge(texte: string): { valeur: number | null; unite?: UniteAge; erreur: string | null } {
  const t = texte.trim().toLowerCase();
  if (!t) return { valeur: null, erreur: null };
  if (/^\d+$/.test(t)) return { valeur: Number(t), erreur: null };
  const m = /^(\d+)\s*([a-zé]+)\.?$/.exec(t);
  if (m) {
    const u = SUFFIXES.find(([re]) => re.test(m[2]))?.[1];
    if (u) return { valeur: Number(m[1]), unite: u, erreur: null };
  }
  if (/^\d*[.,]\d*/.test(t)) return { valeur: Number.NaN, erreur: 'Entrez un nombre entier (ex. 6 mois, et non 6,5 ans).' };
  if (/^-/.test(t)) return { valeur: Number.NaN, erreur: 'L’âge ne peut pas être négatif.' };
  return { valeur: Number.NaN, erreur: 'Entrez l’âge en chiffres (ex. 65).' };
}

/** Âge : grand champ + unité choisie explicitement (ans / mois / semaines / jours), ou date de naissance. */
export function SaisieAge({
  refUnite,
  onSaisie,
}: {
  refUnite: React.RefObject<{ demander: () => void; aUnite: () => boolean; nombreSansUnite: () => boolean } | null>;
  onSaisie: () => void;
}) {
  const c = useConsultation();
  const { profil } = c;
  const [texte, setTexte] = useState(profil.age.valeur === null || Number.isNaN(profil.age.valeur) ? '' : String(profil.age.valeur));
  // Aucune unité par défaut : connue seulement si un âge est déjà dans le profil (retour à l’étape, exemple chargé).
  const [unite, setUnite] = useState<UniteAge | null>(profil.age.valeur !== null && !Number.isNaN(profil.age.valeur) ? profil.age.unite : null);
  const [demande, setDemande] = useState(false);
  const [montrer, setMontrer] = useState(false);
  const minuterie = useRef<number | undefined>(undefined);
  const groupeUnite = useRef<HTMLDivElement>(null);

  // Âge changé ailleurs (exemple chargé) : resynchroniser le texte et l’unité.
  useEffect(() => {
    const v = profil.age.valeur;
    if (v === null || Number.isNaN(v)) return;
    if (!Object.is(lireAge(texte).valeur, v)) setTexte(String(v));
    setUnite(profil.age.unite);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profil.age.valeur, profil.age.unite]);
  useEffect(() => () => window.clearTimeout(minuterie.current), []);

  const lu = lireAge(texte);
  const nombreValide = lu.valeur !== null && !Number.isNaN(lu.valeur);
  refUnite.current = {
    aUnite: () => unite !== null,
    nombreSansUnite: () => nombreValide && unite === null,
    demander: () => {
      setDemande(true);
      requestAnimationFrame(() => groupeUnite.current?.querySelector<HTMLInputElement>('input')?.focus());
    },
  };

  const ivAge = intervalleNaissance(profil.age, profil.date_reference);
  const erreurMoteur = ivAge && 'erreur' in ivAge ? ivAge.erreur : null;
  const naissanceVide = profil.age.mode === 'naissance' && !profil.age.date_naissance && profil.age.valeur !== null;
  const erreurAge =
    profil.age.mode === 'age'
      ? (lu.erreur ?? (unite ? erreurMoteur : null))
      : (erreurMoteur ?? (naissanceVide ? 'Saisissez la date de naissance, ou revenez à l’âge en nombre.' : null));
  const erreurVisible = erreurAge && (montrer || profil.age.mode === 'naissance') ? erreurAge : null;
  const ageDecrit = decrireAge(profil.age, profil.date_reference);
  const enAns = profil.age.mode === 'age' && nombreValide && unite ? lu.valeur! / EN_ANS[unite] : 0;
  const avertissement = enAns > PLAUSIBLE_ANS ? `Plus de ${PLAUSIBLE_ANS} ans : vérifiez la valeur et l’unité.` : null;
  const questionUnite = profil.age.mode === 'age' && nombreValide && unite === null;
  const decrit = [erreurVisible && 'age-erreur', avertissement && 'age-avertissement', questionUnite && 'age-question-unite'].filter(Boolean).join(' ');

  const changer = (t: string) => {
    setTexte(t);
    setMontrer(false);
    onSaisie();
    window.clearTimeout(minuterie.current);
    minuterie.current = window.setTimeout(() => setMontrer(true), 800);
    const l = lireAge(t);
    const u = l.unite ?? unite;
    if (l.unite) {
      setUnite(l.unite);
      setDemande(false);
    }
    // Tant que l’unité n’est pas choisie, l’âge n’entre pas dans le profil (aucune unité par défaut).
    c.setAge(u ? { valeur: l.valeur, unite: u } : { valeur: l.valeur !== null && Number.isNaN(l.valeur) ? l.valeur : null });
  };
  const choisirUnite = (u: UniteAge) => {
    setUnite(u);
    setDemande(false);
    onSaisie();
    c.setAge({ valeur: lu.valeur, unite: u });
  };
  const n = nombreValide ? lu.valeur! : null;

  return (
    <div className="bloc-age">
      {profil.age.mode === 'age' ? (
        <>
          <label htmlFor="age-valeur" className="titre-bloc">
            Âge
          </label>
          <div className="ligne-age">
            <input
              id="age-valeur"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              spellCheck={false}
              placeholder="ex. 30"
              value={texte}
              aria-invalid={!!erreurVisible}
              aria-describedby={decrit || undefined}
              onBlur={() => texte && setMontrer(true)}
              onChange={(e) => changer(e.target.value)}
            />
            <div
              ref={groupeUnite}
              className={`segments-unite${demande ? ' a-choisir' : ''}`}
              role="radiogroup"
              aria-label="Unité de l’âge"
              aria-describedby={questionUnite ? 'age-question-unite' : undefined}
            >
              {UNITES.map((u) => (
                <label key={u.v} className={`segment${unite === u.v ? ' choisi' : ''}`}>
                  <input type="radio" name="age-unite" value={u.v} checked={unite === u.v} onChange={() => choisirUnite(u.v)} />
                  {n === 1 ? u.un : u.l}
                </label>
              ))}
            </div>
          </div>
          {questionUnite && (
            <p id="age-question-unite" className={`question-unite${demande ? ' insistante' : ''}`} role={demande ? 'alert' : undefined}>
              <Icone nom="question" taille={16} />
              {n} {n === 1 ? 'an' : 'ans'} ou {n} mois&nbsp;? Choisissez l’unité.
            </p>
          )}
        </>
      ) : (
        <>
          <label htmlFor="date-naissance" className="titre-bloc">
            Date de naissance
          </label>
          <div className="ligne-age naissance">
            <input
              id="date-naissance"
              type="date"
              value={profil.age.date_naissance ?? ''}
              aria-invalid={!!erreurVisible}
              aria-describedby={decrit || undefined}
              onChange={(e) => {
                onSaisie();
                c.setAge({ date_naissance: e.target.value || null });
              }}
            />
          </div>
          {ageDecrit && !erreurAge && (
            <p className="age-calcule">
              {ageDecrit} {revolus(ageDecrit)} au {dateLisible(profil.date_reference)}
            </p>
          )}
        </>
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
      <div className="options-age">
        <button
          type="button"
          className="lien-discret"
          onClick={() => {
            const versNaissance = profil.age.mode === 'age';
            c.setAge(versNaissance ? { mode: 'naissance' } : { mode: 'age', ...(unite ? { unite } : {}) });
            requestAnimationFrame(() => document.getElementById(versNaissance ? 'date-naissance' : 'age-valeur')?.focus());
          }}
        >
          {profil.age.mode === 'age' ? 'Saisir la date de naissance' : 'Saisir l’âge en nombre'}
        </button>
        {profil.age.mode === 'naissance' && (
          <details className="date-reference">
            <summary className="lien-discret">Calculer l’âge à une autre date</summary>
            <label htmlFor="date-reference">Âge calculé au</label>
            <input
              id="date-reference"
              type="date"
              value={profil.date_reference}
              onChange={(e) => e.target.value && c.setDateReference(e.target.value)}
            />
          </details>
        )}
      </div>
    </div>
  );
}

/**
 * « Essayer avec un exemple » : lien discret qui ouvre la liste des profils fictifs (menu natif).
 * Charger un exemple mène directement au résultat.
 */
export function ChoixExemple({ onCharge, compact }: { onCharge?: () => void; compact?: boolean }) {
  const c = useConsultation();
  const groupes = [...new Set(PROFILS_DEMO.map((p) => p.groupe))];
  const demo = useDemoEffectif();
  const actif = PROFILS_DEMO.find((p) => p.libelle === demo);
  return (
    <div className={`choix-exemple${compact ? ' compact' : ''}`}>
      <Icone nom="profil-fictif" taille={16} />
      <label htmlFor="profil-demo" className="libelle-exemple">
        {actif ? (compact ? 'Exemple' : 'Autre exemple') : 'Essayer avec un exemple'}
      </label>
      <select
        id="profil-demo"
        value={actif?.id ?? ''}
        onChange={(e) => {
          const p = PROFILS_DEMO.find((x) => x.id === e.target.value);
          if (!p) return;
          c.chargerDemo(p.libelle, p.profil);
          c.setEtape('resultat');
          onCharge?.();
        }}
      >
        <option value="">{actif ? actif.libelle : 'Choisir un profil fictif…'}</option>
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
      <Icone nom="chevron-bas" taille={14} className="chevron-exemple" />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Recherche d’une condition (combobox accessible)                     */
/* ------------------------------------------------------------------ */

/** Sélecteur avec recherche (combobox accessible au clavier). Entrée = ajoute comme présent. */
export function SelecteurConcepts({
  voc,
  entree,
  onAjout,
  placeholder = 'Chercher : asthme, dialyse, RPA…',
  decritPar,
}: {
  voc: Vocabulaire;
  entree?: React.RefObject<HTMLInputElement | null>;
  onAjout: (concept: Concept) => void;
  placeholder?: string;
  decritPar?: string;
}) {
  const c = useConsultation();
  const interne = useRef<HTMLInputElement>(null);
  const champ = entree ?? interne;
  const [texte, setTexte] = useState('');
  const [actif, setActif] = useState(0);
  const [ouvert, setOuvert] = useState(false);
  const saisie = texte.trim();
  const suggestions = useMemo(() => (saisie ? rechercherConcepts(voc.concepts, saisie).slice(0, 12) : []), [voc, saisie]);
  // Informations (ex. tabac, zona, pas de carnet) : ce ne sont pas des conditions cochables.
  const infos = useMemo(() => (saisie ? informationsConditions(saisie) : []), [saisie]);
  const choisir = (concept: Concept) => {
    c.setConcept(concept.id, 'present');
    onAjout(concept);
    setTexte('');
    setOuvert(false);
    champ.current?.focus();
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
      if (!saisie) return;
      // Liste ouverte : suggestion active; liste fermée (Échap, retour dans le champ) : première suggestion.
      const choix = ouvert ? suggestions[actif] : suggestions[0];
      e.preventDefault();
      if (choix) choisir(choix);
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
          ref={champ}
          type="text"
          role="combobox"
          autoComplete="off"
          aria-autocomplete="list"
          aria-expanded={ouvert && !!saisie}
          aria-controls="liste-concepts"
          aria-activedescendant={ouvert && suggestions[actif] ? `concept-${suggestions[actif].id}` : undefined}
          aria-describedby={decritPar}
          placeholder={placeholder}
          value={texte}
          onChange={(e) => {
            setTexte(e.target.value);
            setActif(0);
            setOuvert(!!e.target.value.trim());
          }}
          onFocus={(e) => e.currentTarget.select()}
          onKeyDown={clavier}
          onBlur={() => setTimeout(() => setOuvert(false), 150)}
        />
        {ouvert && saisie && (suggestions.length > 0 || infos.length === 0) && (
          <ul id="liste-concepts" role="listbox" className="suggestions" aria-label="Suggestions">
            {suggestions.length === 0 && (
              <li className="vide" role="option" aria-selected={false} aria-disabled="true">
                Aucune condition ne correspond. Essayez un autre mot, ou la Recherche dans le PIQ (menu du haut).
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
                {(s.parents?.length || c.profil.concepts[s.id]) && (
                  <span className="groupe-suggestion">
                    {s.parents?.length ? `précise : ${s.parents.map((p) => voc.libelle(p)).join(', ')}` : ''}
                    {c.profil.concepts[s.id] ? `${s.parents?.length ? ' · ' : ''}déjà répondu` : ''}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="infos-condition" aria-live="polite">
        {infos.map((x) => (
          <InformationCondition key={x.id} info={x} />
        ))}
      </div>
    </div>
  );
}

/** Fiche dont la page contient ce passage (« piq-vaccins__hb-vaccin-…~18 » → HB), pour nommer la référence. */
function useFichePassage(passageId: string | null) {
  const { donnees } = useDonnees();
  if (!passageId || !donnees) return null;
  const slug = passageId.split('__')[1]?.split('~')[0];
  return (slug && donnees.fiches.find((f) => f.url.replace(/\/+$/, '').endsWith(`/${slug}`))) || null;
}

/** Information de recherche (pas une condition) : texte, extrait du PIQ cité, action proposée. */
function InformationCondition({ info }: { info: InformationRecherche }) {
  const c = useConsultation();
  const { donnees } = useDonnees();
  const fiche = useFichePassage(info.citation?.passage_id ?? null);
  const action = info.action;
  const ficheAction = action?.type === 'ajouter_vaccin' ? donnees?.ficheParId.get(action.fiche) : undefined;
  const dejaFait =
    action?.type === 'ajouter_vaccin' ? c.ajoutsPlan.includes(action.fiche) : action?.type === 'historique_inconnu' ? c.historiqueInconnu : false;
  return (
    <div className="info-condition" role="note">
      <p className="titre-info-condition">
        <Icone nom="info" taille={16} />
        {info.titre}
      </p>
      <p className="texte-info-condition">{info.texte}</p>
      {info.citation && (
        <figure className="citation-info-condition">
          <blockquote>« {info.citation.extrait} »</blockquote>
          <figcaption>
            <Link to={`/passages/${encodeURIComponent(info.citation.passage_id)}`}>
              Texte du PIQ{fiche ? ` : ${fiche.sigle}` : ''}
            </Link>
          </figcaption>
        </figure>
      )}
      {action && (
        <button
          type="button"
          className="bouton secondaire petit"
          disabled={dejaFait}
          onClick={() => {
            if (action.type === 'ajouter_vaccin') c.ajouterAuPlan(action.fiche);
            else c.setHistoriqueInconnu(true);
          }}
        >
          <Icone nom={dejaFait ? 'coche' : 'ajouter'} taille={14} />
          {action.type === 'ajouter_vaccin'
            ? dejaFait
              ? `${ficheAction?.sigle ?? action.fiche} ajouté au plan`
              : `Ajouter ${ficheAction?.sigle ?? action.fiche} au plan`
            : dejaFait
              ? 'Historique vaccinal inconnu : coché'
              : 'Cocher « Pas de carnet ni de preuve »'}
        </button>
      )}
    </div>
  );
}

/** Ligne de profil compacte : âge, puis éléments présents (hors déductions). */
export function ElementsProfil({ voc, max = 3 }: { voc: Vocabulaire; max?: number }): ReactNode {
  const { profil, deduites } = useConsultation();
  const ageDecrit = decrireAge(profil.age, profil.date_reference);
  const presents = Object.entries(profil.concepts)
    .filter(([id, e]) => e === 'present' && deduites[id] !== e)
    // Une ligne courte : on ne répète pas une précision quand son concept général est déjà affiché.
    .filter(([id]) => !(voc.parId.get(id)?.parents ?? []).some((p) => profil.concepts[p] === 'present' && deduites[p] !== 'present'))
    .map(([id]) => libelleCourt(voc, id));
  const visibles = presents.slice(0, max);
  const reste = presents.length - visibles.length;
  return (
    <>
      <span className="resume-age">{ageDecrit ?? 'Âge non saisi'}</span>
      {visibles.map((l) => (
        <span key={l} className="resume-element">
          <span className="sep" aria-hidden="true">
            ·
          </span>{' '}
          {l}
        </span>
      ))}
      {reste > 0 && (
        <span className="resume-element">
          <span className="sep" aria-hidden="true">
            ·
          </span>{' '}
          +{reste}
        </span>
      )}
    </>
  );
}
