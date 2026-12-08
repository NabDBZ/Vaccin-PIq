import { useEffect, useRef } from 'react';
import { BrowserRouter, Link, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { BookOpen, Database, RotateCcw, Search, ShieldPlus, UserRound } from 'lucide-react';
import { FournisseurConsultation, useConsultation } from './etat/consultation';
import { FournisseurDonnees, useDonnees } from './etat/donnees';
import { PageProfil } from './pages/PageProfil';
import { PageRecherche } from './pages/PageRecherche';
import { PageFiche, PageIntrouvable, PageListeFiches } from './pages/PageFiche';
import { PagePassage } from './pages/PagePassage';
import { PageCouverture } from './pages/PageCouverture';

const ONGLETS = [
  { vers: '/', libelle: 'Consultation', Icone: UserRound, fin: true },
  { vers: '/recherche', libelle: 'Recherche', Icone: Search, fin: false },
  { vers: '/fiches', libelle: 'Fiches', Icone: BookOpen, fin: false },
  { vers: '/couverture', libelle: 'Couverture', Icone: Database, fin: false },
];

/** Place le focus dans le champ Âge dès qu’il est rendu (après navigation et réinitialisation du profil). */
function focaliserAge(essais = 10) {
  requestAnimationFrame(() => {
    const champ = document.getElementById('age-valeur');
    if (champ) {
      champ.focus();
      return;
    }
    if (essais > 0) focaliserAge(essais - 1);
  });
}

function Gabarit() {
  const { donnees, erreur } = useDonnees();
  const { nouveauProfil } = useConsultation();
  const lieu = useLocation();
  const naviguer = useNavigate();
  const principal = useRef<HTMLElement>(null);
  const cheminPrecedent = useRef(lieu.pathname);
  const focusAgeDemande = useRef(false);

  // À chaque changement de page : remonter en haut et placer le focus sur le contenu principal
  // (sauf après « Nouveau profil », où le focus va dans le champ Âge).
  useEffect(() => {
    if (cheminPrecedent.current === lieu.pathname) return;
    cheminPrecedent.current = lieu.pathname;
    window.scrollTo(0, 0);
    if (focusAgeDemande.current) {
      focusAgeDemande.current = false;
      return;
    }
    principal.current?.focus({ preventScroll: true });
  }, [lieu.pathname]);

  const nouveau = () => {
    nouveauProfil();
    if (lieu.pathname !== '/') {
      focusAgeDemande.current = true;
      naviguer('/');
    }
    // Après le rendu du nouveau profil (double image) : focus dans Âge.
    requestAnimationFrame(() => focaliserAge());
  };

  return (
    <>
      <a href="#contenu" className="lien-evitement">
        Aller au contenu
      </a>
      <header className="entete">
        <div className="entete-interieur">
          <Link to="/" className="marque">
            <span className="monogramme" aria-hidden="true">
              <ShieldPlus strokeWidth={1.75} />
            </span>
            <span className="marque-texte">
              <span className="nom-outil">Consultation du PIQ</span>
              {donnees && (
                <span className="date-corpus">
                  Corpus du <time dateTime={donnees.edition.date_collecte}>{donnees.edition.date_collecte}</time>
                </span>
              )}
            </span>
          </Link>
          <nav aria-label="Navigation principale" className="nav-principale">
            <ul>
              {ONGLETS.map(({ vers, libelle, Icone, fin }) => (
                <li key={vers}>
                  <NavLink to={vers} end={fin}>
                    <Icone aria-hidden="true" strokeWidth={1.75} />
                    {libelle}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
          <div className="entete-actions">
            <button type="button" className="bouton secondaire petit nouveau" onClick={nouveau}>
              <RotateCcw aria-hidden="true" strokeWidth={1.75} />
              Nouveau profil
            </button>
          </div>
        </div>
      </header>
      <main id="contenu" ref={principal} tabIndex={-1}>
        {erreur && (
          <p className="erreur" role="alert">
            {erreur}
          </p>
        )}
        {!donnees && !erreur && (
          <p role="status" className="chargement">
            Chargement des données de l’édition…
          </p>
        )}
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
          Contenu repris du <cite>Protocole d’immunisation du Québec</cite> (Gouvernement du Québec) à des fins de consultation
{' '}
          <span className="sep" aria-hidden="true">·</span>{' '}
          Règles candidates à la révision clinique : toujours vérifier le texte officiel
{' '}
          <span className="sep" aria-hidden="true">·</span>{' '}
          Aucun renseignement de profil n’est conservé, transmis ni placé dans les adresses.
        </p>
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
