/**
 * Écran 1, section « 3 Vaccins déjà reçus » : une ligne par vaccin attendu pour l’âge (moteur :
 * `vaccinsHistoriquePourProfil`, sinon repli sur le calendrier régulier) et par vaccin que le plan fait ressortir.
 *
 * Chaque ligne : nom courant, « n doses attendues », boutons segmentés larges « 0 · 1 · 2 · 3 » (+ au besoin) et,
 * pour RRO, varicelle, HB, etc., la pastille d’antécédent du moteur (« Protégé (maladie / sérologie) ») qui
 * enregistre le même concept que l’ancienne section « Déjà protégé contre ». Dès qu’une dose est choisie, deux
 * champs apparaissent sous la ligne : « Dernière dose » (MM/AAAA ou AAAA-MM-JJ, choix rapides) et « Produit reçu »
 * (pastilles, facultatif). En tête : « À jour selon le calendrier » et « Pas de carnet / inconnu ».
 * Tout va dans l’état de la consultation (`recus`, `produitsRecus`) : mémoire seulement, jamais d’URL ni de stockage.
 */
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import type { QuestionProfil } from '../moteur/questionnaire';
import { aujourdhuiQuebec, useConsultation } from '../etat/consultation';
import { useDonnees, type Donnees } from '../etat/donnees';
import { Icone } from './icones/Icone';
import { PastillesRadio } from './Pastilles';
import { chercherFiches, dateAbregee, useVaccinsHistorique, type VaccinHistorique } from './planCommun';
import { nomCourt } from './Tiroir';

const MAX_DOSES = 6;

/* ------------------------------------------------------------------ */
/* Aides (côté composant)                                               */
/* ------------------------------------------------------------------ */

/**
 * Antécédents du questionnaire (groupe « antecedents » du moteur) rattachés à la ligne du vaccin concerné.
 * Le premier identifiant de fiche présent dans la liste reçoit la pastille ; sinon une ligne est ajoutée pour
 * le premier identifiant connu des données.
 */
export const FICHES_ANTECEDENT: Record<string, string[]> = {
  protege_rro: ['rro', 'rro-var'],
  protege_varicelle: ['var', 'rro-var'],
  var_2_doses_recues: ['var', 'rro-var'],
  hb_serie_commencee_avant_18_ans: ['hb', 'hahb', 'dcat-hb-vpi-hib'],
  protege_ha: ['ha', 'hahb'],
  ha_vaccine_4e_primaire: ['ha', 'hahb'],
  hib_vaccine_anterieurement: ['hib', 'dcat-hb-vpi-hib'],
  pneu_primovaccination_adequate: ['pneu-c'],
  rota_dose_anterieure: ['rota'],
  dose_ac_vrs_anterieure: ['ac-vrs'],
  vrs_recu_grossesse_anterieure: ['vrs'],
  antecedent_iim: ['men-c-acwy', 'men-b', 'men-c-c'],
};

/** Libellé de la pastille d’antécédent dans la ligne du vaccin (le concept enregistré reste celui du moteur). */
export const LIBELLES_ANTECEDENT: Record<string, string> = {
  protege_rro: 'Protégé (maladie / sérologie)',
  protege_varicelle: 'Protégé (maladie / sérologie)',
  protege_ha: 'Protégé (maladie / sérologie)',
};

/** Noms courts de repli pour une ligne ajoutée par un antécédent. */
const NOMS_LIGNE: Record<string, string> = {
  rro: 'Rougeole, rubéole, oreillons',
  var: 'Varicelle',
  hb: 'Hépatite B',
  ha: 'Hépatite A',
  hib: 'Hib',
  'pneu-c': 'Pneumocoque',
  rota: 'Rotavirus',
  'ac-vrs': 'VRS du bébé (anticorps)',
  vrs: 'Virus respiratoire syncytial',
  'men-c-acwy': 'Méningocoque ACWY',
};

