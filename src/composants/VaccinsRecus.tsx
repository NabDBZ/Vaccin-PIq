/**
 * Écran 1, section « Vaccins déjà reçus » : une ligne compacte par vaccin attendu pour l’âge (moteur :
 * `vaccinsHistoriquePourProfil`, sinon repli sur le calendrier régulier) et par vaccin que le plan fait ressortir.
 * Chaque ligne : nom courant, compteur de doses (− / +) et date de la dernière dose, repliée derrière « date ».
 * Raccourci « À jour selon le calendrier », recherche « Autre vaccin reçu… », case « Pas de carnet / inconnu ».
 * Tout va dans l’état `recus` de la consultation : mémoire seulement, jamais d’URL ni de stockage.
 */
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { aujourdhuiQuebec, useConsultation } from '../etat/consultation';
import { useDonnees } from '../etat/donnees';
import { Icone } from './icones/Icone';
import { chercherFiches, dateAbregee, useVaccinsHistorique, type VaccinHistorique } from './planCommun';
import { nomCourt } from './Tiroir';

const MAX_DOSES = 6;

export function VaccinsRecus({ onCarnet }: { onCarnet: (inconnu: boolean) => void }) {
  const c = useConsultation();
  const liste = useListeStable(useVaccinsHistorique());
  const [annonce, setAnnonce] = useState('');
  const aJour = liste.filter((x) => (x.dosesAttendues ?? 0) > 0);
  const nRecus = Object.keys(c.recus).length;

  const remplir = () => {
    for (const x of aJour) c.setRecu(x.produitId, { doses: x.dosesAttendues, derniere: c.recus[x.produitId]?.derniere ?? null });
    setAnnonce(`${aJour.length} vaccins remplis selon le calendrier régulier.`);
  };

  return (
    <section className="bloc-recus" aria-labelledby="titre-recus">
      <div className="tete-recus">
        <h2 id="titre-recus" className="titre-cases">
          Vaccins déjà reçus
          {nRecus > 0 && !c.historiqueInconnu && <span className="compte-recus">{nRecus}</span>}
        </h2>
        {!c.historiqueInconnu && aJour.length > 0 && (
          <button type="button" className="lien-discret bouton-a-jour" onClick={remplir}>
            <Icone nom="calendrier" taille={16} />
            À jour selon le calendrier
          </button>
        )}
      </div>
      <label className="case-carnet">
        <input
          type="checkbox"
          checked={c.historiqueInconnu}
          onChange={(e) => {
            if (e.target.checked) for (const id of Object.keys(c.recus)) c.setRecu(id, null);
            onCarnet(e.target.checked);
          }}
        />
        Pas de carnet / inconnu
      </label>
      {c.historiqueInconnu ? (
        <p className="phrase-sans-carnet">
          Aucune preuve de vaccination : le PIQ demande de considérer la personne comme non vaccinée et d’amorcer la vaccination.
        </p>
      ) : (
        <>
          {liste.length > 0 ? (
            <ul className="liste-recus" aria-label="Doses reçues par vaccin">
              {liste.map((x) => (
                <LigneRecu key={x.produitId} x={x} onAnnonce={setAnnonce} />
              ))}
            </ul>
          ) : (
            <p className="aide-recus">Aucun vaccin attendu à cet âge selon le calendrier régulier.</p>
          )}
          <AutreVaccin exclus={new Set(liste.map((x) => x.produitId))} onAnnonce={setAnnonce} />
        </>
      )}
      <p className="sr-only" role="status" aria-live="polite">
        {annonce}
      </p>
    </section>
  );
}

/** Les lignes gardent leur place tant que l’âge ne change pas (une série complétée ne fait pas sauter la liste). */
function useListeStable(liste: VaccinHistorique[]): VaccinHistorique[] {
  const c = useConsultation();
  const cle = `${c.numero}|${JSON.stringify(c.profil.age)}|${c.profil.date_reference}`;
  const memoire = useRef<{ cle: string; vues: Map<string, VaccinHistorique> }>({ cle, vues: new Map() });
  if (memoire.current.cle !== cle) memoire.current = { cle, vues: new Map() };
  const vues = memoire.current.vues;
  for (const x of liste) vues.set(x.produitId, x);
  // Un vaccin retiré du plan (case décochée) disparaît, sauf s’il a des doses déclarées.
  const actuels = new Set(liste.map((x) => x.produitId));
  return [...vues.values()].filter((x) => actuels.has(x.produitId) || c.recus[x.produitId]);
}

