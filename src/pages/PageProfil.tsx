import { useCallback, useEffect, useMemo, useState, type KeyboardEvent as ClavierReact, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useConsultation } from '../etat/consultation';
import { useDonnees } from '../etat/donnees';
import { consulter } from '../moteur/moteur';
import { Vocabulaire } from '../moteur/logique';
import { decrireAge } from '../moteur/age';
import {
  PanneauProfil,
  PastilleCategorie,
  RACCOURCIS,
  categorieConcept,
  contradictions,
  etatAge,
  useDemoEffectif,
  type QuestionEnAttente,
} from '../composants/PanneauProfil';
import { Icone, type NomIcone } from '../composants/icones/Icone';
import { Illustration, MotifFond } from '../composants/icones/Illustrations';
import { CarteProduit, PanneauResultats, ancreQuestion } from '../composants/Resultats';
import { DetailsParesseux } from '../composants/communs';
import type { ResultatProduit } from '../contrat/types';
import { VueCalendrier } from '../composants/Calendrier';
import { ActionsSynthese, DocumentSynthese } from '../composants/Synthese';
import { construireSynthese } from '../moteur/synthese';
import type { VueResultats } from '../etat/consultation';
import { PROFILS_DEMO } from '../demo/profils';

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


/** Profils fictifs mis en avant sur l’accueil (la liste complète reste dans le pied du profil). */
const DEMOS_ACCUEIL = ['age-71', 'renal-46', 'diabete-46', 'grossesse-30', 'nourrisson-20-sem'];

/** Dernier numéro de consultation pour lequel le focus a été placé dans « Âge » (premier rendu, puis chaque « Nouveau profil »). */
let numeroFocalise: number | null = null;

function lienEvitement(): HTMLElement | null {
  return document.querySelector<HTMLElement>('a.lien-evitement, a[href="#contenu"]');
}

/** Focus dans « Âge » à l’arrivée et après « Nouveau profil », sans voler le premier arrêt du lien d’évitement. */
function useFocusAge(numero: number) {
  useEffect(() => {
    const premier = numeroFocalise === null;
    const nouveau = !premier && numeroFocalise !== numero;
    if (!premier && !nouveau) return;
    // Attendre que le panneau soit déplié (petit écran) avant de placer le focus.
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
      const actif = document.activeElement;
      // Arrivée : seulement si personne n’a encore déplacé le focus (ex. vers le lien d’évitement).
      if (premier && actif && actif !== document.body && actif.id !== 'contenu') return;
      age.focus();
      if (!premier) return;
      // Premier Tab depuis ce focus automatique : aller au lien d’évitement, comme sur une page sans focus initial.
      const evitement = lienEvitement();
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
  }, [numero]);
}

/**
 * Hauteur réelle de l’élément collant (barre de contexte, ou résumé mobile) écrite dans --hauteur-barre :
 * `scroll-padding-top` en tient compte, et le focus clavier ne passe plus dessous (WCAG 2.4.11).
 */
function useHauteurCollante() {
  useEffect(() => {
    const racine = document.documentElement;
    const mesurer = () => {
      // En-tête du gabarit collant (lot 1) : sa hauteur décale la barre de contexte, sauf si --hauteur-collante est déjà fournie.
      const entete = document.querySelector<HTMLElement>('.entete');
      const styleEntete = entete ? getComputedStyle(entete) : null;
      const enteteCollant = !!styleEntete && (styleEntete.position === 'sticky' || styleEntete.position === 'fixed');
      racine.style.setProperty('--entete-collante', `${enteteCollant ? Math.ceil(entete!.getBoundingClientRect().height) : 0}px`);
      const collants = ['.barre-contexte', '.resume-mobile']
        .map((sel) => document.querySelector<HTMLElement>(sel))
        .filter((el): el is HTMLElement => !!el && getComputedStyle(el).position === 'sticky' && el.getClientRects().length > 0);
      const h = Math.max(0, ...collants.map((el) => el.getBoundingClientRect().height + (parseFloat(getComputedStyle(el).top) || 0)));
      racine.style.setProperty('--hauteur-barre', `${Math.ceil(h)}px`);
    };
    mesurer();
    const obs = new ResizeObserver(mesurer);
    document.querySelectorAll('.barre-contexte, .resume-mobile, .entete').forEach((el) => obs.observe(el));
    window.addEventListener('resize', mesurer);
    return () => {
      obs.disconnect();
      window.removeEventListener('resize', mesurer);
      racine.style.removeProperty('--hauteur-barre');
      racine.style.removeProperty('--entete-collante');
    };
  }, []);
}

