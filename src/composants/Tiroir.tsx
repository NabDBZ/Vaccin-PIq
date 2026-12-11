/**
 * Tiroir de détail d’un produit, partagé par le plan vaccinal et la liste des produits.
 * Panneau latéral à droite (plein écran sur téléphone), construit sur `<dialog>` modal :
 * focus piégé, Échap ferme, le focus revient au bouton qui l’a ouvert.
 */
import { useEffect, useRef, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { ResultatProduit } from '../contrat/types';
import type { Vocabulaire } from '../moteur/logique';
import type { ElementPlan } from '../moteur/plan';
import { urlAdministration } from '../moteur/synthese';
import { useConsultation } from '../etat/consultation';
import { LienOfficiel, PictoNature, libelleNature } from './communs';
import { Icone } from './icones/Icone';
import { CarteProduit } from './Resultats';
import { usePassageAdministration } from './Calendrier';
import { calendrierProduit, citationReport, citationsStatut, doseEnClair, gratuiteEnClair, libelleStatut, momentEnClair, recuEnClair, schemaEnClair } from './planCommun';
import '../styles/plan.css';

export const nomCourt = (titre: string) => titre.split(' : ').slice(1).join(' : ') || titre;

export function TiroirProduit({
  produit,
  element,
  manuel = false,
  voc,
  dateReference,
  onFermer,
  children,
}: {
  produit: ResultatProduit;
  element?: ElementPlan | null;
  manuel?: boolean;
  voc: Vocabulaire;
  dateReference: string;
  onFermer: () => void;
  /** Contenu ajouté sous « Dans le plan » (ex. « Déjà reçu… » depuis le plan vaccinal). */
  children?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const { recus } = useConsultation();
  const fiche = produit.fiche;
  const idTitre = `tiroir-titre-${fiche.id}`;
  const local = usePassageAdministration()(fiche);
  const officielAdmin = urlAdministration(fiche);

  const fermer = useRef(onFermer);
  fermer.current = onFermer;
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    const avant = document.activeElement as HTMLElement | null;
    if (!d.open) d.showModal();
    d.querySelector<HTMLElement>('.fermer-tiroir')?.focus();
    // En mode strict (développement), l’effet est rejoué : l’événement « close » de la première
    // fermeture arrive après la réouverture ; on l’ignore si le tiroir est de nouveau ouvert.
    const surFermeture = () => {
      if (!d.open) fermer.current();
    };
    d.addEventListener('close', surFermeture);
    return () => {
      d.removeEventListener('close', surFermeture);
      if (d.open) d.close();
      // Retour du focus au déclencheur (s’il est encore dans la page).
      requestAnimationFrame(() => !d.open && avant?.isConnected && avant.focus({ preventScroll: true }));
    };
  }, []);

  const schema = element ? schemaEnClair(element, true) : null;
  const gratuite = element ? gratuiteEnClair(element.code) : null;
  const recu = recuEnClair(recus[fiche.id]);
  const citation = element ? citationReport(element) : null;
  const statutPIQ = element ? citationsStatut(element) : null;
  const autresExtraits = statutPIQ ? statutPIQ.extraits.filter((x) => x.texte !== citation) : [];

  return (
    <dialog
      ref={ref}
      className="tiroir"
      aria-labelledby={idTitre}
      onClick={(e) => {
        // Clic sur le fond (hors du panneau) : fermer.
        if (e.target === e.currentTarget) ref.current?.close();
      }}
    >
      <div className="tiroir-panneau">
        <header className="tiroir-tete">
          <PictoNature nature={fiche.nature} taille={24} className="tuile-plan" />
          <div className="tiroir-titres">
            <p className="tiroir-surtitre">{libelleNature(fiche.nature)} · détails</p>
            <h2 id={idTitre}>
              <span className="sigle">{fiche.sigle}</span>
              <span className="tiroir-nom">{nomCourt(fiche.titre)}</span>
            </h2>
          </div>
          <button type="button" className="fermer-tiroir" onClick={() => ref.current?.close()}>
            <Icone nom="fermer" taille={20} />
            <span className="sr-only">Fermer les détails</span>
          </button>
        </header>

        <div className="tiroir-defilement">
          {element && (
            <section className="tiroir-section" aria-labelledby={`${idTitre}-plan`}>
              <h3 id={`${idTitre}-plan`}>Dans le plan</h3>
              <dl className="faits-tiroir">
                <div>
                  <dt>Statut</dt>
                  <dd>
                    {libelleStatut(element.statut)}
                    {manuel && ' · ajouté manuellement'}
                    {element.regleCandidate && !manuel && (
                      <span className="mention-validation"> · ◦ lien en cours de validation clinique : lire le texte du PIQ ci-dessous</span>
                    )}
                  </dd>
                </div>
                {element.pourquoi.length > 0 && (
                  <div>
                    <dt>Pourquoi</dt>
                    <dd>{element.pourquoi.join(' · ')}</dd>
                  </div>
                )}
                {element.code && (
                  <div>
                    <dt>Code du PIQ</dt>
                    <dd>
                      <span className="codes-plan">
                        {element.code.split('/').map((c) => (
                          <span key={c} className={`lettre-seule code-${c}`} aria-hidden="true">
                            {c}
                          </span>
                        ))}
                      </span>{' '}
                      <span className="sr-only">Code {element.code} : </span>
                      {gratuite}
                    </dd>
                  </div>
                )}
                <div>
                  <dt>Schéma</dt>
                  <dd>{schema ?? 'Voir la posologie du PIQ'}</dd>
                </div>
                {calendrierProduit(element).length > 0 && (
                  <div>
                    <dt>Calendrier du produit</dt>
                    <dd>
                      <ol className="calendrier-produit">
                        {calendrierProduit(element).map((l) => (
                          <li key={l}>{l}</li>
                        ))}
                      </ol>
                    </dd>
                  </div>
                )}
                {element.prochaines.length > 0 && (
                  <div>
                    <dt>Prochaines doses</dt>
                    <dd>
                      <ul className="doses-tiroir">
                        {element.prochaines.map((p) => (
                          <li key={p.numero}>
                            <strong>{doseEnClair(p, dateReference)}</strong>
                            {momentEnClair(p) && <span className="moment"> — {momentEnClair(p)}</span>}
                            {p.intervalleLibelle && <span className="intervalle"> ({p.intervalleLibelle})</span>}
                          </li>
                        ))}
                      </ul>
                    </dd>
                  </div>
                )}
                {recu && (
                  <div>
                    <dt>Déjà reçu</dt>
                    <dd>{recu}</dd>
                  </div>
                )}
              </dl>
              {citation && (
                <figure className="extrait-schema citation-report">
                  <figcaption>Pourquoi après la grossesse : texte du PIQ</figcaption>
                  <blockquote>{citation}</blockquote>
                </figure>
              )}
              {autresExtraits.map((x) => (
                <figure key={x.texte} className="extrait-schema citation-report">
                  <figcaption>
                    {statutPIQ?.motif ? `${statutPIQ.motif} : texte du PIQ` : 'Texte du PIQ'}
                    {x.rubrique ? ` · ${x.rubrique}` : ''}
                  </figcaption>
                  <blockquote>{x.texte}</blockquote>
                  {x.url && (
                    <a href={x.url} target="_blank" rel="noreferrer" className="lien-officiel">
                      Lire dans le PIQ ↗
                    </a>
                  )}
                </figure>
              ))}
              {element.remarques.length > 0 && (
                <ul className="remarques-tiroir">
                  {element.remarques.map((r) => (
                    <li key={r}>
                      <Icone nom="info" taille={16} />
                      <span>{r.replace(/posologie PIQ/g, 'posologie du PIQ')}</span>
                    </li>
                  ))}
                </ul>
              )}
              {element.source.extrait && (
                <figure className="extrait-schema">
                  <figcaption>Texte du PIQ d’où vient le schéma · {element.source.libelle}</figcaption>
                  <blockquote>{element.source.extrait.split(' | ').join(' · ')}</blockquote>
                </figure>
              )}
            </section>
          )}

          {children}

          <nav className="liens-tiroir" aria-label={`Sources ${fiche.sigle}`}>
            <LienOfficiel href={fiche.url_indications}>Ouvrir la rubrique officielle « Indications »</LienOfficiel>
            {local ? (
              <Link to={`/passages/${encodeURIComponent(local)}`}>
                <Icone nom="calendrier-dose" taille={16} className="icone-lien" />
                Posologie et calendrier ({fiche.sigle})
              </Link>
            ) : null}
            {officielAdmin && (
              <LienOfficiel href={officielAdmin}>{local ? 'Posologie : rubrique officielle' : `Posologie et calendrier (${fiche.sigle}) : rubrique officielle`}</LienOfficiel>
            )}
            {element?.source.url && element.source.url !== officielAdmin && (
              <LienOfficiel href={element.source.url}>Source du schéma : rubrique officielle</LienOfficiel>
            )}
            <Link to={`/fiches/${fiche.id}`}>
              <Icone nom="fiche" taille={16} className="icone-lien" />
              Lire tout le texte du PIQ ({fiche.sigle})
            </Link>
          </nav>

          <section className="tiroir-section" aria-labelledby={`${idTitre}-piq`}>
            <h3 id={`${idTitre}-piq`}>Texte du PIQ et critères</h3>
            <CarteProduit resultat={produit} voc={voc} dansTiroir detail={manuel} idTitre={`tiroir-produit-${fiche.id}`} niveauTitre={4} />
          </section>
        </div>
      </div>
    </dialog>
  );
}
