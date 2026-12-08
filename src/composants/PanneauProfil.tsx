import { useId, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';
import { Check, CircleQuestionMark, CornerDownLeft, FlaskConical, Lock, Minus, Search, X } from 'lucide-react';
import type { Concept, Etat3, UniteAge } from '../contrat/types';
import { decrireAge, intervalleNaissance } from '../moteur/age';
import { Vocabulaire } from '../moteur/logique';
import { rechercherConcepts } from '../moteur/recherche';
import { useConsultation } from '../etat/consultation';
import { useDonnees } from '../etat/donnees';
import { PROFILS_DEMO } from '../demo/profils';

const UNITES: { v: UniteAge; l: string }[] = [
  { v: 'jours', l: 'jours' },
  { v: 'semaines', l: 'semaines' },
  { v: 'mois', l: 'mois' },
  { v: 'ans', l: 'ans' },
];

const GROUPES_LISTES = ['Conditions médicales', 'Milieux et habitudes de vie', 'Situations'];

/** Propriétés communes des icônes Lucide (décoratives : le sens est toujours porté par un mot). */
export const ICONE = { size: 16, strokeWidth: 1.75, 'aria-hidden': true, focusable: false } as const;

/** Date AAAA-MM-JJ affichée en toutes lettres (ex. 7 décembre 2026). Présentation seulement. */
export function dateLisible(iso: string): string {
  const d = new Date(`${iso}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('fr-CA', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(d);
}

export interface QuestionEnAttente {
  cle: string;
  question: string;
  ancre: string;
}

/** Fait défiler jusqu’à la question dans les résultats, sans jamais modifier l’URL. */
export function allerAQuestion(e: MouseEvent | null, ancre: string, avant?: () => void) {
  e?.preventDefault();
  const aller = () => {
    const el = document.getElementById(ancre);
    if (!el) return;
    el.scrollIntoView({ block: 'center' });
    el.querySelector<HTMLInputElement>('input')?.focus({ preventScroll: true });
  };
  if (document.getElementById(ancre)) return aller();
  avant?.();
  requestAnimationFrame(() => requestAnimationFrame(aller));
}

/** Statut d’une section du profil, à droite du titre (icône + mot). */
function Statut({ genre, children }: { genre: 'ok' | 'vide' | 'precis'; children: ReactNode }) {
  return (
    <span className={`statut-section statut-${genre}`}>
      {genre === 'ok' ? <Check {...ICONE} size={14} /> : genre === 'precis' ? <CircleQuestionMark {...ICONE} size={14} /> : <Minus {...ICONE} size={14} />}
      {children}
    </span>
  );
}

export function PanneauProfil({
  questionsEnAttente,
  id,
  replieMobile = false,
  onVoirResultats,
  nResultats,
}: {
  questionsEnAttente: QuestionEnAttente[];
  id?: string;
  /** Sur petit écran : panneau masqué derrière le résumé du profil. */
  replieMobile?: boolean;
  /** Sur petit écran : masquer le panneau et aller aux résultats. */
  onVoirResultats?: () => void;
  nResultats?: number;
}) {
  const { donnees } = useDonnees();
  const c = useConsultation();
  const { profil } = c;
  const voc = useMemo(() => new Vocabulaire(donnees?.regles.concepts ?? []), [donnees]);
  const selectionnes = Object.entries(profil.concepts);
  const nPresents = selectionnes.filter(([, e]) => e === 'present').length;
  const nAbsents = selectionnes.length - nPresents;
  const recherche = useRef<HTMLInputElement>(null);
  const [annonce, setAnnonce] = useState('');

  const changerEtat = (cid: string, e: Etat3) => {
    if (e === 'inconnu') {
      c.retirerConcept(cid);
      setAnnonce(`${voc.libelle(cid)} : retiré du profil.`);
      recherche.current?.focus();
    } else {
      c.setConcept(cid, e);
      setAnnonce(`${voc.libelle(cid)} : ${e === 'present' ? 'présent' : 'absent'}.`);
    }
  };

  const repondre = (q: QuestionEnAttente, e: Etat3, i: number) => {
    c.setConcept(q.cle, e);
    setAnnonce(`${voc.libelle(q.cle)} : ${e === 'present' ? 'présent' : 'absent'}. Résultats mis à jour.`);
    // Le focus passe à la précision suivante, sinon à la recherche de conditions.
    requestAnimationFrame(() => {
      const boutons = document.querySelectorAll<HTMLButtonElement>('.precisions-profil .reponse-precision:first-child');
      (boutons[Math.min(i, boutons.length - 1)] ?? recherche.current)?.focus();
    });
  };

  return (
    <section id={id} className={`panneau-profil${replieMobile ? ' replie-mobile' : ''}`} aria-labelledby="titre-profil">
      <div className="entete-panneau">
        <h2 id="titre-profil">Profil</h2>
      </div>

      <SaisieAge rechercheRef={recherche} />

      {questionsEnAttente.length > 0 && (
        <section className="section-profil precisions-profil" id="precisions-profil" aria-labelledby="titre-questions" tabIndex={-1}>
          <div className="tete-section">
            <h3 id="titre-questions">Précisions demandées</h3>
            <Statut genre="precis">
              {questionsEnAttente.length} à préciser
            </Statut>
          </div>
          <p className="aide-section">Une réponse peut changer les passages à examiner.</p>
          <ul className="liste-precisions">
            {questionsEnAttente.map((q, i) => (
              <li key={q.cle}>
                <p className="texte-precision" id={`precision-${q.cle}`}>
                  {q.question}
                </p>
                <div className="actions-precision" role="group" aria-labelledby={`precision-${q.cle}`}>
                  <button type="button" className="reponse-precision" onClick={() => repondre(q, 'present', i)}>
                    <Check {...ICONE} />
                    Présent
                  </button>
                  <button type="button" className="reponse-precision" onClick={() => repondre(q, 'absent', i)}>
                    <Minus {...ICONE} />
                    Absent
                  </button>
                  <a href={`#${q.ancre}`} className="voir-precision" onClick={(e) => allerAQuestion(e, q.ancre, () => c.setVue('produits'))}>
                    Voir la ligne<span className="sr-only"> du PIQ concernée</span>
                  </a>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="section-profil section-conditions" aria-labelledby="titre-conditions">
        <div className="tete-section">
          <h3 id="titre-conditions">
            <label htmlFor="recherche-concept">Conditions et situations</label>
          </h3>
          {selectionnes.length ? (
            <Statut genre="ok">
              {nPresents > 0 && `${nPresents} présent${nPresents > 1 ? 's' : ''}`}
              {nPresents > 0 && nAbsents > 0 && ' · '}
              {nAbsents > 0 && `${nAbsents} absent${nAbsents > 1 ? 's' : ''}`}
            </Statut>
          ) : (
            <Statut genre="vide">Non précisé</Statut>
          )}
        </div>
        <SelecteurConcepts voc={voc} entree={recherche} onAjout={(l) => setAnnonce(`${l} : ajouté comme présent.`)} />

        {selectionnes.length > 0 && (
          <ul className="selection" aria-label="Éléments précisés dans le profil">
            {selectionnes.map(([cid, etat]) => (
              <PuceConcept key={cid} libelle={voc.libelle(cid)} etat={etat} onChange={(e) => changerEtat(cid, e)} />
            ))}
          </ul>
        )}
        <p className="sr-only" role="status" aria-live="polite">
          {annonce}
        </p>
        <ParcourirListes voc={voc} />
      </section>

      {onVoirResultats && (
        <button type="button" className="bouton-discret voir-resultats" onClick={onVoirResultats}>
          Voir les résultats{nResultats !== undefined && ` (${nResultats})`}
        </button>
      )}

      <div className="pied-panneau">
        <ChoixDemo />
        <p className="mention">
          <Lock {...ICONE} size={14} />
          <span>Profil anonyme, en mémoire seulement; « Nouveau profil » efface tout.</span>
        </p>
      </div>
    </section>
  );
}

/** Âge : valeur + unité (ou date de naissance), date de référence repliée. Entrée passe aux conditions. */
function SaisieAge({ rechercheRef }: { rechercheRef: React.RefObject<HTMLInputElement | null> }) {
  const c = useConsultation();
  const { profil } = c;
  const ivAge = intervalleNaissance(profil.age, profil.date_reference);
  const erreurAge = ivAge && 'erreur' in ivAge ? ivAge.erreur : null;
  const ageDecrit = decrireAge(profil.age, profil.date_reference);
  const renseigne = !!ageDecrit && !erreurAge;
  const versConditions = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      rechercheRef.current?.focus();
    }
  };

  return (
    <section className="section-profil section-age" aria-labelledby="titre-age">
      <div className="tete-section">
        <h3 id="titre-age">Âge</h3>
        {renseigne ? <Statut genre="ok">Renseigné</Statut> : <Statut genre="vide">Non précisé</Statut>}
      </div>

      {profil.age.mode === 'age' ? (
        <div className="ligne-age">
          <label htmlFor="age-valeur" className="sr-only">
            Âge (nombre)
          </label>
          <input
            id="age-valeur"
            type="number"
            inputMode="numeric"
            min={0}
            step={1}
            placeholder="ex. 65"
            value={profil.age.valeur ?? ''}
            aria-invalid={!!erreurAge}
            aria-describedby="age-erreur age-aide"
            onKeyDown={versConditions}
            onChange={(e) => c.setAge({ valeur: e.target.value === '' ? null : Number(e.target.value) })}
          />
          <label htmlFor="age-unite" className="sr-only">
            Unité de l’âge
          </label>
          <select id="age-unite" value={profil.age.unite} onChange={(e) => c.setAge({ unite: e.target.value as UniteAge })}>
            {UNITES.map((u) => (
              <option key={u.v} value={u.v}>
                {u.l}
              </option>
            ))}
          </select>
        </div>
      ) : (
        <div className="ligne-age naissance">
          <label htmlFor="date-naissance" className="sr-only">
            Date de naissance
          </label>
          <input
            id="date-naissance"
            type="date"
            value={profil.age.date_naissance ?? ''}
            aria-invalid={!!erreurAge}
            aria-describedby="age-erreur age-aide"
            onKeyDown={versConditions}
            onChange={(e) => c.setAge({ date_naissance: e.target.value || null })}
          />
        </div>
      )}
      <p id="age-erreur" className="erreur-champ" role="alert">
        {erreurAge}
      </p>
      <p id="age-aide" className="aide-section">
        {renseigne ? (
          <>
            <strong>{ageDecrit}</strong> révolus au {dateLisible(profil.date_reference)}
          </>
        ) : profil.age.mode === 'naissance' ? (
          'Calcul local; la date n’est jamais transmise.'
        ) : (
          'En unités révolues. Entrée : passer aux conditions.'
        )}
      </p>
      <div className="options-age">
        <button
          type="button"
          className="lien-discret"
          onClick={() => c.setAge({ mode: profil.age.mode === 'age' ? 'naissance' : 'age' })}
        >
          {profil.age.mode === 'age' ? 'Saisir la date de naissance' : 'Saisir l’âge en nombre'}
        </button>
        <details className="date-reference avec-chevron">
          <summary>
            <span className="lien-discret">Date de référence</span>
          </summary>
          <label htmlFor="date-reference">Âge calculé au</label>
          <input
            id="date-reference"
            type="date"
            value={profil.date_reference}
            onChange={(e) => e.target.value && c.setDateReference(e.target.value)}
          />
        </details>
      </div>
    </section>
  );
}

