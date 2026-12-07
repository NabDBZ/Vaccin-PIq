import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { Concept, Etat3, UniteAge } from '../contrat/types';
import { decrireAge, intervalleNaissance } from '../moteur/age';
import { Vocabulaire } from '../moteur/logique';
import { rechercherConcepts } from '../moteur/recherche';
import { useConsultation } from '../etat/consultation';
import { useDonnees } from '../etat/donnees';
import { PROFILS_DEMO } from '../demo/profils';
import { QuestionTroisEtats } from './communs';

const UNITES: { v: UniteAge; l: string }[] = [
  { v: 'jours', l: 'jours' },
  { v: 'semaines', l: 'semaines' },
  { v: 'mois', l: 'mois' },
  { v: 'ans', l: 'ans' },
];

export function PanneauProfil({ questionsEnAttente }: { questionsEnAttente: { cle: string; question: string; ancre: string }[] }) {
  const { donnees } = useDonnees();
  const c = useConsultation();
  const { profil } = c;
  const voc = useMemo(() => new Vocabulaire(donnees?.regles.concepts ?? []), [donnees]);
  const ivAge = intervalleNaissance(profil.age, profil.date_reference);
  const erreurAge = ivAge && 'erreur' in ivAge ? ivAge.erreur : null;
  const ageDecrit = decrireAge(profil.age, profil.date_reference);
  const selectionnes = Object.entries(profil.concepts);

  return (
    <section className="panneau-profil" aria-labelledby="titre-profil">
      <div className="entete-panneau">
        <h2 id="titre-profil">Profil</h2>
        <button type="button" className="bouton secondaire" onClick={c.nouveauProfil}>
          Nouveau profil
        </button>
      </div>
      <p className="aide">
        Profil conservé en mémoire pendant la consultation seulement. Aucun nom ni identifiant. Une case laissée vide vaut
        « inconnu ».
      </p>

      <ChoixDemo />

      <fieldset className="groupe-champs">
        <legend>Âge à la date de référence</legend>
        <div className="champ">
          <label htmlFor="date-reference">Date de référence</label>
          <input
            id="date-reference"
            type="date"
            value={profil.date_reference}
            onChange={(e) => e.target.value && c.setDateReference(e.target.value)}
          />
        </div>
        <div className="bascule-age" role="radiogroup" aria-label="Mode de saisie de l’âge">
          <label>
            <input type="radio" name="mode-age" checked={profil.age.mode === 'age'} onChange={() => c.setAge({ mode: 'age' })} /> Âge
          </label>
          <label>
            <input
              type="radio"
              name="mode-age"
              checked={profil.age.mode === 'naissance'}
              onChange={() => c.setAge({ mode: 'naissance' })}
            />{' '}
            Date de naissance
          </label>
        </div>
        {profil.age.mode === 'age' ? (
          <div className="ligne-age">
            <div className="champ">
              <label htmlFor="age-valeur">Âge</label>
              <input
                id="age-valeur"
                type="number"
                inputMode="numeric"
                min={0}
                step={1}
                value={profil.age.valeur ?? ''}
                aria-invalid={!!erreurAge}
                aria-describedby="age-aide age-erreur"
                onChange={(e) => c.setAge({ valeur: e.target.value === '' ? null : Number(e.target.value) })}
              />
            </div>
            <div className="champ">
              <label htmlFor="age-unite">Unité</label>
              <select id="age-unite" value={profil.age.unite} onChange={(e) => c.setAge({ unite: e.target.value as UniteAge })}>
                {UNITES.map((u) => (
                  <option key={u.v} value={u.v}>
                    {u.l}
                  </option>
                ))}
              </select>
            </div>
          </div>
        ) : (
          <div className="champ">
            <label htmlFor="date-naissance">Date de naissance (calcul local, jamais transmise)</label>
            <input
              id="date-naissance"
              type="date"
              value={profil.age.date_naissance ?? ''}
              aria-invalid={!!erreurAge}
              aria-describedby="age-aide age-erreur"
              onChange={(e) => c.setAge({ date_naissance: e.target.value || null })}
            />
          </div>
        )}
        <p id="age-erreur" className="erreur" role="alert">
          {erreurAge}
        </p>
        <p id="age-aide" className="aide">
          {ageDecrit && !erreurAge
            ? `Âge retenu : ${ageDecrit} au ${profil.date_reference}, en unités révolues. Près d’une borne, une unité plus fine ou la date de naissance peut être demandée.`
            : 'Âge en unités révolues (ex. 46 ans, 20 semaines).'}
        </p>
      </fieldset>

      <fieldset className="groupe-champs">
        <legend>Conditions, milieux et situations</legend>
        <SelecteurConcepts voc={voc} />
        {selectionnes.length > 0 && (
          <ul className="selection" aria-label="Éléments précisés">
            {selectionnes.map(([id, etat]) => (
              <li key={id}>
                <QuestionTroisEtats
                  question={voc.libelle(id)}
                  valeur={etat}
                  onChange={(e) => (e === 'inconnu' ? c.retirerConcept(id) : c.setConcept(id, e))}
                />
                <button type="button" className="lien-bouton" onClick={() => c.retirerConcept(id)} aria-label={`Retirer : ${voc.libelle(id)}`}>
                  Retirer
                </button>
              </li>
            ))}
          </ul>
        )}
        <ParcourirListes voc={voc} />
      </fieldset>

      {questionsEnAttente.length > 0 && (
        <nav className="questions-attente" aria-label="Précisions demandées">
          <h3>Précisions demandées ({questionsEnAttente.length})</h3>
          <p className="aide">Ces réponses peuvent changer les passages à examiner. « Je ne sais pas » laisse le critère à préciser.</p>
          <ul>
            {questionsEnAttente.map((q) => (
              <li key={q.cle}>
                <a href={`#${q.ancre}`} onClick={(e) => allerA(e, q.ancre)}>
                  {q.question}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </section>
  );
}

function allerA(e: React.MouseEvent, ancre: string) {
  e.preventDefault();
  const el = document.getElementById(ancre);
  if (!el) return;
  el.scrollIntoView({ block: 'center' });
  el.querySelector<HTMLInputElement>('input')?.focus();
}

function ChoixDemo() {
  const c = useConsultation();
  const groupes = [...new Set(PROFILS_DEMO.map((p) => p.groupe))];
  const actif = PROFILS_DEMO.find((p) => p.libelle === c.demo);
  return (
    <div className="champ demo">
      <label htmlFor="profil-demo">Profils fictifs de démonstration</label>
      <select
        id="profil-demo"
        value={actif?.id ?? ''}
        onChange={(e) => {
          const p = PROFILS_DEMO.find((x) => x.id === e.target.value);
          if (p) c.chargerDemo(p.libelle, p.profil);
        }}
      >
        <option value="">— Choisir un profil fictif (active le mode d’essai) —</option>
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
      {actif && <p className="aide">À observer : {actif.aEssayer}</p>}
    </div>
  );
}

/** Sélecteur avec recherche (combobox accessible au clavier). */
function SelecteurConcepts({ voc }: { voc: Vocabulaire }) {
  const c = useConsultation();
  const [texte, setTexte] = useState('');
  const [actif, setActif] = useState(0);
  const [ouvert, setOuvert] = useState(false);
  const entree = useRef<HTMLInputElement>(null);
  const suggestions = useMemo(() => rechercherConcepts(voc.concepts, texte).slice(0, 12), [voc, texte]);
  const choisir = (concept: Concept) => {
    c.setConcept(concept.id, 'present');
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
      setOuvert(false);
    }
  };
  return (
    <div className="combobox">
      <label htmlFor="recherche-concept">Rechercher une condition, un milieu ou une situation</label>
      <input
        id="recherche-concept"
        ref={entree}
        type="text"
        role="combobox"
        autoComplete="off"
        aria-expanded={ouvert && suggestions.length > 0}
        aria-controls="liste-concepts"
        aria-activedescendant={ouvert && suggestions[actif] ? `concept-${suggestions[actif].id}` : undefined}
        aria-describedby="aide-concept"
        placeholder="ex. dialyse, GCSH, asthme, RPA, enceinte"
        value={texte}
        onChange={(e) => {
          setTexte(e.target.value);
          setActif(0);
          setOuvert(true);
        }}
        onKeyDown={clavier}
        onBlur={() => setTimeout(() => setOuvert(false), 150)}
      />
      <p id="aide-concept" className="aide">
        Flèches pour parcourir, Entrée pour ajouter comme « présent ». Termes du PIQ et synonymes acceptés, sans égard aux accents.
      </p>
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
              <span>{s.libelle}</span>
              <span className="groupe-suggestion">
                {s.groupe}
                {s.parents?.length ? ` — précise : ${s.parents.map((p) => voc.libelle(p)).join(', ')}` : ''}
                {c.profil.concepts[s.id] ? ' — déjà précisé' : ''}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Parcours des listes du PIQ avec cases à cocher et « Aucune des conditions de cette liste ». */
function ParcourirListes({ voc }: { voc: Vocabulaire }) {
  const c = useConsultation();
  const groupes = ['Conditions médicales', 'Milieux et habitudes de vie', 'Situations'];
  return (
    <div className="listes">
      {groupes.map((g) => {
        const items = voc.concepts.filter((x) => x.groupe === g);
        if (!items.length) return null;
        const aucune = () => {
          const maj: Record<string, Etat3> = {};
          for (const x of items) if (!c.profil.concepts[x.id]) maj[x.id] = 'absent';
          c.setConcepts(maj);
        };
        return (
          <details key={g}>
            <summary>
              Parcourir : {g} ({items.length})
            </summary>
            <ul className="liste-cases">
              {items.map((x) => {
                const r = voc.resoudre(x.id, c.profil.concepts);
                return (
                  <li key={x.id}>
                    <label>
                      <input
                        type="checkbox"
                        checked={r.etat === 'present'}
                        onChange={(e) => (e.target.checked ? c.setConcept(x.id, 'present') : c.retirerConcept(x.id))}
                      />{' '}
                      {x.libelle}
                      {r.etat === 'absent' && <span className="etiquette-absent"> — absent</span>}
                      {r.par && <span className="aide"> (déduit de : {voc.libelle(r.par)})</span>}
                    </label>
                  </li>
                );
              })}
            </ul>
            <button type="button" className="bouton secondaire petit" onClick={aucune}>
              Aucune des conditions de cette liste
            </button>
            <p className="aide">Ce choix marque « absent » seulement les éléments non précisés de cette liste.</p>
          </details>
        );
      })}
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
