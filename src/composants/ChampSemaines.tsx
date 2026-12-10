/**
 * Semaines de grossesse : champ contrôlé, saisie libre au clavier (aucun recalcul pendant la frappe),
 * validation entre 1 et 42 à la sortie du champ ou sur Entrée, puis réponses déduites (trimestre, période du VRS).
 * Utilisé dans le questionnaire (sous « Enceinte : Oui ») et, au besoin, dans le plan.
 */
import { useEffect, useId, useRef, useState } from 'react';
import { useConsultation } from '../etat/consultation';
import { CONCEPTS_SEMAINES, deductionsSemaines, useSemainesGrossesse } from './planCommun';
import { Icone } from './icones/Icone';

export const SEMAINES_MIN = 1;
export const SEMAINES_MAX = 42;

/** Lit « 28 », « 28 sem », « 28 semaines » ; null si vide ; NaN si invalide. */
function lireSemaines(texte: string): number | null {
  const t = texte.trim().toLowerCase();
  if (!t) return null;
  const m = /^(\d{1,2})\s*(s|sem|sems|semaines?)?\.?$/.exec(t);
  if (!m) return Number.NaN;
  const n = Number(m[1]);
  return n >= SEMAINES_MIN && n <= SEMAINES_MAX ? n : Number.NaN;
}

export function ChampSemaines({ id: idFourni, variante = 'questionnaire' }: { id?: string; variante?: 'questionnaire' | 'plan' }) {
  const auto = useId();
  const id = idFourni ?? `semaines-${auto}`;
  const c = useConsultation();
  const [semaines, setSemaines] = useSemainesGrossesse();
  const [texte, setTexte] = useState(semaines === null ? '' : String(semaines));
  const [erreur, setErreur] = useState<string | null>(null);
  const actif = useRef(false);
  const inconnues = semaines === null && CONCEPTS_SEMAINES.every((x) => c.profil.concepts[x] === 'inconnu');

  // Valeur changée ailleurs (autre champ, nouveau profil) : resynchroniser, sauf pendant la frappe.
  useEffect(() => {
    if (!actif.current) setTexte(semaines === null ? '' : String(semaines));
  }, [semaines]);

  const valider = () => {
    const n = lireSemaines(texte);
    if (n === null) {
      setErreur(null);
      if (semaines !== null) {
        setSemaines(null);
        c.appliquerReponses(Object.fromEntries(CONCEPTS_SEMAINES.map((x) => [x, null])));
      }
      return;
    }
    if (Number.isNaN(n)) {
      setErreur(`Entrez un nombre de semaines entre ${SEMAINES_MIN} et ${SEMAINES_MAX}.`);
      return;
    }
    setErreur(null);
    setTexte(String(n));
    if (n !== semaines) {
      setSemaines(n);
      c.appliquerReponses(deductionsSemaines(n));
    }
  };

  const basculerInconnues = (oui: boolean) => {
    setErreur(null);
    if (oui) {
      setTexte('');
      setSemaines(null);
      c.appliquerReponses(Object.fromEntries(CONCEPTS_SEMAINES.map((x) => [x, 'inconnu' as const])));
    } else c.appliquerReponses(Object.fromEntries(CONCEPTS_SEMAINES.map((x) => [x, null])));
  };

  const decrit = [`${id}-aide`, erreur ? `${id}-erreur` : null].filter(Boolean).join(' ');
  return (
    <div className={`champ-semaines champ-semaines-${variante}${semaines !== null ? ' rempli' : ''}`}>
      <div className="ligne-semaines">
        <label htmlFor={id} className="libelle-semaines">
          Semaines de grossesse
        </label>
        <span className="saisie-semaines">
          <input
            id={id}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            spellCheck={false}
            maxLength={12}
            placeholder="ex. 28"
            value={texte}
            disabled={inconnues}
            aria-invalid={!!erreur}
            aria-describedby={decrit}
            onFocus={() => (actif.current = true)}
            onChange={(e) => {
              setTexte(e.target.value);
              if (erreur) setErreur(null);
            }}
            onBlur={() => {
              actif.current = false;
              valider();
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                valider();
              }
            }}
          />
          <span className="unite-semaines" aria-hidden="true">
            sem.
          </span>
        </span>
        <label className="case-semaines">
          <input type="checkbox" checked={inconnues} onChange={(e) => basculerInconnues(e.target.checked)} />
          Je ne connais pas les semaines
        </label>
      </div>
      <p id={`${id}-aide`} className="aide-semaines">
        {inconnues
          ? 'Les vaccins liés à une période de la grossesse resteront « à préciser ».'
          : semaines !== null
            ? `${semaines} semaines révolues aujourd’hui : le plan situe les vaccins selon cette période.`
            : 'Semaines révolues aujourd’hui (1 à 42). Sert à situer le dcaT et le vaccin contre le VRS.'}
      </p>
      {erreur && (
        <p id={`${id}-erreur`} className="erreur-semaines" role="alert">
          <Icone nom="alerte" taille={14} />
          {erreur}
        </p>
      )}
    </div>
  );
}
