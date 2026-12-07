import { Link, useNavigate, useParams } from 'react-router-dom';
import { useDonnees } from '../etat/donnees';
import { HtmlSource, LienOfficiel } from '../composants/communs';
import { LIBELLES_CATEGORIE } from './PageRecherche';

export function PagePassage() {
  const { id } = useParams();
  const { corpus } = useDonnees();
  const naviguer = useNavigate();
  if (!corpus) return <p role="status">Chargement du corpus…</p>;
  const p = corpus.parId.get(decodeURIComponent(id ?? ''));
  if (!p)
    return (
      <div>
        <h1>Passage introuvable</h1>
        <Link to="/recherche">Rechercher dans le PIQ</Link>
      </div>
    );
  const voisins = corpus.passages.filter((x) => x.page_id === p.page_id);
  const rang = voisins.findIndex((x) => x.id === p.id);
  return (
    <article className="page-passage">
      <p className="fil">
        <button type="button" className="lien-bouton" onClick={() => naviguer(-1)}>
          ← Retour
        </button>{' '}
        · <Link to="/">Résultats du profil</Link> · <Link to="/recherche">Recherche</Link>
      </p>
      <p className={`badge categorie cat-${p.categorie}`}>{LIBELLES_CATEGORIE[p.categorie]}</p>
      <h1>{p.titre_page}</h1>
      <p className="chemin">
        {p.chapitre_libelle} › {p.rubrique.join(' › ')}
      </p>
      <p className="meta">
        {p.date_affichee ? <>Mise à jour affichée par le PIQ : {p.date_affichee}. </> : <>Date de mise à jour non publiée dans ce document. </>}
        Texte collecté le {corpus.pages.find((x) => x.id === p.page_id)?.date_collecte ?? '—'}.
      </p>
      <p>
        <LienOfficiel href={p.url_officielle}>
          {p.categorie === 'feuillet' ? 'Ouvrir le PDF officiel' : p.ancre_exacte ? 'Ouvrir cette rubrique sur le site officiel' : p.ancre ? 'Ouvrir la rubrique parente sur le site officiel' : 'Ouvrir la page officielle'}
        </LienOfficiel>
        {!p.ancre_exacte && p.categorie !== 'feuillet' && <> — aucune ancre fiable pour cette rubrique : repérer le titre « {p.rubrique.at(-1)} ».</>}
      </p>
      {p.categorie === 'historique' && (
        <p className="avertissement">Bulletin historique : il décrit un changement passé. Vérifier la fiche courante.</p>
      )}
      {p.categorie === 'feuillet' && (
        <p className="avertissement">
          Texte extrait d’un feuillet destiné aux personnes à vacciner : les tableaux sont aplatis. Lire le PDF officiel; l’indication
          professionnelle se vérifie dans le PIQ.
        </p>
      )}
      <HtmlSource html={p.html} className="passage-local" />
      <nav className="voisins" aria-label="Passages voisins de la même page">
        {rang > 0 && <Link to={`/passages/${encodeURIComponent(voisins[rang - 1].id)}`}>← {voisins[rang - 1].rubrique.at(-1)}</Link>}
        {rang < voisins.length - 1 && <Link to={`/passages/${encodeURIComponent(voisins[rang + 1].id)}`}>{voisins[rang + 1].rubrique.at(-1)} →</Link>}
      </nav>
    </article>
  );
}