export function PageProfil() {
  const { donnees, voc, resultat } = useResultat();
  const c = useConsultation();
  const [panneauReplie, setPanneauReplie] = useState(false);
  const [complet, setComplet] = useState(true);
  const demoEffectif = useDemoEffectif();
  useHauteurCollante();
  // Nouveau profil : le panneau se déplie de nouveau sur petit écran.
  useEffect(() => setPanneauReplie(false), [c.numero]);
  // Profil fictif chargé : sur petit écran, replier le panneau pour montrer les résultats.
  useEffect(() => {
    if (c.demo) setPanneauReplie(true);
  }, [c.demo]);
  useFocusAge(c.numero);
  const presents = useMemo(
    () => Object.entries(c.profil.concepts).filter(([, e]) => e === 'present').map(([id]) => id),
    [c.profil.concepts],
  );

  const proches = useMemo(
    () => new Set(presents.flatMap((id) => [id, ...voc.descendants(id), ...voc.ancetres(id)])),
    [presents, voc],
  );

  const { principaux, secondaires } = useMemo(() => {
    if (!resultat) return { principaux: null, secondaires: [] as ResultatProduit[] };
    const sec = resultat.produits.filter((p) => estSecondaire(p, proches));
    return { principaux: { ...resultat, produits: resultat.produits.filter((p) => !estSecondaire(p, proches)) }, secondaires: sec };
  }, [resultat, proches]);

  const questions = useMemo(() => {
    if (!principaux) return [];
    const vues = new Map<string, QuestionEnAttente>();
    for (const p of principaux.produits) {
      for (const pi of p.pistes) {
        for (const m of pi.qualificatif?.valeur === 'inconnu' ? pi.qualificatif.manquants : []) {
          if (!voc.parId.has(m.cle) || vues.has(m.cle)) continue;
          vues.set(m.cle, { cle: m.cle, question: voc.question(m.cle), ancre: ancreQuestion(m.cle, `${p.fiche.id}-${pi.ligne_id}`) });
        }
      }
      for (const e of p.evaluations) {
        if (e.etat !== 'a_preciser') continue;
        for (const m of e.manquants) {
          if (!voc.parId.has(m.cle) || vues.has(m.cle) || !proches.has(m.cle)) continue;
          vues.set(m.cle, { cle: m.cle, question: voc.question(m.cle), ancre: ancreQuestion(m.cle, e.regle.id) });
        }
      }
    }
    // Condition générale présente (ex. asthme) dont seul un élément plus précis figure dans un tableau du PIQ
    // (ex. asthme assez grave pour un suivi régulier) : poser la question de cet élément, sinon le profil mène à une impasse.
    for (const id of presents) {
      for (const d of voc.descendants(id)) {
        if (vues.has(d) || !voc.parId.get(d)?.ligne_profil) continue;
        if (voc.resoudre(d, c.profil.concepts).etat !== 'inconnu') continue;
        vues.set(d, { cle: d, question: voc.question(d) });
      }
    }
    return [...vues.values()];
  }, [principaux, proches, voc, presents, c.profil.concepts]);

  // Synthèse construite à la demande (onglet Synthèse, Copier, Exporter) et non à chaque changement du profil.
  const obtenirSynthese = useCallback(
    () => construireSynthese(donnees!, principaux!, secondaires, c.profil, voc, { modeEssai: c.modeEssai, demo: demoEffectif, proches }),
    [donnees, principaux, secondaires, c.profil, voc, c.modeEssai, demoEffectif, proches],
  );
  const synthese = useMemo(
    () => (c.vue === 'synthese' && donnees && principaux ? obtenirSynthese() : null),
    [c.vue, donnees, principaux, obtenirSynthese],
  );
  const conflits = useMemo(() => contradictions(voc, c.profil.concepts), [voc, c.profil.concepts]);

  if (!donnees || !resultat || !principaux) return null;
  const age = etatAge(c.profil);
  // Résultats seulement avec un âge valide ou au moins une condition, et jamais avec un âge en erreur.
  const ageInvalide = age.invalide;
  const saisi = !ageInvalide && (age.valide || Object.keys(c.profil.concepts).length > 0);
  const ageDecrit = decrireAge(c.profil.age, c.profil.date_reference);
  const indices =
    questions.length > 0 ? (
      <p className="aide-vide indice-precisions">
        {questions.length > 1 ? `${questions.length} précisions sont demandées` : 'Une précision est demandée'} dans le profil (par exemple :
        « {questions[0].question} »).{' '}
        <button type="button" className="lien-bouton" onClick={() => allerPanneau('#precisions-profil .reponse-precision')}>
          Répondre
        </button>
      </p>
    ) : null;
  // Accueil (avant toute saisie) : son titre vitrine devient le h1 de la page.
  const accueilVisible = !ageInvalide && !saisi && c.vue === 'produits';
  const nPresents = presents.length;
  const nAbsents = Object.values(c.profil.concepts).filter((e) => e === 'absent').length;

  const voirResultats = () => {
    setPanneauReplie(true);
    requestAnimationFrame(() => {
      const cible = document.getElementById('colonne-resultats');
      cible?.scrollIntoView({ block: 'start' });
      cible?.focus({ preventScroll: true });
    });
  };

  return (
    <div className="mise-en-page-profil" key={c.numero}>
      {!accueilVisible && <h1 className="sr-only">Consultation par profil</h1>}
      <div className="resume-mobile">
        <p className="resume-texte">
          <span className="resume-etiquette">Profil</span>{' '}
          {questions.length > 0 && (
            <span className="resume-precisions">
              {questions.length} précision{questions.length > 1 ? 's' : ''} demandée{questions.length > 1 ? 's' : ''} ·{' '}
            </span>
          )}
          <span className="resume-age">{ageDecrit ?? (ageInvalide ? 'âge à corriger' : 'âge non saisi')}</span>
          {nPresents > 0 && <span> · {presents.map((id) => voc.libelle(id)).join(' · ')}</span>}
          {nAbsents > 0 && (
            <span className="resume-absents">
              {' '}
              · {nAbsents} absent{nAbsents > 1 ? 's' : ''}
            </span>
          )}
        </p>
        <button
          type="button"
          className="bouton-resume"
          aria-expanded={!panneauReplie}
          aria-controls="panneau-profil"
          onClick={() => setPanneauReplie((v) => !v)}
        >
          <Icone nom={panneauReplie ? 'modifier' : 'chevron-haut'} taille={16} />
          {panneauReplie ? 'Modifier' : 'Masquer'}
          <span className="sr-only"> le profil</span>
        </button>
      </div>
      <PanneauProfil
        id="panneau-profil"
        questionsEnAttente={questions}
        replieMobile={panneauReplie}
        onVoirResultats={voirResultats}
        nResultats={saisi ? principaux.produits.length : undefined}
      />
      <div className="colonne-resultats" id="colonne-resultats" tabIndex={-1}>
        <div className="barre-contexte">
          <PucesProfil voc={voc} nQuestions={questions.length} />
          <BarreVues nProduits={principaux.produits.length} saisi={saisi}>
            {saisi && <ActionsSynthese obtenir={obtenirSynthese} complet={complet} setComplet={setComplet} />}
          </BarreVues>
        </div>
        {conflits.length > 0 && saisi && (
          <p className="bandeau-contradiction" role="note">
            <Icone nom="alerte" taille={16} />
            <span>
              Le profil contient des réponses contradictoires ({conflits.length}) : la synthèse les reprendrait telles quelles.{' '}
              <button type="button" className="lien-bouton" onClick={() => allerPanneau('.alerte-contradiction button')}>
                Corriger dans le profil
              </button>
            </span>
          </p>
        )}
        <div role="tabpanel" id={`vue-${c.vue}`} aria-labelledby={`onglet-${c.vue}`} className="vue-resultats">
          {ageInvalide ? (
            <AgeACorriger />
          ) : (
            <>
              {c.vue === 'produits' &&
                (saisi ? (
                  <>
                    <PanneauResultats donnees={donnees} resultat={principaux} voc={voc} indices={indices} />
                    {secondaires.length > 0 && <Secondaires produits={secondaires} voc={voc} modeEssai={c.modeEssai} />}
                  </>
                ) : (
                  <Accueil voc={voc} />
                ))}
              {c.vue === 'calendrier' && <VueCalendrier donnees={donnees} resultat={principaux} voc={voc} />}
              {c.vue === 'synthese' && (
                <section className="vue-synthese" aria-labelledby="titre-synthese">
                  <h2 id="titre-synthese">Synthèse à copier ou exporter</h2>
                  {saisi && synthese ? (
                    <>
                      <p className="intro-vue">
                        Document prêt à coller dans un dossier ou à enregistrer en PDF. Il contient le profil saisi : le traiter selon les
                        règles de confidentialité de votre milieu. Rien n’est conservé par l’outil.
                      </p>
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

/** Ouvre le panneau du profil (petit écran) et place le focus sur l’élément visé. */
function allerPanneau(selecteur: string) {
  document.getElementById('panneau-profil')?.classList.remove('replie-mobile');
  requestAnimationFrame(() => {
    const el = document.querySelector<HTMLElement>(selecteur);
    el?.scrollIntoView({ block: 'nearest' });
    el?.focus({ preventScroll: true });
  });
}

/** Âge invalide : aucun résultat, aucune copie ni exportation, et un chemin direct vers le champ. */
function AgeACorriger() {
  return (
    <section className="etat-vide age-a-corriger" aria-labelledby="titre-age-corriger">
      <span className="icone-vide" aria-hidden="true">
        <Icone nom="alerte" taille={28} />
      </span>
      <p className="surtitre-editorial" aria-hidden="true">
        Âge à corriger
      </p>
      <h2 id="titre-age-corriger" className="titre-vide">
        Corriger l’âge pour afficher les résultats
      </h2>
      <p className="aide-vide">
        L’âge saisi n’est pas valide (voir le message sous le champ). Aucun résultat, aucune copie ni exportation n’est proposé tant
        qu’il n’est pas corrigé.
      </p>
      <button type="button" className="bouton secondaire petit" onClick={() => allerPanneau('#age-valeur, #date-naissance')}>
        <Icone nom="fleche-gauche" taille={16} />
        Aller au champ Âge
      </button>
    </section>
  );
}

/** État initial utile (vitrine) : consigne, conditions fréquentes, profils fictifs. */
function Accueil({ voc }: { voc: Vocabulaire }) {
  const c = useConsultation();
  const [annonce, setAnnonce] = useState('');
  const raccourcis = RACCOURCIS.filter((r) => voc.parId.has(r.id));
  const demos = DEMOS_ACCUEIL.map((id) => PROFILS_DEMO.find((p) => p.id === id)).filter((p) => !!p);
  const apres = () =>
    requestAnimationFrame(() => document.getElementById('colonne-resultats')?.focus({ preventScroll: true }));
  return (
    <section className="accueil vitrine" aria-labelledby="titre-accueil">
      <div className="vitrine-tete">
        <div className="vitrine-titre">
          <p className="surtitre-editorial" aria-hidden="true">
            <span className="numero-section">01</span>Nouvelle consultation
          </p>
          <h1 id="titre-accueil" className="titre-vitrine">
            <span className="sr-only">Consultation par profil : </span>
            Le PIQ, par profil.{' '}
            <span className="ligne-signature">En quelques secondes.</span>
          </h1>
        </div>
        <div className="vitrine-texte">
          <p className="consigne">
            Saisir un âge ou ajouter une condition : les passages du PIQ à examiner s’affichent aussitôt, sans bouton à valider.
          </p>
          <ol className="etapes-vitrine" aria-label="Parcours">
            <li>
              <span className="numero-etape" aria-hidden="true">01</span>Âge
            </li>
            <li>
              <span className="numero-etape" aria-hidden="true">02</span>Conditions
            </li>
            <li>
              <span className="numero-etape" aria-hidden="true">03</span>Synthèse
            </li>
          </ol>
        </div>
        <div className="vitrine-visuel" aria-hidden="true">
          <MotifFond motif="points" />
          <span className="visuel-etiquette">PIQ / 01</span>
          <span className="visuel-etiquette droite">Âge · Conditions · Synthèse</span>
          <Illustration nom="accueil" largeur={288} className="illustration-accueil" />
        </div>
      </div>

      <div className="accueil-bloc">
        <div className="tete-bloc">
          <h2 id="titre-raccourcis" className="surtitre-editorial">
            <span className="numero-section" aria-hidden="true">02</span>Conditions fréquentes
          </h2>
          <p className="aide-accueil">Un clic ajoute la condition au profil comme « présente ».</p>
        </div>
        <ul className="raccourcis" aria-labelledby="titre-raccourcis">
          {raccourcis.map((r) => (
            <li key={r.id}>
              <button
                type="button"
                className="raccourci"
                title={voc.libelle(r.id)}
                onClick={() => {
                  c.setConcept(r.id, 'present');
                  setAnnonce(`${voc.libelle(r.id)} : ajouté comme présent.`);
                  apres();
                }}
              >
                <PastilleCategorie nom={categorieConcept(voc, r.id)} taille={20} />
                <span className="libelle-raccourci">{r.court}</span>
                <Icone nom="ajouter" taille={16} className="icone-ajout" />
              </button>
            </li>
          ))}
        </ul>
      </div>

      <div className="accueil-bloc">
        <div className="tete-bloc">
          <h2 id="titre-demos" className="surtitre-editorial">
            <span className="numero-section" aria-hidden="true">03</span>Essayer un profil fictif
          </h2>
          <p className="aide-accueil">
            <Icone nom="essai" taille={16} />
            Active le mode d’essai (règles candidates, non validées). Liste complète au bas du profil.
          </p>
        </div>
        <ul className="demos-accueil" aria-labelledby="titre-demos">
          {demos.map((p, i) => (
            <li key={p.id}>
              <button
                type="button"
                className="demo-accueil"
                onClick={() => {
                  c.chargerDemo(p.libelle, p.profil);
                  apres();
                }}
              >
                <span className="numero-demo" aria-hidden="true">
                  {String(i + 1).padStart(2, '0')}
                </span>
                <span className="libelle-demo">{p.libelle}</span>
                <Icone nom="fleche-droite" taille={16} className="fleche" />
              </button>
            </li>
          ))}
        </ul>
      </div>

      <p className="accueil-pied">
        <Icone nom="recherche" taille={16} />
        <span>
          Sans profil : <Link to="/recherche">chercher dans le texte du PIQ</Link> ou <Link to="/fiches">ouvrir une fiche</Link>.
        </span>
      </p>
      <p className="sr-only" role="status" aria-live="polite">
        {annonce}
      </p>
    </section>
  );
}

/** Puces du profil dans la barre de contexte : âge et éléments précisés, retirables d’un clic. */
function PucesProfil({ voc, nQuestions }: { voc: Vocabulaire; nQuestions: number }) {
  const c = useConsultation();
  const { profil } = c;
  const ageDecrit = decrireAge(profil.age, profil.date_reference);
  const elements = Object.entries(profil.concepts);
  const MAX = 5;
  const visibles = elements.slice(0, MAX);
  const reste = elements.length - visibles.length;

  /** Après un retrait : focus sur la puce suivante, sinon sur l’onglet actif. */
  const refocaliser = (i: number) =>
    requestAnimationFrame(() => {
      const boutons = document.querySelectorAll<HTMLButtonElement>('.puces-profil .retirer-puce');
      (boutons[Math.min(i, boutons.length - 1)] ?? document.getElementById(`onglet-${c.vue}`))?.focus();
    });

  return (
    <div className="puces-profil" role="group" aria-label="Profil consulté">
      <span className="etiquette-puces" aria-hidden="true">
        Profil
      </span>
      {!ageDecrit && !elements.length ? (
        <span className="puces-vide">{etatAge(profil).invalide ? 'Âge à corriger' : 'Aucun critère saisi'}</span>
      ) : (
        <ul>
          {ageDecrit && (
            <Puce
              libelle={ageDecrit}
              classe="puce-age"
              icone={<Icone nom="profil" taille={14} />}
              onRetirer={() => {
                c.setAge({ valeur: null, date_naissance: null });
                requestAnimationFrame(() => document.getElementById('age-valeur')?.focus());
              }}
              nomRetrait={`Retirer l’âge (${ageDecrit})`}
            />
          )}
          {visibles.map(([id, etat], i) => (
            <Puce
              key={id}
              libelle={voc.parId.get(id)?.libelle ?? id}
              classe={`puce-${etat}`}
              icone={<Icone nom={etat === 'present' ? 'coche' : 'moins'} taille={14} />}
              etat={etat === 'present' ? 'présent' : 'absent'}
              onRetirer={() => {
                c.retirerConcept(id);
                refocaliser(i + (ageDecrit ? 1 : 0));
              }}
              nomRetrait={`Retirer : ${voc.libelle(id)} (${etat === 'present' ? 'présent' : 'absent'})`}
            />
          ))}
          {reste > 0 && (
            <li>
              <button
                type="button"
                className="puce-plus"
                onClick={() => allerPanneau(`.selection > li:nth-child(${MAX + 1}) input:checked, .selection > li:nth-child(${MAX + 1}) input`)}
              >
                +{reste} autre{reste > 1 ? 's' : ''}
              </button>
            </li>
          )}
        </ul>
      )}
      {nQuestions > 0 && (
        <button type="button" className="puce-precisions" onClick={() => allerPanneau('#precisions-profil .reponse-precision')}>
          <Icone nom="a-preciser" taille={16} />
          {nQuestions} précision{nQuestions > 1 ? 's' : ''} demandée{nQuestions > 1 ? 's' : ''}
        </button>
      )}
    </div>
  );
}

function Puce({
  libelle,
  classe,
  icone,
  etat,
  onRetirer,
  nomRetrait,
}: {
  libelle: string;
  classe: string;
  icone?: ReactNode;
  etat?: string;
  onRetirer: () => void;
  nomRetrait: string;
}) {
  return (
    <li className={`puce-contexte ${classe}`}>
      {icone}
      <span className="puce-texte" title={libelle}>
        {libelle}
      </span>
      {etat === 'absent' && <span className="puce-etat">absent</span>}
      {etat === 'présent' && <span className="sr-only"> (présent)</span>}
      <button type="button" className="retirer-puce" aria-label={nomRetrait} title="Retirer" onClick={onRetirer}>
        <Icone nom="fermer" taille={14} />
      </button>
    </li>
  );
}

function Secondaires({ produits, voc, modeEssai }: { produits: ResultatProduit[]; voc: Vocabulaire; modeEssai: boolean }) {
  const n = produits.length;
  return (
    <DetailsParesseux
      className="secondaires"
      resume={
      <summary>
        <Icone nom="chevron-bas" taille={18} className="chevron" />
        <span className="titre-secondaires">Autres indications possibles selon des renseignements non fournis</span>
        <span className="meta-secondaires">
          <span className="compte">
            {n} produit{n > 1 ? 's' : ''}
          </span>
          {modeEssai && <span className="etiquette-essai">mode d’essai</span>}
        </span>
      </summary>
      }
    >
      <p className="aide-secondaires">
        Ces produits concordent <strong>seulement avec l’âge</strong>. Chacun dépend d’un renseignement que le profil ne contient
        pas (ex. immunodépression, exposition), sans lien avec les éléments sélectionnés. Préciser le profil pour les confirmer
        ou les écarter.
      </p>
      <div className="corps-secondaires">
        {produits.map((p) => (
          <CarteProduit key={p.fiche.id} resultat={p} voc={voc} />
        ))}
      </div>
    </DetailsParesseux>
  );
}

const VUES: { id: VueResultats; libelle: string; icone: NomIcone }[] = [
  { id: 'produits', libelle: 'Produits', icone: 'vaccin' },
  { id: 'calendrier', libelle: 'Calendrier', icone: 'calendrier' },
  { id: 'synthese', libelle: 'Synthèse', icone: 'fiche' },
];

/** Onglets de la colonne de résultats (état en mémoire, jamais dans l’URL) et actions d’export. */
function BarreVues({ nProduits, saisi, children }: { nProduits: number; saisi: boolean; children?: ReactNode }) {
  const c = useConsultation();
  const auClavier = (e: ClavierReact, i: number) => {
    const suivant = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? VUES.length - 1 : null;
    if (suivant === null) return;
    e.preventDefault();
    const v = VUES[(suivant + VUES.length) % VUES.length];
    c.setVue(v.id);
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
            aria-selected={c.vue === v.id}
            aria-controls={`vue-${v.id}`}
            tabIndex={c.vue === v.id ? 0 : -1}
            className="onglet-vue"
            onClick={() => c.setVue(v.id)}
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
