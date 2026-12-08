/** Planche de démonstration des assets (hors routage de l'app) : /src/composants/icones/apercu.html */
import { createRoot } from 'react-dom/client';
import { GROUPES_ICONES, Icone, type NomIcone } from './Icone';
import { MarqueOutil } from './MarqueOutil';
import { Illustration, MotifFond, MOTIF_GRADUATIONS_URI, NOMS_ILLUSTRATIONS } from './Illustrations';
import marqueUrl from '../../assets/marque-outil.svg';
import faviconUrl from '../../assets/favicon-outil.svg';

const css = `
  * { box-sizing: border-box; }
  body { margin: 0; background: #f7fafc; color: #001449; font: 14px/1.5 Roboto, Arial, sans-serif; }
  main { width: 1280px; margin: 0 auto; padding: 32px 40px 48px; }
  h1 { font: 600 26px/1.1 'Bricolage Grotesque', Arial, sans-serif; letter-spacing: -0.03em; margin: 0 0 4px; }
  h2 { font-size: 11px; text-transform: uppercase; letter-spacing: .13em; color: #084a91; margin: 28px 0 10px; font-weight: 500; }
  .sous { color: #536579; margin: 0 0 8px; }
  .grille { display: grid; grid-template-columns: repeat(9, 1fr); border-top: 1px solid #dae4ed; border-left: 1px solid #dae4ed; background: #fff; }
  .cell { border-right: 1px solid #dae4ed; border-bottom: 1px solid #dae4ed; padding: 12px 6px 8px; display: flex; flex-direction: column; align-items: center; gap: 6px; }
  .tailles { display: flex; align-items: center; gap: 10px; color: #001449; }
  .tailles .b { color: #084a91; }
  .nom { font: 11px/1.2 ui-monospace, Menlo, monospace; color: #536579; text-align: center; }
  .rang { display: flex; gap: 24px; align-items: flex-start; flex-wrap: wrap; }
  .carte { background: #fff; border: 1px solid #dae4ed; border-radius: 6px; padding: 14px; display: flex; flex-direction: column; gap: 8px; align-items: flex-start; }
  .sombre { background: #001449; }
  .motif { position: relative; width: 280px; height: 130px; border: 1px solid #dae4ed; border-radius: 6px; background: #eef6fa; overflow: hidden; }
  .regle { width: 280px; height: 12px; background-image: ${MOTIF_GRADUATIONS_URI}; background-repeat: repeat-x; }
`;

function Planche() {
  return (
    <main>
      <style>{css}</style>
      <h1>Assets graphiques · Consultation du PIQ</h1>
      <p className="sous">Icônes : grille 24, trait 1.75, currentColor. Chaque icône est montrée à 16, 20 et 24 px (la dernière en blue #084a91).</p>

      <h2>Marque de l'outil</h2>
      <div className="rang">
        <div className="carte"><MarqueOutil hauteur={48} /><span className="nom">MarqueOutil variante="complete" · 48 px</span></div>
        <div className="carte"><MarqueOutil hauteur={32} /><span className="nom">complete · 32 px</span></div>
        <div className="carte"><MarqueOutil variante="compacte" hauteur={64} /><span className="nom">compacte · 64</span></div>
        <div className="carte"><MarqueOutil variante="compacte" /><span className="nom">compacte · 32</span></div>
        <div className="carte"><MarqueOutil variante="compacte" hauteur={16} /><span className="nom">16</span></div>
        <div className="carte"><img src={marqueUrl} height={40} alt="" /><span className="nom">assets/marque-outil.svg</span></div>
        <div className="carte"><img src={faviconUrl} height={32} alt="" /><span className="nom">assets/favicon-outil.svg</span></div>
      </div>

      {GROUPES_ICONES.map((g) => (
        <section key={g.titre}>
          <h2>{g.titre} · {g.noms.length}</h2>
          <div className="grille">
            {g.noms.map((n) => (
              <div className="cell" key={n}>
                <div className="tailles">
                  <Icone nom={n} taille={16} />
                  <Icone nom={n} taille={20} />
                  <Icone nom={n} taille={24} className="b" />
                </div>
                <span className="nom">{n}</span>
              </div>
            ))}
          </div>
        </section>
      ))}

      <h2>Illustrations</h2>
      <div className="rang">
        {NOMS_ILLUSTRATIONS.map((n) => (
          <div className="carte" key={n}><Illustration nom={n} largeur={270} /><span className="nom">{n}</span></div>
        ))}
      </div>

      <h2>Motifs de fond</h2>
      <div className="rang">
        <div className="carte"><div className="motif"><MotifFond motif="points" /></div><span className="nom">MotifFond motif="points"</span></div>
        <div className="carte"><div className="motif"><MotifFond motif="graduations" /></div><span className="nom">MotifFond motif="graduations"</span></div>
        <div className="carte"><div className="regle" /><span className="nom">MOTIF_GRADUATIONS_URI (repeat-x)</span></div>
      </div>
    </main>
  );
}

/** Icônes redessinées en v4.1, montrées au pixel près dans la planche de zoom (`?zoom`). */
const ICONES_REDESSINEES: NomIcone[] = [
  'rein', 'foie', 'grossesse', 'coeur-poumon', 'diabete', 'exposition', 'anticorps', 'immunoglobulines', 'test',
  'nouveau-ne', 'nourrisson', 'adolescent', 'intervalle', 'contre-indication', 'note', 'raccourci-clavier', 'profil-fictif',
];

/** Rendu brut à DSF 1 (16, 20, 24 px) : la capture est ensuite agrandie à 400 % sans lissage. */
function Zoom() {
  return (
    <div id="zoom" style={{ display: 'inline-grid', gridTemplateColumns: 'repeat(6, 96px)', background: '#fff', color: '#001449', padding: 4 }}>
      {ICONES_REDESSINEES.map((n) => (
        <div key={n} data-nom={n} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, height: 32 }}>
          <Icone nom={n} taille={16} />
          <Icone nom={n} taille={20} />
          <Icone nom={n} taille={24} />
        </div>
      ))}
      <div data-nom="marque compacte 16 · 24 · 32" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, height: 40, gridColumn: 'span 2' }}>
        <MarqueOutil variante="compacte" hauteur={16} titre={null} />
        <MarqueOutil variante="compacte" hauteur={24} titre={null} />
        <MarqueOutil variante="compacte" hauteur={32} titre={null} />
      </div>
      <div data-nom="favicon-outil.svg 16 · 24 · 32" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, height: 40, gridColumn: 'span 2' }}>
        <img src={faviconUrl} width={16} height={16} alt="" />
        <img src={faviconUrl} width={24} height={24} alt="" />
        <img src={faviconUrl} width={32} height={32} alt="" />
      </div>
    </div>
  );
}

const racine = createRoot(document.getElementById('planche')!);
racine.render(new URLSearchParams(location.search).has('zoom') ? <Zoom /> : <Planche />);