/** Élément précisé : libellé, Présent / Absent compact, retrait. */
function PuceConcept({ libelle, etat, onChange }: { libelle: string; etat: Etat3; onChange: (e: Etat3) => void }) {
  const nom = useId();
  const options: { v: Etat3; l: string }[] = [
    { v: 'present', l: 'Présent' },
    { v: 'absent', l: 'Absent' },
  ];
  return (
    <li className={`puce-profil etat-${etat}`}>
      <span className="puce-libelle" id={`${nom}-l`}>
        {libelle}
      </span>
      <div className="bascule-etat" role="radiogroup" aria-labelledby={`${nom}-l`}>
        {options.map((o) => (
          <label key={o.v} className={etat === o.v ? 'choisi' : undefined}>
            <input type="radio" name={nom} value={o.v} checked={etat === o.v} onChange={() => onChange(o.v)} />
            {etat === o.v && (o.v === 'present' ? <Check {...ICONE} size={14} /> : <Minus {...ICONE} size={14} />)}
            {o.l}
          </label>
        ))}
      </div>
      <button type="button" className="retirer" onClick={() => onChange('inconnu')} aria-label={`Retirer : ${libelle}`} title="Retirer du profil">
        <X {...ICONE} />
      </button>
    </li>
  );
}

function ChoixDemo() {
  const c = useConsultation();
  const groupes = [...new Set(PROFILS_DEMO.map((p) => p.groupe))];
  const actif = PROFILS_DEMO.find((p) => p.libelle === c.demo);
  return (
    <div className="demo">
      <label htmlFor="profil-demo">
        <FlaskConical {...ICONE} size={14} />
        Profil fictif
      </label>
      <select
        id="profil-demo"
        value={actif?.id ?? ''}
        aria-describedby="demo-aide"
        onChange={(e) => {
          const p = PROFILS_DEMO.find((x) => x.id === e.target.value);
          if (p) c.chargerDemo(p.libelle, p.profil);
        }}
      >
        <option value="">Choisir (active le mode d’essai)</option>
        {groupes.map((g) => (
          <optgroup key={g} label={g}>
            {PROFILS_DEMO.filter((p) => p.groupe === g).map((p) => (
              <option key={p.id} value={p.id}>
                {p.libelle}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
      <p id="demo-aide" className="aide-section">
        {actif ? <>À observer : {actif.aEssayer}</> : 'Démonstration seulement; aucune donnée réelle.'}
      </p>
    </div>
  );
}

/** Sélecteur avec recherche (combobox accessible au clavier). Entrée = Présent. */
function SelecteurConcepts({
  voc,
  entree,
  onAjout,
}: {
  voc: Vocabulaire;
  entree: React.RefObject<HTMLInputElement | null>;
  onAjout: (libelle: string) => void;
}) {
  const c = useConsultation();
  const [texte, setTexte] = useState('');
  const [actif, setActif] = useState(0);
  const [ouvert, setOuvert] = useState(false);
  const suggestions = useMemo(() => rechercherConcepts(voc.concepts, texte).slice(0, 12), [voc, texte]);
  const choisir = (concept: Concept) => {
    c.setConcept(concept.id, 'present');
    onAjout(concept.libelle);
    setTexte('');
    setOuvert(false);
    entree.current?.focus();
  };
  const clavier = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOuvert(true);
      setActif((a) => Math.min(a + 1, suggestions.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActif((a) => Math.max(a - 1, 0));
    } else if (e.key === 'Enter' && ouvert && suggestions[actif]) {
      e.preventDefault();
      choisir(suggestions[actif]);
    } else if (e.key === 'Escape') {
      if (ouvert) setOuvert(false);
      else setTexte('');
    }
  };
  return (
    <div className="combobox">
      <div className="champ-recherche">
        <Search {...ICONE} size={18} className="loupe" />
        <input
          id="recherche-concept"
          ref={entree}
          type="text"
          role="combobox"
          autoComplete="off"
          aria-autocomplete="list"
          aria-expanded={ouvert && !!texte}
          aria-controls="liste-concepts"
          aria-activedescendant={ouvert && suggestions[actif] ? `concept-${suggestions[actif].id}` : undefined}
          aria-describedby="aide-concept"
          placeholder="Chercher : diabète, dialyse, RPA…"
          value={texte}
          onChange={(e) => {
            setTexte(e.target.value);
            setActif(0);
            setOuvert(true);
          }}
          onKeyDown={clavier}
          onBlur={() => setTimeout(() => setOuvert(false), 150)}
        />
        {ouvert && texte && (
          <ul id="liste-concepts" role="listbox" className="suggestions" aria-label="Suggestions">
            {suggestions.length === 0 && (
              <li className="vide" role="option" aria-selected={false} aria-disabled="true">
                Aucun terme du vocabulaire ne correspond. Essayer la recherche dans le texte du PIQ.
              </li>
            )}
            {suggestions.map((s, i) => (
              <li
                key={s.id}
                id={`concept-${s.id}`}
                role="option"
                aria-selected={i === actif}
                className={i === actif ? 'actif' : undefined}
                onMouseDown={(e) => {
                  e.preventDefault();
                  choisir(s);
                }}
              >
                <span className="libelle-suggestion">{s.libelle}</span>
                <span className="groupe-suggestion">
                  {s.groupe}
                  {s.parents?.length ? ` · précise : ${s.parents.map((p) => voc.libelle(p)).join(', ')}` : ''}
                  {c.profil.concepts[s.id] ? ' · déjà précisé' : ''}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <p id="aide-concept" className="aide-section aide-clavier">
        <CornerDownLeft {...ICONE} size={14} />
        <span>Entrée : ajouter comme « présent »</span>
      </p>
    </div>
  );
}

/** Parcours des listes du PIQ avec cases à cocher et « Aucune des conditions de cette liste ». */
function ParcourirListes({ voc }: { voc: Vocabulaire }) {
  const c = useConsultation();
  return (
    <div className="listes">
      <p className="sur-titre" id="titre-parcourir">
        Parcourir les listes
      </p>
      <ul className="listes-groupes" aria-labelledby="titre-parcourir">
        {GROUPES_LISTES.map((g, i) => {
          const items = voc.concepts.filter((x) => x.groupe === g);
          if (!items.length) return null;
          const etats = items.map((x) => voc.resoudre(x.id, c.profil.concepts).etat);
          const nPresents = etats.filter((e) => e === 'present').length;
          const nAbsents = etats.filter((e) => e === 'absent').length;
          const aucune = () => {
            const maj: Record<string, Etat3> = {};
            for (const x of items) if (!c.profil.concepts[x.id]) maj[x.id] = 'absent';
            c.setConcepts(maj);
          };
          return (
            <li key={g}>
              <details className="avec-chevron liste-groupe">
                <summary>
                  <span className="nom-liste">{g}</span>
                  <span className="meta-liste">
                    {nPresents > 0 && <span className="marque-present">{nPresents} présent{nPresents > 1 ? 's' : ''}</span>}
                    {nAbsents > 0 && <span className="marque-absent">{nAbsents} absent{nAbsents > 1 ? 's' : ''}</span>}
                    <span className="total">
                      {items.length}
                      <span className="sr-only"> éléments</span>
                    </span>
                  </span>
                </summary>
                <ul className="liste-cases">
                  {items.map((x) => {
                    const r = voc.resoudre(x.id, c.profil.concepts);
                    return (
                      <li key={x.id} className={`etat-${r.etat}`}>
                        <label>
                          <input
                            type="checkbox"
                            checked={r.etat === 'present'}
                            onChange={(e) => (e.target.checked ? c.setConcept(x.id, 'present') : c.retirerConcept(x.id))}
                          />
                          <span>
                            {x.libelle}
                            {r.etat === 'absent' && <span className="etiquette-absent">Absent</span>}
                            {r.par && <span className="deduit-de"> (déduit de : {voc.libelle(r.par)})</span>}
                          </span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
                <div className="action-liste">
                  <button type="button" className="bouton-discret" onClick={aucune} aria-describedby={`aide-aucune-${i}`}>
                    Aucune des conditions de cette liste
                  </button>
                  <p className="aide-section" id={`aide-aucune-${i}`}>
                    Marque « absent » les éléments non encore précisés.
                  </p>
                </div>
              </details>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function resumeProfil(voc: Vocabulaire, concepts: Record<string, Etat3>, ageDecrit: string | null, dateRef: string): string {
  const parties: string[] = [];
  parties.push(ageDecrit ? `${ageDecrit} au ${dateRef}` : 'âge non saisi');
  const presents = Object.entries(concepts).filter(([, e]) => e === 'present').map(([id]) => voc.libelle(id));
  const absents = Object.entries(concepts).filter(([, e]) => e === 'absent').length;
  if (presents.length) parties.push(presents.join(' · '));
  if (absents) parties.push(`${absents} élément(s) absent(s)`);
  return parties.join(' — ');
}
