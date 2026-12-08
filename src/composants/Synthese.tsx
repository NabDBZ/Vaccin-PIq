/**
 * Synthèse de consultation : document lisible à l’écran, imprimable (PDF) et copiable.
 * Rien n’est conservé ni transmis : copier et imprimer sont déclenchés par l’utilisateur.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { Icone } from './icones/Icone';
import { Illustration } from './icones/Illustrations';
import { MarqueOutil } from './icones/MarqueOutil';
import type { CodePIQ } from '../contrat/types';
import {
  LIBELLES_CODE,
  LIBELLES_STATUT,
  RAPPEL,
  TITRES_NIVEAU,
  avertissementRegles,
  dateLongue,
  libelleEcheance,
  omissions,
  syntheseEnTexte,
  type StatutRepere,
  type Synthese,
} from '../moteur/synthese';

const NIVEAUX = ['indication', 'a_preciser', 'piste'] as const;

const GLYPHES_STATUT: Record<StatutRepere, string> = {
  actuel: '✓',
  a_venir: '◷',
  passe: '–',
  situation: '◆',
  non_concerne: '–',
  inconnu: '?',
};

/** Code PIQ : carré-lettre plein suivi du mot (texte réel, pour que le copier-coller reste lisible). */
function CodeSynthese({ code }: { code: CodePIQ }) {
  if (code === 'À clarifier') {
    return (
      <span className="code-synthese code-clarifier">
        <span className="lettre">!</span> Code à clarifier
      </span>
    );
  }
  return (
    <span className={`code-synthese code-${code}`}>
      <span className="lettre">{code}</span> {LIBELLES_CODE[code].replace(/^[GRA] — /, '')}
    </span>
  );
}

