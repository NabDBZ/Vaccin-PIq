import { useId, useMemo, useState, type ReactNode, type SyntheticEvent } from 'react';
import type { CodePIQ, Edition, Etat3, Indication, NatureProduit } from '../contrat/types';
import { Icone, type NomIcone } from './icones/Icone';

export function LienOfficiel({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className ?? 'lien-officiel'}>
      {children}
      <span className="sr-only"> (site officiel, nouvel onglet)</span>
      <Icone nom="lien-externe" taille={14} epaisseur={2} className="fleche-externe" />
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

/** Pictogramme (assets sur mesure) et teinte de famille de chaque type de produit. */
export const ICONE_NATURE: Record<NatureProduit, NomIcone> = {
  vaccin: 'vaccin',
  immunoglobulines: 'immunoglobulines',
  'anticorps monoclonal': 'anticorps',
  'test cutané': 'test',
};
/** Suffixe de classe de famille : `famille-vaccin|immuno|anticorps|test` (fond `--famille-*`). */
export const FAMILLE_NATURE: Record<NatureProduit, 'vaccin' | 'immuno' | 'anticorps' | 'test'> = {
  vaccin: 'vaccin',
  immunoglobulines: 'immuno',
  'anticorps monoclonal': 'anticorps',
  'test cutané': 'test',
};

/** Pictogramme de type de produit dans une tuile teintée (décoratif : le mot figure toujours à côté). */
export function PictoNature({ nature, taille = 20, className }: { nature: NatureProduit; taille?: number; className?: string }) {
  return (
    <span className={`picto-nature famille-${FAMILLE_NATURE[nature]}${className ? ` ${className}` : ''}`} aria-hidden="true">
      <Icone nom={ICONE_NATURE[nature]} taille={taille} />
    </span>
  );
}

export function BadgeNature({ nature, sansIcone }: { nature: NatureProduit; sansIcone?: boolean }) {
  return (
    <span className={`badge nature nature-${nature.replace(/\s+/g, '-')} famille-${FAMILLE_NATURE[nature]}`}>
      {!sansIcone && <Icone nom={ICONE_NATURE[nature]} taille={16} />}
      {LIBELLES_NATURE[nature]}
    </span>
  );
}

/** Surtitre éditorial numéroté « 01 · ÂGE » (décoratif : il double un titre, d’où aria-hidden). */
export function Surtitre({ numero, children, className }: { numero?: string; children: ReactNode; className?: string }) {
  return (
    <p className={`surtitre-editorial${className ? ` ${className}` : ''}`} aria-hidden="true">
      {numero && (
        <>
          <span className="surtitre-numero">{numero}</span>
          <span className="surtitre-sep">·</span>
        </>
      )}
      {children}
    </p>
  );
}

/** Réglette graduée décorative (motif de la marque) : séparateur, jamais derrière du texte. */
export function Reglette({ className }: { className?: string }) {
  return <span className={`reglette${className ? ` ${className}` : ''}`} aria-hidden="true" />;
}

const LIBELLES_CODE: Record<string, string> = { G: 'Gratuite', R: 'Recommandée', A: 'Autorisée' };

/** Code PIQ tel qu’il figure dans la source, avec son libellé explicite. */
export function BadgeCode({ indication, compact }: { indication: Indication; compact?: boolean }) {
  if (indication.code_piq === 'À clarifier') {
    return (
      <span className="badge code code-clarifier" title="Le pictogramme et son libellé accessible divergent dans la source">
        Code à clarifier
        {!compact && (
          <span className="code-brut">
            {' '}
            (pictogramme « indication-{indication.pictogramme}.svg », libellé « {indication.libelle_accessible} »)
          </span>
        )}
      </span>
    );
  }
  return (
    <span className={`badge code code-${indication.code_piq}`}>
      <span aria-hidden="true" className="lettre">
        {indication.code_piq}
      </span>
      <span className="sr-only">Code {indication.code_piq} : </span>
      {LIBELLES_CODE[indication.code_piq] ?? indication.libelle_accessible}
    </span>
  );
}

const ORDRE_CODES: CodePIQ[] = ['G', 'R', 'A', 'À clarifier'];

/** Résumé compact des codes d’une fiche : lettre + nombre de lignes (ex. [G] 3 [R] 1). */
export function ResumeCodes({ indications }: { indications: Indication[] }) {
  const n = (c: CodePIQ) => indications.filter((i) => i.code_piq === c).length;
  const presents = ORDRE_CODES.filter((c) => n(c) > 0);
  if (presents.length === 0) return null;
  return (
    <span className="resume-codes">
      {/* Explication visible (pas seulement au survol) : chaque pastille compte des lignes d’indication. */}
      <span className="resume-codes-etiquette" aria-hidden="true">
        Indications :
      </span>
      {presents.map((c) => {
        const nb = n(c);
        const mot = c === 'À clarifier' ? 'code à clarifier' : LIBELLES_CODE[c];
        return (
          <span
            key={c}
            className={`pastille-code ${c === 'À clarifier' ? 'code-clarifier' : `code-${c}`}`}
            title={`${nb} ligne${nb > 1 ? 's' : ''} : ${mot}`}
          >
            <span className="lettre" aria-hidden="true">
              {c === 'À clarifier' ? '?' : c}
            </span>
            <span aria-hidden="true">{nb}</span>
            <span className="sr-only">
              {nb} ligne{nb > 1 ? 's' : ''} {mot}
              {'; '}
            </span>
          </span>
        );
      })}
    </span>
  );
}

/** Une question fermée (« … ? ») se répond par Oui / Non; un libellé (« Préciser : … ») par Présent / Absent. */
export const estQuestionFermee = (q: string) => /\?\s*$/.test(q);

/** Question à trois états : Oui (Présent) / Non (Absent) / Inconnu. « Inconnu » retire la réponse. */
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
  const fermee = estQuestionFermee(question);
  const options: { v: Etat3; l: string; i: NomIcone }[] = [
    { v: 'present', l: fermee ? 'Oui' : 'Présent', i: 'coche' },
    { v: 'absent', l: fermee ? 'Non' : 'Absent', i: 'fermer' },
    { v: 'inconnu', l: 'Inconnu', i: 'moins' },
  ];
  return (
    <fieldset className="question-3" id={idAncre}>
      <legend>{question}</legend>
      <div className="options-3">
        {options.map((o) => (
          <label key={o.v} className={`option-3 ${valeur === o.v ? 'choisie' : ''} etat-${o.v}`}>
            <input type="radio" name={nom} value={o.v} checked={valeur === o.v} onChange={() => onChange(o.v)} />
            <Icone nom={o.i} taille={16} epaisseur={2} />
            {o.l}
          </label>
        ))}
      </div>
      {deduit && <p className="deduit">{deduit}</p>}
    </fieldset>
  );
}

