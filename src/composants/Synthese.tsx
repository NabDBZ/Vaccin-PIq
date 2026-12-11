/**
 * Synthèse de consultation : document lisible à l’écran, imprimable (PDF) et copiable.
 * Rien n’est conservé ni transmis : copier et imprimer sont déclenchés par l’utilisateur.
 */
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { Icone } from './icones/Icone';
import { MarqueOutil } from './icones/MarqueOutil';
import type { CodePIQ } from '../contrat/types';
import { useConsultation } from '../etat/consultation';
import { useDonnees } from '../etat/donnees';
import { decrireAge } from '../moteur/age';
import { conditionsEnClair } from './libelles';
import type { ElementPlan } from '../moteur/plan';
import {
  dateFr,
  doseEnClair,
  gratuiteEnClair,
  inclusDans,
  libelleStatut,
  momentEnClair,
  nomCourant,
  produitsCommerciaux,
  rangDose,
  dateAbregee,
  noteCourte,
  visitesSuggerees,
  nomBref,
  nomDose,
  sigleVaccin,
  categorieDe,
  libelleCategorie,
  optionsProduitsDe,
  produitChoisiDe,
  ORDRE_CATEGORIES,
  planEnTexteClair,
  pourquoiEnClair,
  recuEnClair,
  schemaEnClair,
  usePlanCourant,
} from './planCommun';
import {
  LIBELLES_CODE,
  LIBELLES_STATUT,
  RAPPEL,
  TITRES_NIVEAU,
  avertissementRegles,
  dateLongue,
  libelleEcheance,
  omissions,
  syntheseEnTexte,
  type StatutRepere,
  type Synthese,
} from '../moteur/synthese';

const NIVEAUX = ['indication', 'a_preciser', 'piste'] as const;

const GLYPHES_STATUT: Record<StatutRepere, string> = {
  actuel: '✓',
  a_venir: '◷',
  passe: '–',
  situation: '◆',
  non_concerne: '–',
  inconnu: '?',
};

/** Code PIQ : carré-lettre plein suivi du mot (texte réel, pour que le copier-coller reste lisible). */
function CodeSynthese({ code }: { code: CodePIQ }) {
  if (code === 'À clarifier') {
    return (
      <span className="code-synthese code-clarifier">
        <span className="lettre">!</span> Code à clarifier
      </span>
    );
  }
  return (
    <span className={`code-synthese code-${code}`}>
      <span className="lettre">{code}</span> {LIBELLES_CODE[code].replace(/^[GRA] — /, '')}
    </span>
  );
}

const ORDRE_PLAN: string[] = ['a_faire', 'a_preciser', 'reporte', 'a_verifier', 'inclus', 'recu_complet'];

/** Format du document exporté : à l’écran (tout), dossier clinique (plan + annexe ciblée), plan pour la personne. */
export type FormatSynthese = 'ecran' | 'clinique' | 'personne';