export function DocumentSynthese({ s, id, complet = true }: { s: Synthese; id?: string; complet?: boolean }) {
  const visibles = s.calendrier.filter((r) => r.statut !== 'non_concerne');
  const passes = visibles.filter((r) => r.statut === 'passe');
  const reperes = passes.length >= 2 ? visibles.filter((r) => r.statut !== 'passe') : visibles;
  return (
    <article className="document-synthese" id={id} aria-label="Synthèse de consultation">
      <header className="tete-synthese">
        <div className="bandeau-synthese">
          <MarqueOutil variante="complete" hauteur={34} titre="Consultation du PIQ" className="marque-synthese" />
          <p className="surtitre">Synthèse de consultation</p>
        </div>
        <div className="filet-synthese" aria-hidden="true" />
        <div className="corps-tete-synthese">
        <div className="texte-tete-synthese">
        <p className="titre-synthese">Protocole d’immunisation du Québec (PIQ)</p>
        <dl className="dates-synthese">
          <div>
            <dt>Version du PIQ</dt>
            <dd>
              corpus du {dateLongue(s.date_corpus)}
              {s.edition !== s.date_corpus && ` (édition ${s.edition})`}
            </dd>
          </div>
          <div>
            <dt>Date de référence</dt>
            <dd>{dateLongue(s.date_reference)}</dd>
          </div>
        </dl>
        <p className="avis-synthese">Outil de recherche documentaire : la décision revient au clinicien. Vérifier le texte officiel.</p>
        </div>
        <Illustration nom="synthese-prete" largeur={144} className="illustration-synthese seulement-ecran" />
        </div>
      </header>

      {s.contradictions && s.contradictions.length > 0 && (
        <section className="contradictions-synthese">
          <h3>
            <Icone nom="alerte" taille={20} />
            Réponses contradictoires — à corriger avant de lire les résultats
          </h3>
          <ul>
            {s.contradictions.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </section>
      )}

      <section className="bloc-synthese">
        <h3>Profil</h3>
        <dl className="profil-synthese">
          <div>
            <dt>Âge</dt>
            <dd>{s.age ?? 'non précisé'}</dd>
          </div>
          <div className="large">
            <dt>Présent</dt>
            <dd>{s.presents.length ? s.presents.join(' · ') : 'aucune condition déclarée'}</dd>
          </div>
          {s.absents.length > 0 && (
            <div className="large">
              <dt>Absent</dt>
              <dd>{s.absents.join(' · ')}</dd>
            </div>
          )}
          {s.demo && (
            <div className="large">
              <dt>Profil fictif</dt>
              <dd>{s.demo}</dd>
            </div>
          )}
        </dl>
        <p className={`note-regles${s.mode_essai ? ' essai' : ''}`}>{avertissementRegles(s)}</p>
        {s.vaccination_de_base && s.vaccination_de_base.length > 0 && (
          <p className="note-synthese base-synthese">
            <strong>Vaccination de base :</strong> voir le calendrier régulier (renvoi des tableaux — {s.vaccination_de_base.join(' ; ')}).
          </p>
        )}
      </section>

      {s.questions.length > 0 && (
        <section className="bloc-synthese">
          <h3>
            Précisions à apporter <span className="compte-synthese">{s.questions.length}</span>
          </h3>
          <ul className="questions-synthese">
            {s.questions.map((q) => (
              <li key={q}>
                <span className="case-synthese" aria-hidden="true" />
                {q}
              </li>
            ))}
          </ul>
        </section>
      )}

      {NIVEAUX.map((n) => {
        const ps = s.produits.filter((p) => p.niveau === n);
        if (!ps.length) return null;
        return (
          <section key={n} className={`bloc-synthese niveau-synthese niveau-${n}-synthese`}>
            <h3>
              <span className={`badge niveau-${n}`}>{TITRES_NIVEAU[n]}</span>
              <span className="compte-synthese">
                {ps.length} produit{ps.length > 1 ? 's' : ''}
              </span>
            </h3>
            {ps.map((p) => (
              <div className={`produit-synthese niveau-${n}`} key={p.id}>
                <h4>
                  <span className="sigle-synthese">{p.sigle}</span>{' '}
                  <span className="titre-produit-synthese">— {p.titre.replace(/^[^:]+:\s*/, '')}</span>
                </h4>
                <p className="meta-synthese">
                  {p.nature} · fiche mise à jour le {p.mise_a_jour}
                </p>
                {p.motifs.length > 0 && (
                  <p className="motifs-synthese">
                    <strong>Pourquoi :</strong> {p.motifs.join(' · ')}
                  </p>
                )}
                {p.lignes.map((l) => (
                  <div className="ligne-synthese" key={l.repere}>
                    <p className="tete-ligne-synthese">
                      <CodeSynthese code={l.code} /> <span className="repere-synthese">Ligne {l.repere}</span>
                      {l.etat === 'a_preciser' && <span className="etat-ligne-synthese"> — à préciser</span>}
                    </p>
                    <p className="texte-preserve texte-ligne-synthese">{complet ? l.texte : l.resume}</p>
                  </div>
                ))}
                {(p.lignes_omises > 0 || p.questions_omises > 0) && <p className="note-synthese">{omissions(p)}</p>}
                {p.questions.length > 0 && (
                  <ul className="questions-produit">
                    {p.questions.map((q) => (
                      <li key={q}>
                        <span className="glyphe-question" aria-hidden="true">
                          ?
                        </span>
                        {q}
                      </li>
                    ))}
                  </ul>
                )}
                {complet ? (
                  <p className="liens-synthese">
                    Indications : <a href={p.url_indications} className="url-visible">{p.url_indications}</a>
                    {p.url_administration && (
                      <>
                        <br />
                        Posologie et calendrier : <a href={p.url_administration} className="url-visible">{p.url_administration}</a>
                        {p.administration_sans_ancre && ' (voir la rubrique Administration de la fiche)'}
                      </>
                    )}
                  </p>
                ) : (
                  <p className="liens-synthese">
                    <a href={p.url_indications}>Indications ({p.sigle}) ↗</a>
                    {p.url_administration && (
                      <>
                        {' · '}
                        <a href={p.url_administration}>
                          Posologie et calendrier ({p.sigle}){p.administration_sans_ancre && ' — rubrique Administration'} ↗
                        </a>
                      </>
                    )}
                  </p>
                )}
              </div>
            ))}
          </section>
        );
      })}

      {s.exclus && s.exclus.length > 0 && (
        <section className="bloc-synthese exclus-synthese">
          <h3>
            Non retenus selon les réponses
            <span className="compte-synthese">
              {s.exclus.length} produit{s.exclus.length > 1 ? 's' : ''}
            </span>
          </h3>
          <ul className="liste-exclus">
            {s.exclus.map((x) => (
              <li key={x.id}>
                <p className="tete-exclu">
                  <span className="sigle-synthese">{x.sigle}</span>{' '}
                  <span className="titre-produit-synthese">— {x.titre.replace(/^[^:]+:\s*/, '')}</span>
                </p>
                <p className="motif-exclu">{x.motif}.</p>
                {x.details.length > 0 && (
                  <ul className="details-exclu">
                    {x.details.map((d) => (
                      <li key={d}>{d}</li>
                    ))}
                  </ul>
                )}
                <p className="liens-synthese">
                  {complet ? (
                    <>
                      Indications : <a href={x.url_indications} className="url-visible">{x.url_indications}</a>
                    </>
                  ) : (
                    <a href={x.url_indications}>Indications ({x.sigle}) ↗</a>
                  )}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {s.autres.length > 0 && (
        <p className="note-synthese autres-synthese">Autres indications possibles selon des renseignements non fournis : {s.autres.join(', ')}.</p>
      )}

      <section className="bloc-synthese">
        <h3>Calendrier régulier du PIQ — repères</h3>
        <table className="table-synthese">
          <thead>
            <tr>
              <th scope="col">Âge ou moment</th>
              <th scope="col">Produits</th>
              <th scope="col">Selon le profil</th>
            </tr>
          </thead>
          <tbody>
            {passes.length >= 2 && (
              <tr className="statut-passe">
                <th scope="row">
                  {passes[0].ligne.age_ou_moment} à {passes[passes.length - 1].ligne.age_ou_moment}
                </th>
                <td>{passes.length} repères</td>
                <td>
                  <span className="etat-table">
                    <span className="glyphe-table" aria-hidden="true">
                      {GLYPHES_STATUT.passe}
                    </span>
                    {LIBELLES_STATUT.passe}
                  </span>
                </td>
              </tr>
            )}
            {reperes.map((r) => (
              <tr key={r.ligne.id} className={`statut-${r.statut}`}>
                <th scope="row">{r.ligne.age_ou_moment}</th>
                <td>{r.ligne.produits.map((x) => x.sigle).join(', ')}</td>
                <td>
                  <span className="etat-table">
                    <span className="glyphe-table" aria-hidden="true">
                      {GLYPHES_STATUT[r.statut]}
                    </span>
                    <span>
                      {LIBELLES_STATUT[r.statut]}
                      {r.statut === 'a_venir' && r.echeance && ` (${libelleEcheance(r.echeance)})`}
                    </span>
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {visibles[0] && (
          <p className="liens-synthese">
            Source : <a href={visibles[0].ligne.source_url} className={complet ? 'url-visible' : undefined}>{complet ? visibles[0].ligne.source_url : 'Calendrier régulier de vaccination ↗'}</a>
          </p>
        )}
      </section>

      <section className="bloc-synthese">
        <h3>Légende officielle des codes</h3>
        <ul className="legende-synthese">
          {s.legende.map((c) => (
            <li key={c.code}>
              <span className={`code-synthese code-${c.code}`}>
                <span className="lettre">{c.code}</span> {c.libelle}
              </span>
              <span className="texte-legende">
                {c.signification}. {c.action}.
              </span>
            </li>
          ))}
        </ul>
        {s.note_financement && <p className="note-synthese">{s.note_financement}</p>}
      </section>

      <footer className="rappel-synthese">
        <p>
          <strong>Rappel :</strong> {RAPPEL}
        </p>
        <p className="pied-synthese">Aide à la consultation : ne remplace ni le jugement clinique ni le PIQ officiel.</p>
      </footer>
    </article>
  );
}

/** HTML du document pour le presse-papiers, sans les éléments graphiques (marque, illustration) propres à l’écran ou au PDF. */
function htmlACopier(zone: HTMLElement | null): string | null {
  if (!zone) return null;
  const copie = zone.cloneNode(true) as HTMLElement;
  copie.querySelectorAll('svg, .seulement-ecran, .filet-synthese').forEach((el) => el.remove());
  return copie.innerHTML;
}

async function copier(texte: string, html: string | null): Promise<boolean> {
  try {
    if (html && typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/plain': new Blob([texte], { type: 'text/plain' }),
          'text/html': new Blob([html], { type: 'text/html' }),
        }),
      ]);
      return true;
    }
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(texte);
      return true;
    }
  } catch {
    /* repli ci-dessous */
  }
  // Repli : zone de texte temporaire, retirée immédiatement.
  const zone = document.createElement('textarea');
  zone.value = texte;
  zone.setAttribute('readonly', '');
  zone.style.position = 'fixed';
  zone.style.opacity = '0';
  document.body.appendChild(zone);
  zone.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  zone.remove();
  return ok;
}

/** Boutons Copier / Exporter en PDF, et document d’impression hors écran. Compact : prévu pour la barre de contexte.
 * La synthèse n’est construite et rendue qu’à la demande (copie, exportation, impression du navigateur). */
export function ActionsSynthese({
  obtenir,
  complet,
}: {
  /** Construit la synthèse au moment de l’action. */
  obtenir: () => Synthese;
  complet: boolean;
  /** Conservé pour compatibilité : l’option se trouve dans l’onglet Synthèse. */
  setComplet?: (v: boolean) => void;
}) {
  const [message, setMessage] = useState('');
  const [ok, setOk] = useState(true);
  // Synthèse rendue dans la zone d’impression : null tant que personne n’a copié ni exporté.
  const [rendue, setRendue] = useState<Synthese | null>(null);
  const impression = useRef<HTMLDivElement>(null);
  const minuterie = useRef<number | undefined>(undefined);

  // Une fois rendue, la zone d’impression suit le profil (Ctrl+P reste à jour).
  useEffect(() => {
    if (rendue) setRendue(obtenir());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [obtenir]);
  const preparer = useCallback(() => {
    const s = obtenir();
    flushSync(() => setRendue(s));
    return s;
  }, [obtenir]);
  // Impression lancée par le navigateur (Ctrl+P, menu) : rendre la synthèse juste avant.
  useEffect(() => {
    window.addEventListener('beforeprint', preparer);
    return () => window.removeEventListener('beforeprint', preparer);
  }, [preparer]);

  const surCopier = async () => {
    const s = preparer();
    const html = htmlACopier(impression.current);
    const reussi = await copier(syntheseEnTexte(s, { complet }), html);
    setOk(reussi);
    setMessage(
      reussi ? 'Synthèse copiée. Coller dans le dossier ou la note (Ctrl+V).' : 'La copie a échoué : ouvrir l’onglet Synthèse et sélectionner le texte.',
    );
    window.clearTimeout(minuterie.current);
    minuterie.current = window.setTimeout(() => setMessage(''), 6000);
  };
  const surImprimer = () => {
    const s = preparer();
    const titre = document.title;
    // Nom de fichier proposé sans donnée de profil.
    document.title = `Synthese-PIQ-${s.date_reference}`;
    window.print();
    document.title = titre;
  };

  // Raccourcis clavier annoncés (aria-keyshortcuts) : Alt+Maj+C copier, Alt+Maj+P exporter.
  const actions = useRef({ surCopier, surImprimer });
  actions.current = { surCopier, surImprimer };
  useEffect(() => {
    const surTouche = (e: KeyboardEvent) => {
      if (!e.altKey || !e.shiftKey || e.ctrlKey || e.metaKey) return;
      if (e.code === 'KeyC') {
        e.preventDefault();
        void actions.current.surCopier();
      } else if (e.code === 'KeyP') {
        e.preventDefault();
        actions.current.surImprimer();
      }
    };
    document.addEventListener('keydown', surTouche);
    return () => document.removeEventListener('keydown', surTouche);
  }, []);

  return (
    <div className="actions-synthese">
      <button type="button" className="bouton secondaire bouton-action" onClick={surCopier} aria-keyshortcuts="Alt+Shift+C" title="Alt+Maj+C">
        <Icone nom="copier" taille={18} />
        Copier la synthèse
      </button>
      <button type="button" className="bouton bouton-action bouton-export" onClick={surImprimer} aria-keyshortcuts="Alt+Shift+P" title="Alt+Maj+P">
        <Icone nom="pdf" taille={18} />
        Exporter en PDF
      </button>
      <p className={`message-copie${ok ? '' : ' echec'}`} role="status" aria-live="polite">
        {message && ok && <Icone nom="ok" taille={18} epaisseur={2} />}
        {message}
      </p>
      {rendue &&
        createPortal(
          <div className="zone-impression" ref={impression} aria-hidden="true">
            <DocumentSynthese s={rendue} complet={complet} />
          </div>,
          document.body,
        )}
    </div>
  );
}