/**
 * `<details>` dont le contenu n’est rendu qu’à la première ouverture (allège le DOM et les recalculs).
 * L’état ouvert n’est jamais forcé par React : seul l’utilisateur ouvre ou referme.
 */
export function DetailsParesseux({
  className,
  resume,
  children,
  ouvertInitial = false,
  onToggle,
}: {
  className?: string;
  resume: ReactNode;
  children: ReactNode;
  ouvertInitial?: boolean;
  onToggle?: (ouvert: boolean) => void;
}) {
  const [vu, setVu] = useState(ouvertInitial);
  const basculer = (e: SyntheticEvent<HTMLDetailsElement>) => {
    const ouvert = e.currentTarget.open;
    if (ouvert && !vu) setVu(true);
    onToggle?.(ouvert);
  };
  return (
    <details className={className} open={ouvertInitial || undefined} onToggle={basculer}>
      {resume}
      {vu && children}
    </details>
  );
}

export function Legende({ edition, ouverte = false }: { edition: Edition; ouverte?: boolean }) {
  const l = edition.legende;
  return (
    <DetailsParesseux
      className="legende"
      ouvertInitial={ouverte}
      resume={
      <summary>
        <span className="legende-titre">Légende officielle des codes</span>
        <span className="legende-apercu" aria-hidden="true">
          {l.codes.map((c) => (
            <span key={c.code}>
              <span className={`lettre-seule code-${c.code}`}>{c.code}</span>
              {c.libelle}
            </span>
          ))}
        </span>
      </summary>
      }
    >
      <div className="legende-corps">
        <ul className="legende-codes">
          {l.codes.map((c) => (
            <li key={c.code} className="legende-code">
              <span className={`legende-lettre code-${c.code}`} aria-hidden="true">
                {c.code}
              </span>
              <div>
                <p>
                  <span className="sr-only">Code {c.code} : </span>
                  <span className="legende-libelle">{c.libelle}.</span> {c.signification}
                </p>
                <p className="legende-action">
                  <span className="sr-only">Action : </span>
                  {c.action}
                </p>
              </div>
            </li>
          ))}
          <li className="legende-code">
            <span className="legende-lettre code-clarifier" aria-hidden="true">
              ?
            </span>
            <div>
              <p>
                <span className="legende-libelle">Code à clarifier.</span> Le pictogramme et son libellé accessible divergent dans la source :
                lire la ligne dans le PIQ officiel.
              </p>
            </div>
          </li>
        </ul>
        <p className="note">{l.note_financement}</p>
        <p className="note">
          Le code s’applique à <strong>une ligne d’indication</strong> : un même produit peut porter plusieurs codes selon l’âge, le
          produit, le contexte ou le programme. L’absence de code ne permet de conclure ni à la non-gratuité ni à l’absence
          d’indication. « Autorisée » est une catégorie d’indication du PIQ, distincte de l’homologation d’un produit.
        </p>
        <p className="note source-legende">
          {l.titre} — <LienOfficiel href={l.source_url}>PIQ, Responsabilités professionnelles et légales</LienOfficiel>
          {l.mise_a_jour_affichee && <> (mise à jour affichée : {l.mise_a_jour_affichee})</>}
        </p>
      </div>
    </DetailsParesseux>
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

/** Mise en forme d’affichage seulement : le texte du PIQ reste identique (pictogrammes en pastilles, notes distinguées,
 * tableaux dans une zone défilable). */
function presenter(html: string, niveauBase?: number): string {
  return decalerTitres(html, niveauBase)
    .replace(
      /<span class="picto picto-([GRA])">\s*([GRA])\s*—\s*([^<]*)<\/span>/g,
      '<span class="picto picto-$1"><span class="lettre">$2</span><span class="sr-only"> — </span>$3</span>',
    )
    .replace(/<p>(\s*Notes?\s*:)/gi, '<p class="note-source">$1')
    .replace(/<table\b/g, '<div class="zone-tableau"><table')
    .replace(/<\/table>/g, '</table></div>');
}

/** Décale les titres du HTML source pour que le plus haut prenne le niveau voulu (ordre des titres de la page). */
function decalerTitres(html: string, niveauBase?: number): string {
  if (!niveauBase) return html;
  const niveaux = [...html.matchAll(/<h([1-6])\b/g)].map((m) => Number(m[1]));
  if (!niveaux.length) return html;
  const ecart = niveauBase - Math.min(...niveaux);
  if (!ecart) return html;
  return html.replace(/<(\/?)h([1-6])\b/g, (_, f: string, n: string) => `<${f}h${Math.min(6, Math.max(1, Number(n) + ecart))}`);
}

export function HtmlSource({ html, className, niveauBase }: { html: string; className?: string; niveauBase?: number }) {
  // Le HTML a été assaini à l’import (liste blanche de balises, liens absolus, images remplacées).
  const rendu = useMemo(() => presenter(html, niveauBase), [html, niveauBase]);
  return <div className={`html-source ${className ?? ''}`} dangerouslySetInnerHTML={{ __html: rendu }} />;
}
