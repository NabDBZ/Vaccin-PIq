/**
 * Pastilles à choix unique (motif ARIA « radiogroup ») : chaque option est un bouton `role="radio"` d’au moins 44 px.
 * Clavier : une seule pastille dans l’ordre de tabulation (la choisie, sinon la première) ; flèches, Début et Fin
 * déplacent le focus ET le choix, comme des boutons radio natifs. Avec `facultatif`, recliquer la pastille choisie
 * retire le choix (ex. « Produit reçu », qui peut rester non précisé).
 */
import { useRef, type KeyboardEvent, type ReactNode } from 'react';

export interface OptionPastille {
  valeur: string;
  libelle: ReactNode;
  /** Nom accessible, si le libellé visible ne suffit pas. */
  nomAccessible?: string;
}

export function PastillesRadio({
  options,
  valeur,
  onChoix,
  id,
  idOption,
  labelledBy,
  label,
  facultatif = false,
  className = '',
  taille = 'normale',
}: {
  options: OptionPastille[];
  valeur: string | null;
  onChoix: (v: string | null) => void;
  id?: string;
  idOption?: (v: string) => string;
  labelledBy?: string;
  label?: string;
  facultatif?: boolean;
  className?: string;
  taille?: 'normale' | 'segment';
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const indexChoisi = options.findIndex((o) => o.valeur === valeur);
  const focusable = indexChoisi >= 0 ? indexChoisi : 0;

  const aller = (i: number) => {
    const n = options.length;
    const j = ((i % n) + n) % n;
    onChoix(options[j].valeur);
    refs.current[j]?.focus();
    // Le choix peut déplacer la rangée (ex. produit qui change le groupe du vaccin) : le focus suit la pastille.
    const id = idOption?.(options[j].valeur);
    if (id) requestAnimationFrame(() => document.getElementById(id)?.focus());
  };
  const touche = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const actions: Record<string, () => void> = {
      ArrowRight: () => aller(i + 1),
      ArrowDown: () => aller(i + 1),
      ArrowLeft: () => aller(i - 1),
      ArrowUp: () => aller(i - 1),
      Home: () => aller(0),
      End: () => aller(options.length - 1),
    };
    const a = actions[e.key];
    if (!a) return;
    e.preventDefault();
    a();
  };

  return (
    <div
      id={id}
      role="radiogroup"
      aria-labelledby={labelledBy}
      aria-label={labelledBy ? undefined : label}
      className={`pastilles ${taille === 'segment' ? 'pastilles-segments' : ''} ${className}`.trim()}
    >
      {options.map((o, i) => {
        const choisi = i === indexChoisi;
        return (
          <button
            key={o.valeur}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            id={idOption?.(o.valeur)}
            aria-checked={choisi}
            aria-label={o.nomAccessible}
            tabIndex={i === focusable ? 0 : -1}
            className={`pastille${choisi ? ' choisie' : ''}`}
            data-valeur={o.valeur}
            onClick={() => onChoix(choisi && facultatif ? null : o.valeur)}
            onKeyDown={(e) => touche(e, i)}
          >
            {o.libelle}
          </button>
        );
      })}
    </div>
  );
}
