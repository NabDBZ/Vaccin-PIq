/**
 * Vue « Calendrier » : repères du calendrier régulier situés selon le profil,
 * puis produits ressortis selon la situation (conditions, milieux), avec leur
 * rubrique « Administration » (posologie et calendrier du produit).
 */
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import type { Fiche, ResultatProduit } from '../contrat/types';
import type { Donnees } from '../etat/donnees';
import { useDonnees } from '../etat/donnees';
import { useConsultation } from '../etat/consultation';
import type { ResultatConsultation } from '../moteur/moteur';
import type { Vocabulaire } from '../moteur/logique';
import {
  LIBELLES_STATUT,
  TITRES_NIVEAU,
  calendrierPourProfil,
  dateLongue,
  libelleEcheance,
  urlAdministration,
  type RepereProfil,
  type StatutRepere,
} from '../moteur/synthese';
import { LienOfficiel, ResumeCodes } from './communs';

const ICONES: Record<StatutRepere, string> = {
  actuel: '●',
  passe: '✓',
  a_venir: '◷',
  situation: '◆',
  non_concerne: '–',
  inconnu: '?',
};

/** Passage local de la rubrique « Administration » d’une fiche, si le corpus est chargé. */
export function usePassageAdministration() {
  const { corpus } = useDonnees();
  return useMemo(() => {
    const parPage = new Map<string, string>();
    for (const p of corpus?.passages ?? []) {
      if (p.rubrique.length === 2 && /^administration/i.test(p.rubrique[1]) && !parPage.has(p.page_id)) parPage.set(p.page_id, p.id);
    }
    return (f: Fiche) => (f.page_id ? parPage.get(f.page_id) ?? null : null);
  }, [corpus]);
}

export function LiensAdministration({ fiche }: { fiche: Fiche }) {
  const local = usePassageAdministration()(fiche);
  const officiel = urlAdministration(fiche);
  if (!local && !officiel) {
    return <LienOfficiel href={fiche.url}>Fiche officielle {fiche.sigle}</LienOfficiel>;
  }
  return (
    <span className="liens-administration">
      {local && <Link to={`/passages/${encodeURIComponent(local)}`}>Posologie et calendrier ({fiche.sigle})</Link>}
      {officiel && (
        <LienOfficiel href={officiel} className="discret">
          {local ? 'Rubrique officielle' : `Posologie et calendrier (${fiche.sigle}) — rubrique officielle`}
        </LienOfficiel>
      )}
    </span>
  );
}

