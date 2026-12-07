import { useEffect, useMemo, useState } from 'react';
import { useConsultation } from '../etat/consultation';
import { useDonnees } from '../etat/donnees';
import { consulter } from '../moteur/moteur';
import { Vocabulaire } from '../moteur/logique';
import { decrireAge } from '../moteur/age';
import { PanneauProfil } from '../composants/PanneauProfil';
import { CarteProduit, PanneauResultats, ancreQuestion } from '../composants/Resultats';
import type { ResultatProduit } from '../contrat/types';

/** Un produit est « secondaire » s’il ne ressort que par des règles à préciser sans critère de profil concordant. */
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

  if (!donnees || !resultat || !principaux) return null;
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
        <PanneauResultats donnees={donnees} resultat={principaux} voc={voc} />
        {secondaires.length > 0 && <Secondaires produits={secondaires} voc={voc} modeEssai={c.modeEssai} />}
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