/** Produits commerciaux d’une fiche selon les règles du plan importées (aide côté composant, moteur inchangé). */
export function produitsDeFiche(donnees: Donnees | null, fiche: string): string[] {
  const rp = donnees?.regles.plan as { produits_commerciaux?: { produits: { fiche: string; nom: string }[] } } | null | undefined;
  const noms = (rp?.produits_commerciaux?.produits ?? []).filter((p) => p.fiche === fiche).map((p) => p.nom);
  return [...new Set(noms)];
}

const dernierJour = (a: number, m: number) => new Date(Date.UTC(a, m, 0)).getUTCDate();
const deux = (n: number) => String(n).padStart(2, '0');

export interface DateLue {
  /** AAAA-MM-JJ retenu (le plus récent possible si la date est approximative, jamais après aujourd’hui). */
  iso: string | null;
  /** Vrai si le jour (ou le mois) n’a pas été saisi : la date retenue est la plus récente possible. */
  approx: boolean;
  erreur: string | null;
}

/**
 * Lit une date de dernière dose : « AAAA-MM-JJ », « JJ/MM/AAAA », « MM/AAAA », « AAAA-MM » ou « AAAA ».
 * Sans jour, la date retenue est le dernier jour du mois (ou de l’année), ramenée à aujourd’hui au besoin : par
 * prudence, l’intervalle minimal avant la dose suivante n’est jamais raccourci.
 */
export function lireDateDose(texte: string, aujourdhui: string): DateLue {
  const t = texte.trim();
  if (!t) return { iso: null, approx: false, erreur: null };
  let a: number, m: number | null = null, j: number | null = null;
  let r: RegExpExecArray | null;
  if ((r = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(t))) [a, m, j] = [Number(r[1]), Number(r[2]), Number(r[3])];
  else if ((r = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(t))) [j, m, a] = [Number(r[1]), Number(r[2]), Number(r[3])];
  else if ((r = /^(\d{1,2})[-/. ](\d{4})$/.exec(t))) [m, a] = [Number(r[1]), Number(r[2])];
  else if ((r = /^(\d{4})[-/. ](\d{1,2})$/.exec(t))) [a, m] = [Number(r[1]), Number(r[2])];
  else if ((r = /^(\d{4})$/.exec(t))) a = Number(r[1]);
  else return { iso: null, approx: false, erreur: 'Format : MM/AAAA ou AAAA-MM-JJ.' };
  if (a < 1900) return { iso: null, approx: false, erreur: 'Année invalide.' };
  if (m !== null && (m < 1 || m > 12)) return { iso: null, approx: false, erreur: 'Mois invalide (1 à 12).' };
  const mois = m ?? 12;
  if (j !== null && (j < 1 || j > dernierJour(a, mois))) return { iso: null, approx: false, erreur: 'Jour invalide.' };
  const debut = `${a}-${deux(m ?? 1)}-${deux(j ?? 1)}`;
  if (debut > aujourdhui) return { iso: null, approx: false, erreur: 'Cette date est dans le futur.' };
  const fin = `${a}-${deux(mois)}-${deux(j ?? dernierJour(a, mois))}`;
  return { iso: fin > aujourdhui ? aujourdhui : fin, approx: j === null, erreur: null };
}

/* ------------------------------------------------------------------ */
/* Section                                                              */
/* ------------------------------------------------------------------ */

interface Ligne extends VaccinHistorique {
  antecedents: QuestionProfil[];
}

