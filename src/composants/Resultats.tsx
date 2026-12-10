import { memo, useId, useMemo, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { Critere, Edition, EvaluationRegle, Fiche, Indication, NatureProduit, Piste, Profil, ResultatProduit } from '../contrat/types';
import { intervalleNaissance, versJour, aAtteint } from '../moteur/age';
import { LIBELLES_EXCLUSION, type PisteMoteur, type ProduitExclu, type ResultatConsultation } from '../moteur/moteur';
import { Vocabulaire } from '../moteur/logique';
import type { ElementPlan } from '../moteur/plan';
import { useConsultation, type FiltresLecture } from '../etat/consultation';
import type { Donnees } from '../etat/donnees';
import { BadgeCode, DetailsParesseux, Legende, LienOfficiel, PictoNature, QuestionTroisEtats, ResumeCodes, TexteSource, libelleNature } from './communs';
import { Icone, type NomIcone } from './icones/Icone';
import { usePlanCourant } from './planCommun';
import { TiroirProduit } from './Tiroir';
import '../styles/plan.css';

export const LIBELLES_NIVEAU = {
  indication: 'Indication correspondant aux critères',
  a_preciser: 'À préciser',
  piste: 'À consulter pour ce profil',
} as const;

type Niveau = keyof typeof LIBELLES_NIVEAU;
const NIVEAUX: Niveau[] = ['indication', 'a_preciser', 'piste'];

/** Icônes d’état sur mesure par niveau (hors badges : celles des badges viennent de base.css). */
const ICONES_NIVEAU: Record<Niveau, NomIcone> = { indication: 'ok', a_preciser: 'a-preciser', piste: 'piste' };

/** Pictogramme et teinte de famille par type de produit. */
const FAMILLES: Record<NatureProduit, { icone: NomIcone; famille: string }> = {
  vaccin: { icone: 'vaccin', famille: 'vaccin' },
  immunoglobulines: { icone: 'immunoglobulines', famille: 'immuno' },
  'anticorps monoclonal': { icone: 'anticorps', famille: 'anticorps' },
  'test cutané': { icone: 'test', famille: 'test' },
};

/** Texte court des compteurs (« 4 indications correspondant aux critères »). */
const MOTS_COMPTEUR: Record<Niveau, [string, string]> = {
  indication: ['Indication correspondant aux critères', 'Indications correspondant aux critères'],
  a_preciser: ['À préciser', 'À préciser'],
  piste: ['À consulter pour ce profil', 'À consulter pour ce profil'],
};

const AIDES_NIVEAU: Record<Niveau, string> = {
  indication: 'Une ligne du PIQ correspond au profil.',
  a_preciser: 'Une réponse manque pour conclure.',
  piste: 'Le calendrier ou un tableau du PIQ relie ces produits au profil.',
};

const LIBELLES_ETAT: Record<EvaluationRegle['etat'], string> = {
  applicable: 'Indication correspondant aux critères',
  a_preciser: 'À préciser',
  non_applicable: 'Critères de cette ligne non remplis',
  non_documente: 'Texte du PIQ modifié depuis la rédaction de la règle — vérifier le PIQ',
  conflit: 'Vérification du PIQ requise',
};

const LIBELLES_TABLEAU: Record<Piste['origine'], string> = {
  calendrier: 'Calendrier régulier',
  conditions: 'Conditions médicales',
  milieux: 'Milieux ou habitudes de vie',
};

const LIBELLES_CODE: Record<string, string> = { G: 'Gratuite', R: 'Recommandée', A: 'Autorisée', 'À clarifier': 'Code à clarifier' };

export const ancreQuestion = (cle: string, contexte: string) => `q-${contexte}-${cle}`.replace(/[^a-zA-Z0-9_-]/g, '-');

/** Identifie les pages de calendrier d’amorce et de mise à jour selon l’âge. */
function calendriersSelonAge(profil: Profil) {
  const iv = intervalleNaissance(profil.age, profil.date_reference);
  const r = versJour(profil.date_reference);
  if (!iv || 'erreur' in iv || r === null) return [];
  const base = 'https://msss.gouv.qc.ca/professionnels/vaccination/piq-calendriers-de-vaccination/';
  const tranches = [
    { min: [3, 'mois'], max: [1, 'ans'], l: 'Enfants de 3 mois à moins de 1 an', u: 'vaccination-des-enfants-ages-de-3-mois-a-moins-de-1-an/' },
    { min: [1, 'ans'], max: [4, 'ans'], l: 'Enfants de 1 à 3 ans', u: 'vaccination-des-enfants-ages-de-1-a-3-ans/' },
    { min: [4, 'ans'], max: [18, 'ans'], l: 'Enfants de 4 à 17 ans', u: 'vaccination-des-enfants-ages-de-4-a-17-ans/' },
    { min: [18, 'ans'], max: [200, 'ans'], l: 'Adultes de 18 ans ou plus', u: 'vaccination-des-adultes-ages-de-18-ans-ou-plus/' },
  ] as const;
  return tranches
    .filter((t) => {
      // Garder une tranche si au moins une naissance possible y tombe.
      const dans = (b: number) => aAtteint(b, r, t.min[0], t.min[1]) && !aAtteint(b, r, t.max[0], t.max[1]);
      return dans(iv.min) || dans(iv.max);
    })
    .map((t) => ({ libelle: t.l, url: base + t.u }));
}

export function filtrer(produits: ResultatProduit[], f: FiltresLecture): ResultatProduit[] {
  return produits.filter(
    (p) =>
      (!f.natures.length || f.natures.includes(p.fiche.nature)) &&
      (!f.niveaux.length || f.niveaux.includes(p.niveau)) &&
      (!f.codes.length || p.fiche.indications.some((i) => f.codes.includes(i.code_piq))),
  );
}

const pluriel = (n: number, s: string, p = `${s}s`) => `${n} ${n > 1 ? p : s}`;

/** Fait défiler jusqu’à un groupe et y place le focus, sans modifier l’URL. */
function allerA(id: string) {
  return (ev: MouseEvent<HTMLAnchorElement>) => {
    const cible = document.getElementById(id);
    if (!cible) return;
    ev.preventDefault();
    cible.scrollIntoView({ behavior: 'smooth', block: 'start' });
    cible.focus({ preventScroll: true });
  };
}

/** Icône d’état de niveau (titres de groupe, compteurs) : toujours accompagnée du mot. */
function IconeNiveau({ niveau, taille = 20 }: { niveau: Niveau; taille?: number }) {
  return (
    <span className={`rond-niveau niveau-${niveau}`} aria-hidden="true">
      <Icone nom={ICONES_NIVEAU[niveau]} taille={taille} epaisseur={1.9} />
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Panneau des résultats                                               */
/* ------------------------------------------------------------------ */

/**
 * Liste des produits (onglet « Produits ») : une ligne de compteurs, puis des rangées de deux lignes
 * (pictogramme, sigle et nom, état, pourquoi, codes). Le texte du PIQ, les critères et les liens sont dans
 * le tiroir de détail, partagé avec le plan vaccinal. Les questions à préciser restent visibles dans la rangée.
 */
export function PanneauResultats({
  donnees,
  resultat,
  voc,
  indices,
}: {
  donnees: Donnees;
  resultat: ResultatConsultation;
  voc: Vocabulaire;
  /** Pistes d’action à afficher quand aucun produit ne ressort (ex. précisions demandées dans le profil). */
  indices?: ReactNode;
}) {
  const c = useConsultation();
  const { profil, filtres } = c;
  const pc = usePlanCourant();
  const [tiroir, setTiroir] = useState<string | null>(null);
  const termesElargir = Object.keys(profil.concepts)
    .filter((id) => profil.concepts[id] === 'present')
    .map((id) => voc.libelle(id))
    .join(' ');
  const saisi = profil.age.valeur !== null || !!profil.age.date_naissance || Object.keys(profil.concepts).length > 0;
  const visibles = filtrer(resultat.produits, filtres);
  const total = resultat.produits.length;
  const parNiveau = (n: Niveau) => visibles.filter((p) => p.niveau === n);
  const proches = useProches(voc);
  const produitTiroir = tiroir ? resultat.produits.find((p) => p.fiche.id === tiroir) ?? pc.produit(tiroir) : null;

  return (
    <section className="panneau-resultats" aria-labelledby="titre-resultats">
      {!saisi ? (
        <div className="accueil-resultats">
          <h2 id="titre-resultats" className="sr-only">
            Produits
          </h2>
          <p className="titre-vide">Saisir un âge ou ajouter une condition</p>
          <p className="aide-vide">Les vaccins et produits du PIQ reliés au profil s’affichent ici.</p>
          <p className="aide-vide">
            On peut aussi <Link to="/recherche">chercher directement dans le PIQ</Link> ou <Link to="/fiches">ouvrir une fiche</Link>.
          </p>
        </div>
      ) : (
        <>
          <header className="tete-produits">
            <h2 id="titre-resultats">Produits</h2>
            <p className="compteurs-produits" aria-live="polite" aria-atomic="true">
              <span className="total-produits">
                {visibles.length === total ? pluriel(total, 'produit') : `${visibles.length} sur ${pluriel(total, 'produit')} (filtres)`}
              </span>
              {NIVEAUX.map((n) => {
                const nb = parNiveau(n).length;
                if (!nb) return null;
                return (
                  <a key={n} href={`#niveau-${n}`} className={`compteur-niveau niveau-${n}`} onClick={allerA(`niveau-${n}`)}>
                    <IconeNiveau niveau={n} taille={16} />
                    <span className="nb">{nb}</span> {MOTS_COMPTEUR[n][nb > 1 ? 1 : 0].toLowerCase()}
                  </a>
                );
              })}
            </p>
            <Filtres resultat={resultat} />
          </header>

          {total === 0 && resultat.vaccinationDeBase.length === 0 && (
            <div className="etat-vide" role="status">
              <div className="texte-vide">
                <p className="titre-vide">Aucun passage trouvé avec ces critères.</p>
                <p className="aide-vide">
                  Cela ne signifie pas qu’aucun vaccin n’est indiqué : les tableaux du PIQ importés ne couvrent pas toutes les situations.
                  Le plan vaccinal permet d’ajouter un vaccin à la main.
                </p>
                {indices}
                <ul className="liens-vide">
                  {termesElargir && (
                    <li>
                      <Link to="/recherche" onClick={() => c.setRecherche({ texte: termesElargir, elargie: true })}>
                        Chercher « {termesElargir} » dans le texte du PIQ
                      </Link>
                    </li>
                  )}
                  <li>
                    <Link to={`/passages/${encodeURIComponent(PASSAGE_SANS_PREUVE)}`}>Personnes qui ne peuvent pas prouver leur statut vaccinal</Link>
                  </li>
                </ul>
              </div>
            </div>
          )}
          {total > 0 && visibles.length === 0 && (
            <div className="etat-vide" role="status">
              <p className="titre-vide">Aucun résultat avec ces filtres.</p>
              <p className="aide-vide">Le profil est conservé ; seuls les filtres masquent les produits.</p>
              <button type="button" className="bouton secondaire petit" onClick={() => c.setFiltres({ natures: [], niveaux: [], codes: [] })}>
                Effacer les filtres de lecture
              </button>
            </div>
          )}

          {NIVEAUX.filter((n) => parNiveau(n).length > 0).map((n) => {
            const liste = parNiveau(n);
            return (
              <section key={n} className={`groupe-niveau niveau-${n}`} aria-labelledby={`niveau-${n}`}>
                <h3 id={`niveau-${n}`} tabIndex={-1} className="titre-niveau">
                  <IconeNiveau niveau={n} taille={20} />
                  <span className="mot">{LIBELLES_NIVEAU[n]}</span> <span className="compte-groupe">{liste.length}</span>
                  <span className="aide-groupe">{AIDES_NIVEAU[n]}</span>
                </h3>
                <ul className="rangees-produits">
                  {liste.map((p) => (
                    <RangeeProduit
                      key={p.fiche.id}
                      resultat={p}
                      voc={voc}
                      proches={proches}
                      element={pc.plan?.elements.find((e) => e.produitId === p.fiche.id) ?? null}
                      onDetails={() => setTiroir(p.fiche.id)}
                    />
                  ))}
                </ul>
              </section>
            );
          })}

          {(resultat.exclus?.length ?? 0) > 0 && <NonRetenus exclus={resultat.exclus!} />}

          <VaccinationDeBase pistes={resultat.vaccinationDeBase} profil={profil} />
          <LegendeCompacte edition={donnees.edition} />
        </>
      )}
      {tiroir && produitTiroir && (
        <TiroirProduit
          key={tiroir}
          produit={produitTiroir}
          element={pc.plan?.elements.find((e) => e.produitId === tiroir) ?? null}
          manuel={pc.manuels.has(tiroir)}
          voc={voc}
          dateReference={profil.date_reference}
          onFermer={() => setTiroir(null)}
        />
      )}
    </section>
  );
}

const PASSAGE_SANS_PREUVE = 'piq-calendriers-de-vaccination__personnes-qui-ne-peuvent-pas-prouver-leur-statut-vaccinal~0';

/** Rangée de produit en deux lignes ; la question à préciser reste visible sans dépliage. */
function RangeeProduit({
  resultat,
  voc,
  proches,
  element,
  onDetails,
}: {
  resultat: ResultatProduit;
  voc: Vocabulaire;
  proches: Set<string>;
  element: ElementPlan | null;
  onDetails: () => void;
}) {
  const { fiche, pistes, evaluations } = resultat;
  const nomCourt = fiche.titre.split(' : ').slice(1).join(' : ');
  const motifs = [
    ...new Set([
      ...pistes.map((p) => p.libelle_ligne.replace(/\s*:\s*$/, '')),
      ...(element?.pourquoi ?? []),
    ]),
  ].slice(0, 3);
  const enAvant = evaluations.filter((e) => e.etat === 'applicable' || e.etat === 'a_preciser');
  const lignesCodes = enAvant.length ? enAvant.map((e) => e.indication) : fiche.indications;
  const candidate = evaluations.length > 0 && evaluations.every((e) => e.mode_essai) && !pistes.some((p) => p.origine !== 'calendrier');

  // Questions à préciser liées au profil (précision du tableau, puis lignes à préciser).
  const questions = new Map<string, QuestionCarte>();
  for (const p of pistes.filter((x) => x.qualificatif?.valeur === 'inconnu')) {
    for (const m of p.qualificatif!.manquants)
      if (voc.parId.has(m.cle) && !questions.has(m.cle))
        questions.set(m.cle, { critere: m, ancres: [ancreQuestion(m.cle, `${fiche.id}-${p.ligne_id}`)], origines: [`tableau ${LIBELLES_TABLEAU[p.origine]}`] });
  }
  for (const e of evaluations) {
    if (e.etat !== 'a_preciser') continue;
    for (const m of e.manquants)
      if (proches.has(m.cle) && voc.parId.has(m.cle) && !questions.has(m.cle))
        questions.set(m.cle, { critere: m, ancres: [ancreQuestion(m.cle, e.regle.id)], origines: [e.indication.repere] });
  }

  return (
    <li className={`rangee-produit niveau-${resultat.niveau}`}>
      <article aria-labelledby={`produit-${fiche.id}`} className="carte-rangee">
        <PictoNature nature={fiche.nature} taille={22} className="tuile-rangee" />
        <div className="ligne-1">
          <h4 id={`produit-${fiche.id}`} className="nom-produit">
            <span className="sigle">{fiche.sigle}</span>
            {nomCourt && (
              <span className="titre-fiche">
                <span className="sr-only"> — </span>
                {nomCourt}
              </span>
            )}
          </h4>
          <span className={`badge etat-carte niveau-${resultat.niveau}`}>{LIBELLES_NIVEAU[resultat.niveau]}</span>
          {candidate && (
            <span className="etiquette-verifier" title="Lien tiré d’une règle en cours de validation clinique : lire le texte du PIQ">
              ◦<span className="sr-only"> lien en cours de validation clinique</span>
            </span>
          )}
        </div>
        <p className="ligne-2">
          {motifs.length > 0 && (
            <span className="pourquoi-court">
              <span className="sr-only">Pourquoi : </span>
              {motifs.join(' · ')}
            </span>
          )}
          <span className="codes-carte">
            <span className="sr-only">{enAvant.length ? 'Codes des lignes concernées : ' : 'Codes présents dans la fiche : '}</span>
            <ResumeCodes indications={lignesCodes} />
          </span>
        </p>
        <button type="button" className="bouton-details" onClick={onDetails}>
          Détails<span className="sr-only"> : {fiche.sigle}, texte du PIQ et lignes</span>
          <Icone nom="chevron-droite" taille={16} />
        </button>
        {questions.size > 0 && (
          <div className="a-preciser-rangee">
            {[...questions.values()].map((q) => (
              <QuestionCarteVue key={q.critere.cle} q={q} voc={voc} />
            ))}
          </div>
        )}
      </article>
    </li>
  );
}

/** Produits reliés au profil mais écartés selon les réponses (jamais présentés « À consulter »). */
function NonRetenus({ exclus }: { exclus: ProduitExclu[] }) {
  return (
    <DetailsParesseux
      className="non-retenus avec-chevron"
      resume={
        <summary>
          <span>
            Produits écartés selon les réponses <span className="compte-groupe">({exclus.length})</span>
          </span>
        </summary>
      }
    >
      <p className="aide-non-retenus">
        Ces produits sont reliés au profil par un tableau ou le calendrier, mais les réponses saisies les écartent. Vérifier les réponses
        et la fiche en cas de doute.
      </p>
      <ul className="liste-non-retenus">
        {exclus.map(({ produit, motif }) => {
          const f = produit.fiche;
          const nomCourt = f.titre.split(' : ').slice(1).join(' : ');
          const precisions = [
            ...new Set(produit.pistes.map((p) => (p as PisteMoteur).qualificatif_libelle).filter((x): x is string => !!x)),
          ];
          return (
            <li key={f.id}>
              <PictoNature nature={f.nature} taille={18} className="tuile-rangee petite" />
              <span className="ident-non-retenu">
                <Link to={`/fiches/${f.id}`} className="nom-non-retenu">
                  <span className="sigle">{f.sigle}</span>
                  {nomCourt && <span className="titre-fiche"> {nomCourt}</span>}
                </Link>
                <span className="motif-non-retenu">
                  {LIBELLES_EXCLUSION?.[motif] ?? motif}
                  <span className="nature-texte"> · {libelleNature(f.nature)}</span>
                </span>
                {precisions.map((x) => (
                  <span key={x} className="qualif qualif-libelle">
                    <Icone nom="info" taille={16} />
                    <span>
                      <span className="sr-only">Précision rédigée : </span>
                      {x}
                    </span>
                  </span>
                ))}
              </span>
            </li>
          );
        })}
      </ul>
    </DetailsParesseux>
  );
}

/** Légende G/R/A en une ligne (carré-lettre + mot), détail officiel repliable, en bas de la liste. */
function LegendeCompacte({ edition }: { edition: Edition }) {
  return (
    <div className="legende-compacte">
      <p className="codes-legende">
        <span className="etiquette-legende" aria-hidden="true">
          Codes
        </span>
        <span className="sr-only">Codes du PIQ : </span>
        {edition.legende.codes.map((c) => (
          <span key={c.code} className={`code-legende code-${c.code}`}>
            <span className={`lettre-seule code-${c.code}`} aria-hidden="true">
              {c.code}
            </span>
            <span className="sr-only">{c.code} : </span>
            {c.libelle}
          </span>
        ))}
      </p>
      <Legende edition={edition} />
    </div>
  );
}

function Filtres({ resultat }: { resultat: ResultatConsultation }) {
  const c = useConsultation();
  const f = c.filtres;
  const basculer = (cle: keyof FiltresLecture, v: string) => {
    const l = f[cle];
    c.setFiltres({ ...f, [cle]: l.includes(v) ? l.filter((x) => x !== v) : [...l, v] });
  };
  const natures = [...new Set(resultat.produits.map((p) => p.fiche.nature))];
  const actifs = f.natures.length + f.niveaux.length + f.codes.length;
  // Ouverture décidée par l’utilisateur seulement : décocher le dernier filtre ne referme pas le panneau.
  const [ouvert] = useState(actifs > 0);
  const resume = useRef<HTMLElement>(null);
  const effacer = () => {
    c.setFiltres({ natures: [], niveaux: [], codes: [] });
    requestAnimationFrame(() => resume.current?.focus());
  };
  return (
    <details className="filtres avec-chevron" open={ouvert || undefined}>
      <summary ref={resume}>
        <Icone nom="filtres" taille={18} />
        Filtres{actifs ? ` (${actifs} actif${actifs > 1 ? 's' : ''})` : ''}
        <span className="sr-only"> — modifient l’affichage seulement</span>
      </summary>
      <div className="corps-filtres">
        <p className="aide">Les filtres modifient l’affichage seulement ; le profil est conservé.</p>
        <div className="groupes-filtres">
          <fieldset>
            <legend>Type de produit</legend>
            {natures.map((n) => (
              <label key={n}>
                <input type="checkbox" checked={f.natures.includes(n)} onChange={() => basculer('natures', n)} /> {libelleNature(n)} (
                {resultat.produits.filter((p) => p.fiche.nature === n).length})
              </label>
            ))}
          </fieldset>
          <fieldset>
            <legend>Niveau de correspondance</legend>
            {NIVEAUX.map((n) => (
              <label key={n}>
                <input type="checkbox" checked={f.niveaux.includes(n)} onChange={() => basculer('niveaux', n)} /> {LIBELLES_NIVEAU[n]} (
                {resultat.produits.filter((p) => p.niveau === n).length})
              </label>
            ))}
          </fieldset>
          <fieldset>
            <legend>Code présent dans la fiche</legend>
            {['G', 'R', 'A', 'À clarifier'].map((code) => (
              <label key={code}>
                <input type="checkbox" checked={f.codes.includes(code)} onChange={() => basculer('codes', code)} /> {code}
                {code !== 'À clarifier' && ` (${LIBELLES_CODE[code]})`}
              </label>
            ))}
            <p className="aide">Un produit peut porter plusieurs codes ; vérifier la ligne visée.</p>
          </fieldset>
        </div>
        {actifs > 0 && (
          <button type="button" className="bouton secondaire petit" onClick={effacer}>
            Effacer les filtres de lecture
          </button>
        )}
      </div>
    </details>
  );
}

function VaccinationDeBase({ pistes, profil }: { pistes: Piste[]; profil: Profil }) {
  const calendriers = calendriersSelonAge(profil);
  if (!pistes.length && !calendriers.length) return null;
  const lignes = [...new Map(pistes.map((p) => [p.ligne_id, p])).values()];
  return (
    <details className="vaccination-base avec-chevron">
      <summary>
        <span>Vaccination de base et calendriers</span>
      </summary>
      {lignes.length > 0 && (
        <ul className="motifs-base">
          {lignes.map((p) => (
            <li key={p.ligne_id}>
              <Icone nom="fleche-droite" className="fleche-motif" taille={16} epaisseur={2} />
              <span>
                <span className="sr-only">À consulter pour ce profil : </span>
                {p.origine === 'calendrier' ? 'Calendrier régulier' : 'Tableau des populations'} › <strong>{p.libelle_ligne}</strong> :
                « Vaccination de base »{motifUtile(p) && <span className="motif"> (motif : {p.motif})</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="aide">Le statut vaccinal s’évalue antigène par antigène. Selon l’âge saisi, consulter :</p>
      <ul className="liens-compacts">
        {calendriers.map((c) => (
          <li key={c.url}>
            <LienOfficiel href={c.url}>Calendrier d’amorce et de mise à jour : {c.libelle}</LienOfficiel>
          </li>
        ))}
        <li>
          <LienOfficiel href="https://msss.gouv.qc.ca/professionnels/vaccination/piq-calendriers-de-vaccination/calendrier-regulier-de-vaccination/">
            Calendrier régulier de vaccination
          </LienOfficiel>
        </li>
        <li>
          <Link to={`/passages/${encodeURIComponent(PASSAGE_SANS_PREUVE)}`}>Personnes qui ne peuvent pas prouver leur statut vaccinal</Link>{' '}
          <LienOfficiel href="https://msss.gouv.qc.ca/professionnels/vaccination/piq-calendriers-de-vaccination/personnes-qui-ne-peuvent-pas-prouver-leur-statut-vaccinal/" className="lien-discret">
            page officielle
          </LienOfficiel>
        </li>
      </ul>
    </details>
  );
}

/* ------------------------------------------------------------------ */
/* Carte produit (rangée dans un groupe, carte autonome ailleurs)      */
/* ------------------------------------------------------------------ */

const sansAccents = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

/** Le motif n’est affiché que s’il ajoute quelque chose au libellé de la ligne du tableau. */
function motifUtile(p: Piste) {
  const m = sansAccents(p.motif);
  const l = sansAccents(p.libelle_ligne);
  return !(m.slice(0, 7) === l.slice(0, 7) && !m.includes('rattache'));
}

/** Concepts « présents » du profil, avec leurs descendants et ancêtres (même voisinage que le panneau de profil). */
function useProches(voc: Vocabulaire) {
  const { profil } = useConsultation();
  return useMemo(() => {
    const s = new Set<string>();
    for (const [id, e] of Object.entries(profil.concepts)) {
      if (e !== 'present') continue;
      s.add(id);
      voc.descendants(id).forEach((x) => s.add(x));
      voc.ancetres(id).forEach((x) => s.add(x));
    }
    return s;
  }, [profil.concepts, voc]);
}

const estAlerte = (e: EvaluationRegle) => e.etat === 'non_documente' || e.etat === 'conflit';
const ordreRepere = (r: string) => Number(r.replace(/\D/g, '')) || 0;

interface QuestionCarte {
  critere: Critere;
  ancres: string[];
  origines: string[];
}

const listeReperes = (es: EvaluationRegle[]) => {
  const r = [...new Set(es.map((e) => e.indication.repere))].sort((a, b) => ordreRepere(a) - ordreRepere(b));
  return `${r.length > 1 ? 'lignes' : 'ligne'} ${r.join(', ')}`;
};

/** Phrase « Pourquoi » quand le produit ressort par une règle d’indication (sans motif de tableau). */
function PourquoiRegles({ enAvant }: { enAvant: EvaluationRegle[] }) {
  const applicables = enAvant.filter((e) => e.etat === 'applicable');
  const aPreciser = enAvant.filter((e) => e.etat === 'a_preciser');
  const alertes = enAvant.filter(estAlerte);
  const morceaux: ReactNode[] = [];
  if (applicables.length)
    morceaux.push(
      <span key="a">
        les critères de la {listeReperes(applicables)} correspondent au profil saisi
        {applicables.some((e) => e.mode_essai) && ' (◦ lien en cours de validation clinique)'}
      </span>,
    );
  if (aPreciser.length) morceaux.push(<span key="p">une donnée manque pour conclure sur la {listeReperes(aPreciser)}</span>);
  if (alertes.length) morceaux.push(<span key="x">la {listeReperes(alertes)} demande une vérification dans le PIQ</span>);
  if (!morceaux.length) return null;
  return (
    <p className="pourquoi">
      <span className="etiquette">Pourquoi</span>{' '}
      {morceaux.map((m, k) => (
        <span key={k}>
          {k > 0 && ' ; '}
          {m}
        </span>
      ))}
      .
    </p>
  );
}

export const CarteProduit = memo(function CarteProduit({
  resultat,
  voc,
  detail = false,
  proches: prochesFournis,
  niveauTitre = 4,
  dansTiroir = false,
  idTitre,
}: {
  resultat: ResultatProduit;
  voc: Vocabulaire;
  detail?: boolean;
  /** Voisinage du profil, calculé une fois par la liste (sinon recalculé ici). */
  proches?: Set<string>;
  /** Niveau du titre du produit (h4 sous un groupe h3; h3 sous une section h2). */
  niveauTitre?: 3 | 4;
  /** Rendu dans le tiroir de détail : en-tête allégé (le tiroir porte le titre), sans pied de liens. */
  dansTiroir?: boolean;
  /** Identifiant du titre (défaut : `produit-<id>`, contrat e2e) ; à changer quand la rangée porte déjà cet identifiant. */
  idTitre?: string;
}) {
  const { fiche, pistes, evaluations } = resultat;
  const prochesLocaux = useProches(voc);
  const proches = prochesFournis ?? prochesLocaux;
  const Titre = niveauTitre === 3 ? 'h3' : 'h4';
  const nomCourt = fiche.titre.split(' : ').slice(1).join(' : ');
  const famille = FAMILLES[fiche.nature] ?? FAMILLES.vaccin;
  const idT = idTitre ?? `produit-${fiche.id}`;
  // Dans le tiroir, les ancres des questions ne doivent pas doubler celles de la rangée.
  const prefixe = dansTiroir ? 'tiroir-' : '';

  // Lignes mises en avant : correspondance, alerte, ou précision liée au profil saisi.
  // Une ligne à préciser reliée au profil seulement par une question est mise en avant s’il n’y a pas de motif de tableau;
  // sinon, sa question est posée en tête de carte et la ligne reste dans « Autres lignes ».
  const critereLie = (e: EvaluationRegle) => e.satisfaits.some((s) => s.cle !== 'age');
  const liee = (e: EvaluationRegle) => critereLie(e) || (!pistes.length && e.manquants.some((m) => proches.has(m.cle)));
  // À défaut, les lignes reliées au profil (même non remplies), puis, sans motif de tableau, les lignes à préciser.
  let enAvant = evaluations.filter((e) => e.etat === 'applicable' || estAlerte(e) || (e.etat === 'a_preciser' && liee(e)));
  if (!enAvant.length) enAvant = evaluations.filter(liee);
  if (!enAvant.length && !pistes.length) enAvant = evaluations.filter((e) => e.etat === 'a_preciser');
  const idsEnAvant = new Set(enAvant.map((e) => e.indication.id));
  const evaluees = new Map(evaluations.map((e) => [e.indication.id, e]));
  const autres = fiche.indications.filter((i) => !idsEnAvant.has(i.id));

  // Questions de la carte : précision du tableau, puis données liées au profil demandées par une ligne mise en avant.
  const questions = new Map<string, QuestionCarte>();
  const textesManquants: { critere: Critere; ancre: string }[] = [];
  const ajouter = (m: Critere, ancre: string, origine: string) => {
    const q = questions.get(m.cle);
    if (q) {
      if (!q.ancres.includes(ancre)) q.ancres.push(ancre);
      if (!q.origines.includes(origine)) q.origines.push(origine);
    } else questions.set(m.cle, { critere: m, ancres: [ancre], origines: [origine] });
  };
  const pistesAPreciser = pistes.filter((p) => p.qualificatif?.valeur === 'inconnu');
  for (const p of pistesAPreciser) {
    for (const m of p.qualificatif!.manquants) {
      const ancre = prefixe + ancreQuestion(m.cle, `${fiche.id}-${p.ligne_id}`);
      if (voc.parId.has(m.cle)) ajouter(m, ancre, `tableau ${LIBELLES_TABLEAU[p.origine]}`);
      else textesManquants.push({ critere: m, ancre });
    }
  }
  for (const e of evaluations) {
    if (e.etat !== 'a_preciser') continue;
    for (const m of e.manquants) if (proches.has(m.cle) && voc.parId.has(m.cle)) ajouter(m, prefixe + ancreQuestion(m.cle, e.regle.id), e.indication.repere);
  }
  const posees = new Set(questions.keys());

  // Codes présents dans les lignes mises en avant (sinon, dans toute la fiche).
  const lignesCodes = enAvant.length ? enAvant.map((e) => e.indication) : fiche.indications;
  const aUnNiveau = pistes.length > 0 || evaluations.length > 0;
  const datesTableaux = [...new Set(pistes.map((p) => p.mise_a_jour_affichee))].filter((d) => d && d !== fiche.mise_a_jour_affichee);
  const aPreciser = pistesAPreciser.length > 0 || questions.size > 0;

  const ligneDe = (i: Indication) => {
    const e = evaluees.get(i.id);
    return <LigneIndication key={i.id} indication={i} evaluation={e} voc={voc} detail={detail} posees={posees} replier={posees.size > 0 || pistesAPreciser.length > 0} />;
  };

  return (
    <article
      className={`carte carte-produit niveau-${resultat.niveau}${aUnNiveau ? '' : ' sans-niveau'}${detail ? ' detail' : ''}${dansTiroir ? ' dans-tiroir' : ''}`}
      aria-labelledby={idT}
    >
      <header className="entete-carte">
        {!dansTiroir && (
          <span className={`tuile-produit famille-${famille.famille}`} aria-hidden="true">
            <Icone nom={famille.icone} taille={24} />
          </span>
        )}
        <Titre id={idT} className={dansTiroir ? 'sr-only' : undefined}>
          <span className="sigle">{fiche.sigle}</span>
          {nomCourt && (
            <span className="titre-fiche">
              <span className="sr-only"> — </span>
              {nomCourt}
            </span>
          )}
        </Titre>
        {aUnNiveau && <span className={`badge etat-carte niveau-${resultat.niveau}`}>{LIBELLES_NIVEAU[resultat.niveau]}</span>}
        <p className="meta-carte">
          <span className="codes-carte">
            <span className="sr-only">{enAvant.length ? 'Codes des lignes mises en avant : ' : 'Codes présents dans la fiche : '}</span>
            <ResumeCodes indications={lignesCodes} />
          </span>
          <span className="nature-texte">{libelleNature(fiche.nature)}</span>
          <span className="date-fiche">
            Fiche du {fiche.mise_a_jour_affichee}
            {datesTableaux.length > 0 && ` · tableau du ${datesTableaux.join(', ')}`}
          </span>
        </p>
      </header>

      {pistes.length > 0 ? (
        <div className="pourquoi">
          <span className="etiquette">Pourquoi</span>
          <ul>
            {pistes.map((p, k) => (
              <MotifPiste key={k} piste={p} />
            ))}
          </ul>
        </div>
      ) : (
        <PourquoiRegles enAvant={enAvant} />
      )}

      {aPreciser && (
        <div className="a-preciser-carte">
          <p className="etiquette-preciser">
            <Icone nom="a-preciser" taille={18} epaisseur={2} />
            Question à préciser
          </p>
          {pistesAPreciser
            .filter((p) => p.produit.precision)
            .map((p, k) => (
              <p key={k} className="precision-tableau">
                Le tableau précise : « {p.produit.texte_source} ». Aucun statut n’est attribué à partir de la seule case cochée.
              </p>
            ))}
          {[...questions.values()].map((q) => (
            <QuestionCarteVue key={q.critere.cle} q={q} voc={voc} />
          ))}
          {textesManquants.map((t, k) => (
            <p key={k} className="manquant-texte" id={t.ancre}>
              <strong>Donnée manquante :</strong> {t.critere.libelle}
              {t.critere.question ? ` — ${t.critere.question}` : ' — à lire dans la fiche.'}
            </p>
          ))}
        </div>
      )}

      <section className="indications" aria-label={`Lignes d’indication de la fiche ${fiche.sigle}`}>
        {detail ? (
          <ul className="liste-lignes">{[...fiche.indications].sort((a, b) => ordreRepere(a.repere) - ordreRepere(b.repere)).map(ligneDe)}</ul>
        ) : (
          <>
            {enAvant.length > 0 && <ul className="liste-lignes">{enAvant.map((e) => ligneDe(e.indication))}</ul>}
            {autres.length > 0 && <AutresLignes lignes={autres} evaluees={evaluees} rendre={ligneDe} avecTete={enAvant.length > 0} />}
          </>
        )}
      </section>

      {!dansTiroir && (
        <footer className="actions">
          <LienOfficiel href={fiche.url_indications}>Ouvrir la rubrique officielle « Indications »</LienOfficiel>
          {!detail && (
            <Link to={`/fiches/${fiche.id}`}>
              <Icone nom="fiche" taille={16} className="icone-lien" />
              Lire tout le texte du PIQ<span className="detail-lien">{' '}(tableau, notes, paragraphes)</span>
            </Link>
          )}
        </footer>
      )}
    </article>
  );
});

function AutresLignes({
  lignes,
  evaluees,
  rendre,
  avecTete,
}: {
  lignes: Indication[];
  evaluees: Map<string, EvaluationRegle>;
  rendre: (i: Indication) => ReactNode;
  avecTete: boolean;
}) {
  const nb = (etat: EvaluationRegle['etat']) => lignes.filter((i) => evaluees.get(i.id)?.etat === etat).length;
  const details = [
    nb('a_preciser') && `${nb('a_preciser')} à préciser`,
    nb('non_applicable') && `${nb('non_applicable')} non remplie${nb('non_applicable') > 1 ? 's' : ''}`,
  ].filter(Boolean);
  return (
    <DetailsParesseux
      className="autres-lignes avec-chevron"
      resume={
        <summary>
          <span>
            {avecTete ? 'Autres lignes de la fiche' : 'Lignes de la fiche'} ({lignes.length})
            {details.length > 0 && <span className="resume-autres"> — {details.join(', ')}</span>}
          </span>
        </summary>
      }
    >
      <ul className="liste-lignes">{lignes.map(rendre)}</ul>
    </DetailsParesseux>
  );
}

function MotifPiste({ piste }: { piste: Piste }) {
  const q = piste.qualificatif;
  const qualifLibelle = (piste as PisteMoteur).qualificatif_libelle;
  const tableau = LIBELLES_TABLEAU[piste.origine];
  return (
    <li className="motif-piste">
      <LienOfficiel href={piste.source_url} className="lien-discret">
        {tableau}
      </LienOfficiel>{' '}
      › <strong>{piste.libelle_ligne.replace(/\s*:\s*$/, '')}</strong>
      {piste.produit.precision && !(q && q.valeur === 'inconnu') && <> : « {piste.produit.texte_source} »</>}
      {motifUtile(piste) && <span className="motif"> (motif : {piste.motif})</span>}
      {qualifLibelle && (
        <span className="qualif qualif-libelle">
          <Icone nom="info" taille={16} />
          <span>
            <span className="sr-only">Précision rédigée : </span>
            {qualifLibelle}
          </span>
        </span>
      )}
      {q && piste.produit.precision && q.valeur === 'vrai' && (
        <span className="qualif qualif-vrai">
          <Icone nom="coche" taille={16} epaisseur={2.25} />
          Précision du tableau remplie selon les réponses.
        </span>
      )}
      {q && piste.produit.precision && q.valeur === 'faux' && (
        <span className="qualif qualif-faux">
          <Icone nom="fermer" taille={16} epaisseur={2} />
          Selon les réponses, la précision du tableau n’est pas remplie. D’autres lignes peuvent viser ce
          produit.
        </span>
      )}
    </li>
  );
}

/** « tableau Conditions médicales; lignes L3, L4 » */
function decrireOrigines(origines: string[]) {
  const tableaux = origines.filter((o) => o.startsWith('tableau'));
  const lignes = origines.filter((o) => !o.startsWith('tableau'));
  const l = lignes.length ? `${lignes.length > 1 ? 'lignes' : 'ligne'} ${lignes.join(', ')}` : '';
  return [...tableaux, l].filter(Boolean).join(' ; ');
}

function QuestionCarteVue({ q, voc }: { q: QuestionCarte; voc: Vocabulaire }) {
  const c = useConsultation();
  const cle = q.critere.cle;
  return (
    <div className="question-carte">
      {q.ancres.slice(1).map((a) => (
        <span key={a} id={a} className="ancre" />
      ))}
      <QuestionTroisEtats
        idAncre={q.ancres[0]}
        question={q.critere.question ?? voc.question(cle)}
        valeur={c.profil.concepts[cle] ?? 'inconnu'}
        onChange={(e) => (e === 'inconnu' ? c.retirerConcept(cle) : c.setConcept(cle, e))}
      />
      <p className="origine-question">Demandé par : {decrireOrigines(q.origines)}</p>
    </div>
  );
}

function Manquants({ criteres, voc, contexte }: { criteres: Critere[]; voc: Vocabulaire; contexte: string }) {
  const c = useConsultation();
  if (!criteres.length) return null;
  return (
    <div className="manquants">
      {criteres.map((cr) =>
        voc.parId.has(cr.cle) ? (
          <QuestionTroisEtats
            key={cr.cle}
            idAncre={ancreQuestion(cr.cle, contexte)}
            question={cr.question ?? voc.question(cr.cle)}
            valeur={c.profil.concepts[cr.cle] ?? 'inconnu'}
            onChange={(e) => (e === 'inconnu' ? c.retirerConcept(cr.cle) : c.setConcept(cr.cle, e))}
          />
        ) : (
          <p key={cr.cle + cr.libelle} className="manquant-texte" id={ancreQuestion(cr.cle, contexte)}>
            <strong>Donnée manquante :</strong> {cr.libelle}
            {cr.question ? ` — ${cr.question}` : ' — à lire dans la fiche.'}
          </p>
        ),
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Ligne d’indication                                                  */
/* ------------------------------------------------------------------ */

const MENTION_PROGRAMME = /programme|fédéral|temporaire|campagne|saison|employeur|jusqu’au|jusqu'au/i;

function mentionsPayeur(i: Indication): string[] {
  const m: string[] = [];
  if (i.code_piq === 'G') m.push('Soutenue financièrement par le MSSS (PQI)');
  if (i.code_piq === 'R' || i.code_piq === 'A') m.push('Non soutenue financièrement par le MSSS ; autre payeur possible (non documenté ici)');
  if (MENTION_PROGRAMME.test(i.texte)) m.push('Le texte mentionne un programme, une période ou une saison : lire le libellé exact');
  return m;
}

function Bascule({ ouvert, onClick, controle, children }: { ouvert: boolean; onClick: () => void; controle: string; children: ReactNode }) {
  return (
    <button type="button" className="bascule" aria-expanded={ouvert} aria-controls={controle} onClick={onClick}>
      <Icone nom="chevron-droite" className="chevron" taille={16} epaisseur={2} />
      {children}
    </button>
  );
}

const MAX_MANQUANTS_LISTES = 3;

/** Résumé court des données manquantes : quelques libellés, puis le nombre restant; les exceptions sont comptées à part. */
function ResumeManquants({ manquants }: { manquants: Critere[] }) {
  const exc = manquants.filter((m) => /^Exception\b/.test(m.libelle));
  const simples = manquants.filter((m) => !/^Exception\b/.test(m.libelle));
  const reste = simples.length - MAX_MANQUANTS_LISTES;
  const morceaux = simples.slice(0, MAX_MANQUANTS_LISTES).map((m) => m.libelle);
  if (reste > 0) morceaux.push(`et ${reste} autre${reste > 1 ? 's' : ''}`);
  if (exc.length) morceaux.push(`${exc.length} exception${exc.length > 1 ? 's' : ''} à vérifier`);
  return <>{morceaux.join(' · ')}</>;
}
const MAX_QUESTIONS_VISIBLES = 2;

export function LigneIndication({
  indication: i,
  evaluation: e,
  voc,
  detail = false,
  posees,
  replier = false,
}: {
  indication: Fiche['indications'][number];
  evaluation?: EvaluationRegle;
  voc: Vocabulaire;
  detail?: boolean;
  /** Questions déjà posées en tête de carte (non répétées dans la ligne). */
  posees?: Set<string>;
  /** Replier les questions de la ligne (la carte pose déjà ses questions principales). */
  replier?: boolean;
}) {
  const id = useId();
  const long = i.texte.length > 200 || i.texte.split('\n').length > 3;
  const [texteOuvert, setTexteOuvert] = useState(detail);
  const [regleOuverte, setRegleOuverte] = useState(detail);
  const aRepondre = e ? e.manquants.filter((m) => !posees?.has(m.cle)) : [];
  const [questionsOuvertes, setQuestionsOuvertes] = useState(detail || (!replier && aRepondre.length <= MAX_QUESTIONS_VISIBLES));
  const payeur = mentionsPayeur(i);
  const regleValidee = e?.regle.validation.etat === 'validee';

  return (
    <li className={`ligne-indication ${e ? `etat-${e.etat}` : 'etat-sans-regle'}`}>
      <div className="entete-ligne">
        <span className="ident-ligne">
          <span className="repere" title={`Repère de l’indication dans la fiche du PIQ (${i.repere.replace(/^L/, '')}e ligne)`}>{i.repere}</span>
          <BadgeCode indication={i} compact={!detail} />
          {i.sous_section && <span className="sous-section">{i.sous_section}</span>}
        </span>
        {e ? (
          <span className={`badge etat etat-${e.etat}`}>
            <span className="libelle-etat">
              {LIBELLES_ETAT[e.etat]}
              {e.mode_essai && <span className="suffixe-essai"> — ◦ lien en cours de validation clinique</span>}
            </span>
          </span>
        ) : (
          <span className="badge etat etat-aucune">Lire le texte du PIQ</span>
        )}
      </div>

      <div className="corps-ligne">
        <div id={`${id}-texte`} className={`texte-ligne ${long && !texteOuvert ? 'tronque' : ''}`}>
          <TexteSource texte={i.texte} />
        </div>
        {i.code_piq === 'À clarifier' && (
          <p className="avertissement">
            Le pictogramme (« indication-{i.pictogramme}.svg ») et son libellé accessible (« {i.libelle_accessible} ») divergent dans la
            source. Aucun code n’est attribué : vérifier sur la{' '}
            <LienOfficiel href={i.source_url}>page officielle</LienOfficiel>.
          </p>
        )}

        {e && (e.satisfaits.length > 0 || e.manquants.length > 0 || e.contraires.length > 0) && (
          <ul className="criteres-ligne">
            {e.satisfaits.map((s, k) => (
              <li key={`s${k}`} className="crit-vrai">
                <span className="puce-crit" aria-hidden="true">
                  <Icone nom="coche" taille={12} epaisseur={2.75} />
                </span>
                <span className="sr-only">Critère concordant : </span>
                <span>{s.libelle}</span>
              </li>
            ))}
            {e.manquants.length > 0 && (
              <li className="crit-manque">
                <span className="puce-crit" aria-hidden="true">
                  <Icone nom="question" taille={12} epaisseur={2.75} />
                </span>
                <span>
                  <span className="sr-only">Données manquantes : </span>
                  <ResumeManquants manquants={e.manquants} />
                </span>
              </li>
            )}
            {e.etat === 'applicable' && e.contraires.length > 0 && (
              // Ligne retenue par une autre branche « ou » : les branches non remplies ne sont pas des critères manqués.
              <li className="crit-alternative">
                <span className="puce-crit" aria-hidden="true">
                  <Icone nom="ajouter" taille={12} epaisseur={2.5} />
                </span>
                <span>
                  Autre{e.contraires.length > 1 ? 's' : ''} possibilité{e.contraires.length > 1 ? 's' : ''} de cette ligne, non requise
                  {e.contraires.length > 1 ? 's' : ''} ici : {e.contraires.map((x) => x.libelle.replace(/^Exclusion : /, 'absence de ')).join(' · ')}
                </span>
              </li>
            )}
            {e.etat !== 'applicable' && e.contraires.map((s, k) => (
              <li key={`c${k}`} className="crit-faux">
                <span className="puce-crit" aria-hidden="true">
                  <Icone nom="fermer" taille={12} epaisseur={2.75} />
                </span>
                <span className="sr-only">Critère non rempli : </span>
                <span>Cette ligne exige : {s.libelle.replace(/^Exclusion : /, 'absence de ')}</span>
              </li>
            ))}
          </ul>
        )}
        {e && e.manquants.length > 0 && aRepondre.length < e.manquants.length && (
          <p className="renvoi-question">Question liée au profil posée plus haut, dans ce produit.</p>
        )}
        {e && aRepondre.length > 0 && questionsOuvertes && (
          <div id={`${id}-questions`} className="questions-ligne">
            <Manquants criteres={aRepondre} voc={voc} contexte={e.regle.id} />
          </div>
        )}
      </div>

      <div className="pied-ligne">
        <div className="bascules">
          {long && (
            <Bascule ouvert={texteOuvert} onClick={() => setTexteOuvert(!texteOuvert)} controle={`${id}-texte`}>
              {texteOuvert ? 'Réduire le texte' : 'Lire la ligne complète'}
            </Bascule>
          )}
          {e && aRepondre.length > 0 && (replier || aRepondre.length > MAX_QUESTIONS_VISIBLES) && !detail && (
            <Bascule ouvert={questionsOuvertes} onClick={() => setQuestionsOuvertes(!questionsOuvertes)} controle={`${id}-questions`}>
              Préciser ({aRepondre.length})
            </Bascule>
          )}
          {e && (
            <Bascule ouvert={regleOuverte} onClick={() => setRegleOuverte(!regleOuverte)} controle={`${id}-regle`}>
              {regleValidee ? 'Règle validée' : e.regle.validation.etat === 'candidate' ? 'Règle en cours de validation' : `Règle ${e.regle.validation.etat}`}
            </Bascule>
          )}
        </div>
        <p className="mentions-ligne">
          {payeur.map((m) => (
            <span key={m} className="payeur">
              {m}
            </span>
          ))}
          <span className="source">
            <LienOfficiel href={i.source_url} className="lien-discret">
              Source<span className="sr-only"> : fiche officielle, rubrique Indications, ligne {i.repere}</span>
            </LienOfficiel>
          </span>
          {i.mise_a_jour_affichee && <span className="sr-only">Mise à jour affichée : {i.mise_a_jour_affichee}.</span>}
        </p>
      </div>

      {e && regleOuverte && (
        <div id={`${id}-regle`} className="regle-detail">
          <p>
            <strong>Règle {e.regle.id}</strong> — état de validation :{' '}
            {e.regle.validation.etat === 'candidate' ? 'en cours de validation clinique' : e.regle.validation.etat}.
          </p>
          <p>{e.regle.resume}</p>
          <p>
            Rédigée par {e.regle.validation.redige_par} le {e.regle.validation.redige_le}.{' '}
            {e.regle.validation.revise_par ? `Révisée par ${e.regle.validation.revise_par} le ${e.regle.validation.revise_le}.` : 'Aucune révision clinique.'}
          </p>
          {(e.regle.exceptions?.length ?? 0) > 0 && <p>Exceptions encodées : {e.regle.exceptions!.map((x) => x.libelle).join(' · ')}</p>}
          {e.regle.non_encode?.length ? (
            <>
              <p>Non encodé (à lire dans la fiche) :</p>
              <ul>
                {e.regle.non_encode.map((n, k) => (
                  <li key={k}>{n}</li>
                ))}
              </ul>
            </>
          ) : null}
          {e.source_modifiee && <p className="avertissement">Passage modifié depuis la rédaction : la règle est suspendue.</p>}
          <p className="date-ligne">Indication {i.repere} de la fiche — mise à jour affichée : {i.mise_a_jour_affichee}</p>
        </div>
      )}
    </li>
  );
}
