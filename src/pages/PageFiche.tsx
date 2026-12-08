import { useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { NatureProduit } from '../contrat/types';
import { useConsultation } from '../etat/consultation';
import { useDonnees } from '../etat/donnees';
import { BadgeNature, HtmlSource, ICONE_NATURE, Legende, LienOfficiel, PictoNature, ResumeCodes, Surtitre, libelleNature } from '../composants/communs';
import { Icone } from '../composants/icones/Icone';
import { Illustration } from '../composants/icones/Illustrations';
import { CarteProduit } from '../composants/Resultats';
import { useResultat } from './PageProfil';
import { dateLisible } from '../composants/PanneauProfil';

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

  const titreSansSigle = fiche.titre.includes(':') ? fiche.titre.slice(fiche.titre.indexOf(':') + 1).trim() : null;

  return (
    <article className="page-fiche">
      <p className="fil">
        {profilSaisi ? (
          <Link to="/">
            <Icone nom="fleche-gauche" taille={16} epaisseur={2} />
            Retour aux résultats (profil conservé)
          </Link>
        ) : (
          <Link to="/fiches">
            <Icone nom="fleche-gauche" taille={16} epaisseur={2} />
            Liste des fiches
          </Link>
        )}
      </p>
      <header className="entete-page entete-fiche">
        <PictoNature nature={fiche.nature} taille={32} className="picto-entete" />
        <p className="entete-meta">
          <BadgeNature nature={fiche.nature} sansIcone />
          <ResumeCodes indications={fiche.indications} />
          <span className="nb-lignes">
            {fiche.indications.length} ligne{fiche.indications.length > 1 ? 's' : ''} d’indication
          </span>
        </p>
        <h1>
          {titreSansSigle ? (
            <>
              <span className="sigle-titre">{fiche.sigle}</span> : {titreSansSigle}
            </>
          ) : (
            fiche.titre
          )}
        </h1>
        <p className="meta-page">
          <span>
            Mise à jour affichée par le PIQ : <strong>{fiche.mise_a_jour_affichee}</strong>
          </span>
          <span>
            Texte collecté le {dateLisible(fiche.date_collecte)} (édition locale {donnees.edition.id})
          </span>
        </p>
        <p className="actions-page">
          <LienOfficiel href={fiche.url_indications} className="bouton secondaire">
            Rubrique officielle « Indications »
          </LienOfficiel>
          <LienOfficiel href={fiche.url} className="bouton secondaire">
            Fiche officielle complète
          </LienOfficiel>
        </p>
      </header>

      <nav className="sommaire-fiche" aria-label="Sur cette page">
        <span className="sommaire-titre" aria-hidden="true">
          Sur cette page
        </span>
        <ul>
          <li>
            <a href="#lignes">
              <span className="sommaire-numero" aria-hidden="true">01</span>
              Lignes d’indication
            </a>
          </li>
          <li>
            <a href="#contexte">
              <span className="sommaire-numero" aria-hidden="true">02</span>
              Passage local
            </a>
          </li>
          <li>
            <a href="#rubriques">
              <span className="sommaire-numero" aria-hidden="true">03</span>
              Autres rubriques
            </a>
          </li>
        </ul>
      </nav>

      <section aria-labelledby="titre-lignes" id="lignes" className="section-fiche">
        <Surtitre numero="01">Indications</Surtitre>
        <h2 id="titre-lignes">{profilSaisi ? 'Lignes d’indication et correspondance avec le profil' : 'Lignes d’indication'}</h2>
        <CarteProduit resultat={resProduit} voc={voc} detail niveauTitre={3} />
      </section>

      <section aria-labelledby="titre-contexte" id="contexte" className="section-fiche contexte">
        <Surtitre numero="02">Passage local</Surtitre>
        <h2 id="titre-contexte">Passage local : section « Indications » en contexte</h2>
        <p className="aide">
          Tableau, notes et paragraphes autour du tableau, tels que collectés le {dateLisible(fiche.date_collecte)}. Les pictogrammes sont remplacés par
          leur lettre et leur libellé. Vérifier le texte officiel avant toute décision.
        </p>
        <HtmlSource html={fiche.section_html} niveauBase={3} />
      </section>

      <section aria-labelledby="titre-rubriques" id="rubriques" className="section-fiche">
        <Surtitre numero="03">Rubriques</Surtitre>
        <h2 id="titre-rubriques">Autres rubriques de la fiche</h2>
        <p className="aide">Contre-indications, précautions, administration et intervalles se lisent dans ces rubriques.</p>
        <ul className="rubriques">
          {fiche.rubriques.map((r) => {
            const local = passages.find((p) => p.rubrique.at(-1) === r.titre);
            return (
              <li key={r.titre}>
                <span className="rubrique-titre">{r.titre}</span>
                <span className="rubrique-liens">
                  {local && (
                    <Link to={`/passages/${encodeURIComponent(local.id)}`}>
                      Passage local<span className="sr-only"> : {r.titre}</span>
                    </Link>
                  )}
                  {r.ancre ? (
                    <LienOfficiel href={`${fiche.url}#${r.ancre}`}>
                      Rubrique officielle<span className="sr-only"> : {r.titre}</span>
                    </LienOfficiel>
                  ) : (
                    <span>
                      <LienOfficiel href={fiche.url}>
                        Page officielle<span className="sr-only"> : {r.titre}</span>
                      </LienOfficiel>{' '}
                      <span className="aide">(repérer le titre)</span>
                    </span>
                  )}
                </span>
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
  const groupes = natures
    .map((n) => ({ n, fiches: donnees.fiches.filter((f) => f.nature === n).sort((a, b) => a.sigle.localeCompare(b.sigle, 'fr')) }))
    .filter((g) => g.fiches.length > 0);
  return (
    <div className="page-liste-fiches">
      <header className="entete-section">
      <Surtitre>Fiches du PIQ</Surtitre>
      <h1>Fiches avec lignes d’indication</h1>
      <p className="chapeau">
        {donnees.fiches.length} fiches, {donnees.edition.totaux.lignes_indication} lignes d’indication (édition {donnees.edition.id}). Ouvrir une
        fiche ne demande aucun profil.
      </p>
      </header>
      <nav className="sommaire-fiche" aria-label="Types de produits">
        <ul>
          {groupes.map((g) => (
            <li key={g.n}>
              <a href={`#type-${g.n.replace(/\s+/g, '-')}`}>
                <Icone nom={ICONE_NATURE[g.n]} taille={16} />
                {libelleNature(g.n)} ({g.fiches.length})
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <Legende edition={donnees.edition} />
      {groupes.map((g, k) => (
        <section key={g.n} aria-labelledby={`type-${g.n.replace(/\s+/g, '-')}`} className="groupe-fiches">
          <Surtitre numero={String(k + 1).padStart(2, '0')}>{libelleNature(g.n)}</Surtitre>
          <h2 id={`type-${g.n.replace(/\s+/g, '-')}`}>
            <PictoNature nature={g.n} taille={24} />
            {libelleNature(g.n)} <span className="compte-groupe-fiches">{g.fiches.length} fiche{g.fiches.length > 1 ? 's' : ''}</span>
          </h2>
          <ul className="liste-fiches">
            {g.fiches.map((f) => {
              const i = f.titre.indexOf(':');
              return (
                <li key={f.id} className="tuile-fiche">
                  <Link to={`/fiches/${f.id}`}>
                    <span className="tuile-sigle">{i > 0 ? f.titre.slice(0, i).trim() : f.sigle}</span>
                    {i > 0 && (
                      <>
                        <span className="sr-only"> : </span>
                        <span className="tuile-nom">{f.titre.slice(i + 1).trim()}</span>
                      </>
                    )}
                  </Link>
                  <span className="tuile-meta">
                    <ResumeCodes indications={f.indications} />
                    <span className="date-fiche">mise à jour {f.mise_a_jour_affichee}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

export function PageIntrouvable() {
  return (
    <div className="page-introuvable">
      <Illustration nom="aucun-resultat" largeur={216} className="illustration-vide" />
      <div className="etat-vide-corps">
      <Surtitre>Erreur 404</Surtitre>
      <h1>Page introuvable</h1>
      <p>Cette adresse ne correspond à aucune page de l’outil.</p>
      <p className="actions-page">
        <Link to="/" className="bouton">
          Retour à la consultation
        </Link>
        <Link to="/recherche" className="bouton secondaire">
          <Icone nom="recherche" taille={18} />
          Rechercher dans le PIQ
        </Link>
      </p>
      </div>
    </div>
  );
}
