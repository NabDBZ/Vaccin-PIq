/**
 * Vue « Calendrier » : repères du calendrier régulier situés selon le profil,
 * puis produits ressortis selon la situation (conditions, milieux), avec leur
 * rubrique « Administration » (posologie et calendrier du produit).
 *
 * Colonne large (≥ 900 px d’écran et assez de place) : frise horizontale des repères, avec le détail
 * du repère choisi sous la frise. Colonne étroite : liste verticale. Dans les deux cas, une liste
 * ordonnée de repères dont l’état est donné en mots.
 */
import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { Link } from 'react-router-dom';
import type { Fiche, LigneCalendrier, NatureProduit, ResultatProduit } from '../contrat/types';
import type { Donnees } from '../etat/donnees';
import { useDonnees } from '../etat/donnees';
import { useConsultation } from '../etat/consultation';
import type { ResultatConsultation } from '../moteur/moteur';
import type { Vocabulaire } from '../moteur/logique';
import { decrireAge } from '../moteur/age';
import {
  LIBELLES_STATUT,
  TITRES_NIVEAU,
  calendrierPourProfil,
  dateLongue,
  libelleEcheance,
  urlAdministration,
  type RepereProfil,
  type StatutRepere,
} from '../moteur/synthese';
import { LienOfficiel, ResumeCodes } from './communs';
import type { ElementPlan } from '../moteur/plan';
import { doseEnClair, recuEnClair, usePlanCourant } from './planCommun';
import { Icone, type NomIcone } from './icones/Icone';
import { Illustration } from './icones/Illustrations';

/** Largeur minimale de la colonne pour la frise (12 repères d’environ 56 px ; en deçà, elle défile). */
const LARGEUR_FRISE = 680;
const ECRAN_FRISE = '(min-width: 900px)';

/** Passage local de la rubrique « Administration » d’une fiche, si le corpus est chargé. */
export function usePassageAdministration() {
  const { corpus } = useDonnees();
  return useMemo(() => {
    const parPage = new Map<string, string>();
    for (const p of corpus?.passages ?? []) {
      if (p.rubrique.length === 2 && /^administration/i.test(p.rubrique[1]) && !parPage.has(p.page_id)) parPage.set(p.page_id, p.id);
    }
    return (f: Fiche) => (f.page_id ? parPage.get(f.page_id) ?? null : null);
  }, [corpus]);
}

export function LiensAdministration({ fiche }: { fiche: Fiche }) {
  const local = usePassageAdministration()(fiche);
  const officiel = urlAdministration(fiche);
  if (!local && !officiel) {
    return <LienOfficiel href={fiche.url}>Fiche officielle {fiche.sigle}</LienOfficiel>;
  }
  return (
    <span className="liens-administration">
      {local && (
        <Link to={`/passages/${encodeURIComponent(local)}`} className="lien-posologie">
          <Icone nom="calendrier-dose" taille={16} />
          Posologie et calendrier ({fiche.sigle})
        </Link>
      )}
      {officiel && (
        <LienOfficiel href={officiel} className="discret">
          {local ? 'Rubrique officielle' : `Posologie et calendrier (${fiche.sigle}) — rubrique officielle`}
        </LienOfficiel>
      )}
    </span>
  );
}

/** Doses déjà reçues déclarées (onglet Plan) pour l’une des fiches d’un produit du calendrier. */
function useRecu() {
  const { recus } = useConsultation();
  return (fiches: string[]) => fiches.map((f) => recus[f]).find((r) => !!r) ?? null;
}

/** Mention « déjà reçu » à côté d’un sigle (cohérente avec le plan). */
function MarqueRecu({ fiches, court = false }: { fiches: string[]; court?: boolean }) {
  const r = useRecu()(fiches);
  if (!r) return null;
  return (
    <span className="marque-recu" title={recuEnClair(r) ?? undefined}>
      <Icone nom="coche" taille={12} epaisseur={2.75} />
      {court ? <span className="sr-only"> (déjà reçu)</span> : <span>{recuEnClair(r)}</span>}
    </span>
  );
}