/** Plan vaccinal en tableau, en tête du document (à remettre ou à classer). */
function PlanSynthese() {
  const { plan, manuels } = usePlanCourant();
  const { recus, historiqueInconnu } = useConsultation();
  if (!plan) return null;
  const elements = ordonner(plan.elements);
  const enValidation = elements.some((e) => e.regleCandidate);
  return (
    <section className="bloc-synthese plan-synthese" aria-labelledby="titre-plan-synthese">
      <h3 id="titre-plan-synthese">Plan vaccinal</h3>
      {historiqueInconnu && (
        <p className="note-synthese">
          {elements.some((e) => e.amorcer)
            ? 'Aucune preuve de vaccination : vaccination amorcée selon le PIQ (« Personnes qui ne peuvent pas prouver leur statut vaccinal »).'
            : 'Historique vaccinal inconnu : vérifier le carnet ou le registre avant chaque vaccin.'}
        </p>
      )}
      {elements.length === 0 ? (
        <p className="note-synthese">Aucun vaccin ne ressort des tableaux du PIQ pour ce profil : voir le calendrier régulier.</p>
      ) : (
        <table className="table-synthese table-plan">
          <thead>
            <tr>
              <th scope="col">Vaccin</th>
              <th scope="col">Pourquoi</th>
              <th scope="col">Doses</th>
              <th scope="col">Prochaine dose ou moment</th>
              <th scope="col">Statut</th>
            </tr>
          </thead>
          <tbody>
            {elements.map((e) => {
              const recu = recuEnClair(recus[e.produitId]);
              const schema = schemaEnClair(e, !!recus[e.produitId]);
              return (
                <tr key={e.produitId} className={`statut-${e.statut}`}>
                  <th scope="row">
                    <span className="sigle-synthese">{sigleVaccin(e)}</span>
                    {e.code && (
                      <span className="code-plan-synthese">
                        {' '}
                        {e.code} · {gratuiteEnClair(e.code)}
                      </span>
                    )}
                  </th>
                  <td>
                    {pourquoiEnClair(e).replace('(voir Détails)', '(voir l’annexe)')}
                    {manuels.has(e.produitId) && <span className="mention-plan"> (ajouté manuellement)</span>}
                    {e.regleCandidate && <span className="marque-plan-synthese" title="Lien en cours de validation clinique"> ◦</span>}
                    {inclusDans(e) && <span className="mention-plan"> (inclus dans {inclusDans(e)})</span>}
                  </td>
                  <td>
                    {schema ?? 'Voir la posologie du PIQ'}
                    {recu && <span className="recu-plan-synthese">{recu}</span>}
                  </td>
                  <td>
                    {e.statut === 'recu_complet' || e.statut === 'inclus'
                      ? '—'
                      : e.prochaines.length
                        ? e.prochaines.map((p) => (
                            <span key={p.numero} className="dose-plan-synthese">
                              {doseEnClair(p, plan.dateReference)}
                              {momentEnClair(p) && <span className="mention-plan"> ({momentEnClair(p)})</span>}
                            </span>
                          ))
                        : e.statut === 'a_verifier'
                          ? 'Après vérification du carnet'
                          : e.statut === 'reporte'
                            ? 'Après la grossesse'
                            : 'Voir la posologie du PIQ'}
                  </td>
                  <td>
                    <span className="statut-plan-synthese">
                      <span className="glyphe-table" aria-hidden="true">
                        {GLYPHES_PLAN[e.statut] ?? '·'}
                      </span>
                      {libelleStatut(e.statut)}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      <p className="note-synthese avis-plan">
        {enValidation && <>◦ Lien tiré d’une règle en cours de validation clinique : lire le texte du PIQ. </>}
        {plan.avertissement} Les dates « à partir du » sont calculées avec les intervalles minimaux du PIQ ; les intervalles entre vaccins
        différents ne sont pas vérifiés.
      </p>
    </section>
  );
}

const GLYPHES_PLAN: Record<string, string> = { a_faire: '○', a_preciser: '?', reporte: '◷', a_verifier: '!', inclus: '⊂', recu_complet: '✓' };

function ordonner<T extends { statut: string }>(elements: T[]): T[] {
  const rang = (x: T) => {
    const i = ORDRE_PLAN.indexOf(x.statut);
    return i < 0 ? ORDRE_PLAN.length : i;
  };
  return [...elements].sort((a, b) => rang(a) - rang(b));
}

/** En-tête commun : marque MDose, date, titre. */
function TeteDocument({ s, titre, sousTitre }: { s: Synthese; titre: string; sousTitre: ReactNode }) {
  return (
    <header className="tete-synthese">
      <div className="bandeau-synthese">
        <MarqueOutil variante="complete" hauteur={30} titre="Consultation du PIQ" className="marque-synthese" />
        <p className="surtitre">Établi le {dateFr(s.date_reference)}</p>
      </div>
      <div className="filet-synthese" aria-hidden="true" />
      <p className="titre-synthese">{titre}</p>
      {sousTitre}
    </header>
  );
}

/** « Zona (Shingrix) » : nom courant, puis le nom commercial tiré du PIQ s’il est connu. */
const nomAvecMarque = (e: ElementPlan) => (produitsCommerciaux(e) ? `${nomBref(e)} (${produitsCommerciaux(e)})` : nomBref(e));

/** Nom du vaccin en langage simple : « contre … » tiré du nom officiel, sinon le nom tel quel. */
export function nomSimple(e: ElementPlan): string {
  // « dcaT, dcaT-VPI et dT : vaccins contre la diphtérie… » → « Contre la diphtérie… »
  const apres = (e.nom || '').includes(' : ') ? e.nom.slice(e.nom.indexOf(' : ') + 3) : e.nom || '';
  const t = apres.replace(/^vaccins?\s+(injectables?\s+|oraux?\s+|intranasal\s+)?/i, '').trim();
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : e.sigle;
}

/** Vaccins reçus en une phrase : « Zona : 1 dose reçue · le … ; … ». */
function RecusPersonne() {
  const { recus, historiqueInconnu } = useConsultation();
  const { plan } = usePlanCourant();
  const { donnees } = useDonnees();
  const lignes = Object.entries(recus).map(([id, r]) => {
    const e = plan?.elements.find((x) => x.produitId === id);
    return `${e ? nomCourant(e) : (donnees?.ficheParId.get(id)?.sigle ?? id)} : ${recuEnClair(r)}`;
  });
  return (
    <p className="note-synthese recus-personne">
      <strong>Vaccins reçus :</strong>{' '}
      {historiqueInconnu ? 'aucune preuve de vaccination (pas de carnet).' : lignes.length ? `${lignes.join(' ; ')}.` : 'aucun indiqué.'}
    </p>
  );
}

/** Une ligne par vaccin, par groupe du PIQ (gratuits, recommandés, autorisés) : produit choisi, quand, case pour la date donnée. */
function PlanPersonne() {
  const courant = usePlanCourant();
  const { produitsChoisis } = useConsultation();
  // Après les vaccins donnés aujourd’hui : leurs prochaines doses forment le calendrier.
  const plan = courant.planApres;
  const base = courant.plan;
  if (!plan || !base) return null;
  const donnes = courant.donnes.map((id) => base.elements.find((e) => e.produitId === id)).filter((e): e is ElementPlan => !!e);
  const visites = visitesSuggerees(plan).slice(0, 4);
  const tous = plan.elements.filter((e) => e.statut !== 'recu_complet' && e.statut !== 'inclus' && !inclusDans(e));
  const aConfirmer = tous.filter((e) => e.statut === 'a_preciser');
  const aFaire = tous.filter((e) => e.statut === 'a_faire');
  const groupes: [string, ElementPlan[]][] = [
    ...ORDRE_CATEGORIES.map((k): [string, ElementPlan[]] => [libelleCategorie(k), aFaire.filter((e) => categorieDe(e) === k)]),
    ['Autres vaccins', aFaire.filter((e) => categorieDe(e) === null)],
    ['À voir avec votre carnet', tous.filter((e) => e.statut === 'a_verifier')],
    ['Après l’accouchement', tous.filter((e) => e.statut === 'reporte')],
  ].filter(([, l]) => l.length > 0) as [string, ElementPlan[]][];
  const nLignes = groupes.reduce((n, [, l]) => n + l.length, 0);
  const recusComplets = plan.elements.filter((e) => e.statut === 'recu_complet' && !courant.donnes.includes(e.produitId));
  const produit = (e: ElementPlan) => produitChoisiDe(e, produitsChoisis) ?? (optionsProduitsDe(e).length > 1 ? 'produit au choix' : null);
  const quand = (e: ElementPlan): string[] => {
    if (e.statut === 'reporte') return ['Après l’accouchement'];
    if (e.statut === 'a_verifier') return ['À voir avec votre carnet de vaccination'];
    if (!e.prochaines.length) return ['Selon l’avis de votre professionnel de la santé'];
    return e.prochaines.map((p) => {
      const brut = momentEnClair(p)?.replace(/\s*\(actuellement [^)]*\)/, '');
      const repere = !!brut && /\(calendrier (des adultes|régulier)\)/.test(brut);
      const m = brut && !repere ? brut : p.vaccin && p.vaccin !== sigleVaccin(e) ? p.vaccin : null;
      const debut = m ? (/^\p{Lu}\p{Ll}/u.test(m) ? m.charAt(0).toLowerCase() + m.slice(1) : m) : null;
      const d = doseEnClair(p, plan.dateReference) + (debut ? ` (${debut})` : '');
      return e.prochaines.length > 1 || p.numero > 1 ? `Dose ${p.numero} : ${d.replace(/^Dose \d+\s*:?\s*/i, '')}` : d.replace(/^Dose \d+\s*:?\s*/i, '');
    });
  };
  return (
    <section className={`bloc-synthese plan-personne${nLignes > 5 ? ' dense' : ''}`} aria-labelledby="titre-plan-personne">
      <RecusPersonne />
      {donnes.length > 0 && (
        <p className="donnes-personne">
          <strong>Donnés aujourd’hui :</strong> {donnes.map((e) => (produitChoisiDe(e, produitsChoisis) ? `${nomBref(e)} (${produitChoisiDe(e, produitsChoisis)})` : nomAvecMarque(e))).join(', ')}.
        </p>
      )}
      <h3 id="titre-plan-personne">Vos vaccins</h3>
      {nLignes === 0 ? (
        <p className="note-synthese">Aucun vaccin supplémentaire n’est prévu pour le moment.</p>
      ) : (
        <table className="table-synthese table-personne">
          <thead>
            <tr>
              <th scope="col">Vaccin</th>
              <th scope="col">Quand</th>
              <th scope="col">Date reçue</th>
            </tr>
          </thead>
          {groupes.map(([titre, liste]) => (
            <tbody key={titre}>
              <tr className="groupe-personne">
                <th scope="colgroup" colSpan={3}>
                  {titre}
                </th>
              </tr>
              {liste.map((e) => (
                <tr key={e.produitId}>
                  <th scope="row">
                    <span className="nom-personne">{nomCourant(e)}</span>
                    <span className="sigle-personne">
                      {sigleVaccin(e)}
                      {produit(e) ? ` · ${produit(e)}` : ''}
                    </span>
                  </th>
                  <td>
                    {quand(e).map((q) => (
                      <span key={q} className="dose-plan-synthese">
                        {q.charAt(0).toUpperCase() + q.slice(1)}
                      </span>
                    ))}
                  </td>
                  <td className="case-date" aria-label="à remplir" />
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      )}
      {visites.length > 0 && (
        <p className="note-synthese visites-personne">
          <strong>{donnes.length > 0 ? 'Prochaines doses' : 'Calendrier'} :</strong>{' '}
          {visites
            .map((v) => {
              const noms = v.doses.map((d) => {
                const x = plan.elements.find((y) => y.produitId === d.produitId);
                const p = x ? produitChoisiDe(x, produitsChoisis) : null;
                return `${nomDose(x, d.numero, d.sigle)}${p ? ` ${p}` : ''}${d.numero > 1 ? ` (${rangDose(d.numero)})` : ''}`;
              });
              return `à partir du ${dateAbregee(v.date)} : ${noms.join(', ')}`;
            })
            .join(' ; ')}
          .
        </p>
      )}
      {aConfirmer.length > 0 && (
        <p className="note-synthese a-confirmer-personne">
          À confirmer avec votre professionnel de la santé : {aConfirmer.map((e) => nomCourant(e)).join(', ')}.
        </p>
      )}
      {recusComplets.length > 0 && <p className="note-synthese">Déjà à jour : {recusComplets.map((e) => nomCourant(e)).join(', ')}.</p>}
    </section>
  );
}

/** « Plan pour la personne » : une page, langage simple, sans code, sans adresse web, sans annexe. */
export function DocumentPersonne({ s }: { s: Synthese }) {
  return (
    <article className="document-synthese document-personne" aria-label="Plan de vaccination pour la personne">
      <TeteDocument
        s={s}
        titre="Votre plan vaccinal"
        sousTitre={<p className="profil-court-synthese">{[s.age ? `${s.age.charAt(0).toUpperCase()}${s.age.slice(1)}` : '', ...s.presents].filter(Boolean).join(' · ')}</p>}
      />
      <PlanPersonne />
      <section className="bloc-synthese notes-synthese" aria-label="Notes">
        <h3>Notes</h3>
        <div className="lignes-notes" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
      </section>
      <footer className="rappel-synthese rappel-personne">
        <p>
          Ce plan a été préparé avec votre professionnel de la santé, selon le Protocole d’immunisation du Québec. Apportez cette feuille et votre
          carnet de vaccination à votre prochain rendez-vous. Les dates peuvent changer selon votre état de santé.
        </p>
        <p className="prudence-personne">Outil d’aide à la décision selon le PIQ — à valider par le professionnel</p>
      </footer>
    </article>
  );
}

export function DocumentSynthese({ s, id, complet = true, format = 'ecran' }: { s: Synthese; id?: string; complet?: boolean; format?: FormatSynthese }) {
  const { plan } = usePlanCourant();
  if (format === 'personne') return <DocumentPersonne s={s} />;
  const clinique = format === 'clinique';
  // Dossier clinique : l’annexe ne garde que les produits du plan.
  const duPlan = new Set(plan?.elements.map((e) => e.produitId) ?? []);
  const produits = clinique && plan ? s.produits.filter((p) => duPlan.has(p.id)) : s.produits;
  const visibles = s.calendrier.filter((r) => r.statut !== 'non_concerne');
  const passes = visibles.filter((r) => r.statut === 'passe');
  const reperes = passes.length >= 2 ? visibles.filter((r) => r.statut !== 'passe') : visibles;
  const profilCourt = [s.age, ...s.presents].filter(Boolean).join(' · ');
  return (
    <article className="document-synthese" id={id} aria-label="Plan vaccinal et synthèse de consultation">
      <header className="tete-synthese">
        <div className="bandeau-synthese">
          <MarqueOutil variante="complete" hauteur={30} titre="Consultation du PIQ" className="marque-synthese" />
          <p className="surtitre">Établi le {dateFr(s.date_reference)}</p>
        </div>
        <div className="filet-synthese" aria-hidden="true" />
        <p className="titre-synthese">Plan vaccinal indicatif</p>
        <p className="profil-court-synthese">
          {profilCourt || 'Profil non précisé'}
          {s.demo && <> · profil fictif : {s.demo}</>}
        </p>
        <p className="dates-synthese-ligne">
          Selon le Protocole d’immunisation du Québec (PIQ), version du {dateLongue(s.date_corpus)}
          {s.edition !== s.date_corpus && ` (édition ${s.edition})`}. La décision revient au professionnel de la santé.
        </p>
      </header>

      <PlanSynthese />

      <section className="bloc-synthese notes-synthese" aria-label="Notes et signature">
        <h3>Notes</h3>
        <div className="lignes-notes" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
        <div className="signature-synthese">
          <p>Professionnel de la santé : ______________________________</p>
          <p>Signature : ______________________ Date : ______________</p>
        </div>
      </section>

      <div className="annexe-synthese">
        <p className="titre-annexe">{clinique ? 'Annexe — Texte du PIQ pour les vaccins du plan' : 'Annexe — Détail des lignes du PIQ'}</p>
      {s.contradictions && s.contradictions.length > 0 && (
        <section className="contradictions-synthese">
          <h3>
            <Icone nom="alerte" taille={20} />
            Réponses contradictoires — à corriger avant de lire les résultats
          </h3>
          <ul>
            {s.contradictions.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </section>
      )}

      <section className="bloc-synthese">
        <h3>Profil</h3>
        <dl className="profil-synthese">
          <div>
            <dt>Âge</dt>
            <dd>{s.age ?? 'non précisé'}</dd>
          </div>
          <div className="large">
            <dt>Présent</dt>
            <dd>{s.presents.length ? s.presents.join(' · ') : 'aucune condition déclarée'}</dd>
          </div>
          {!clinique && s.absents.length > 0 && (
            <div className="large">
              <dt>Absent</dt>
              <dd>{s.absents.join(' · ')}</dd>
            </div>
          )}
          {s.demo && (
            <div className="large">
              <dt>Profil fictif</dt>
              <dd>{s.demo}</dd>
            </div>
          )}
        </dl>
        <p className="note-regles">
          {s.mode_essai
            ? 'Certains liens entre un vaccin et la situation viennent de règles en cours de validation clinique (marqués ◦) : lire le texte du PIQ.'
            : avertissementRegles(s)}
        </p>
        {s.vaccination_de_base && s.vaccination_de_base.length > 0 && (
          <p className="note-synthese base-synthese">
            <strong>Vaccination de base :</strong> voir le calendrier régulier (renvoi des tableaux — {s.vaccination_de_base.join(' ; ')}).
          </p>
        )}
      </section>

      {s.questions.length > 0 && (
        <section className="bloc-synthese">
          <h3>
            Précisions à apporter <span className="compte-synthese">{s.questions.length}</span>
          </h3>
          <ul className="questions-synthese">
            {s.questions.map((q) => (
              <li key={q}>
                <span className="case-synthese" aria-hidden="true" />
                {q}
              </li>
            ))}
          </ul>
        </section>
      )}

      {NIVEAUX.map((n) => {
        const ps = produits.filter((p) => p.niveau === n);
        if (!ps.length) return null;
        return (
          <section key={n} className={`bloc-synthese niveau-synthese niveau-${n}-synthese`}>
            <h3>
              <span className={`badge niveau-${n}`}>{TITRES_NIVEAU[n]}</span>
              <span className="compte-synthese">
                {ps.length} produit{ps.length > 1 ? 's' : ''}
              </span>
            </h3>
            {ps.map((p) => (
              <div className={`produit-synthese niveau-${n}`} key={p.id}>
                <h4>
                  <span className="sigle-synthese">{p.sigle}</span>{' '}
                  <span className="titre-produit-synthese">— {p.titre.replace(/^[^:]+:\s*/, '')}</span>
                </h4>
                <p className="meta-synthese">
                  {p.nature} · fiche mise à jour le {p.mise_a_jour}
                </p>
                {p.motifs.length > 0 && (
                  <p className="motifs-synthese">
                    <strong>Pourquoi :</strong> {p.motifs.join(' · ')}
                  </p>
                )}
                {p.lignes.map((l) => (
                  <div className="ligne-synthese" key={l.repere}>
                    <p className="tete-ligne-synthese">
                      <CodeSynthese code={l.code} /> <span className="repere-synthese">Indication {l.repere.replace(/^L/, '')} de la fiche</span>
                      {l.etat === 'a_preciser' && <span className="etat-ligne-synthese"> — à préciser</span>}
                    </p>
                    <p className="texte-preserve texte-ligne-synthese">{complet ? l.texte : l.resume}</p>
                  </div>
                ))}
                {(p.lignes_omises > 0 || p.questions_omises > 0) && <p className="note-synthese">{omissions(p)}</p>}
                {p.questions.length > 0 && (
                  <ul className="questions-produit">
                    {p.questions.map((q) => (
                      <li key={q}>
                        <span className="glyphe-question" aria-hidden="true">
                          ?
                        </span>
                        {q}
                      </li>
                    ))}
                  </ul>
                )}
                {complet ? (
                  <p className="liens-synthese">
                    Indications : <a href={p.url_indications} className="url-visible">{p.url_indications}</a>
                    {p.url_administration && (
                      <>
                        <br />
                        Posologie et calendrier : <a href={p.url_administration} className="url-visible">{p.url_administration}</a>
                        {p.administration_sans_ancre && ' (voir la rubrique Administration de la fiche)'}
                      </>
                    )}
                  </p>
                ) : (
                  <p className="liens-synthese">
                    <a href={p.url_indications}>Indications ({p.sigle}) ↗</a>
                    {p.url_administration && (
                      <>
                        {' · '}
                        <a href={p.url_administration}>
                          Posologie et calendrier ({p.sigle}){p.administration_sans_ancre && ' — rubrique Administration'} ↗
                        </a>
                      </>
                    )}
                  </p>
                )}
              </div>
            ))}
          </section>
        );
      })}

      {!clinique && s.exclus && s.exclus.length > 0 && (
        <section className="bloc-synthese exclus-synthese">
          <h3>
            Produits écartés selon les réponses
            <span className="compte-synthese">
              {s.exclus.length} produit{s.exclus.length > 1 ? 's' : ''}
            </span>
          </h3>
          <ul className="liste-exclus">
            {s.exclus.map((x) => (
              <li key={x.id}>
                <p className="tete-exclu">
                  <span className="sigle-synthese">{x.sigle}</span>{' '}
                  <span className="titre-produit-synthese">— {x.titre.replace(/^[^:]+:\s*/, '')}</span>
                </p>
                <p className="motif-exclu">{x.motif}.</p>
                {x.details.length > 0 && (
                  <ul className="details-exclu">
                    {x.details.map((d) => (
                      <li key={d}>{d}</li>
                    ))}
                  </ul>
                )}
                <p className="liens-synthese">
                  {complet ? (
                    <>
                      Indications : <a href={x.url_indications} className="url-visible">{x.url_indications}</a>
                    </>
                  ) : (
                    <a href={x.url_indications}>Indications ({x.sigle}) ↗</a>
                  )}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!clinique && s.autres.length > 0 && (
        <p className="note-synthese autres-synthese">Autres indications possibles selon des renseignements non fournis : {s.autres.join(', ')}.</p>
      )}

      {!clinique && (
      <section className="bloc-synthese">
        <h3>Calendrier régulier du PIQ — repères</h3>
        <table className="table-synthese">
          <thead>
            <tr>
              <th scope="col">Âge ou moment</th>
              <th scope="col">Produits</th>
              <th scope="col">Selon le profil</th>
            </tr>
          </thead>
          <tbody>
            {passes.length >= 2 && (
              <tr className="statut-passe">
                <th scope="row">
                  {passes[0].ligne.age_ou_moment} à {passes[passes.length - 1].ligne.age_ou_moment}
                </th>
                <td>{passes.length} repères</td>
                <td>
                  <span className="etat-table">
                    <span className="glyphe-table" aria-hidden="true">
                      {GLYPHES_STATUT.passe}
                    </span>
                    {LIBELLES_STATUT.passe}
                  </span>
                </td>
              </tr>
            )}
            {reperes.map((r) => (
              <tr key={r.ligne.id} className={`statut-${r.statut}`}>
                <th scope="row">{r.ligne.age_ou_moment}</th>
                <td>{r.ligne.produits.map((x) => x.sigle).join(', ')}</td>
                <td>
                  <span className="etat-table">
                    <span className="glyphe-table" aria-hidden="true">
                      {GLYPHES_STATUT[r.statut]}
                    </span>
                    <span>
                      {r.statut === 'situation' && r.prolongement?.length ? 'Selon la situation : voir le plan' : LIBELLES_STATUT[r.statut]}
                      {r.statut === 'a_venir' && r.echeance && ` (${libelleEcheance(r.echeance)})`}
                      {r.statut !== 'situation' && r.prolongement?.length
                        ? ` · ${r.prolongement.map((x) => x.sigle).join(', ')} : selon la situation, voir le plan`
                        : ''}
                    </span>
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {visibles[0] && (
          <p className="liens-synthese">
            Source : <a href={visibles[0].ligne.source_url} className={complet ? 'url-visible' : undefined}>{complet ? visibles[0].ligne.source_url : 'Calendrier régulier de vaccination ↗'}</a>
          </p>
        )}
      </section>
      )}

      <section className="bloc-synthese">
        <h3>Légende officielle des codes</h3>
        <ul className="legende-synthese">
          {s.legende.map((c) => (
            <li key={c.code}>
              <span className={`code-synthese code-${c.code}`}>
                <span className="lettre">{c.code}</span> {c.libelle}
              </span>
              <span className="texte-legende">
                {c.signification}. {c.action}.
              </span>
            </li>
          ))}
        </ul>
        {s.note_financement && <p className="note-synthese">{s.note_financement}</p>}
      </section>

      </div>

      <footer className="rappel-synthese">
        <p>
          <strong>Rappel :</strong> {RAPPEL}
        </p>
        <p className="pied-synthese">Aide à la consultation : ne remplace ni le jugement clinique ni le PIQ officiel. Aucun renseignement n’est conservé par l’outil.</p>
      </footer>
    </article>
  );
}

/** HTML du document pour le presse-papiers, sans les éléments graphiques (marque, illustration) propres à l’écran ou au PDF. */
function htmlACopier(zone: HTMLElement | null): string | null {
  if (!zone) return null;
  const copie = zone.cloneNode(true) as HTMLElement;
  copie.querySelectorAll('svg, .seulement-ecran, .filet-synthese').forEach((el) => el.remove());
  return copie.innerHTML;
}

async function copier(texte: string, html: string | null): Promise<boolean> {
  try {
    if (html && typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/plain': new Blob([texte], { type: 'text/plain' }),
          'text/html': new Blob([html], { type: 'text/html' }),
        }),
      ]);
      return true;
    }
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(texte);
      return true;
    }
  } catch {
    /* repli ci-dessous */
  }
  // Repli : zone de texte temporaire, retirée immédiatement.
  const zone = document.createElement('textarea');
  zone.value = texte;
  zone.setAttribute('readonly', '');
  zone.style.position = 'fixed';
  zone.style.opacity = '0';
  document.body.appendChild(zone);
  zone.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  zone.remove();
  return ok;
}

/** Boutons Copier / Exporter en PDF, et document d’impression hors écran. Compact : prévu pour la barre de contexte.
 * « Exporter en PDF » ouvre un petit choix : « Plan pour la personne » (1 page, langage simple) ou « Dossier clinique »
 * (plan, puis le texte du PIQ des seuls vaccins du plan). La synthèse n’est construite et rendue qu’à la demande. */
export function ActionsSynthese({
  obtenir,
  complet,
}: {
  /** Construit la synthèse au moment de l’action. */
  obtenir: () => Synthese;
  complet: boolean;
  /** Conservé pour compatibilité : l’option se trouve dans l’onglet Synthèse. */
  setComplet?: (v: boolean) => void;
}) {
  const [message, setMessage] = useState('');
  const [ok, setOk] = useState(true);
  const { plan, planApres, donnes, voc } = usePlanCourant();
  const c = useConsultation();
  const { donnees } = useDonnees();
  // Synthèse rendue dans la zone d’impression : null tant que personne n’a copié ni exporté.
  const [rendue, setRendue] = useState<Synthese | null>(null);
  const [format, setFormat] = useState<'clinique' | 'personne'>('personne');
  const [menuOuvert, setMenuOuvert] = useState(false);
  const idMenu = useId();
  const impression = useRef<HTMLDivElement>(null);
  const boutonExport = useRef<HTMLButtonElement>(null);
  const boutonMenu = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const minuterie = useRef<number | undefined>(undefined);

  // Une fois rendue, la zone d’impression suit le profil (Ctrl+P reste à jour).
  useEffect(() => {
    if (rendue) setRendue(obtenir());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [obtenir]);
  // Document d’impression rendu : classe sur <html> pour masquer l’application à l’impression (sans :has()).
  useEffect(() => {
    if (!rendue) return;
    document.documentElement.classList.add('zone-impression-prete');
    return () => document.documentElement.classList.remove('zone-impression-prete');
  }, [rendue]);
  const preparer = useCallback(() => {
    const s = obtenir();
    flushSync(() => setRendue(s));
    return s;
  }, [obtenir]);
  // Impression en cours lancée par « Imprimer / PDF » : le document est déjà rendu, rien à refaire pendant l’impression
  // (Safari se bloque si le DOM change pendant la préparation de l’aperçu).
  const enCours = useRef(false);
  const titreAvant = useRef<string | null>(null);
  // Impression lancée par le navigateur (Cmd+P, menu) : rendre la synthèse juste avant; classe sur <html> plutôt
  // qu’un sélecteur :has(), coûteux à réévaluer dans WebKit.
  useEffect(() => {
    const avant = () => {
      document.documentElement.classList.add('impression-active');
      if (!enCours.current) preparer();
    };
    const apres = () => {
      document.documentElement.classList.remove('impression-active');
      enCours.current = false;
      if (titreAvant.current !== null) {
        document.title = titreAvant.current;
        titreAvant.current = null;
      }
    };
    window.addEventListener('beforeprint', avant);
    window.addEventListener('afterprint', apres);
    return () => {
      window.removeEventListener('beforeprint', avant);
      window.removeEventListener('afterprint', apres);
    };
  }, [preparer]);

  const annoncer = (reussi: boolean, texte: string) => {
    setOk(reussi);
    setMessage(reussi ? texte : 'La copie a échoué : ouvrir l’onglet Synthèse et sélectionner le texte.');
    window.clearTimeout(minuterie.current);
    minuterie.current = window.setTimeout(() => setMessage(''), 6000);
  };
  /** « Copier » : note courte (profil, reçus, recommandés et plan, à préciser, source). */
  const surCopier = async () => {
    if (!plan || !planApres) return surCopierDetail();
    const note = noteCourte({
      plan,
      planApres,
      donnes,
      recus: c.recus,
      historiqueInconnu: c.historiqueInconnu,
      age: decrireAge(c.profil.age, c.profil.date_reference),
      conditions: conditionsEnClair(voc, c.profil.concepts, c.deduites, c.semainesGrossesse),
      femme: c.profil.concepts.grossesse === 'present',
      edition: donnees?.edition.date_collecte ?? null,
      produitsChoisis: c.produitsChoisis,
    });
    annoncer(await copier(note, null), 'Note copiée. Coller dans le dossier (Ctrl+V).');
  };
  /** « Copier le détail complet » : plan, puis annexe des lignes du PIQ (comme le dossier clinique). */
  const surCopierDetail = async () => {
    setMenuOuvert(false);
    flushSync(() => setFormat('clinique'));
    const s = preparer();
    const html = htmlACopier(impression.current);
    const texte = plan ? `${planEnTexteClair(plan, c.recus)}\n\n————————————————\nANNEXE — DÉTAIL DES LIGNES DU PIQ\n\n${syntheseEnTexte(s, { complet })}` : syntheseEnTexte(s, { complet });
    annoncer(await copier(texte, html), 'Détail complet copié. Coller dans le dossier (Ctrl+V).');
  };
  const ouvrirMenu = () => {
    if (menuOuvert) {
      setMenuOuvert(false);
      return;
    }
    preparer();
    setMenuOuvert(true);
  };
  const imprimer = (f: 'clinique' | 'personne') => {
    flushSync(() => setFormat(f));
    const s = preparer();
    setMenuOuvert(false);
    if (titreAvant.current === null) titreAvant.current = document.title;
    // Nom de fichier proposé sans donnée de profil.
    document.title = `${f === 'personne' ? 'Plan-vaccinal' : 'Dossier-vaccinal-PIQ'}-${s.date_reference}`;
    document.documentElement.classList.add('impression-active');
    enCours.current = true;
    boutonExport.current?.focus();
    // Laisser le navigateur mettre en page le document avant d’ouvrir l’impression (Safari).
    window.requestAnimationFrame(() =>
      window.setTimeout(() => {
        window.print();
      }, 30),
    );
  };

  // Menu : Échap ou clic ailleurs le ferme; premier choix focalisé à l’ouverture.
  useEffect(() => {
    if (!menuOuvert) return;
    menu.current?.querySelector<HTMLButtonElement>('button')?.focus();
    const surTouche = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOuvert(false);
        boutonMenu.current?.focus();
      }
    };
    const surClic = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!menu.current?.contains(t) && !boutonMenu.current?.contains(t)) setMenuOuvert(false);
    };
    document.addEventListener('keydown', surTouche);
    document.addEventListener('pointerdown', surClic);
    return () => {
      document.removeEventListener('keydown', surTouche);
      document.removeEventListener('pointerdown', surClic);
    };
  }, [menuOuvert]);

  // Raccourcis clavier annoncés (aria-keyshortcuts) : Alt+Maj+C copier, Alt+Maj+P autres formats.
  const actions = useRef({ surCopier, ouvrirMenu });
  actions.current = { surCopier, ouvrirMenu };
  useEffect(() => {
    const surTouche = (e: KeyboardEvent) => {
      if (!e.altKey || !e.shiftKey || e.ctrlKey || e.metaKey) return;
      if (e.code === 'KeyC') {
        e.preventDefault();
        void actions.current.surCopier();
      } else if (e.code === 'KeyP') {
        e.preventDefault();
        actions.current.ouvrirMenu();
      }
    };
    document.addEventListener('keydown', surTouche);
    return () => document.removeEventListener('keydown', surTouche);
  }, []);

  return (
    <div className="actions-synthese">
      <div className="export-synthese">
        <button ref={boutonExport} type="button" className="bouton bouton-action bouton-export" onClick={() => imprimer('personne')}>
          <Icone nom="imprimer" taille={18} />
          <span>
            Imprimer / PDF<span className="suite-libelle"> pour la personne</span>
          </span>
        </button>
        <button
          ref={boutonMenu}
          type="button"
          className="bouton bouton-action bouton-menu-export"
          onClick={ouvrirMenu}
          aria-expanded={menuOuvert}
          aria-controls={idMenu}
          aria-keyshortcuts="Alt+Shift+P"
          title="Autres formats (Alt+Maj+P)"
        >
          <Icone nom="chevron-bas" taille={16} />
          <span className="sr-only">Autres formats</span>
        </button>
        {menuOuvert && (
          <div className="menu-export" id={idMenu} ref={menu} role="group" aria-label="Autres formats">
            <button type="button" className="choix-export" onClick={() => imprimer('clinique')}>
              <span className="titre-choix">Dossier clinique</span>
              <span className="detail-choix">Le plan et le texte du PIQ (PDF).</span>
            </button>
            <button type="button" className="choix-export" onClick={() => void surCopierDetail()}>
              <span className="titre-choix">Copier le détail complet</span>
              <span className="detail-choix">Le plan et les lignes du PIQ.</span>
            </button>
          </div>
        )}
      </div>
      <button type="button" className="bouton secondaire bouton-action bouton-copier" onClick={surCopier} aria-keyshortcuts="Alt+Shift+C" title="Copier une note courte (Alt+Maj+C)">
        <Icone nom="copier" taille={18} />
        Copier
      </button>
      <p className={`message-copie${ok ? '' : ' echec'}`} role="status" aria-live="polite">
        {message && ok && <Icone nom="ok" taille={18} epaisseur={2} />}
        {message}
      </p>
      {rendue &&
        createPortal(
          <div className="zone-impression" ref={impression} aria-hidden="true">
            <DocumentSynthese s={rendue} complet={complet} format={format} />
          </div>,
          document.body,
        )}
    </div>
  );
}
