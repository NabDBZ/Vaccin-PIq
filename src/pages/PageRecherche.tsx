import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { CategoriePage } from '../contrat/types';
import { PAR_PAGE_RECHERCHE as PAR_PAGE, useConsultation } from '../etat/consultation';
import { useDonnees } from '../etat/donnees';
import { fichesCorrespondantes } from '../moteur/recherche';
import { BadgeNature, LienOfficiel, PictoNature, Reglette, ResumeCodes, Surtitre } from '../composants/communs';
import { Icone } from '../composants/icones/Icone';
import { Illustration } from '../composants/icones/Illustrations';

export const LIBELLES_CATEGORIE: Record<CategoriePage, string> = {
  courant: 'Fiche ou rubrique courante',
  historique: 'Bulletin historique (principales modifications)',
  bibliographie: 'Bibliographie',
  feuillet: 'Feuillet pour la personne à vacciner',
};
/** Libellés courts pour les puces de filtre et les badges de résultat. */
export const LIBELLES_CATEGORIE_COURTS: Record<CategoriePage, string> = {
  courant: 'Fiche ou rubrique courante',
  historique: 'Bulletin historique',
  bibliographie: 'Bibliographie',
  feuillet: 'Feuillet',
};
const ORDRE: CategoriePage[] = ['courant', 'feuillet', 'historique', 'bibliographie'];
const EXEMPLES = ['hépatite B', 'Zona-SU', 'hémodialyse', 'grossesse', 'asplénie', 'rage postexposition', 'voyageur', 'travailleur de la santé'];

function libelleLienOfficiel(p: { categorie: CategoriePage; ancre_exacte: boolean; ancre: string | null }) {
  if (p.categorie === 'feuillet') return 'Ouvrir le PDF officiel';
  if (p.ancre_exacte) return 'Ouvrir la rubrique officielle';
  if (p.ancre) return 'Ouvrir la rubrique parente officielle';
  return 'Ouvrir la page officielle';
}

