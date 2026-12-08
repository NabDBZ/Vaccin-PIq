import { Link, useNavigate, useParams } from 'react-router-dom';
import { useDonnees } from '../etat/donnees';
import { HtmlSource, LienOfficiel } from '../composants/communs';
import { Icone } from '../composants/icones/Icone';
import { Illustration } from '../composants/icones/Illustrations';
import { dateLisible } from '../composants/PanneauProfil';
import { LIBELLES_CATEGORIE } from './PageRecherche';

export function PagePassage() {
  const { id } = useParams();
  const { corpus } = useDonnees();
  const naviguer = useNavigate();
  if (!corpus) return <p role="status">Chargement du corpus…</p>;
  const p = corpus.parId.get(decodeURIComponent(id ?? ''));
  if (!p)
    return (
      <div className="page-introuvable">
        <Illustration nom="aucun-resultat" largeur={216} className="illustration-vide" />
        <div className="etat-vide-corps">
          <h1>Passage introuvable</h1>
          <p>
            <Link to="/recherche">Rechercher dans le PIQ</Link>
          </p>
        </div>
      </div>
    );
  const voisins = corpus.passages.filter((x) => x.page_id === p.page_id);
  const rang = voisins.findIndex((x) => x.id === p.id);
  const precedent = rang > 0 ? voisins[rang - 1] : null;
  const suivant = rang < voisins.length - 1 ? voisins[rang + 1] : null;
  return (
    <article className="page-passage">
      <p className="fil">
        <button
          type="button"
          className="lien-bouton"
          onClick={() => {
            // Ouvert par un lien direct ou un favori (aucune page précédente dans l’outil) : destination de repli.
            const idx = (window.history.state as { idx?: number } | null)?.idx;
            if (!idx) naviguer('/recherche');
            else naviguer(-1);
          }}
        >
          ← Retour
        </button>
        <span className="sep-fil" aria-hidden="true">
          ·
        </span>
        <Link to="/">Consultation par profil</Link>
        <span className="sep-fil" aria-hidden="true">
          ·
        </span>
        <Link to="/recherche">Recherche</Link>
      </p>
      <header className="entete-page entete-passage">
        <p className="entete-meta">
          <Icone nom={p.categorie === 'historique' ? 'historique' : p.categorie === 'bibliographie' ? 'fiches' : 'fiche'} taille={20} className="icone-categorie" />
          <span className={`badge categorie cat-${p.categorie}`}>{LIBELLES_CATEGORIE[p.categorie]}</span>
        </p>
        <h1>{p.titre_page}</h1>
        <p className="chemin">
          {p.chapitre_libelle}
          {p.rubrique.map((x, i) => (
            <span key={i}>
              <span className="sep" aria-hidden="true">
                {' '}
                ›{' '}
              </span>
              <span className="sr-only">, </span>
              {i === p.rubrique.length - 1 ? <strong>{x}</strong> : x}
            </span>
          ))}
        </p>
        <p className="meta-page">
          <span>
            {p.date_affichee ? (
              <>
                Mise à jour affichée par le PIQ : <strong>{p.date_affichee}</strong>
              </>
            ) : (
              <>Date de mise à jour non publiée dans ce document</>
            )}
          </span>
          <span>
            Texte collecté le{' '}
            {(() => {
              const d = corpus.pages.find((x) => x.id === p.page_id)?.date_collecte;
              return d ? dateLisible(d) : '—';
            })()}
          </span>
        </p>
        <p className="actions-page">
          <LienOfficiel href={p.url_officielle} className="bouton secondaire">
            {p.categorie === 'feuillet' ? 'Ouvrir le PDF officiel' : p.ancre_exacte ? 'Ouvrir cette rubrique sur le site officiel' : p.ancre ? 'Ouvrir la rubrique parente sur le site officiel' : 'Ouvrir la page officielle'}
          </LienOfficiel>
          {!p.ancre_exacte && p.categorie !== 'feuillet' && (
            <span className="aide">Aucune ancre fiable pour cette rubrique : repérer le titre « {p.rubrique.at(-1)} ».</span>
          )}
        </p>
      </header>
      {p.categorie === 'historique' && (
        <p className="avis avis-attention">
          <Icone nom="alerte" taille={20} className="avis-icone" />
          <span>Bulletin historique : il décrit un changement passé. Vérifier la fiche courante.</span>
        </p>
      )}
      {p.categorie === 'feuillet' && (
        <p className="avis avis-attention">
          <Icone nom="alerte" taille={20} className="avis-icone" />
          <span>
            Texte extrait d’un feuillet destiné aux personnes à vacciner : les tableaux sont aplatis. Lire le PDF officiel; l’indication
            professionnelle se vérifie dans le PIQ.
          </span>
        </p>
      )}
      <HtmlSource html={p.html} className="passage-local" niveauBase={2} />
      {(precedent || suivant) && (
        <nav className="voisins" aria-label="Passages voisins de la même page">
          {precedent ? (
            <Link to={`/passages/${encodeURIComponent(precedent.id)}`} className="voisin precedent">
              <span className="voisin-sens">
                <Icone nom="fleche-gauche" taille={16} epaisseur={2} />
                Passage précédent
              </span>
              <span className="voisin-titre">{precedent.rubrique.at(-1)}</span>
            </Link>
          ) : (
            <span />
          )}
          {suivant && (
            <Link to={`/passages/${encodeURIComponent(suivant.id)}`} className="voisin suivant">
              <span className="voisin-sens">
                Passage suivant
                <Icone nom="fleche-droite" taille={16} epaisseur={2} />
              </span>
              <span className="voisin-titre">{suivant.rubrique.at(-1)}</span>
            </Link>
          )}
        </nav>
      )}
    </article>
  );
}
