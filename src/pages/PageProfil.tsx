import { useMemo } from 'react';
import { useConsultation } from '../etat/consultation';
import { useDonnees } from '../etat/donnees';
import { consulter } from '../moteur/moteur';
import { Vocabulaire } from '../moteur/logique';
import { decrireAge } from '../moteur/age';
import { PanneauProfil, resumeProfil } from '../composants/PanneauProfil';
import { CarteProduit, PanneauResultats, ancreQuestion } from '../composants/Resultats';
import type { ResultatProduit } from '../contrat/types';

/** Un produit est « secondaire » s’il ne ressort que par des règles à préciser sans critère de profil concordant. */
export function estSecondaire(p: ResultatProduit): boolean {
  if (p.pistes.length) return false;
  if (p.evaluations.some((e) => e.etat === 'applicable')) return false;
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
  const presents = useMemo(
    () => Object.entries(c.profil.concepts).filter(([, e]) => e === 'present').map(([id]) => id),
    [c.profil.concepts],
  );

  const { principaux, secondaires } = useMemo(() => {
    if (!resultat) return { principaux: null, secondaires: [] as ResultatProduit[] };
    const sec = resultat.produits.filter(estSecondaire);
    return { principaux: { ...resultat, produits: resultat.produits.filter((p) => !estSecondaire(p)) }, secondaires: sec };
  }, [resultat]);

  const questions = useMemo(() => {
    if (!principaux) return [];
    const proches = new Set(presents.flatMap((id) => [id, ...voc.descendants(id), ...voc.ancetres(id)]));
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
  }, [principaux, presents, voc]);

  if (!donnees || !resultat || !principaux) return null;
  const ageDecrit = decrireAge(c.profil.age, c.profil.date_reference);

  return (
    <div className="mise-en-page-profil" key={c.numero}>
      <h1 className="sr-only">Recherche par profil</h1>
      <details className="resume-mobile">
        <summary>Profil : {resumeProfil(voc, c.profil.concepts, ageDecrit, c.profil.date_reference)}</summary>
      </details>
      <PanneauProfil questionsEnAttente={questions} />
      <div className="colonne-resultats">
        <PanneauResultats donnees={donnees} resultat={principaux} voc={voc} />
        {secondaires.length > 0 && <Secondaires produits={secondaires} voc={voc} />}
      </div>
    </div>
  );
}

function Secondaires({ produits, voc }: { produits: ResultatProduit[]; voc: Vocabulaire }) {
  return (
    <details className="secondaires">
      <summary>
        Autres indications possibles selon des renseignements non fournis ({produits.length} produit{produits.length > 1 ? 's' : ''}, mode
        d’essai)
      </summary>
      <p className="aide">
        Ces lignes concordent avec l’âge mais dépendent d’une donnée que le profil ne renseigne pas (ex. immunodépression, exposition).
        Elles ne sont pas reliées aux éléments sélectionnés.
      </p>
      {produits.map((p) => (
        <CarteProduit key={p.fiche.id} resultat={p} voc={voc} />
      ))}
    </details>
  );
}
