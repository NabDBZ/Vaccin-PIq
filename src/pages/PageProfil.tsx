import { useEffect, useMemo, useState } from 'react';
import { useConsultation } from '../etat/consultation';
import { useDonnees } from '../etat/donnees';
import { consulter } from '../moteur/moteur';
import { Vocabulaire } from '../moteur/logique';
import { decrireAge } from '../moteur/age';
import { PanneauProfil } from '../composants/PanneauProfil';
import { CarteProduit, PanneauResultats, ancreQuestion } from '../composants/Resultats';
import type { ResultatProduit } from '../contrat/types';
import { VueCalendrier } from '../composants/Calendrier';
import { ActionsSynthese, DocumentSynthese } from '../composants/Synthese';
import { construireSynthese } from '../moteur/synthese';
import type { VueResultats } from '../etat/consultation';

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

export function PageProfil() {
  const { donnees, voc, resultat } = useResultat();
  const c = useConsultation();
  const [panneauReplie, setPanneauReplie] = useState(false);
  const [complet, setComplet] = useState(true);
  // Nouveau profil : le panneau se déplie de nouveau sur petit écran.
  useEffect(() => setPanneauReplie(false), [c.numero]);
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
    const vues = new Map<string, { cle: string; question: string; ancre: string }>();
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
    return [...vues.values()];
  }, [principaux, proches, voc]);

  const synthese = useMemo(
    () =>
      donnees && principaux
        ? construireSynthese(donnees, principaux, secondaires, c.profil, voc, { modeEssai: c.modeEssai, demo: c.demo, proches })
        : null,
    [donnees, principaux, secondaires, c.profil, voc, c.modeEssai, c.demo, proches],
  );

  if (!donnees || !resultat || !principaux || !synthese) return null;
  const saisi = c.profil.age.valeur !== null || !!c.profil.age.date_naissance || Object.keys(c.profil.concepts).length > 0;
  const ageDecrit = decrireAge(c.profil.age, c.profil.date_reference);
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
      <h1 className="sr-only">Recherche par profil</h1>
      <div className="resume-mobile">
        <p className="resume-texte">
          <span className="resume-etiquette">Profil</span>{' '}
          <span className="resume-age">{ageDecrit ?? 'âge non saisi'}</span>
          {nPresents > 0 && <span> · {presents.map((id) => voc.libelle(id)).join(' · ')}</span>}
          {nAbsents > 0 && (
            <span className="resume-absents">
              {' '}
              · {nAbsents} absent{nAbsents > 1 ? 's' : ''}
            </span>
          )}
          {questions.length > 0 && (
            <span className="resume-precisions">
              {' '}
              · {questions.length} précision{questions.length > 1 ? 's' : ''} demandée{questions.length > 1 ? 's' : ''}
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
          {panneauReplie ? 'Modifier' : 'Masquer'}
          <span className="sr-only"> le profil</span>
        </button>
      </div>
      <PanneauProfil id="panneau-profil" questionsEnAttente={questions} replieMobile={panneauReplie} onVoirResultats={voirResultats} />
      <div className="colonne-resultats" id="colonne-resultats" tabIndex={-1}>
        <BarreVues nProduits={principaux.produits.length} saisi={saisi}>
          {saisi && <ActionsSynthese s={synthese} complet={complet} setComplet={setComplet} onVoir={c.vue === 'synthese' ? undefined : () => c.setVue('synthese')} />}
        </BarreVues>
        <div role="tabpanel" id={`vue-${c.vue}`} aria-labelledby={`onglet-${c.vue}`}>
          {c.vue === 'produits' && (
            <>
              <PanneauResultats donnees={donnees} resultat={principaux} voc={voc} />
              {secondaires.length > 0 && <Secondaires produits={secondaires} voc={voc} modeEssai={c.modeEssai} />}
            </>
          )}
          {c.vue === 'calendrier' && <VueCalendrier donnees={donnees} resultat={principaux} voc={voc} />}
          {c.vue === 'synthese' && (
            <section className="vue-synthese" aria-labelledby="titre-synthese">
              <h2 id="titre-synthese">Synthèse à copier ou exporter</h2>
              {saisi ? (
                <>
                  <p className="intro-vue">
                    Document prêt à coller dans un dossier ou à enregistrer en PDF. Il contient le profil saisi : le traiter selon les
                    règles de confidentialité de votre milieu. Rien n’est conservé par l’outil.
                  </p>
                  <DocumentSynthese s={synthese} complet={complet} />
                </>
              ) : (
                <p className="intro-vue">Saisir un âge ou ajouter une condition pour produire la synthèse.</p>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

function Secondaires({ produits, voc, modeEssai }: { produits: ResultatProduit[]; voc: Vocabulaire; modeEssai: boolean }) {
  const n = produits.length;
  return (
    <details className="secondaires">
      <summary>
        <span className="titre-secondaires">Autres indications possibles selon des renseignements non fournis</span>
        <span className="meta-secondaires">
          <span className="compte">
            {n} produit{n > 1 ? 's' : ''}
          </span>
          {modeEssai && <span className="etiquette-essai">mode d’essai</span>}
        </span>
      </summary>
      <p className="aide-secondaires">
        Ces produits concordent <strong>seulement avec l’âge</strong>. Chacun dépend d’un renseignement que le profil ne contient
        pas (ex. immunodépression, exposition), sans lien avec les éléments sélectionnés. Préciser le profil pour les confirmer
        ou les écarter.
      </p>
      {produits.map((p) => (
        <CarteProduit key={p.fiche.id} resultat={p} voc={voc} />
      ))}
    </details>
  );
}

const VUES: { id: VueResultats; libelle: string }[] = [
  { id: 'produits', libelle: 'Produits' },
  { id: 'calendrier', libelle: 'Calendrier' },
  { id: 'synthese', libelle: 'Synthèse' },
];

/** Onglets de la colonne de résultats (état en mémoire, jamais dans l’URL) et actions d’export. */
function BarreVues({ nProduits, saisi, children }: { nProduits: number; saisi: boolean; children?: React.ReactNode }) {
  const c = useConsultation();
  const auClavier = (e: React.KeyboardEvent, i: number) => {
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
            {v.libelle}
            {v.id === 'produits' && saisi && <span className="compte-onglet">{nProduits}</span>}
          </button>
        ))}
      </div>
      {children}
    </div>
  );
}