function LigneRecu({ x, onAnnonce }: { x: VaccinHistorique; onAnnonce: (t: string) => void }) {
  const c = useConsultation();
  const r = c.recus[x.produitId];
  const doses = r?.doses ?? 0;
  const [voirDate, setVoirDate] = useState(!!r?.derniere);
  const id = `hist-${x.produitId}`;
  const ecrire = (n: number, derniere: string | null = r?.derniere ?? null) => {
    if (n <= 0 && !derniere) c.setRecu(x.produitId, null);
    else c.setRecu(x.produitId, { doses: Math.max(n, derniere ? 1 : 0), derniere, complet: false });
  };
  return (
    <li className={`ligne-recu${doses > 0 ? ' renseignee' : ''}`} data-produit={x.produitId}>
      <span className="nom-recu" id={`${id}-nom`}>
        {x.nomCourant}
        {x.dosesAttendues ? <span className="attendu-recu">{x.dosesAttendues} dose{x.dosesAttendues > 1 ? 's' : ''} attendue{x.dosesAttendues > 1 ? 's' : ''}</span> : null}
      </span>
      <span className="compteur-recu" role="group" aria-labelledby={`${id}-nom`}>
        <button
          type="button"
          id={`${id}-moins`}
          disabled={doses <= 0}
          onClick={() => {
            ecrire(doses - 1, doses - 1 <= 0 ? null : undefined);
            onAnnonce(`${x.nomCourant} : ${Math.max(0, doses - 1)} dose(s).`);
          }}
        >
          <Icone nom="moins" taille={14} />
          <span className="sr-only">Une dose de moins : {x.nomCourant}</span>
        </button>
        <output id={`${id}-doses`} aria-label={`Doses reçues : ${x.nomCourant}`}>
          {doses}
        </output>
        <button
          type="button"
          id={`${id}-plus`}
          disabled={doses >= MAX_DOSES}
          onClick={() => {
            ecrire(doses + 1);
            onAnnonce(`${x.nomCourant} : ${doses + 1} dose(s).`);
          }}
        >
          <Icone nom="ajouter" taille={14} />
          <span className="sr-only">Une dose de plus : {x.nomCourant}</span>
        </button>
      </span>
      {voirDate ? (
        <span className="date-recu">
          <label htmlFor={`${id}-date`} className="sr-only">
            Date de la dernière dose : {x.nomCourant}
          </label>
          <input
            type="date"
            lang="fr-CA"
            id={`${id}-date`}
            value={r?.derniere ?? ''}
            max={aujourdhuiQuebec()}
            onChange={(e) => ecrire(doses, e.target.value || null)}
          />
        </span>
      ) : (
        <button type="button" className="lien-discret lien-date" aria-expanded={false} onClick={() => setVoirDate(true)}>
          {r?.derniere ? dateAbregee(r.derniere) : 'date'}
          <span className="sr-only"> de la dernière dose : {x.nomCourant}</span>
        </button>
      )}
    </li>
  );
}

/** « Autre vaccin reçu… » : petite recherche parmi tous les produits ; le choix s’ajoute à la liste avec 1 dose. */
function AutreVaccin({ exclus, onAnnonce }: { exclus: Set<string>; onAnnonce: (t: string) => void }) {
  const { donnees } = useDonnees();
  const c = useConsultation();
  const [ouvert, setOuvert] = useState(false);
  const [q, setQ] = useState('');
  const id = useId();
  const champ = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ouvert) champ.current?.focus();
  }, [ouvert]);
  const resultats = useMemo(() => (donnees ? chercherFiches(donnees, q, exclus) : []), [donnees, q, exclus]);
  return (
    <div className="autre-vaccin">
      <button type="button" className="lien-discret" aria-expanded={ouvert} aria-controls={id} onClick={() => setOuvert(!ouvert)}>
        <Icone nom="ajouter" taille={14} />
        Autre vaccin reçu…
      </button>
      {ouvert && (
        <div id={id} className="panneau-autre">
          <label htmlFor={`${id}-champ`} className="sr-only">
            Chercher un vaccin reçu
          </label>
          <input
            ref={champ}
            id={`${id}-champ`}
            type="search"
            autoComplete="off"
            className="champ-autre-vaccin"
            placeholder="Nom ou sigle : HA, méningocoque, Twinrix…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          {q.trim().length >= 2 && (
            <ul className="resultats-ajout" aria-label="Vaccins trouvés">
              {resultats.length === 0 && <li className="aucun-ajout">Aucune fiche ne correspond à « {q.trim()} ».</li>}
              {resultats.map((f) => (
                <li key={f.id}>
                  <button
                    type="button"
                    onClick={() => {
                      c.setRecu(f.id, { doses: 1, derniere: null });
                      setQ('');
                      setOuvert(false);
                      onAnnonce(`${f.sigle} ajouté aux vaccins reçus (1 dose).`);
                      requestAnimationFrame(() => document.getElementById(`hist-${f.id}-plus`)?.focus());
                    }}
                  >
                    <span>
                      <strong>{f.sigle}</strong> <span className="nom-long">{nomCourt(f.titre)}</span>
                    </span>
                    <span className="mot-ajouter">Ajouter</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