export function VaccinsRecus({
  onCarnet,
  antecedents = [],
  rendreAntecedent,
}: {
  onCarnet: (inconnu: boolean) => void;
  /** Antécédents essentiels du moteur (anciennement « Déjà protégé contre »), placés dans la ligne du vaccin. */
  antecedents?: QuestionProfil[];
  /** Rendu d’une pastille d’antécédent (case du questionnaire, même concept). */
  rendreAntecedent?: (q: QuestionProfil, libelle: string | null, nomVaccin: string) => ReactNode;
}) {
  const c = useConsultation();
  const { donnees } = useDonnees();
  const liste = useListeStable(useVaccinsHistorique());
  const [annonce, setAnnonce] = useState('');
  const aJour = liste.filter((x) => (x.dosesAttendues ?? 0) > 0);
  const nRecus = Object.keys(c.recus).length;

  const { lignes, orphelins } = useMemo(() => {
    const lignes: Ligne[] = liste.map((x) => ({ ...x, antecedents: [] }));
    const orphelins: QuestionProfil[] = [];
    for (const q of antecedents) {
      const fiches = FICHES_ANTECEDENT[q.concept] ?? [];
      const l = fiches.map((f) => lignes.find((x) => x.produitId === f)).find(Boolean);
      if (l) {
        l.antecedents.push(q);
        continue;
      }
      const f = fiches.find((x) => donnees?.ficheParId.has(x));
      if (!f) {
        orphelins.push(q);
        continue;
      }
      lignes.push({ produitId: f, nomCourant: NOMS_LIGNE[f] ?? donnees?.ficheParId.get(f)?.sigle ?? f, dosesAttendues: null, repere: null, antecedents: [q] });
    }
    return { lignes, orphelins };
  }, [liste, antecedents, donnees]);

  const remplir = () => {
    for (const x of aJour) c.setRecu(x.produitId, { doses: x.dosesAttendues, derniere: c.recus[x.produitId]?.derniere ?? null });
    setAnnonce(`${aJour.length} vaccins remplis selon le calendrier régulier.`);
  };

  return (
    <section className="bloc-recus section-qui" id="section-recus" aria-labelledby="titre-recus">
      <h2 id="titre-recus" className="titre-section" tabIndex={-1}>
        <span className="numero-section" aria-hidden="true">
          3
        </span>
        Vaccins déjà reçus
        {nRecus > 0 && !c.historiqueInconnu && (
          <span className="compte-recus">
            {nRecus}
            <span className="sr-only"> déclaré{nRecus > 1 ? 's' : ''}</span>
          </span>
        )}
      </h2>
      <p className="aide-section" hidden={c.historiqueInconnu}>
        Pour chaque vaccin, choisissez le nombre de doses reçues. La date et le produit apparaissent alors sous la ligne.
      </p>
      <div className="raccourcis-recus">
        {!c.historiqueInconnu && aJour.length > 0 && (
          <button type="button" className="bouton-option bouton-a-jour" onClick={remplir}>
            <Icone nom="calendrier" taille={18} />
            À jour selon le calendrier
          </button>
        )}
        <label className="bouton-option case-carnet">
          <input
            type="checkbox"
            checked={c.historiqueInconnu}
            onChange={(e) => {
              if (e.target.checked) for (const id of Object.keys(c.recus)) c.setRecu(id, null);
              onCarnet(e.target.checked);
            }}
          />
          <span className="coche-option" aria-hidden="true">
            <Icone nom="coche" taille={14} epaisseur={2.6} />
          </span>
          Pas de carnet / inconnu
        </label>
      </div>
      {c.historiqueInconnu ? (
        <p className="phrase-sans-carnet">
          Aucune preuve de vaccination : le PIQ demande de considérer la personne comme non vaccinée et d’amorcer la vaccination.
        </p>
      ) : (
        <>
          {orphelins.length > 0 && rendreAntecedent && (
            <div className="autres-antecedents">
              <p className="libelle-champ-recu">Antécédents</p>
              <ul className="pastilles-antecedent">{orphelins.map((q) => rendreAntecedent(q, null, ''))}</ul>
            </div>
          )}
          {lignes.length > 0 ? (
            <ul className="liste-recus" aria-label="Doses reçues par vaccin">
              {lignes.map((x) => (
                <LigneRecu key={x.produitId} x={x} onAnnonce={setAnnonce} rendreAntecedent={rendreAntecedent} />
              ))}
            </ul>
          ) : (
            <p className="aide-recus">Aucun vaccin attendu à cet âge selon le calendrier régulier.</p>
          )}
          <AutreVaccin exclus={new Set(lignes.map((x) => x.produitId))} onAnnonce={setAnnonce} />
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

const pluriel = (n: number, s: string) => `${n} ${s}${n > 1 ? 's' : ''}`;

function LigneRecu({
  x,
  onAnnonce,
  rendreAntecedent,
}: {
  x: Ligne;
  onAnnonce: (t: string) => void;
  rendreAntecedent?: (q: QuestionProfil, libelle: string | null, nomVaccin: string) => ReactNode;
}) {
  const c = useConsultation();
  const r = c.recus[x.produitId];
  const doses = r?.doses ?? 0;
  const id = `hist-${x.produitId}`;
  const ecrire = (n: number) => {
    if (n <= 0) c.setRecu(x.produitId, null);
    else c.setRecu(x.produitId, { doses: n, derniere: r?.derniere ?? null, complet: false });
    onAnnonce(`${x.nomCourant} : ${pluriel(Math.max(0, n), 'dose')}.`);
  };
  const attendues = x.dosesAttendues ?? 0;
  const max = Math.min(MAX_DOSES, Math.max(3, doses));
  const valeurs = Array.from({ length: max + 1 }, (_, i) => String(i));
  const plus = doses < MAX_DOSES && (attendues > 3 || doses >= 3);
  return (
    <li className={`ligne-recu${doses > 0 ? ' renseignee' : ''}`} data-produit={x.produitId}>
      <div className="tete-ligne-recu">
        <span className="nom-recu" id={`${id}-nom`}>
          {x.nomCourant}
          {attendues > 0 && <span className="attendu-recu">{pluriel(attendues, 'dose')} attendue{attendues > 1 ? 's' : ''}</span>}
        </span>
        <div className="doses-recu">
          <span className="sr-only" id={`${id}-libelle-doses`}>
            Doses reçues : {x.nomCourant}
          </span>
          <PastillesRadio
            id={`${id}-doses`}
            taille="segment"
            labelledBy={`${id}-libelle-doses`}
            options={valeurs.map((v) => ({ valeur: v, libelle: v, nomAccessible: v === '0' ? 'Aucune dose' : pluriel(Number(v), 'dose') }))}
            valeur={String(doses)}
            idOption={(v) => `${id}-dose-${v}`}
            onChoix={(v) => ecrire(Number(v ?? 0))}
          />
          {plus && (
            <button type="button" className="segment-plus" id={`${id}-plus`} onClick={() => ecrire(doses + 1)}>
              <Icone nom="ajouter" taille={16} />
              <span className="sr-only">Une dose de plus : {x.nomCourant}</span>
            </button>
          )}
        </div>
        {x.antecedents.length > 0 && rendreAntecedent && (
          <ul className="pastilles-antecedent" aria-label={`Antécédents : ${x.nomCourant}`}>
            {x.antecedents.map((q) => rendreAntecedent(q, LIBELLES_ANTECEDENT[q.concept] ?? null, x.nomCourant))}
          </ul>
        )}
      </div>
      {doses > 0 && <DetailsRecu x={x} id={id} />}
    </li>
  );
}

type Rapide = 'mois' | 'annee' | 'inconnue';

/** « Dernière dose » et « Produit reçu », sous la ligne dès qu’une dose est choisie. */
function DetailsRecu({ x, id }: { x: Ligne; id: string }) {
  const c = useConsultation();
  const { donnees } = useDonnees();
  const r = c.recus[x.produitId];
  const auj = aujourdhuiQuebec();
  const [texte, setTexte] = useState(r?.derniere ?? '');
  const [rapide, setRapide] = useState<Rapide | null>(null);
  const [montrer, setMontrer] = useState(false);
  // Date changée ailleurs (tiroir de l’écran 2, « Nouveau profil ») : le champ suit.
  const derniere = r?.derniere ?? null;
  useEffect(() => {
    if (!rapide && derniere && lireDateDose(texte, auj).iso !== derniere) setTexte(derniere);
  }, [derniere]); // eslint-disable-line react-hooks/exhaustive-deps
  const lu = lireDateDose(texte, auj);
  const ecrireDate = (iso: string | null) => c.setRecu(x.produitId, { doses: r?.doses ?? 1, derniere: iso, complet: false });
  const produits = produitsDeFiche(donnees, x.produitId);
  const recu = c.produitsRecus[x.produitId] ?? null;
  const RAPIDES: { v: Rapide; l: string }[] = [
    { v: 'mois', l: 'il y a < 1 mois' },
    { v: 'annee', l: 'cette année' },
    { v: 'inconnue', l: 'date inconnue' },
  ];
  const choisirRapide = (v: Rapide) => {
    if (rapide === v) {
      setRapide(null);
      ecrireDate(null);
      return;
    }
    setRapide(v);
    setTexte('');
    setMontrer(false);
    // « il y a moins d’un mois » et « cette année » : date la plus récente possible (aujourd’hui), par prudence.
    ecrireDate(v === 'inconnue' ? null : auj);
  };
  const erreur = montrer ? lu.erreur : null;
  const indice =
    rapide === 'mois' || rapide === 'annee'
      ? `Compté au ${dateAbregee(auj)} (date la plus récente possible) : précisez si vous la connaissez.`
      : rapide === 'inconnue'
        ? 'Date inconnue : les intervalles seront à vérifier.'
        : lu.iso && lu.approx
          ? `Compté au ${dateAbregee(lu.iso)} (fin de la période, par prudence).`
          : lu.iso
            ? dateAbregee(lu.iso)
            : null;
  return (
    <div className="details-recu" id={`${id}-details`}>
      <div className="champ-recu">
        <label htmlFor={`${id}-date`} className="libelle-champ-recu">
          Dernière dose
          <span className="sr-only"> : {x.nomCourant}</span>
        </label>
        <div className="saisie-date-recu">
          <input
            id={`${id}-date`}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            spellCheck={false}
            placeholder="MM/AAAA ou AAAA-MM-JJ"
            value={texte}
            aria-invalid={!!erreur}
            aria-describedby={`${id}-indice`}
            onBlur={() => setMontrer(true)}
            onChange={(e) => {
              const v = e.target.value;
              setTexte(v);
              setRapide(null);
              const l = lireDateDose(v, auj);
              if (l.iso || !v.trim()) ecrireDate(l.iso);
            }}
          />
          <div className="rapides-date" role="group" aria-label={`Raccourcis de date : ${x.nomCourant}`}>
            {RAPIDES.map((o) => (
              <button key={o.v} type="button" className={`pastille petite${rapide === o.v ? ' choisie' : ''}`} aria-pressed={rapide === o.v} onClick={() => choisirRapide(o.v)}>
                {o.l}
              </button>
            ))}
          </div>
        </div>
        <p id={`${id}-indice`} className={`indice-recu${erreur ? ' erreur' : ''}`} role={erreur ? 'alert' : undefined}>
          {erreur ?? indice}
        </p>
      </div>
      {produits.length > 0 && (
        <div className="champ-recu">
          <span className="libelle-champ-recu" id={`${id}-libelle-produit`}>
            Produit reçu <span className="facultatif">(facultatif)</span>
            <span className="sr-only"> : {x.nomCourant}</span>
          </span>
          <PastillesRadio
            id={`${id}-produit`}
            labelledBy={`${id}-libelle-produit`}
            facultatif
            options={produits.map((n) => ({ valeur: n, libelle: n }))}
            valeur={recu}
            onChoix={(v) => c.choisirProduitRecu(x.produitId, v)}
          />
        </div>
      )}
    </div>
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
                      requestAnimationFrame(() => document.getElementById(`hist-${f.id}-date`)?.focus());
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
