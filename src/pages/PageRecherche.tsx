import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { CategoriePage } from '../contrat/types';
import { useConsultation } from '../etat/consultation';
import { useDonnees } from '../etat/donnees';
import { fichesCorrespondantes } from '../moteur/recherche';
import { BadgeNature, LienOfficiel } from '../composants/communs';

export const LIBELLES_CATEGORIE: Record<CategoriePage, string> = {
  courant: 'Fiche ou rubrique courante',
  historique: 'Bulletin historique (principales modifications)',
  bibliographie: 'Bibliographie',
  feuillet: 'Feuillet pour la personne à vacciner',
};
const ORDRE: CategoriePage[] = ['courant', 'feuillet', 'historique', 'bibliographie'];
const PAR_PAGE = 20;

export function PageRecherche() {
  const { donnees, corpus } = useDonnees();
  const { recherche, setRecherche } = useConsultation();
  const [saisie, setSaisie] = useState(recherche.texte);
  const [nombre, setNombre] = useState(PAR_PAGE);

  const res = useMemo(
    () => (corpus && recherche.texte.trim() ? corpus.index.rechercher(recherche.texte, { elargie: recherche.elargie, categories: recherche.categories }) : null),
    [corpus, recherche],
  );
  const fiches = useMemo(() => (donnees && recherche.texte ? fichesCorrespondantes(donnees.fiches, recherche.texte) : []), [donnees, recherche.texte]);

  const lancer = (e: React.FormEvent) => {
    e.preventDefault();
    setNombre(PAR_PAGE);
    setRecherche({ texte: saisie, elargie: false });
  };
  const basculerCategorie = (c: CategoriePage) =>
    setRecherche({ categories: recherche.categories.includes(c) ? recherche.categories.filter((x) => x !== c) : [...recherche.categories, c] });

  return (
    <div className="page-recherche">
      <h1>Rechercher dans le PIQ</h1>
      <form role="search" onSubmit={lancer} className="formulaire-recherche">
        <label htmlFor="champ-recherche">Nom de vaccin, sigle, maladie ou situation</label>
        <div className="ligne-recherche">
          <input
            id="champ-recherche"
            type="search"
            value={saisie}
            onChange={(e) => setSaisie(e.target.value)}
            placeholder="ex. Zona-SU, hépatite B, hémodialyse, grossesse"
            aria-describedby="aide-recherche"
          />
          <button type="submit" className="bouton">
            Rechercher
          </button>
        </div>
        <p id="aide-recherche" className="aide">
          Recherche locale, sans égard à la casse ni aux accents; sigles et synonymes courants développés (ex. HB → hépatite B, Inf →
          influenza). La requête n’est ni enregistrée ni transmise.
        </p>
        <label className="case">
          <input type="checkbox" checked={recherche.elargie} onChange={(e) => setRecherche({ elargie: e.target.checked })} /> Recherche
          élargie (n’importe lequel des mots, orthographe approchée)
        </label>
      </form>

      {!corpus && <p role="status">Chargement du corpus et de l’index…</p>}

      {recherche.texte && res && (
        <>
          <fieldset className="categories">
            <legend>Types de passages</legend>
            {ORDRE.map((c) => (
              <label key={c} className="case">
                <input type="checkbox" checked={recherche.categories.includes(c)} onChange={() => basculerCategorie(c)} /> {LIBELLES_CATEGORIE[c]} (
                {res.parCategorie[c]})
              </label>
            ))}
          </fieldset>

          {fiches.length > 0 && (
            <section aria-labelledby="titre-fiches-directes" className="fiches-directes">
              <h2 id="titre-fiches-directes">Fiches correspondantes</h2>
              <ul>
                {fiches.map((f) => (
                  <li key={f.id}>
                    <Link to={`/fiches/${f.id}`}>{f.titre}</Link> <BadgeNature nature={f.nature} /> — {f.indications.length} ligne(s) d’indication,
                    mise à jour {f.mise_a_jour_affichee}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <h2 aria-live="polite">
            {res.resultats.length} passage{res.resultats.length > 1 ? 's' : ''} pour « {recherche.texte} »
            {recherche.elargie ? ' (recherche élargie)' : ''}
          </h2>

          {res.resultats.length === 0 && (
            <div className="etat-vide" role="status">
              <p>
                <strong>Aucun passage trouvé avec ces critères.</strong>
              </p>
              <p>Élargir la recherche :</p>
              <ul className="actions-vides">
                {!recherche.elargie && (
                  <li>
                    <button type="button" className="bouton secondaire" onClick={() => setRecherche({ elargie: true })}>
                      Chercher n’importe lequel des mots, orthographe approchée
                    </button>
                  </li>
                )}
                {recherche.categories.length < ORDRE.length && (
                  <li>
                    <button type="button" className="bouton secondaire" onClick={() => setRecherche({ categories: ORDRE })}>
                      Inclure tous les types de passages
                    </button>
                  </li>
                )}
                <li>
                  <Link to="/fiches">Parcourir la liste des fiches</Link>
                </li>
                <li>
                  <LienOfficiel href="https://msss.gouv.qc.ca/professionnels/vaccination/protocole-d-immunisation-du-quebec-piq/">
                    Sommaire officiel du PIQ
                  </LienOfficiel>
                </li>
              </ul>
            </div>
          )}

          <ol className="liste-passages">
            {res.resultats.slice(0, nombre).map((r) => (
              <li key={r.passage.id} className={`passage cat-${r.passage.categorie}`}>
                <h3>
                  <Link to={`/passages/${encodeURIComponent(r.passage.id)}`}>{r.passage.titre_page}</Link>
                </h3>
                <p className="chemin">
                  <span className={`badge categorie cat-${r.passage.categorie}`}>{LIBELLES_CATEGORIE[r.passage.categorie]}</span>{' '}
                  {r.passage.chapitre_libelle} › {r.passage.rubrique.join(' › ')}
                  {r.passage.date_affichee && <> · mise à jour affichée {r.passage.date_affichee}</>}
                </p>
                {r.extrait.map((x, k) => (
                  <p key={k} className="extrait">
                    {x.avant}
                    {x.correspondance && <mark>{x.correspondance}</mark>}
                    {x.apres}
                  </p>
                ))}
                <p className="liens">
                  <Link to={`/passages/${encodeURIComponent(r.passage.id)}`}>Afficher le passage</Link>
                  <LienOfficiel href={r.passage.url_officielle}>
                    {r.passage.categorie === 'feuillet' ? 'Ouvrir le PDF officiel' : r.passage.ancre_exacte ? 'Ouvrir la rubrique officielle' : r.passage.ancre ? 'Ouvrir la rubrique parente officielle' : 'Ouvrir la page officielle'}
                  </LienOfficiel>
                  {!r.passage.ancre_exacte && r.passage.categorie !== 'feuillet' && (
                    <span className="aide"> Repérer le titre « {r.passage.rubrique.at(-1)} » dans la page.</span>
                  )}
                </p>
              </li>
            ))}
          </ol>
          {res.resultats.length > nombre && (
            <button type="button" className="bouton secondaire" onClick={() => setNombre((n) => n + PAR_PAGE)}>
              Afficher {Math.min(PAR_PAGE, res.resultats.length - nombre)} passages de plus
            </button>
          )}
        </>
      )}
      {!recherche.texte && donnees && (
        <p>
          Ou <Link to="/fiches">parcourir les {donnees.fiches.length} fiches avec lignes d’indication</Link>.
        </p>
      )}
    </div>
  );
}
