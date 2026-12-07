import { useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { NatureProduit } from '../contrat/types';
import { useConsultation } from '../etat/consultation';
import { useDonnees } from '../etat/donnees';
import { BadgeNature, HtmlSource, Legende, LienOfficiel, libelleNature } from '../composants/communs';
import { CarteProduit } from '../composants/Resultats';
import { useResultat } from './PageProfil';

export function PageFiche() {
  const { id } = useParams();
  const { corpus } = useDonnees();
  const { donnees, voc, resultat } = useResultat();
  const { profil } = useConsultation();
  const fiche = donnees?.ficheParId.get(id ?? '');
  const passages = useMemo(
    () => (corpus && fiche?.page_id ? corpus.passages.filter((p) => p.page_id === fiche.page_id) : []),
    [corpus, fiche],
  );
  if (!donnees || !resultat) return null;
  if (!fiche) return <PageIntrouvable />;
  const profilSaisi = profil.age.valeur !== null || !!profil.age.date_naissance || Object.keys(profil.concepts).length > 0;
  const resProduit = resultat.produits.find((p) => p.fiche.id === fiche.id) ?? {
    fiche,
    pistes: [],
    evaluations: [],
    niveau: 'piste' as const,
  };

  return (
    <article className="page-fiche">
      <p className="fil">
        {profilSaisi ? <Link to="/">← Retour aux résultats (profil conservé)</Link> : <Link to="/fiches">← Liste des fiches</Link>}
      </p>
      <h1>{fiche.titre}</h1>
      <p className="meta">
        <BadgeNature nature={fiche.nature} /> Mise à jour affichée par le PIQ : <strong>{fiche.mise_a_jour_affichee}</strong> · Collecte :{' '}
        {fiche.date_collecte} · Édition locale {donnees.edition.id}
      </p>
      <p>
        <LienOfficiel href={fiche.url_indications}>Ouvrir la rubrique officielle « Indications »</LienOfficiel> ·{' '}
        <LienOfficiel href={fiche.url}>Ouvrir la fiche officielle complète</LienOfficiel>
      </p>

      <section aria-labelledby="titre-lignes">
        <h2 id="titre-lignes">{profilSaisi ? 'Lignes d’indication et correspondance avec le profil' : 'Lignes d’indication'}</h2>
        <CarteProduit resultat={resProduit} voc={voc} detail />
      </section>

      <section aria-labelledby="titre-contexte" className="contexte">
        <h2 id="titre-contexte">Passage local : section « Indications » en contexte</h2>
        <p className="aide">
          Tableau, notes et paragraphes qui précèdent ou suivent le tableau, tels que collectés le {fiche.date_collecte}. Les pictogrammes
          sont remplacés par leur lettre et leur libellé. Vérifier le texte officiel avant toute décision.
        </p>
        <HtmlSource html={fiche.section_html} />
      </section>

      <section aria-labelledby="titre-rubriques">
        <h2 id="titre-rubriques">Autres rubriques de la fiche</h2>
        <p className="aide">Contre-indications, précautions, administration et intervalles se lisent dans ces rubriques.</p>
        <ul className="rubriques">
          {fiche.rubriques.map((r) => {
            const local = passages.find((p) => p.rubrique.at(-1) === r.titre);
            return (
              <li key={r.titre}>
                <strong>{r.titre}</strong> —{' '}
                {r.ancre ? (
                  <LienOfficiel href={`${fiche.url}#${r.ancre}`}>rubrique officielle</LienOfficiel>
                ) : (
                  <>
                    <LienOfficiel href={fiche.url}>page officielle</LienOfficiel> (repérer le titre « {r.titre} »)
                  </>
                )}
                {local && (
                  <>
                    {' '}
                    · <Link to={`/passages/${encodeURIComponent(local.id)}`}>passage local</Link>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      </section>
      <Legende edition={donnees.edition} />
    </article>
  );
}

export function PageListeFiches() {
  const { donnees } = useDonnees();
  if (!donnees) return null;
  const natures: NatureProduit[] = ['vaccin', 'immunoglobulines', 'anticorps monoclonal', 'test cutané'];
  return (
    <div>
      <h1>Fiches avec lignes d’indication</h1>
      <p>
        {donnees.fiches.length} fiches, {donnees.edition.totaux.lignes_indication} lignes d’indication (édition {donnees.edition.id}). Ouvrir une
        fiche ne demande aucun profil.
      </p>
      {natures.map((n) => (
        <section key={n}>
          <h2>{libelleNature(n)}</h2>
          <ul className="liste-fiches">
            {donnees.fiches
              .filter((f) => f.nature === n)
              .sort((a, b) => a.sigle.localeCompare(b.sigle, 'fr'))
              .map((f) => (
                <li key={f.id}>
                  <Link to={`/fiches/${f.id}`}>{f.titre}</Link> — {f.indications.length} ligne(s) ({f.indications.map((i) => i.code_piq).join(', ')}) ·
                  mise à jour {f.mise_a_jour_affichee}
                </li>
              ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

export function PageIntrouvable() {
  return (
    <div>
      <h1>Page introuvable</h1>
      <p>
        <Link to="/">Retour à la recherche par profil</Link> · <Link to="/recherche">Rechercher dans le PIQ</Link>
      </p>
    </div>
  );
}
