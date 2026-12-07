import { useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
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

export function PanneauProfil({
  questionsEnAttente,
  id,
  replieMobile = false,
  onVoirResultats,
}: {
  questionsEnAttente: QuestionEnAttente[];
  id?: string;
  /** Sur petit écran : panneau masqué derrière le résumé du profil. */
  replieMobile?: boolean;
  /** Sur petit écran : masquer le panneau et aller aux résultats. */
  onVoirResultats?: () => void;
}) {
  const { donnees } = useDonnees();
  const c = useConsultation();
  const { profil } = c;
  const voc = useMemo(() => new Vocabulaire(donnees?.regles.concepts ?? []), [donnees]);
  const selectionnes = Object.entries(profil.concepts);
  const recherche = useRef<HTMLInputElement>(null);
  const [annonce, setAnnonce] = useState('');

  const changerEtat = (cid: string, e: Etat3) => {
    if (e === 'inconnu') {
      c.retirerConcept(cid);
      setAnnonce(`${voc.libelle(cid)} : retiré du profil (inconnu).`);
      recherche.current?.focus();
    } else {
      c.setConcept(cid, e);
      setAnnonce(`${voc.libelle(cid)} : ${e === 'present' ? 'présent' : 'absent'}.`);
    }
  };

  return (
    <section id={id} className={`panneau-profil${replieMobile ? ' replie-mobile' : ''}`} aria-labelledby="titre-profil">
      <div className="entete-panneau">
        <h2 id="titre-profil">Profil</h2>
        <button type="button" className="bouton-profil secondaire" onClick={c.nouveauProfil}>
          Nouveau profil
        </button>
      </div>

      <SaisieAge />

      <div className="bloc-profil bloc-conditions">
        <SelecteurConcepts voc={voc} entree={recherche} onAjout={(l) => setAnnonce(`${l} : ajouté comme présent.`)} />

        {selectionnes.length > 0 && (
          <>
            <p className="sur-titre" id="titre-selection">
              Précisé dans le profil <span className="compte">{selectionnes.length}</span>
            </p>
            <ul className="selection" aria-labelledby="titre-selection">
              {selectionnes.map(([cid, etat]) => (
                <PuceConcept key={cid} libelle={voc.libelle(cid)} etat={etat} onChange={(e) => changerEtat(cid, e)} />
              ))}
            </ul>
          </>
        )}
        <p className="sr-only" role="status" aria-live="polite">
          {annonce}
        </p>
      </div>

      {questionsEnAttente.length > 0 && (
        <nav className="questions-attente" aria-labelledby="titre-questions">
          <h3 id="titre-questions">
            <span className="icone-precis" aria-hidden="true">
              ?
            </span>
            Précisions demandées <span className="compte">{questionsEnAttente.length}</span>
          </h3>
          <p className="aide-courte">Ces réponses peuvent changer les passages à examiner.</p>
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

      <ParcourirListes voc={voc} />

      {onVoirResultats && (
        <button type="button" className="bouton-profil principal voir-resultats" onClick={onVoirResultats}>
          Voir les passages à examiner
        </button>
      )}

      <div className="pied-panneau">
        <ChoixDemo />
        <p className="mention">
          Profil gardé en mémoire pendant la consultation seulement; aucun nom ni identifiant. Un élément non précisé vaut
          « inconnu ».
        </p>
      </div>
    </section>
  );
}

function allerA(e: React.MouseEvent, ancre: string) {
  e.preventDefault();
  const el = document.getElementById(ancre);
  if (!el) return;
  el.scrollIntoView({ block: 'center' });
  el.querySelector<HTMLInputElement>('input')?.focus({ preventScroll: true });
}

/** Âge : valeur + unité (ou date de naissance), date de référence repliée. */
function SaisieAge() {
  const c = useConsultation();
  const { profil } = c;
  const ivAge = intervalleNaissance(profil.age, profil.date_reference);
  const erreurAge = ivAge && 'erreur' in ivAge ? ivAge.erreur : null;
  const ageDecrit = decrireAge(profil.age, profil.date_reference);
  const nomMode = useId();

  return (
    <div className="bloc-profil bloc-age" role="group" aria-labelledby="titre-age">
      <div className="tete-bloc">
        <h3 id="titre-age" className="titre-bloc">
          Âge
        </h3>
        <div className="bascule-age" role="radiogroup" aria-label="Mode de saisie de l’âge">
        <label className={profil.age.mode === 'age' ? 'choisi' : undefined}>
          <input type="radio" name={nomMode} checked={profil.age.mode === 'age'} onChange={() => c.setAge({ mode: 'age' })} />
          Âge
        </label>
        <label className={profil.age.mode === 'naissance' ? 'choisi' : undefined}>
          <input
            type="radio"
            name={nomMode}
            checked={profil.age.mode === 'naissance'}
            onChange={() => c.setAge({ mode: 'naissance' })}
          />
          Date de naissance
        </label>
        </div>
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
            placeholder="ex. 46"
            value={profil.age.valeur ?? ''}
            aria-invalid={!!erreurAge}
            aria-describedby="age-erreur age-aide"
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
            onChange={(e) => c.setAge({ date_naissance: e.target.value || null })}
          />
        </div>
      )}
      <p id="age-erreur" className="erreur-champ" role="alert">
        {erreurAge}
      </p>
      <p id="age-aide" className="aide-courte">
        {ageDecrit && !erreurAge ? (
          <>
            Âge retenu : <strong>{ageDecrit}</strong> révolus au {dateLisible(profil.date_reference)}.
          </>
        ) : profil.age.mode === 'naissance' ? (
          'Calcul local; la date n’est jamais transmise.'
        ) : (
          'En unités révolues (ex. 46 ans, 20 semaines).'
        )}
      </p>
      <details className="date-reference">
        <summary>
          Date de référence : {dateLisible(profil.date_reference)}{' '}
          <span className="action-discrete">modifier</span>
        </summary>
        <label htmlFor="date-reference">Date à laquelle l’âge est calculé</label>
        <input
          id="date-reference"
          type="date"
          value={profil.date_reference}
          onChange={(e) => e.target.value && c.setDateReference(e.target.value)}
        />
      </details>
    </div>
  );
}

/** Élément précisé : libellé + choix compact à trois états (Présent / Absent / Inconnu = retirer). */
function PuceConcept({ libelle, etat, onChange }: { libelle: string; etat: Etat3; onChange: (e: Etat3) => void }) {
  const nom = useId();
  const options: { v: Etat3; l: string; i: string }[] = [
    { v: 'present', l: 'Présent', i: '✓' },
    { v: 'absent', l: 'Absent', i: '✕' },
    { v: 'inconnu', l: 'Inconnu', i: '?' },
  ];
  return (
    <li className={`puce-profil etat-${etat}`}>
      <fieldset>
        <legend className="puce-profil-libelle">{libelle}</legend>
        <div className="segmente">
          {options.map((o) => (
            <label key={o.v} className={etat === o.v ? 'choisi' : undefined} title={o.v === 'inconnu' ? 'Retire l’élément du profil' : undefined}>
              <input type="radio" name={nom} value={o.v} checked={etat === o.v} onChange={() => onChange(o.v)} />
              <span aria-hidden="true" className="icone">
                {o.i}
              </span>
              {o.l}
            </label>
          ))}
        </div>
      </fieldset>
      <button type="button" className="retirer" onClick={() => onChange('inconnu')} aria-label={`Retirer : ${libelle}`} title="Retirer">
        <span aria-hidden="true">×</span>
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
      <label htmlFor="profil-demo">Essayer un profil fictif</label>
      <select
        id="profil-demo"
        value={actif?.id ?? ''}
        aria-describedby="demo-aide"
        onChange={(e) => {
          const p = PROFILS_DEMO.find((x) => x.id === e.target.value);
          if (p) c.chargerDemo(p.libelle, p.profil);
        }}
      >
        <option value="">— Choisir (active le mode d’essai) —</option>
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
      <p id="demo-aide" className="aide-courte">
        {actif ? <>À observer : {actif.aEssayer}</> : 'Démonstration seulement; aucune donnée réelle.'}
      </p>
    </div>
  );
}

/** Sélecteur avec recherche (combobox accessible au clavier). */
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
      setOuvert(false);
    }
  };
  return (
    <div className="combobox">
      <label htmlFor="recherche-concept" className="titre-bloc">
        Conditions, milieux et situations
      </label>
      <div className="champ-recherche">
        <span className="loupe" aria-hidden="true" />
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
          placeholder="ex. dialyse, asthme, RPA, enceinte"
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
      <p id="aide-concept" className="aide-courte">
        ↑ ↓ puis Entrée : ajouté comme « présent ». Synonymes acceptés.
      </p>
    </div>
  );
}

/** Parcours des listes du PIQ avec cases à cocher et « Aucune des conditions de cette liste ». */
function ParcourirListes({ voc }: { voc: Vocabulaire }) {
  const c = useConsultation();
  return (
    <div className="bloc-profil listes">
      <h3 className="titre-bloc">Parcourir les listes</h3>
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
          <details key={g}>
            <summary>
              <span className="nom-liste">{g}</span>
              <span className="meta-liste">
                {nPresents > 0 && <span className="marque-present">{nPresents} présent{nPresents > 1 ? 's' : ''}</span>}
                {nAbsents > 0 && <span className="marque-absent">{nAbsents} absent{nAbsents > 1 ? 's' : ''}</span>}
                <span className="total">{items.length}</span>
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
              <button type="button" className="bouton-profil secondaire" onClick={aucune} aria-describedby={`aide-aucune-${i}`}>
                Aucune des conditions de cette liste
              </button>
              <p className="aide-courte" id={`aide-aucune-${i}`}>
                Marque « absent » les éléments non encore précisés de cette liste.
              </p>
            </div>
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
