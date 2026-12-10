/**
 * Consultation par profil : parcours guidé en trois étapes (plan v5, §3).
 *   ① Profil (âge et puces rapides) → ② Questions (questionnaire adaptatif) → ③ Résultat (plan vaccinal et onglets).
 * L’étape courante vient du contexte (`etape`) : rien dans l’URL ni dans le stockage.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType, type KeyboardEvent as ClavierReact, type ReactNode } from 'react';
import { useConsultation, type EtapeParcours, type VueResultats } from '../etat/consultation';
import { useDonnees, type Donnees } from '../etat/donnees';
import { consulter } from '../moteur/moteur';
import { Vocabulaire } from '../moteur/logique';
import { avecDeductions } from '../moteur/questionnaire';
import { ChoixExemple, ElementsProfil, EtapeProfil, contradictions, etatAge, useDemoEffectif } from '../composants/PanneauProfil';
import { Questionnaire, allerAuxQuestionsSansReponse, useQuestionnaire } from '../composants/Questionnaire';
import { Icone, type NomIcone } from '../composants/icones/Icone';
import { CarteProduit, PanneauResultats } from '../composants/Resultats';
import { DetailsParesseux } from '../composants/communs';
import type { ResultatProduit } from '../contrat/types';
import type { ResultatConsultation } from '../moteur/moteur';
import { VueCalendrier } from '../composants/Calendrier';
import { ActionsSynthese, DocumentSynthese } from '../composants/Synthese';
import { construireSynthese } from '../moteur/synthese';
import { masquerReglesNonValidees, setMasquerReglesNonValidees } from '../composants/preferences';

/* ------------------------------------------------------------------ */
/* Point d’attache du plan vaccinal (lot D : src/composants/Plan.tsx)   */
/* ------------------------------------------------------------------ */

// Chargé s’il existe (contrat : `export function VuePlan()` sans props). Tant qu’il n’existe pas, un repli s’affiche.
const MODULES_PLAN = import.meta.glob<{ VuePlan?: ComponentType }>('../composants/Plan.tsx', { eager: true });
const VuePlanModule = Object.values(MODULES_PLAN)[0]?.VuePlan;