export function VueCalendrier({ donnees, resultat, voc }: { donnees: Donnees; resultat: ResultatConsultation; voc: Vocabulaire }) {
  const { profil } = useConsultation();
  const reperes = useMemo(() => calendrierPourProfil(donnees, profil, voc), [donnees, profil, voc]);
  const ageSaisi = !reperes.every((r) => r.statut === 'inconnu' || r.statut === 'situation' || r.statut === 'non_concerne');
  const passes = reperes.filter((r) => r.statut === 'passe');
  const compte = (s: StatutRepere) => reperes.filter((r) => r.statut === s).length;
  const selonSituation = resultat.produits.filter((p) => p.pistes.some((x) => x.origine !== 'calendrier') || p.evaluations.length > 0);
  const ligne0 = reperes[0]?.ligne;

  return (
    <section className="vue-calendrier" aria-labelledby="titre-calendrier">
      <h2 id="titre-calendrier">Calendrier selon le profil</h2>
      <p className="intro-vue">
        Repères du <strong>calendrier régulier du PIQ</strong> situés selon l’âge saisi
        {profil.date_reference && <> au {dateLongue(profil.date_reference)}</>}. Un repère dépassé invite à vérifier le statut vaccinal :
        il ne signifie pas qu’une dose manque.
      </p>

      {!ageSaisi && (
        <p className="avis-vue" role="note">
          <span aria-hidden="true">?</span> Saisir l’âge ou la date de naissance pour situer les repères (passés, actuels, à venir).
        </p>
      )}
      {ageSaisi && (
        <ul className="compte-reperes" aria-label="Répartition des repères">
          <li className="statut-actuel"><span aria-hidden="true">{ICONES.actuel}</span> {compte('actuel')} correspondant au profil</li>
          <li className="statut-a_venir"><span aria-hidden="true">{ICONES.a_venir}</span> {compte('a_venir')} à venir</li>
          <li className="statut-passe"><span aria-hidden="true">{ICONES.passe}</span> {compte('passe')} dépassés</li>
        </ul>
      )}

      {passes.length >= 2 && (
        <details className="reperes-passes">
          <summary>
            <span className="marque-groupe" aria-hidden="true">
              ✓
            </span>
            <span>
              <strong>{passes.length} repères dépassés</strong> ({passes[0].ligne.age_ou_moment} à {passes[passes.length - 1].ligne.age_ou_moment}) —
              vérifier le statut vaccinal
            </span>
          </summary>
          <ol className="frise">
            {passes.map((r) => (
              <Repere key={r.ligne.id} r={r} donnees={donnees} />
            ))}
          </ol>
        </details>
      )}
      <ol className="frise">
        {(passes.length >= 2 ? reperes.filter((r) => r.statut !== 'passe') : reperes).map((r) => (
          <Repere key={r.ligne.id} r={r} donnees={donnees} />
        ))}
      </ol>
      {ligne0 && (
        <p className="source-vue">
          Source : <LienOfficiel href={ligne0.source_url}>Calendrier régulier de vaccination</LienOfficiel> · mis à jour le{' '}
          {ligne0.mise_a_jour_affichee}. Fenêtres d’âge autour des repères : rédigées pendant le développement, candidates à la révision
          clinique.
        </p>
      )}
      {ligne0?.note_de_tableau && (
        <details className="note-vue">
          <summary>Note du tableau</summary>
          <p className="texte-preserve">{ligne0.note_de_tableau}</p>
        </details>
      )}

      <h2 id="titre-situation">Calendrier propre à chaque produit</h2>
      {selonSituation.length === 0 ? (
        <p className="intro-vue">
          Aucun produit ne ressort encore pour ce profil. Saisir l’âge ou ajouter une condition, un milieu ou une situation pour voir
          les produits visés et leur calendrier propre.
        </p>
      ) : (
        <>
          <p className="intro-vue">
            Produits ressortis pour ce profil (âge, conditions, milieux, situations). Le nombre de doses et les intervalles figurent dans la
            rubrique « Administration » de chaque fiche.
          </p>
          <ul className="liste-situation">
            {selonSituation.map((p) => (
              <ProduitSituation key={p.fiche.id} p={p} />
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function Repere({ r, donnees }: { r: RepereProfil; donnees: Donnees }) {
  const precisions = r.ligne.precisions && r.ligne.precisions.trim() !== 's. o.' ? r.ligne.precisions : '';
  return (
    <li className={`repere statut-${r.statut}`} aria-current={r.statut === 'actuel' ? 'step' : undefined}>
      <span className="marque" aria-hidden="true">
        {ICONES[r.statut]}
      </span>
      <div className="corps-repere">
        <div className="tete-repere">
          <h3>{r.ligne.age_ou_moment}</h3>
          <span className={`etat-repere statut-${r.statut}`}>
            {LIBELLES_STATUT[r.statut]}
            {r.statut === 'a_venir' && r.echeance && <> — {libelleEcheance(r.echeance)}</>}
          </span>
        </div>
        <ul className="produits-repere">
          {r.ligne.produits.map((p) => {
            const id = p.fiches[0];
            const fiche = id ? donnees.ficheParId.get(id) : undefined;
            return (
              <li key={p.texte_source}>
                {fiche ? (
                  <Link to={`/fiches/${fiche.id}`} title={fiche.titre}>
                    {p.sigle}
                  </Link>
                ) : (
                  <span>{p.sigle}</span>
                )}
                {p.precision && <span className="precision-produit"> ({p.precision})</span>}
              </li>
            );
          })}
        </ul>
        {precisions && r.statut !== 'passe' && r.statut !== 'non_concerne' && <p className="precisions-repere texte-preserve">{precisions}</p>}
        {precisions && (r.statut === 'passe' || r.statut === 'non_concerne') && (
          <details className="precisions-repliees">
            <summary>Précisions du calendrier</summary>
            <p className="texte-preserve">{precisions}</p>
          </details>
        )}
      </div>
    </li>
  );
}

function ProduitSituation({ p }: { p: ResultatProduit }) {
  const motifs = [...new Set(p.pistes.filter((x) => x.origine !== 'calendrier').map((x) => x.libelle_ligne))];
  const indications = p.evaluations
    .filter((e) => (p.niveau === 'indication' ? e.etat === 'applicable' : e.etat === 'applicable' || e.etat === 'a_preciser'))
    .map((e) => e.indication);
  return (
    <li className={`produit-situation niveau-${p.niveau}`}>
      <div className="tete-situation">
        <Link to={`/fiches/${p.fiche.id}`} className="sigle-situation">
          {p.fiche.sigle}
        </Link>
        <span className={`badge niveau-${p.niveau}`}>{TITRES_NIVEAU[p.niveau]}</span>
        {indications.length > 0 && <ResumeCodes indications={indications} />}
      </div>
      {motifs.length > 0 && <p className="motifs-situation">Selon le tableau : {motifs.join(' · ')}</p>}
      <LiensAdministration fiche={p.fiche} />
    </li>
  );
}
