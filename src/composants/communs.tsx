import { useId, type ReactNode } from 'react';
import type { Edition, Etat3, Indication, NatureProduit } from '../contrat/types';

export function LienOfficiel({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className ?? 'lien-officiel'}>
      {children}
      <span className="sr-only"> (site officiel, nouvel onglet)</span>
      <span aria-hidden="true"> ↗</span>
    </a>
  );
}

const LIBELLES_NATURE: Record<NatureProduit, string> = {
  vaccin: 'Vaccin',
  immunoglobulines: 'Immunoglobulines',
  'anticorps monoclonal': 'Anticorps monoclonal',
  'test cutané': 'Test cutané',
};
export const libelleNature = (n: NatureProduit) => LIBELLES_NATURE[n];

export function BadgeNature({ nature }: { nature: NatureProduit }) {
  return <span className={`badge nature nature-${nature.replace(/\s+/g, '-')}`}>{LIBELLES_NATURE[nature]}</span>;
}

const LIBELLES_CODE: Record<string, string> = { G: 'Gratuite', R: 'Recommandée', A: 'Autorisée' };

/** Code PIQ tel qu’il figure dans la source, avec son libellé explicite. */
export function BadgeCode({ indication }: { indication: Indication }) {
  if (indication.code_piq === 'À clarifier') {
    return (
      <span className="badge code code-clarifier" title="Le pictogramme et son libellé accessible divergent dans la source">
        Code à clarifier
        <span className="code-brut">
          {' '}
          (pictogramme « indication-{indication.pictogramme}.svg », libellé « {indication.libelle_accessible} »)
        </span>
      </span>
    );
  }
  return (
    <span className={`badge code code-${indication.code_piq}`}>
      <span aria-hidden="true" className="lettre">
        {indication.code_piq}
      </span>
      <span className="sr-only">Code {indication.code_piq} : </span> {LIBELLES_CODE[indication.code_piq] ?? indication.libelle_accessible}
    </span>
  );
}

/** Question à trois états : Présent / Absent / Inconnu. « Inconnu » retire la réponse. */
export function QuestionTroisEtats({
  question,
  valeur,
  onChange,
  deduit,
  idAncre,
}: {
  question: string;
  valeur: Etat3;
  onChange: (e: Etat3) => void;
  deduit?: string;
  idAncre?: string;
}) {
  const nom = useId();
  const options: { v: Etat3; l: string }[] = [
    { v: 'present', l: 'Présent' },
    { v: 'absent', l: 'Absent' },
    { v: 'inconnu', l: 'Inconnu' },
  ];
  return (
    <fieldset className="question-3" id={idAncre}>
      <legend>{question}</legend>
      <div className="options-3">
        {options.map((o) => (
          <label key={o.v} className={`option-3 ${valeur === o.v ? 'choisie' : ''} etat-${o.v}`}>
            <input type="radio" name={nom} value={o.v} checked={valeur === o.v} onChange={() => onChange(o.v)} />
            {o.l}
          </label>
        ))}
      </div>
      {deduit && <p className="deduit">{deduit}</p>}
    </fieldset>
  );
}

export function Legende({ edition, ouverte = false }: { edition: Edition; ouverte?: boolean }) {
  const l = edition.legende;
  return (
    <details className="legende" open={ouverte}>
      <summary>Légende officielle des codes G, R et A</summary>
      <table>
        <caption>
          {l.titre} — <LienOfficiel href={l.source_url}>PIQ, Responsabilités professionnelles et légales</LienOfficiel>
          {l.mise_a_jour_affichee && <> (mise à jour affichée : {l.mise_a_jour_affichee})</>}
        </caption>
        <thead>
          <tr>
            <th scope="col">Lettre</th>
            <th scope="col">Signification</th>
            <th scope="col">Action</th>
          </tr>
        </thead>
        <tbody>
          {l.codes.map((c) => (
            <tr key={c.code}>
              <th scope="row">
                <span className={`badge code code-${c.code}`}>
                  <span className="lettre" aria-hidden="true">
                    {c.code}
                  </span>{' '}
                  {c.libelle}
                </span>
              </th>
              <td>{c.signification}</td>
              <td>{c.action}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="note">{l.note_financement}</p>
      <p className="note">
        Le code s’applique à <strong>une ligne d’indication</strong> : un même produit peut porter plusieurs codes selon l’âge, le
        produit, le contexte ou le programme. L’absence de code ne permet de conclure ni à la non-gratuité ni à l’absence
        d’indication. « Autorisée » est une catégorie d’indication du PIQ, distincte de l’homologation d’un produit.
      </p>
    </details>
  );
}

export function TexteSource({ texte }: { texte: string }) {
  return (
    <div className="texte-source">
      {texte.split('\n').map((l, i) => (
        <p key={i} className={/^note\b/i.test(l.trim()) ? 'note-source' : undefined}>
          {l}
        </p>
      ))}
    </div>
  );
}

export function HtmlSource({ html, className }: { html: string; className?: string }) {
  // Le HTML a été assaini à l’import (liste blanche de balises, liens absolus, images remplacées).
  return <div className={`html-source ${className ?? ''}`} dangerouslySetInnerHTML={{ __html: html }} />;
}