function VuePlan() {
  if (VuePlanModule) return <VuePlanModule />;
  return (
    <section className="plan-attente" aria-labelledby="titre-plan-attente">
      <h2 id="titre-plan-attente">Plan vaccinal</h2>
      <p>Le plan vaccinal sera affiché ici. En attendant, consultez l’onglet Produits.</p>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Résultat du moteur (exporté : utilisé aussi par la page Fiche)       */
/* ------------------------------------------------------------------ */

/** Secondaire : aucun lien avec le profil autre que l’âge (ni critère rempli, ni donnée manquante liée à une condition présente). */
export function estSecondaire(p: ResultatProduit, proches: Set<string> = new Set()): boolean {
  if (p.pistes.length) return false;
  if (p.evaluations.some((e) => e.etat === 'applicable')) return false;
  if (p.evaluations.some((e) => e.manquants.some((m) => proches.has(m.cle)))) return false;
  return p.evaluations.every((e) => e.satisfaits.every((s) => s.cle === 'age'));
}

export function useResultat() {
  const { donnees } = useDonnees();
  const { profil, modeEssai } = useConsultation();
  const voc = useMemo(() => new Vocabulaire(donnees?.regles.concepts ?? []), [donnees]);
  const resultat = useMemo(() => (donnees ? consulter(donnees, profil, { modeEssai }) : null), [donnees, profil, modeEssai]);
  return { donnees, voc, resultat };
}

/* ------------------------------------------------------------------ */
/* Focus et éléments collants                                          */
/* ------------------------------------------------------------------ */

/** Dernier numéro de consultation pour lequel le focus a été placé dans « Âge » (premier rendu, puis chaque « Nouveau profil »). */
let numeroFocalise: number | null = null;

/** Focus dans « Âge » à l’arrivée et après « Nouveau profil », sans voler le premier arrêt du lien d’évitement. */
function useFocusAge(numero: number, actif: boolean) {
  useEffect(() => {
    if (!actif) return;
    const premier = numeroFocalise === null;
    const nouveau = !premier && numeroFocalise !== numero;
    if (!premier && !nouveau) return;
    let essais = 0;
    let id = requestAnimationFrame(placer);
    function placer() {
      const age = document.getElementById('age-valeur') ?? document.getElementById('date-naissance');
      if ((!age || !age.getClientRects().length) && essais++ < 10) {
        id = requestAnimationFrame(placer);
        return;
      }
      numeroFocalise = numero;
      if (!age) return;
      const courant = document.activeElement;
      // Arrivée : seulement si personne n’a encore déplacé le focus (ex. vers le lien d’évitement).
      if (premier && courant && courant !== document.body && courant.id !== 'contenu') return;
      age.focus();
      if (!premier) return;
      // Premier Tab depuis ce focus automatique : aller au lien d’évitement, comme sur une page sans focus initial.
      const evitement = document.querySelector<HTMLElement>('a.lien-evitement, a[href="#contenu"]');
      if (!evitement) return;
      const surTouche = (e: KeyboardEvent) => {
        nettoyer();
        if (e.key === 'Tab' && !e.shiftKey) {
          e.preventDefault();
          evitement.focus();
        }
      };
      const nettoyer = () => {
        age.removeEventListener('keydown', surTouche);
        age.removeEventListener('blur', nettoyer);
      };
      age.addEventListener('keydown', surTouche);
      age.addEventListener('blur', nettoyer);
    }
    return () => cancelAnimationFrame(id);
  }, [numero, actif]);
}

/**
 * Hauteur réelle de la barre collante des résultats écrite dans --hauteur-barre : `scroll-padding-top` en tient
 * compte, et le focus clavier ne passe plus dessous (WCAG 2.4.11).
 */
function useHauteurCollante(etape: EtapeParcours) {
  useEffect(() => {
    const racine = document.documentElement;
    const mesurer = () => {
      const entete = document.querySelector<HTMLElement>('.entete');
      const styleEntete = entete ? getComputedStyle(entete) : null;
      const enteteCollant = !!styleEntete && (styleEntete.position === 'sticky' || styleEntete.position === 'fixed');
      racine.style.setProperty('--entete-collante', `${enteteCollant ? Math.ceil(entete!.getBoundingClientRect().height) : 0}px`);
      const barre = document.querySelector<HTMLElement>('.barre-contexte');
      const collante = !!barre && getComputedStyle(barre).position === 'sticky' && barre.getClientRects().length > 0;
      racine.style.setProperty('--hauteur-barre', `${collante ? Math.ceil(barre!.getBoundingClientRect().height) : 0}px`);
    };
    mesurer();
    const obs = new ResizeObserver(mesurer);
    document.querySelectorAll('.barre-contexte, .entete').forEach((el) => obs.observe(el));
    window.addEventListener('resize', mesurer);
    return () => {
      obs.disconnect();
      window.removeEventListener('resize', mesurer);
      racine.style.removeProperty('--hauteur-barre');
      racine.style.removeProperty('--entete-collante');
    };
  }, [etape]);
}

/* ------------------------------------------------------------------ */
/* Onglet « Plan vaccinal » (hors du type VueResultats du contexte)     */
/* ------------------------------------------------------------------ */

type Onglet = 'plan' | VueResultats;
/** Onglet Plan actif : en mémoire de la session (survit au passage par une fiche), jamais dans l’URL. */
let planActifMemo = true;
function activerPlanParDefaut() {
  planActifMemo = true;
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export function PageProfil() {
  const { donnees, voc, resultat } = useResultat();
  const c = useConsultation();
  useFocusAge(c.numero, c.etape === 'profil');
  useHauteurCollante(c.etape);

  // Nouveau profil : le plan redevient l’onglet par défaut.
  const numeroVu = useRef(c.numero);
  if (numeroVu.current !== c.numero) {
    numeroVu.current = c.numero;
    activerPlanParDefaut();
  }

  // Réponses déduites de l’âge (ex. grossesse impossible à 2 mois) : appliquées automatiquement, retirées si l’âge change.
  const deductions = useMemo(() => avecDeductions(c.profil, voc).deductions, [c.profil, voc]);
  useEffect(() => {
    if (Object.keys(deductions).length) c.appliquerReponses(deductions, { deduites: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deductions]);

  // Changement d’étape : remonter en haut et placer le focus sur le titre de l’étape.
  const etapeVue = useRef(c.etape);
  useEffect(() => {
    if (etapeVue.current === c.etape) return;
    etapeVue.current = c.etape;
    window.scrollTo(0, 0);
    requestAnimationFrame(() => {
      const cible =
        c.etape === 'profil'
          ? (document.getElementById('age-valeur') ?? document.getElementById('date-naissance'))
          : document.getElementById(c.etape === 'questions' ? 'titre-etape' : 'titre-resultat');
      cible?.focus({ preventScroll: true });
    });
  }, [c.etape]);

  if (!donnees || !resultat) return null;
  const aller = (e: EtapeParcours) => {
    if (e === 'resultat') activerPlanParDefaut();
    c.setEtape(e);
  };

  return (
    <div className={`parcours parcours-${c.etape}`} key={c.numero}>
      {c.etape !== 'resultat' && <FilEtapes etape={c.etape} onAller={aller} ageValide={etatAge(c.profil).valide} />}
      {c.etape === 'profil' && <EtapeProfil voc={voc} onContinuer={() => aller('questions')} />}
      {c.etape === 'questions' && (
        <Questionnaire donnees={donnees} voc={voc} onVoirPlan={() => aller('resultat')} onModifierProfil={() => aller('profil')} />
      )}
      {c.etape === 'resultat' && <EtapeResultat donnees={donnees} voc={voc} resultat={resultat} onAller={aller} />}
    </div>
  );
}

const ETAPES: { id: EtapeParcours; libelle: string }[] = [
  { id: 'profil', libelle: 'Profil' },
  { id: 'questions', libelle: 'Questions' },
  { id: 'resultat', libelle: 'Plan vaccinal' },
];

/** Fil des étapes : ① Profil — ② Questions — ③ Plan vaccinal. Les étapes accessibles sont des boutons. */
function FilEtapes({ etape, onAller, ageValide }: { etape: EtapeParcours; onAller: (e: EtapeParcours) => void; ageValide: boolean }) {
  const courant = ETAPES.findIndex((e) => e.id === etape);
  return (
    <nav className="fil-etapes" aria-label="Étapes">
      <ol>
        {ETAPES.map((e, i) => {
          const etat = i < courant ? 'faite' : i === courant ? 'courante' : 'a-venir';
          const accessible = i !== courant && (i < courant || ageValide);
          const contenu = (
            <>
              <span className="numero-etape" aria-hidden="true">
                {etat === 'faite' ? <Icone nom="coche" taille={14} epaisseur={2.4} /> : i + 1}
              </span>
              <span className="libelle-etape">{e.libelle}</span>
              {etat === 'faite' && <span className="sr-only"> (terminée)</span>}
            </>
          );
          return (
            <li key={e.id} className={`etape-fil ${etat}`} aria-current={etat === 'courante' ? 'step' : undefined}>
              {accessible ? (
                <button type="button" className="bouton-etape" onClick={() => onAller(e.id)}>
                  {contenu}
                </button>
              ) : (
                <span className="bouton-etape">{contenu}</span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/* ------------------------------------------------------------------ */
/* Étape ③ Résultat                                                     */
/* ------------------------------------------------------------------ */

function EtapeResultat({
  donnees,
  voc,
  resultat,
  onAller,
}: {
  donnees: Donnees;
  voc: Vocabulaire;
  resultat: ResultatConsultation;
  onAller: (e: EtapeParcours) => void;
}) {
  const c = useConsultation();
  const [complet, setComplet] = useState(true);
  const demoEffectif = useDemoEffectif();
  const [planActif, setPlanActifEtat] = useState(planActifMemo);
  const setPlanActif = (v: boolean) => {
    planActifMemo = v;
    setPlanActifEtat(v);
  };
  // Un autre composant demande un onglet (ex. « Voir dans Produits ») : quitter le plan.
  const vueVue = useRef(c.vue);
  useEffect(() => {
    if (vueVue.current === c.vue) return;
    vueVue.current = c.vue;
    setPlanActif(false);
  }, [c.vue]);
  const onglet: Onglet = planActif ? 'plan' : c.vue;
  const choisir = (o: Onglet) => {
    if (o === 'plan') setPlanActif(true);
    else {
      vueVue.current = o;
      c.setVue(o);
      setPlanActif(false);
    }
  };

  const presents = useMemo(
    () => Object.entries(c.profil.concepts).filter(([, e]) => e === 'present').map(([id]) => id),
    [c.profil.concepts],
  );
  const proches = useMemo(() => new Set(presents.flatMap((id) => [id, ...voc.descendants(id), ...voc.ancetres(id)])), [presents, voc]);
  const { principaux, secondaires } = useMemo(() => {
    const sec = resultat.produits.filter((p) => estSecondaire(p, proches));
    return { principaux: { ...resultat, produits: resultat.produits.filter((p) => !estSecondaire(p, proches)) }, secondaires: sec };
  }, [resultat, proches]);

  // Synthèse construite à la demande (onglet Synthèse, Copier, Exporter) et non à chaque changement du profil.
  const obtenirSynthese = useCallback(
    () => construireSynthese(donnees, principaux, secondaires, c.profil, voc, { modeEssai: c.modeEssai, demo: demoEffectif, proches }),
    [donnees, principaux, secondaires, c.profil, voc, c.modeEssai, demoEffectif, proches],
  );
  const synthese = useMemo(() => (onglet === 'synthese' ? obtenirSynthese() : null), [onglet, obtenirSynthese]);
  const conflits = useMemo(() => contradictions(voc, c.profil.concepts), [voc, c.profil.concepts]);
  const age = etatAge(c.profil);
  const saisi = !age.invalide && (age.valide || Object.keys(c.profil.concepts).length > 0);

  return (
    <div className="etape etape-resultat">
      <h1 id="titre-resultat" className="sr-only" tabIndex={-1}>
        Résultat pour ce profil
      </h1>
      <ResumeCompact voc={voc} donnees={donnees} onAller={onAller} />

      <div className="colonne-resultats" id="colonne-resultats" tabIndex={-1}>
        <div className="barre-contexte">
          <BarreVues onglet={onglet} onChoisir={choisir} nProduits={principaux.produits.length} saisi={saisi}>
            <div className="outils-resultat">
              <MenuOptions />
              {saisi && <ActionsSynthese obtenir={obtenirSynthese} complet={complet} setComplet={setComplet} />}
            </div>
          </BarreVues>
        </div>
        {conflits.length > 0 && (
          <p className="bandeau-contradiction" role="note">
            <Icone nom="alerte" taille={16} />
            <span>
              Des réponses se contredisent ({conflits.length}).{' '}
              <button type="button" className="lien-bouton" onClick={() => onAller('questions')}>
                Corriger dans les questions
              </button>
            </span>
          </p>
        )}
        <div role="tabpanel" id={`vue-${onglet}`} aria-labelledby={`onglet-${onglet}`} className="vue-resultats">
          {age.invalide ? (
            <AgeACorriger onAller={() => onAller('profil')} />
          ) : (
            <>
              {onglet === 'plan' && <VuePlan />}
              {onglet === 'produits' && (
                <>
                  <PanneauResultats donnees={donnees} resultat={principaux} voc={voc} />
                  {secondaires.length > 0 && <Secondaires produits={secondaires} voc={voc} />}
                </>
              )}
              {onglet === 'calendrier' && <VueCalendrier donnees={donnees} resultat={principaux} voc={voc} />}
              {onglet === 'synthese' && (
                <section className="vue-synthese" aria-labelledby="titre-synthese">
                  <h2 id="titre-synthese">Synthèse à copier ou exporter</h2>
                  {saisi && synthese ? (
                    <>
                      <label className="option-complet">
                        <input type="checkbox" checked={complet} onChange={(e) => setComplet(e.target.checked)} />
                        Texte complet des lignes (copie et PDF)
                      </label>
                      <DocumentSynthese s={synthese} complet={complet} />
                    </>
                  ) : (
                    <p className="intro-vue">Saisir un âge ou ajouter une condition pour produire la synthèse.</p>
                  )}
                </section>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/** Résumé compact du profil sur une ligne, avec retour à l’étape voulue. */
function ResumeCompact({ voc, donnees, onAller }: { voc: Vocabulaire; donnees: Donnees; onAller: (e: EtapeParcours) => void }) {
  const c = useConsultation();
  const demo = useDemoEffectif();
  const q = useQuestionnaire(donnees, voc);
  const restantes = q.total - q.repondues;
  const nReponses = Object.entries(c.profil.concepts).filter(([id, e]) => c.deduites[id] !== e).length;
  return (
    <section className="resume-profil" aria-labelledby="titre-profil">
      <h2 id="titre-profil" className="sr-only">
        Profil
      </h2>
      <span className="picto-resume" aria-hidden="true">
        <Icone nom="profil" taille={18} />
      </span>
      <p className="ligne-resume">
        <ElementsProfil voc={voc} />
        {nReponses > 0 && (
          <span className="resume-element discret">
            <span className="sep" aria-hidden="true">
              ·
            </span>{' '}
            {nReponses} réponse{nReponses > 1 ? 's' : ''}
          </span>
        )}
        {c.historiqueInconnu && (
          <span className="resume-element discret">
            <span className="sep" aria-hidden="true">
              ·
            </span>{' '}
            sans carnet
          </span>
        )}
      </p>
      <div className="actions-resume">
        {demo && <ChoixExemple compact />}
        <button
          type="button"
          className="lien-discret"
          onClick={() => {
            if (restantes > 0) allerAuxQuestionsSansReponse();
            onAller('questions');
          }}
        >
          {restantes > 0 ? `${restantes} question${restantes > 1 ? 's' : ''} à préciser` : 'Revoir les questions'}
        </button>
        <MenuOptions classe="options-resume" />
        <button type="button" className="bouton secondaire petit" onClick={() => onAller('profil')}>
          <Icone nom="modifier" taille={16} />
          Modifier
          <span className="sr-only"> le profil</span>
        </button>
      </div>
    </section>
  );
}

/** Menu « Options » : réglage d’affichage des règles non encore validées cliniquement. */
function MenuOptions({ classe = '' }: { classe?: string }) {
  const c = useConsultation();
  const menu = useRef<HTMLDetailsElement>(null);
  // Fermer au clic à l’extérieur et sur Échap.
  useEffect(() => {
    const fermer = (e: Event) => {
      const d = menu.current;
      if (!d?.open) return;
      if (e instanceof KeyboardEvent) {
        if (e.key !== 'Escape') return;
        d.open = false;
        d.querySelector('summary')?.focus();
        return;
      }
      if (!d.contains(e.target as Node)) d.open = false;
    };
    document.addEventListener('mousedown', fermer);
    document.addEventListener('keydown', fermer);
    return () => {
      document.removeEventListener('mousedown', fermer);
      document.removeEventListener('keydown', fermer);
    };
  }, []);
  return (
    <details className={`menu-options ${classe}`.trim()} ref={menu}>
      <summary className="bouton secondaire bouton-options">
        <Icone nom="filtres" taille={18} />
        <span className="texte-options">Options</span>
      </summary>
      <div className="panneau-options">
        <label className="option-menu">
          <input
            type="checkbox"
            checked={!c.modeEssai}
            onChange={(e) => {
              setMasquerReglesNonValidees(e.target.checked);
              c.setModeEssai(!e.target.checked);
            }}
          />
          <span>
            Masquer les règles non encore validées cliniquement
            <span className="aide-option">Les liens marqués ◦ (en cours de validation clinique) disparaissent du plan et des produits.</span>
          </span>
        </label>
      </div>
    </details>
  );
}

/** Âge invalide : aucun résultat, aucune copie ni exportation, et un chemin direct vers le champ. */
function AgeACorriger({ onAller }: { onAller: () => void }) {
  return (
    <section className="etat-vide age-a-corriger" aria-labelledby="titre-age-corriger">
      <span className="icone-vide" aria-hidden="true">
        <Icone nom="alerte" taille={28} />
      </span>
      <h2 id="titre-age-corriger" className="titre-vide">
        Corriger l’âge pour afficher les résultats
      </h2>
      <button type="button" className="bouton secondaire petit" onClick={onAller}>
        <Icone nom="fleche-gauche" taille={16} />
        Corriger l’âge
      </button>
    </section>
  );
}

function Secondaires({ produits, voc }: { produits: ResultatProduit[]; voc: Vocabulaire }) {
  const n = produits.length;
  return (
    <DetailsParesseux
      className="secondaires"
      resume={
        <summary>
          <Icone nom="chevron-bas" taille={18} className="chevron" />
          <span className="titre-secondaires">Autres produits possibles selon l’âge seulement</span>
          <span className="meta-secondaires">
            <span className="compte">
              {n} produit{n > 1 ? 's' : ''}
            </span>
          </span>
        </summary>
      }
    >
      <p className="aide-secondaires">
        Ces produits concordent seulement avec l’âge. Chacun dépend d’un renseignement absent du profil : répondre aux questions pour
        les confirmer ou les écarter.
      </p>
      <div className="corps-secondaires">
        {produits.map((p) => (
          <CarteProduit key={p.fiche.id} resultat={p} voc={voc} />
        ))}
      </div>
    </DetailsParesseux>
  );
}

const VUES: { id: Onglet; libelle: string; icone: NomIcone }[] = [
  { id: 'plan', libelle: 'Plan vaccinal', icone: 'calendrier-dose' },
  { id: 'produits', libelle: 'Produits', icone: 'vaccin' },
  { id: 'calendrier', libelle: 'Calendrier', icone: 'calendrier' },
  { id: 'synthese', libelle: 'Synthèse', icone: 'fiche' },
];

/** Onglets des résultats (état en mémoire, jamais dans l’URL) et outils (Options, Copier, Exporter). */
function BarreVues({
  onglet,
  onChoisir,
  nProduits,
  saisi,
  children,
}: {
  onglet: Onglet;
  onChoisir: (o: Onglet) => void;
  nProduits: number;
  saisi: boolean;
  children?: ReactNode;
}) {
  const auClavier = (e: ClavierReact, i: number) => {
    const suivant = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? VUES.length - 1 : null;
    if (suivant === null) return;
    e.preventDefault();
    const v = VUES[(suivant + VUES.length) % VUES.length];
    onChoisir(v.id);
    requestAnimationFrame(() => document.getElementById(`onglet-${v.id}`)?.focus());
  };
  return (
    <div className="barre-vues">
      <div role="tablist" aria-label="Affichage des résultats" className="onglets-vues">
        {VUES.map((v, i) => (
          <button
            key={v.id}
            type="button"
            role="tab"
            id={`onglet-${v.id}`}
            aria-selected={onglet === v.id}
            aria-controls={`vue-${v.id}`}
            tabIndex={onglet === v.id ? 0 : -1}
            className="onglet-vue"
            onClick={() => onChoisir(v.id)}
            onKeyDown={(e) => auClavier(e, i)}
          >
            <Icone nom={v.icone} taille={18} className="picto-onglet" />
            {v.libelle}
            {v.id === 'produits' && saisi && <span className="compte-onglet">{nProduits}</span>}
          </button>
        ))}
      </div>
      {children}
    </div>
  );
}

/** Préférence d’affichage appliquée au montage et après chaque « Nouveau profil » (voir App.tsx). */
export const preferenceModeEssai = () => !masquerReglesNonValidees();