/** Pictogramme de jalon d’un repère du calendrier, déduit de son libellé (« Naissance », « 2 mois », « 65 ans »…). */
export function iconeJalon(ligne: LigneCalendrier): NomIcone {
  const t = ligne.age_ou_moment.toLowerCase();
  if (/naissance|nouveau-n/.test(t)) return 'nouveau-ne';
  if (/enceinte|grossesse/.test(t)) return 'grossesse';
  if (/primaire|école|scolaire|secondaire/.test(t)) return 'ecole';
  const m = /(\d+)\s*(?:à\s*\d+\s*)?(mois|semaines?|ans?)\b/.exec(t);
  if (!m) return 'adulte';
  const n = Number(m[1]);
  if (m[2].startsWith('sem')) return 'nourrisson';
  if (m[2] === 'mois') return n < 12 ? 'nourrisson' : 'enfant';
  if (n < 9) return 'enfant';
  if (n < 18) return 'adolescent';
  if (n < 50) return 'adulte';
  if (n < 65) return 'age-50';
  if (n < 71) return 'age-65';
  return 'age-71-plus';
}

/** Sigle avec points de coupure après les traits d’union (« Men-C-ACWY » peut passer sur deux lignes). */
function SigleCoupable({ sigle }: { sigle: string }) {
  const parties = sigle.split('-');
  return (
    <>
      {parties.map((x, i) => (
        <span key={i}>
          {x}
          {i < parties.length - 1 && (
            <>
              -<wbr />
            </>
          )}
        </span>
      ))}
    </>
  );
}

/** Pictogramme du type de produit et teinte de famille. */
const TYPES_PRODUIT: Record<NatureProduit, { icone: NomIcone; famille: string }> = {
  vaccin: { icone: 'vaccin', famille: 'vaccin' },
  immunoglobulines: { icone: 'immunoglobulines', famille: 'immuno' },
  'anticorps monoclonal': { icone: 'anticorps', famille: 'anticorps' },
  'test cutané': { icone: 'test', famille: 'test' },
};

/** Repère sans borne d’âge (ex. « Femme enceinte ») : dessiné en losange. */
function estSituation(donnees: Donnees, r: RepereProfil): boolean {
  if (r.statut === 'situation' || r.statut === 'non_concerne') return true;
  const f = donnees.regles.fenetres_calendrier.find((x) => x.ligne === r.ligne.id);
  return !!f && !JSON.stringify(f.condition).includes('"age"');
}

/** Largeur de la colonne, mesurée avant l’affichage (pas de saut de mise en page). */
function useFrise() {
  const ref = useRef<HTMLElement>(null);
  const [frise, setFrise] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const mq = window.matchMedia(ECRAN_FRISE);
    const maj = () => setFrise(mq.matches && el.getBoundingClientRect().width >= LARGEUR_FRISE);
    maj();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(maj) : null;
    ro?.observe(el);
    mq.addEventListener('change', maj);
    return () => {
      ro?.disconnect();
      mq.removeEventListener('change', maj);
    };
  }, []);
  return { ref, frise };
}