export function PageRecherche() {
  const { donnees, indexRecherche, erreurIndex, demanderIndex } = useDonnees();
  const { recherche, setRecherche } = useConsultation();
  const [saisie, setSaisie] = useState(recherche.texte);
  /** Vrai après une tentative de recherche sans aucun caractère significatif (espaces seulement). */
  const [saisieVide, setSaisieVide] = useState(false);
  const nombre = recherche.nombre;

  // L’index n’est construit que lorsqu’on vient sur cette page (par tranches, sans bloquer la saisie).
  useEffect(() => demanderIndex(), [demanderIndex]);

  // Recherche sans extraits; ceux-ci ne sont calculés que pour la tranche affichée (lecture de r.extrait).
  const res = useMemo(
    () =>
      indexRecherche && recherche.texte.trim()
        ? indexRecherche.rechercher(recherche.texte, { elargie: recherche.elargie, categories: recherche.categories })
        : null,
    [indexRecherche, recherche.texte, recherche.elargie, recherche.categories],
  );
  const motsTropCourants = useMemo(
    () => !!indexRecherche && !!recherche.texte.trim() && !indexRecherche.construireRequete(recherche.texte, recherche.elargie),
    [indexRecherche, recherche.texte, recherche.elargie],
  );
  const fiches = useMemo(() => (donnees && recherche.texte ? fichesCorrespondantes(donnees.fiches, recherche.texte) : []), [donnees, recherche.texte]);
  const fichesTriees = useMemo(() => (donnees ? [...donnees.fiches].sort((a, b) => a.sigle.localeCompare(b.sigle, 'fr')) : []), [donnees]);

  const lancer = (e: React.FormEvent) => {
    e.preventDefault();
    const texte = saisie.trim();
    setSaisieVide(!texte);
    setRecherche({ texte, elargie: false, nombre: PAR_PAGE });
  };
  const essayer = (q: string) => {
    setSaisie(q);
    setSaisieVide(false);
    setRecherche({ texte: q, elargie: false, nombre: PAR_PAGE });
  };
  const basculerCategorie = (c: CategoriePage) =>
    setRecherche({ categories: recherche.categories.includes(c) ? recherche.categories.filter((x) => x !== c) : [...recherche.categories, c] });

  return (
    <div className="page-recherche">
      <header className="entete-section">
        <Surtitre>Recherche documentaire</Surtitre>
        <h1>Rechercher dans le PIQ</h1>
        <p className="chapeau">Tout le texte du protocole, des fiches aux feuillets, consultable hors ligne.</p>
      </header>
      <form role="search" onSubmit={lancer} className={`formulaire-recherche ${recherche.texte ? 'a-requete' : ''}`}>
        <label htmlFor="champ-recherche">Nom de vaccin, sigle, maladie ou situation</label>
        <div className="ligne-recherche">
          <Icone nom="recherche" taille={22} className="loupe" />
          <input
            id="champ-recherche"
            type="search"
            value={saisie}
            onChange={(e) => setSaisie(e.target.value)}
            placeholder="ex. Zona-SU, hépatite B, hémodialyse"
            aria-describedby="aide-recherche"
            autoComplete="off"
            spellCheck={false}
          />
          <button type="submit" className="bouton">
            Rechercher
          </button>
        </div>
        <p id="aide-recherche" className="aide">
          Sans égard à la casse ni aux accents; sigles et synonymes développés (HB → hépatite B, Inf → influenza). Recherche locale : la requête
          n’est ni enregistrée ni transmise.
        </p>
        <label className="case-a-cocher option-elargie">
          <input type="checkbox" checked={recherche.elargie} onChange={(e) => setRecherche({ elargie: e.target.checked })} />
          <span>
            Recherche élargie <span className="aide-en-ligne">(n’importe lequel des mots, orthographe approchée)</span>
          </span>
        </label>
      </form>

      {!indexRecherche && !erreurIndex && (
        <p role="status" className="chargement">
          Chargement du corpus et de l’index…
          {recherche.texte && ' La recherche sera lancée dès que l’index sera prêt.'}
        </p>
      )}
      {erreurIndex && (
        <p role="alert" className="chargement">
          {erreurIndex}
        </p>
      )}

      {saisieVide && !recherche.texte && (
        <p role="status" className="etat-vide-recherche saisie-vide">
          <strong>Aucun terme à rechercher.</strong> Saisir un nom de vaccin, un sigle, une maladie ou une situation, ou choisir un exemple
          ci-dessous.
        </p>
      )}

      {recherche.texte && res && (
        <>
          <div className="barre-resultats">
            <h2 aria-live="polite" className="compte-resultats">
              {res.resultats.length} passage{res.resultats.length > 1 ? 's' : ''} <span className="requete">pour « {recherche.texte} »</span>
              {recherche.elargie ? <span className="precision-requete"> (recherche élargie)</span> : ''}
            </h2>
            <fieldset className="categories">
              <legend>Types de passages</legend>
              <div className="puces">
                {ORDRE.map((c) => {
                  const coche = recherche.categories.includes(c);
                  return (
                    <label key={c} className={`puce-filtre ${coche ? 'cochee' : ''}`} title={LIBELLES_CATEGORIE[c]}>
                      <input type="checkbox" checked={coche} onChange={() => basculerCategorie(c)} />
                      <span className="puce-texte">
                        {LIBELLES_CATEGORIE_COURTS[c]} <span className="compte-puce">({res.parCategorie[c]})</span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          </div>

          {fiches.length > 0 && (
            <section aria-labelledby="titre-fiches-directes" className="fiches-directes">
              <Surtitre numero="01">Fiches</Surtitre>
              <h2 id="titre-fiches-directes">Fiches correspondantes</h2>
              <ul>
                {fiches.map((f) => (
                  <li key={f.id}>
                    <PictoNature nature={f.nature} className="icone-fiche" />
                    <Link to={`/fiches/${f.id}`} className="titre-fiche-directe">
                      {f.titre}
                    </Link>
                    <span className="meta-fiche">
                      <BadgeNature nature={f.nature} />
                      <ResumeCodes indications={f.indications} />
                      <span className="date-fiche">mise à jour {f.mise_a_jour_affichee}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {res.resultats.length === 0 && (
            <div className="etat-vide-recherche" role="status">
              <Illustration nom="aucun-resultat" largeur={216} className="illustration-vide" />
              <div className="etat-vide-corps">
              <p className="titre-vide">
                <strong>Aucun passage trouvé avec ces critères.</strong>
              </p>
              {motsTropCourants && <p>Les mots saisis sont trop courants pour être recherchés seuls (ex. « de », « la ») : ajouter un terme précis.</p>}
              <p>Vérifier l’orthographe, essayer un sigle ou un synonyme, ou élargir la recherche :</p>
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
                  <Link to="/fiches" className="bouton secondaire">
                    Parcourir la liste des fiches
                  </Link>
                </li>
                <li>
                  <LienOfficiel className="bouton secondaire" href="https://msss.gouv.qc.ca/professionnels/vaccination/protocole-d-immunisation-du-quebec-piq/">
                    Sommaire officiel du PIQ
                  </LienOfficiel>
                </li>
              </ul>
              </div>
            </div>
          )}

          {res.resultats.length > 0 && fiches.length > 0 && (
            <>
              <Surtitre numero="02">Passages</Surtitre>
              <h2 className="titre-passages">Passages</h2>
            </>
          )}
          <ol className="liste-passages">
            {res.resultats.slice(0, nombre).map((r) => {
              const lien = `/passages/${encodeURIComponent(r.passage.id)}`;
              return (
                <li key={r.passage.id} className={`passage cat-${r.passage.categorie}`}>
                  <h3>
                    <Link to={lien}>
                      {r.passage.titre_page}
                      {r.passage.rubrique.length > 0 && r.passage.rubrique.at(-1) !== r.passage.titre_page && (
                        <span className="rubrique-h3"> — {r.passage.rubrique.at(-1)}</span>
                      )}
                    </Link>
                  </h3>
                  <p className="chemin">
                    <span className={`badge categorie cat-${r.passage.categorie}`}>{LIBELLES_CATEGORIE_COURTS[r.passage.categorie]}</span>
                    <span className="ariane">
                      {r.passage.chapitre_libelle}
                      {r.passage.rubrique.map((x, i) => (
                        <span key={i}>
                          <span className="sep" aria-hidden="true">
                            {' '}
                            ›{' '}
                          </span>
                          <span className="sr-only">, </span>
                          {x}
                        </span>
                      ))}
                    </span>
                    {r.passage.date_affichee && <span className="date-passage"> · mise à jour {r.passage.date_affichee}</span>}
                  </p>
                  {r.extrait.map((x, k) => (
                    <p key={k} className="extrait">
                      {x.avant}
                      {x.correspondance && <mark>{x.correspondance}</mark>}
                      {x.apres}
                    </p>
                  ))}
                  <p className="liens">
                    <Link to={lien}>
                      Afficher le passage
                      <Icone nom="fleche-droite" taille={16} epaisseur={2} />
                    </Link>
                    <LienOfficiel href={r.passage.url_officielle}>{libelleLienOfficiel(r.passage)}</LienOfficiel>
                    {!r.passage.ancre_exacte && r.passage.categorie !== 'feuillet' && (
                      <span className="aide reperer">Repérer le titre « {r.passage.rubrique.at(-1)} » dans la page.</span>
                    )}
                  </p>
                </li>
              );
            })}
          </ol>
          {res.resultats.length > nombre && (
            <p className="plus">
              <button type="button" className="bouton secondaire" onClick={() => setRecherche({ nombre: nombre + PAR_PAGE })}>
                Afficher {Math.min(PAR_PAGE, res.resultats.length - nombre)} passages de plus
              </button>
              <span className="aide">
                {nombre} sur {res.resultats.length} affichés
              </span>
            </p>
          )}
        </>
      )}

      {!recherche.texte && donnees && (
        <div className="accueil-recherche">
          <Reglette />
          <section aria-labelledby="titre-exemples" className="bloc-exemples">
            <Surtitre numero="01">Exemples</Surtitre>
            <h2 id="titre-exemples">Essayer une recherche</h2>
            <ul className="puces exemples">
              {EXEMPLES.map((q) => (
                <li key={q}>
                  <button type="button" className="puce" onClick={() => essayer(q)}>
                    <Icone nom="recherche" taille={16} />
                    {q}
                  </button>
                </li>
              ))}
            </ul>
          </section>
          <section aria-labelledby="titre-acces-fiches" className="bloc-sigles">
            <Surtitre numero="02">Sigles</Surtitre>
            <div className="titre-bloc">
              <h2 id="titre-acces-fiches">Accès direct aux fiches</h2>
              <Link to="/fiches" className="lien-titre">
                Liste détaillée par type de produit
              </Link>
            </div>
            <p className="aide">{donnees.fiches.length} fiches avec lignes d’indication, par sigle.</p>
            <ul className="grille-sigles">
              {fichesTriees.map((f) => (
                <li key={f.id}>
                  <Link to={`/fiches/${f.id}`} className="puce puce-sigle" title={f.titre}>
                    {f.sigle}
                    <span className="sr-only"> — {f.titre.slice(f.titre.indexOf(':') + 1).trim()}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </div>
  );
}
