/**
 * Synthèse de consultation : document lisible à l’écran, imprimable (PDF) et copiable.
 * Rien n’est conservé ni transmis : copier et imprimer sont déclenchés par l’utilisateur.
 */
import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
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
  type Synthese,
} from '../moteur/synthese';

const NIVEAUX = ['indication', 'a_preciser', 'piste'] as const;

export function DocumentSynthese({ s, id, complet = true }: { s: Synthese; id?: string; complet?: boolean }) {
  const visibles = s.calendrier.filter((r) => r.statut !== 'non_concerne');
  const passes = visibles.filter((r) => r.statut === 'passe');
  const reperes = passes.length >= 2 ? visibles.filter((r) => r.statut !== 'passe') : visibles;
  return (
    <article className="document-synthese" id={id} aria-label="Synthèse de consultation">
      <header className="tete-synthese">
        <p className="surtitre">Synthèse de consultation — Protocole d’immunisation du Québec (PIQ)</p>
        <p className="dates-synthese">
          Corpus du {dateLongue(s.date_corpus)} · date de référence : {dateLongue(s.date_reference)}
        </p>
        <p className="avis-synthese">Outil de recherche documentaire : la décision revient au clinicien. Vérifier le texte officiel.</p>
      </header>

      <section>
        <h3>Profil</h3>
        <dl className="profil-synthese">
          <dt>Âge</dt>
          <dd>{s.age ?? 'non précisé'}</dd>
          <dt>Présent</dt>
          <dd>{s.presents.length ? s.presents.join(' · ') : 'aucune condition déclarée'}</dd>
          {s.absents.length > 0 && (
            <>
              <dt>Absent</dt>
              <dd>{s.absents.join(' · ')}</dd>
            </>
          )}
          {s.demo && (
            <>
              <dt>Profil fictif</dt>
              <dd>{s.demo}</dd>
            </>
          )}
        </dl>
        <p className="note-synthese">{avertissementRegles(s)}</p>
      </section>

      {s.questions.length > 0 && (
        <section>
          <h3>Précisions à apporter ({s.questions.length})</h3>
          <ul className="questions-synthese">
            {s.questions.map((q) => (
              <li key={q}>☐ {q}</li>
            ))}
          </ul>
        </section>
      )}

      {NIVEAUX.map((n) => {
        const ps = s.produits.filter((p) => p.niveau === n);
        if (!ps.length) return null;
        return (
          <section key={n}>
            <h3>
              {TITRES_NIVEAU[n]} ({ps.length})
            </h3>
            {ps.map((p) => (
              <div className="produit-synthese" key={p.id}>
                <h4>
                  {p.sigle} <span className="titre-produit-synthese">— {p.titre.replace(/^[^:]+:\s*/, '')}</span>
                </h4>
                <p className="meta-synthese">
                  {p.nature} · fiche mise à jour le {p.mise_a_jour}
                </p>
                {p.motifs.length > 0 && <p className="motifs-synthese">Pourquoi : {p.motifs.join(' · ')}</p>}
                {p.lignes.map((l) => (
                  <div className="ligne-synthese" key={l.repere}>
                    <p className="tete-ligne-synthese">
                      <span className={`code-synthese code-${l.code === 'À clarifier' ? 'clarifier' : l.code}`}>{LIBELLES_CODE[l.code]}</span>{' '}
                      Ligne {l.repere}
                      {l.etat === 'a_preciser' && ' — à préciser'}
                    </p>
                    <p className={complet ? 'texte-preserve texte-ligne-synthese' : 'texte-ligne-synthese'}>
                      {complet ? l.texte : l.resume}
                    </p>
                  </div>
                ))}
                {(p.lignes_omises > 0 || p.questions_omises > 0) && <p className="note-synthese">{omissions(p)}</p>}
                {p.questions.length > 0 && (
                  <ul className="questions-produit">
                    {p.questions.map((q) => (
                      <li key={q}>? {q}</li>
                    ))}
                  </ul>
                )}
                {complet ? (
                  <p className="liens-synthese">
                    Indications : <a href={p.url_indications}>{p.url_indications}</a>
                    {p.url_administration && (
                      <>
                        <br />
                        Posologie et calendrier : <a href={p.url_administration}>{p.url_administration}</a>
                      </>
                    )}
                  </p>
                ) : (
                  <p className="liens-synthese">
                    <a href={p.url_indications}>Indications ({p.sigle}) ↗</a>
                    {p.url_administration && (
                      <>
                        {' · '}
                        <a href={p.url_administration}>Posologie et calendrier ({p.sigle}) ↗</a>
                      </>
                    )}
                  </p>
                )}
              </div>
            ))}
          </section>
        );
      })}

      {s.autres.length > 0 && (
        <p className="note-synthese">Autres indications possibles selon des renseignements non fournis : {s.autres.join(', ')}.</p>
      )}

      <section>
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
                <td>{LIBELLES_STATUT.passe}</td>
              </tr>
            )}
            {reperes.map((r) => (
              <tr key={r.ligne.id} className={`statut-${r.statut}`}>
                <th scope="row">{r.ligne.age_ou_moment}</th>
                <td>{r.ligne.produits.map((x) => x.sigle).join(', ')}</td>
                <td>
                  {LIBELLES_STATUT[r.statut]}
                  {r.statut === 'a_venir' && r.echeance && ` (${libelleEcheance(r.echeance)})`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {visibles[0] && (
          <p className="liens-synthese">
            Source : <a href={visibles[0].ligne.source_url}>{complet ? visibles[0].ligne.source_url : 'Calendrier régulier de vaccination ↗'}</a>
          </p>
        )}
      </section>

      <section>
        <h3>Légende officielle des codes</h3>
        <ul className="legende-synthese">
          {s.legende.map((c) => (
            <li key={c.code}>
              <strong>
                {c.code} — {c.libelle}
              </strong>{' '}
              : {c.signification}. {c.action}.
            </li>
          ))}
        </ul>
        {s.note_financement && <p className="note-synthese">{s.note_financement}</p>}
      </section>

      <p className="rappel-synthese">
        <strong>Rappel :</strong> {RAPPEL}
      </p>
    </article>
  );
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

/** Boutons Copier / Exporter en PDF, et document d’impression hors écran. */
export function ActionsSynthese({
  s,
  onVoir,
  complet,
  setComplet,
}: {
  s: Synthese;
  onVoir?: () => void;
  complet: boolean;
  setComplet: (v: boolean) => void;
}) {
  const [message, setMessage] = useState('');
  const impression = useRef<HTMLDivElement>(null);

  const surCopier = async () => {
    const html = impression.current?.innerHTML ?? null;
    const ok = await copier(syntheseEnTexte(s, { complet }), html);
    setMessage(ok ? 'Synthèse copiée. Coller dans le dossier ou la note (Ctrl+V).' : 'La copie a échoué : ouvrir l’onglet Synthèse et sélectionner le texte.');
    window.setTimeout(() => setMessage(''), 6000);
  };
  const surImprimer = () => {
    const titre = document.title;
    // Nom de fichier proposé sans donnée de profil.
    document.title = `Synthese-PIQ-${s.date_reference}`;
    window.print();
    document.title = titre;
  };

  return (
    <div className="actions-synthese">
      <button type="button" className="bouton secondaire" onClick={surCopier}>
        <span aria-hidden="true">⧉ </span>Copier la synthèse
      </button>
      <button type="button" className="bouton secondaire" onClick={surImprimer}>
        <span aria-hidden="true">⤓ </span>Exporter en PDF
      </button>
      <label className="option-complet">
        <input type="checkbox" checked={complet} onChange={(e) => setComplet(e.target.checked)} />
        Texte complet des lignes
      </label>
      {onVoir && (
        <button type="button" className="bouton lien-bouton" onClick={onVoir}>
          Aperçu
        </button>
      )}
      <p className="message-copie" role="status" aria-live="polite">
        {message}
      </p>
      {createPortal(
        <div className="zone-impression" ref={impression} aria-hidden="true">
          <DocumentSynthese s={s} complet={complet} />
        </div>,
        document.body,
      )}
    </div>
  );
}