export function VueCalendrier({ donnees, resultat, voc }: { donnees: Donnees; resultat: ResultatConsultation; voc: Vocabulaire }) {
  const { profil } = useConsultation();
  const reperes = useMemo(() => calendrierPourProfil(donnees, profil, voc), [donnees, profil, voc]);
  const situations = useMemo(() => new Set(reperes.filter((r) => estSituation(donnees, r)).map((r) => r.ligne.id)), [donnees, reperes]);
  const ageSaisi = !reperes.every((r) => r.statut === 'inconnu' || r.statut === 'situation' || r.statut === 'non_concerne');
  const passes = reperes.filter((r) => r.statut === 'passe');
  const compte = (s: StatutRepere) => reperes.filter((r) => r.statut === s).length;
  const selonSituation = resultat.produits.filter((p) => p.pistes.some((x) => x.origine !== 'calendrier') || p.evaluations.length > 0);
  const ligne0 = reperes[0]?.ligne;
  const age = decrireAge(profil.age, profil.date_reference);
  const { ref, frise } = useFrise();
  const { plan } = usePlanCourant();

  return (
    <section className="vue-calendrier" aria-labelledby="titre-calendrier" ref={ref}>
      <header className="tete-vue">
        <h2 id="titre-calendrier">Calendrier régulier</h2>
        <p className="intro-vue">
          {age && <>{age} · </>}
          {profil.date_reference && <>au {dateLongue(profil.date_reference)}. </>}Un repère dépassé invite à vérifier le statut
          vaccinal ; les doses inscrites comme reçues dans le plan sont cochées.
        </p>
      </header>

      {!ageSaisi && (
        <div className="vide-calendrier">
          <Illustration nom="calendrier-vide" largeur={168} className="illustration-vide" />
          <p className="avis-vue" role="note">
            <Icone nom="a-preciser" taille={20} />
            <span>Saisir l’âge ou la date de naissance pour situer les repères (passés, actuels, à venir).</span>
          </p>
        </div>
      )}
      {ageSaisi && (
        <ul className="compte-reperes" aria-label="Répartition des repères">
          <li className="statut-actuel">
            <span className="pastille-legende" aria-hidden="true" />
            <strong>{compte('actuel')}</strong> correspondant au profil
          </li>
          <li className="statut-a_venir">
            <span className="pastille-legende" aria-hidden="true" />
            <strong>{compte('a_venir')}</strong> à venir
          </li>
          <li className="statut-passe">
            <span className="pastille-legende" aria-hidden="true" />
            <strong>{compte('passe')}</strong> dépassés
          </li>
          {situations.size > 0 && (
            <li className="statut-situation">
              <span className="pastille-legende losange" aria-hidden="true" />
              selon la situation
            </li>
          )}
        </ul>
      )}

      {frise ? (
        <Frise reperes={reperes} situations={situations} donnees={donnees} age={ageSaisi ? age : null} passes={passes} />
      ) : (
        <div className="panneau-calendrier liste-verticale">
          {passes.length >= 2 && (
            <details className="reperes-passes">
              <summary>
                <Icone nom="historique" taille={20} className="icone-passes" />
                <span>
                  <strong>{passes.length} repères dépassés</strong> ({passes[0].ligne.age_ou_moment} à{' '}
                  {passes[passes.length - 1].ligne.age_ou_moment}) — vérifier le statut vaccinal
                </span>
              </summary>
              <ol className="frise">
                {passes.map((r) => (
                  <Repere key={r.ligne.id} r={r} donnees={donnees} situation={situations.has(r.ligne.id)} />
                ))}
              </ol>
            </details>
          )}
          <ol className="frise">
            {(passes.length >= 2 ? reperes.filter((r) => r.statut !== 'passe') : reperes).map((r) => (
              <Repere key={r.ligne.id} r={r} donnees={donnees} situation={situations.has(r.ligne.id)} />
            ))}
          </ol>
        </div>
      )}

      {ligne0 && (
        <p className="source-vue">
          Source : <LienOfficiel href={ligne0.source_url}>Calendrier régulier de vaccination</LienOfficiel> · mis à jour le{' '}
          {ligne0.mise_a_jour_affichee}. Les périodes d’âge autour de chaque repère sont en cours de validation clinique.
        </p>
      )}
      {ligne0?.note_de_tableau && (
        <details className="note-vue">
          <summary>Note du tableau</summary>
          <p className="texte-preserve">{ligne0.note_de_tableau}</p>
        </details>
      )}

      <header className="tete-vue tete-situation-vue">
        <h2 id="titre-situation">Calendrier propre à chaque produit</h2>
        {selonSituation.length > 0 && (
          <p className="intro-vue">Nombre de doses et prochaine dose selon le plan vaccinal ; intervalles dans la posologie de chaque fiche.</p>
        )}
      </header>
      {selonSituation.length === 0 ? (
        <p className="intro-vue">
          {ageSaisi || Object.keys(profil.concepts).length > 0
            ? 'Aucun calendrier propre à un produit pour ce profil : voir le calendrier régulier ci-dessus et l’onglet Plan vaccinal.'
            : 'Saisir l’âge ou ajouter une condition pour voir les produits visés et leur calendrier propre.'}
        </p>
      ) : (
        <ul className="liste-situation">
          {selonSituation.map((p) => (
            <ProduitSituation key={p.fiche.id} p={p} element={plan?.elements.find((e) => e.produitId === p.fiche.id) ?? null} dateReference={profil.date_reference} />
          ))}
        </ul>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Frise horizontale                                                    */
/* ------------------------------------------------------------------ */

/** Repère choisi par défaut : le repère d’âge actuel le plus proche, une situation actuelle, ou le prochain à venir. */
function repereParDefaut(reperes: RepereProfil[], situations: Set<string>): string | undefined {
  const actuelsAge = reperes.filter((r) => r.statut === 'actuel' && !situations.has(r.ligne.id));
  return (
    actuelsAge[actuelsAge.length - 1] ??
    reperes.find((r) => r.statut === 'actuel') ??
    reperes.find((r) => r.statut === 'a_venir') ??
    reperes.find((r) => r.statut === 'situation') ??
    reperes[0]
  )?.ligne.id;
}

/** Position (0 à 1) du marqueur « Âge actuel » sur la frise, ou null si l’âge ne situe aucun repère. */
function positionAge(reperes: RepereProfil[], situations: Set<string>): { pos: number; sur: boolean; index: number } | null {
  const n = reperes.length;
  if (!n) return null;
  let dernierActuel = -1;
  let dernierPasse = -1;
  let premierAVenir = -1;
  reperes.forEach((r, i) => {
    if (situations.has(r.ligne.id)) return;
    if (r.statut === 'actuel') dernierActuel = i;
    if (r.statut === 'passe') dernierPasse = i;
    if (r.statut === 'a_venir' && premierAVenir < 0) premierAVenir = i;
  });
  if (dernierActuel >= 0) return { pos: (dernierActuel + 0.5) / n, sur: true, index: dernierActuel };
  if (premierAVenir >= 0) return { pos: premierAVenir / n, sur: false, index: premierAVenir };
  if (dernierPasse >= 0) return { pos: (dernierPasse + 1) / n, sur: false, index: dernierPasse };
  return null;
}

function Frise({
  reperes,
  situations,
  donnees,
  age,
  passes,
}: {
  reperes: RepereProfil[];
  situations: Set<string>;
  donnees: Donnees;
  age: string | null;
  passes: RepereProfil[];
}) {
  const [choix, setChoix] = useState<string | null>(null);
  const boutons = useRef<(HTMLButtonElement | null)[]>([]);
  const parDefaut = repereParDefaut(reperes, situations);
  const choisi = reperes.find((r) => r.ligne.id === choix) ?? reperes.find((r) => r.ligne.id === parDefaut);
  const marqueur = age ? positionAge(reperes, situations) : null;
  const zone = useRef<HTMLDivElement>(null);
  const idChoisi = choisi?.ligne.id;
  // Si la frise défile horizontalement (colonne étroite), garder le repère choisi en vue.
  useLayoutEffect(() => {
    const z = zone.current;
    const el = z?.querySelector<HTMLElement>('.jalon.choisi');
    if (!z || !el || z.scrollWidth <= z.clientWidth) return;
    z.scrollLeft = el.offsetLeft - (z.clientWidth - el.offsetWidth) / 2;
  }, [idChoisi]);

  const auClavier = (e: KeyboardEvent, i: number) => {
    const n = reperes.length;
    const cible =
      e.key === 'ArrowRight' ? (i + 1) % n : e.key === 'ArrowLeft' ? (i - 1 + n) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : null;
    if (cible === null) return;
    e.preventDefault();
    setChoix(reperes[cible].ligne.id);
    boutons.current[cible]?.focus();
  };

  return (
    <div className="panneau-calendrier panneau-frise">
      <div className="zone-frise" ref={zone}>
        <div className="piste-frise" style={{ '--n-reperes': reperes.length } as CSSProperties}>
        {marqueur && (
          <div
            className={`marqueur-age ${marqueur.sur ? 'sur-repere' : 'entre-reperes'} ${
              marqueur.pos < 0.12 ? 'bord-gauche' : marqueur.pos > 0.88 ? 'bord-droit' : ''
            }`}
            style={{ left: `${marqueur.pos * 100}%` }}
            aria-hidden="true"
          >
            <span className="marqueur-libelle">
              <span className="marqueur-point" />
              Âge actuel · {age}
            </span>
          </div>
        )}
        <ol
          className="frise-h"
          aria-label="Repères du calendrier régulier, du plus jeune au plus âgé"
        >
          {reperes.map((r, i) => {
            const actif = r.ligne.id === choisi?.ligne.id;
            return (
              <li
                key={r.ligne.id}
                className={`jalon statut-${r.statut}${situations.has(r.ligne.id) ? ' forme-situation' : ''}${actif ? ' choisi' : ''}${
                  marqueur?.sur && marqueur.index === i ? ' sous-marqueur' : ''
                }`}
              >
                <button
                  type="button"
                  ref={(b) => {
                    boutons.current[i] = b;
                  }}
                  aria-pressed={actif}
                  aria-controls="detail-repere"
                  tabIndex={actif ? 0 : -1}
                  onClick={() => setChoix(r.ligne.id)}
                  onKeyDown={(e) => auClavier(e, i)}
                >
                  <span className="jalon-picto" aria-hidden="true">
                    <Icone nom={iconeJalon(r.ligne)} taille={20} />
                  </span>
                  <span className="jalon-graduation" aria-hidden="true" />
                  <span className="jalon-pastille" aria-hidden="true" />
                  <span className="jalon-age">{r.ligne.age_ou_moment}</span>
                  <span className="sr-only">
                    {' '}
                    — {libelleRepere(r)}
                    {r.statut === 'a_venir' && r.echeance && ` (${libelleEcheance(r.echeance)})`} — produits :{' '}
                  </span>
                  <span className="jalon-sigles">
                    {r.ligne.produits.map((p, k) => (
                      <span key={p.texte_source} className="jalon-sigle">
                        <SigleCoupable sigle={p.sigle} />
                        <MarqueRecu fiches={p.fiches} court />
                        {k < r.ligne.produits.length - 1 && <span className="sr-only">, </span>}
                      </span>
                    ))}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
        </div>
      </div>
      <p className="aide-frise">Choisir un repère pour afficher ses produits et ses précisions (flèches gauche et droite au clavier).</p>

      <div className="detail-repere" id="detail-repere">
        {choisi && <DetailRepere r={choisi} donnees={donnees} situation={situations.has(choisi.ligne.id)} />}
      </div>

      {passes.length >= 2 && (
        <details className="reperes-passes">
          <summary>
            <Icone nom="historique" taille={20} className="icone-passes" />
            <span>
              <strong>{passes.length} repères dépassés</strong> ({passes[0].ligne.age_ou_moment} à {passes[passes.length - 1].ligne.age_ou_moment})
              — vérifier le statut vaccinal
            </span>
          </summary>
          <ol className="liste-passes">
            {passes.map((r) => (
              <li key={r.ligne.id}>
                <span className="age-passe">{r.ligne.age_ou_moment}</span>
                <span className="sigles-passe">
                  {r.ligne.produits.map((p) => (
                    <span key={p.texte_source}>
                      <SigleProduit sigle={p.sigle} idFiche={p.fiches[0]} donnees={donnees} precision={p.precision} />
                      <MarqueRecu fiches={p.fiches} court />
                    </span>
                  ))}
                </span>
              </li>
            ))}
          </ol>
        </details>
      )}
    </div>
  );
}

function SigleProduit({ sigle, idFiche, donnees, precision }: { sigle: string; idFiche?: string; donnees: Donnees; precision?: string | null }) {
  const fiche = idFiche ? donnees.ficheParId.get(idFiche) : undefined;
  return (
    <span className="sigle-produit">
      {fiche ? (
        <Link to={`/fiches/${fiche.id}`} title={fiche.titre}>
          {sigle}
        </Link>
      ) : (
        <span>{sigle}</span>
      )}
      {precision && <span className="precision-produit"> ({precision})</span>}
    </span>
  );
}

const ICONES_ETAT: Record<StatutRepere, NomIcone | null> = {
  actuel: 'ok',
  a_venir: 'horloge',
  passe: 'historique',
  situation: null,
  non_concerne: null,
  inconnu: null,
};

/** Texte affiché pour un repère prolongé par une fiche (ex. Ac-VRS à 2 mois) : renvoi au plan. */
const SELON_SITUATION_PLAN = 'Selon la situation : voir le plan';

/** Libellé du statut d’un repère; un repère que la fiche prolonge renvoie au plan au lieu de « Âge dépassé ». */
function libelleRepere(r: RepereProfil): string {
  if (r.statut === 'situation' && r.prolongement?.length) return SELON_SITUATION_PLAN;
  return LIBELLES_STATUT[r.statut];
}

function EtatRepere({ r }: { r: RepereProfil }) {
  const icone = ICONES_ETAT[r.statut];
  const partiel = r.statut !== 'situation' && r.prolongement?.length ? r.prolongement : null;
  return (
    <span className={`etat-repere statut-${r.statut}`}>
      {icone ? <Icone nom={icone} taille={16} epaisseur={2} /> : <span className="glyphe-etat" aria-hidden="true" />}
      <span>
        {libelleRepere(r)}
        {r.statut === 'a_venir' && r.echeance && <> — {libelleEcheance(r.echeance)}</>}
        {partiel && (
          <span className="prolongement-repere">
            {' '}
            · {partiel.map((x) => x.sigle).join(', ')} : {SELON_SITUATION_PLAN.charAt(0).toLowerCase() + SELON_SITUATION_PLAN.slice(1)}
          </span>
        )}
      </span>
    </span>
  );
}

/** Détail du repère choisi sur la frise : grille à filets (repère | produits, puis précisions). */
function DetailRepere({ r, donnees, situation }: { r: RepereProfil; donnees: Donnees; situation: boolean }) {
  const precisions = r.ligne.precisions && r.ligne.precisions.trim() !== 's. o.' ? r.ligne.precisions : '';
  return (
    <div className={`repere grille-repere statut-${r.statut}${situation ? ' forme-situation' : ''}`}>
      <div className="cellule-repere tete-repere">
        <span className="picto-repere" aria-hidden="true">
          <Icone nom={iconeJalon(r.ligne)} taille={24} />
        </span>
        <div className="titre-repere">
          <p className="surtitre-repere">Repère choisi</p>
          <h3>{r.ligne.age_ou_moment}</h3>
          <EtatRepere r={r} />
        </div>
      </div>
      <div className="cellule-repere cellule-produits">
        <p className="surtitre-repere">
          Produits du repère <span className="compte-cellule">{r.ligne.produits.length}</span>
        </p>
        <ul className="produits-detail">
          {r.ligne.produits.map((p) => {
            const fiche = p.fiches[0] ? donnees.ficheParId.get(p.fiches[0]) : undefined;
            return (
              <li key={p.texte_source}>
                {fiche ? (
                  <Link to={`/fiches/${fiche.id}`} className="sigle-detail">
                    {p.sigle}
                    <Icone nom="fleche-droite" taille={16} />
                  </Link>
                ) : (
                  <span className="sigle-detail">{p.sigle}</span>
                )}
                <span className="titre-detail">
                  {fiche ? fiche.titre.replace(/^[^:]+:\s*/, '') : ''}
                  {p.precision && <span className="precision-produit"> ({p.precision})</span>}
                  <MarqueRecu fiches={p.fiches} />
                </span>
              </li>
            );
          })}
        </ul>
      </div>
      {precisions && (
        <div className="cellule-repere precisions-repere">
          <p className="surtitre-repere etiquette-precisions">Précisions du calendrier</p>
          <p className="texte-preserve">{precisions}</p>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Liste verticale (colonne étroite)                                    */
/* ------------------------------------------------------------------ */

function Repere({ r, donnees, situation }: { r: RepereProfil; donnees: Donnees; situation: boolean }) {
  const precisions = r.ligne.precisions && r.ligne.precisions.trim() !== 's. o.' ? r.ligne.precisions : '';
  return (
    <li className={`repere statut-${r.statut}${situation ? ' forme-situation' : ''}`} aria-current={r.statut === 'actuel' ? 'step' : undefined}>
      <span className="marque-repere" aria-hidden="true">
        <Icone nom={iconeJalon(r.ligne)} taille={20} />
      </span>
      <div className="corps-repere">
        <div className="tete-repere">
          <h3>{r.ligne.age_ou_moment}</h3>
          <EtatRepere r={r} />
        </div>
        <ul className="produits-repere">
          {r.ligne.produits.map((p) => (
            <li key={p.texte_source}>
              <SigleProduit sigle={p.sigle} idFiche={p.fiches[0]} donnees={donnees} precision={p.precision} />
              <MarqueRecu fiches={p.fiches} />
            </li>
          ))}
        </ul>
        {precisions && r.statut !== 'passe' && r.statut !== 'non_concerne' && <p className="precisions-repere texte-preserve">{precisions}</p>}
        {precisions && (r.statut === 'passe' || r.statut === 'non_concerne') && (
          <details className="precisions-repliees">
            <summary>Précisions du calendrier</summary>
            <p className="texte-preserve">{precisions}</p>
          </details>
        )}
      </div>
    </li>
  );
}

/* ------------------------------------------------------------------ */
/* Calendrier propre à chaque produit                                   */
/* ------------------------------------------------------------------ */

function ProduitSituation({ p, element, dateReference }: { p: ResultatProduit; element: ElementPlan | null; dateReference: string }) {
  const recu = useRecu()([p.fiche.id]);
  const motifs = [...new Set(p.pistes.filter((x) => x.origine !== 'calendrier').map((x) => x.libelle_ligne))];
  const indications = p.evaluations
    .filter((e) => (p.niveau === 'indication' ? e.etat === 'applicable' : e.etat === 'applicable' || e.etat === 'a_preciser'))
    .map((e) => e.indication);
  const type = TYPES_PRODUIT[p.fiche.nature] ?? TYPES_PRODUIT.vaccin;
  return (
    <li className={`produit-situation niveau-${p.niveau} famille-${type.famille}`}>
      <span className="tuile-produit" aria-hidden="true">
        <Icone nom={type.icone} taille={24} />
      </span>
      <div className="corps-situation">
        <div className="tete-situation">
          <h3 className="nom-situation">
            <Link to={`/fiches/${p.fiche.id}`} className="sigle-situation">
              {p.fiche.sigle}
            </Link>
            <span className="titre-situation">{p.fiche.titre.replace(/^[^:]+:\s*/, '')}</span>
          </h3>
          <span className="etats-situation">
            <span className={`badge niveau-${p.niveau}`}>{TITRES_NIVEAU[p.niveau]}</span>
            {indications.length > 0 && <ResumeCodes indications={indications} />}
          </span>
        </div>
        {motifs.length > 0 && <p className="motifs-situation">{motifs.join(' · ')}</p>}
        {(recu || element?.prochaines[0]) && (
          <p className="plan-situation">
            {recu && (
              <span className="marque-recu">
                <Icone nom="coche" taille={12} epaisseur={2.75} />
                {recuEnClair(recu)}
              </span>
            )}
            {element?.prochaines[0] && element.statut !== 'recu_complet' && (
              <span className="prochaine-situation">
                <Icone nom="calendrier-dose" taille={16} />
                {doseEnClair(element.prochaines[0], dateReference)}
              </span>
            )}
          </p>
        )}
        <LiensAdministration fiche={p.fiche} />
      </div>
    </li>
  );
}
