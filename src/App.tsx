import { useEffect, useRef } from 'react';
import { BrowserRouter, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { FournisseurConsultation, useConsultation } from './etat/consultation';
import { FournisseurDonnees, useDonnees } from './etat/donnees';
import { PageProfil } from './pages/PageProfil';
import { PageRecherche } from './pages/PageRecherche';
import { PageFiche, PageIntrouvable, PageListeFiches } from './pages/PageFiche';
import { PagePassage } from './pages/PagePassage';
import { PageCouverture } from './pages/PageCouverture';

function Gabarit() {
  const { donnees, erreur } = useDonnees();
  const { nouveauProfil } = useConsultation();
  const lieu = useLocation();
  const naviguer = useNavigate();
  const principal = useRef<HTMLElement>(null);
  const cheminPrecedent = useRef(lieu.pathname);

  // À chaque changement de page : remonter en haut et placer le focus sur le contenu principal.
  useEffect(() => {
    if (cheminPrecedent.current === lieu.pathname) return;
    cheminPrecedent.current = lieu.pathname;
    window.scrollTo(0, 0);
    principal.current?.focus({ preventScroll: true });
  }, [lieu.pathname]);

  const nouveau = () => {
    nouveauProfil();
    if (lieu.pathname !== '/') naviguer('/');
  };

  return (
    <>
      <a href="#contenu" className="lien-evitement">
        Aller au contenu
      </a>
      <header className="entete">
        <div className="entete-haut">
          <div className="marque">
            <span className="monogramme" aria-hidden="true">
              PIQ
            </span>
            <div>
              <p className="nom-outil">Consultation du PIQ par profil</p>
              <p className="sous-titre">Recherche documentaire — la décision revient au clinicien</p>
            </div>
          </div>
          {donnees && (
            <p className="date-corpus">
              <span className="sr-only">Données : </span>Corpus du <time dateTime={donnees.edition.date_collecte}>{donnees.edition.date_collecte}</time>
              <span className="edition"> · édition {donnees.edition.id}</span>
            </p>
          )}
          {lieu.pathname !== '/' && (
          <button type="button" className="bouton secondaire nouveau" onClick={nouveau}>
            <span className="icone" aria-hidden="true">
              ↺
            </span>
            Nouveau profil
          </button>
          )}
        </div>
        <nav aria-label="Navigation principale" className="nav-principale">
          <ul>
            <li>
              <NavLink to="/" end>
                Par profil
              </NavLink>
            </li>
            <li>
              <NavLink to="/recherche">
                <span>
                  Recherche<span className="nav-long"> dans le PIQ</span>
                </span>
              </NavLink>
            </li>
            <li>
              <NavLink to="/fiches">Fiches</NavLink>
            </li>
            <li>
              <NavLink to="/couverture">Couverture</NavLink>
            </li>
          </ul>
        </nav>
      </header>
      <main id="contenu" ref={principal} tabIndex={-1}>
        {erreur && (
          <p className="erreur" role="alert">
            {erreur}
          </p>
        )}
        {!donnees && !erreur && <p role="status">Chargement des données de l’édition…</p>}
        {donnees && (
          <Routes>
            <Route path="/" element={<PageProfil />} />
            <Route path="/recherche" element={<PageRecherche />} />
            <Route path="/fiches" element={<PageListeFiches />} />
            <Route path="/fiches/:id" element={<PageFiche />} />
            <Route path="/passages/:id" element={<PagePassage />} />
            <Route path="/couverture" element={<PageCouverture />} />
            <Route path="*" element={<PageIntrouvable />} />
          </Routes>
        )}
      </main>
      <footer className="pied">
        <p>
          Contenu repris du <cite>Protocole d’immunisation du Québec</cite> (Gouvernement du Québec) à des fins de consultation. Règles
          structurées candidates à la révision clinique : toujours vérifier le texte officiel.
        </p>
        <p>Aucun renseignement de profil n’est conservé, transmis ni placé dans les adresses. « Nouveau profil » efface tout.</p>
      </footer>
    </>
  );
}

export default function App() {
  return (
    <FournisseurDonnees>
      <FournisseurConsultation>
        <BrowserRouter>
          <Gabarit />
        </BrowserRouter>
      </FournisseurConsultation>
    </FournisseurDonnees>
  );
}
