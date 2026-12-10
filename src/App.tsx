import { useEffect, useRef } from 'react';
import { BrowserRouter, Link, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { FournisseurConsultation, useConsultation } from './etat/consultation';
import { FournisseurDonnees, useDonnees } from './etat/donnees';
import { PageProfil } from './pages/PageProfil';
import { PageRecherche } from './pages/PageRecherche';
import { PageFiche, PageIntrouvable, PageListeFiches } from './pages/PageFiche';
import { PagePassage } from './pages/PagePassage';
import { PageCouverture } from './pages/PageCouverture';
import { allerAuxResultats, dateCourte } from './composants/PanneauProfil';
import { preferenceModeEssai } from './pages/PageProfil';
import type { Donnees } from './etat/donnees';
import { Icone } from './composants/icones/Icone';
import { MarqueOutil } from './composants/icones/MarqueOutil';

const NOM_OUTIL = 'Consultation du PIQ';

/** Titre du document par page : jamais de donnée de profil (seulement la page, la fiche ou la rubrique consultée). */
function titrePage(chemin: string, donnees: Donnees | null): string {
  const fiche = /^\/fiches\/([^/]+)/.exec(chemin);
  if (fiche) {
    const f = donnees?.ficheParId.get(decodeURIComponent(fiche[1]));
    return f ? `Fiche ${f.sigle} — ${NOM_OUTIL}` : `Page introuvable — ${NOM_OUTIL}`;
  }
  if (chemin.startsWith('/passages/')) return `Passage local du PIQ — ${NOM_OUTIL}`;
  const fixes: Record<string, string> = {
    '/': 'Consultation par profil',
    '/recherche': 'Recherche dans le PIQ',
    '/fiches': 'Fiches avec lignes d’indication',
    '/couverture': 'Couverture des données',
  };
  return `${fixes[chemin] ?? 'Page introuvable'} — ${NOM_OUTIL}`;
}

// « Couverture des données » (page technique) passe dans le pied de page.
const ONGLETS: { vers: string; libelle: string; fin: boolean }[] = [
  { vers: '/', libelle: 'Consultation', fin: true },
  { vers: '/recherche', libelle: 'Recherche', fin: false },
  { vers: '/fiches', libelle: 'Fiches', fin: false },
];

/** Avertit avant un rechargement ou une fermeture qui effacerait un profil en cours (rien n’est conservé ailleurs). */
function useAvertirAvantDeQuitter(actif: boolean) {
  useEffect(() => {
    if (!actif) return;
    const avertir = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      // Requis par certains navigateurs; le texte affiché est celui du navigateur.
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', avertir);
    return () => window.removeEventListener('beforeunload', avertir);
  }, [actif]);
}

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
  const { nouveauProfil, profil, numero, demo, etape, setModeEssai } = useConsultation();
  const lieu = useLocation();
  const naviguer = useNavigate();
  const principal = useRef<HTMLElement>(null);
  const cheminPrecedent = useRef(lieu.pathname);
  const focusAgeDemande = useRef(false);

  useEffect(() => {
    document.title = titrePage(lieu.pathname, donnees);
  }, [lieu.pathname, donnees]);

  // Règles non encore validées : affichées par défaut (badge « à vérifier »), sauf si l’utilisateur les a masquées
  // dans Options. Réappliqué après « Nouveau profil » et le chargement d’un exemple (qui réinitialisent ce réglage).
  useEffect(() => {
    setModeEssai(preferenceModeEssai());
  }, [numero, demo, setModeEssai]);

  const profilEnCours = profil.age.valeur !== null || !!profil.age.date_naissance || Object.keys(profil.concepts).length > 0;
  useAvertirAvantDeQuitter(profilEnCours);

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
      {lieu.pathname === '/' && etape === 'resultat' && (
        // Second lien d’évitement : passe le profil et mène aux onglets et à l’exportation (sans changer l’URL).
        <a
          href="#colonne-resultats"
          className="lien-evitement"
          onClick={(e) => {
            e.preventDefault();
            allerAuxResultats();
          }}
        >
          Aller aux résultats
        </a>
      )}
      <header className="entete">
        <div className="entete-interieur">
          <Link to="/" className="marque">
            <MarqueOutil variante="complete" hauteur={36} titre={null} className="marque-complete" />
            <MarqueOutil variante="compacte" hauteur={32} titre={null} className="marque-compacte" />
            <span className="sr-only">Consultation du PIQ</span>
          </Link>
          <nav aria-label="Navigation principale" className="nav-principale">
            <ul>
              {ONGLETS.map(({ vers, libelle, fin }) => (
                <li key={vers}>
                  <NavLink to={vers} end={fin}>
                    {libelle}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
          {donnees && (
            <p className="date-corpus">
              PIQ à jour du <time dateTime={donnees.edition.date_collecte}>{dateCourte(donnees.edition.date_collecte)}</time>
            </p>
          )}
          <div className="entete-actions">
            <button type="button" className="bouton secondaire petit nouveau" onClick={nouveau}>
              <Icone nom="ajouter" taille={16} />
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
        <div className="pied-interieur">
          <MarqueOutil variante="compacte" hauteur={20} titre={null} className="pied-marque" />
          <p>
            Contenu repris du <cite>Protocole d’immunisation du Québec</cite> (Gouvernement du Québec)
            <span className="sep" aria-hidden="true">·</span>
            Toujours vérifier le texte officiel avant d’administrer
            <span className="sep" aria-hidden="true">·</span>
            Aucun renseignement n’est conservé ni transmis
            {donnees && (
              <span className="pied-date">
                <span className="sep" aria-hidden="true">·</span>
                PIQ à jour du {dateCourte(donnees.edition.date_collecte)}
              </span>
            )}
            <span className="sep" aria-hidden="true">·</span>
            <Link to="/couverture">Couverture des données</Link>
          </p>
        </div>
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
