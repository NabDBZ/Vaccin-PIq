import { Link } from 'react-router-dom';
import type { Critere, EvaluationRegle, Fiche, Piste, Profil, ResultatProduit } from '../contrat/types';
import { intervalleNaissance, versJour, aAtteint } from '../moteur/age';
import type { ResultatConsultation } from '../moteur/moteur';
import { Vocabulaire } from '../moteur/logique';
import { useConsultation, type FiltresLecture } from '../etat/consultation';
import type { Donnees } from '../etat/donnees';
import { BadgeCode, BadgeNature, Legende, LienOfficiel, QuestionTroisEtats, TexteSource, libelleNature } from './communs';

export const LIBELLES_NIVEAU = {
  indication: 'Indication correspondant aux critères',
  a_preciser: 'À préciser',
  piste: 'À consulter pour ce profil',
} as const;

const LIBELLES_ETAT: Record<EvaluationRegle['etat'], string> = {
  applicable: 'Indication correspondant aux critères',
  a_preciser: 'À préciser',
  non_applicable: 'Critères de cette ligne non remplis',
  non_documente: 'Passage modifié depuis la rédaction de la règle — vérifier le PIQ',
  conflit: 'Vérification du PIQ requise',
};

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

export function PanneauResultats({ donnees, resultat, voc }: { donnees: Donnees; resultat: ResultatConsultation; voc: Vocabulaire }) {
  const c = useConsultation();
  const { profil, filtres } = c;
  const saisi = profil.age.valeur !== null || !!profil.age.date_naissance || Object.keys(profil.concepts).length > 0;
  const visibles = filtrer(resultat.produits, filtres);
  const total = resultat.produits.length;
  const parNiveau = (n: string) => visibles.filter((p) => p.niveau === n);
  const reglesCandidates = donnees.regles.regles.length;

  return (
    <section className="panneau-resultats" aria-labelledby="titre-resultats">
      <h2 id="titre-resultats">Passages à examiner</h2>
      {c.modeEssai && (
        <div className="bandeau-essai" role="note">
          <strong>Mode d’essai.</strong> Les {reglesCandidates} règles candidates, rédigées pendant le développement et{' '}
          <strong>non validées cliniquement</strong>, sont exercées pour démontrer le niveau « Indication correspondant aux
          critères ».{c.demo && <> Profil fictif : {c.demo}.</>}{' '}
          <button type="button" className="lien-bouton" onClick={() => c.setModeEssai(false)}>
            Quitter le mode d’essai
          </button>
        </div>
      )}
      {!c.modeEssai && saisi && (
        <div className="bandeau-info" role="note">
          Niveau « À consulter pour ce profil » : tableaux du calendrier et des populations. Aucune règle d’indication n’est
          encore validée cliniquement ({reglesCandidates} règles candidates).{' '}
          <button type="button" className="lien-bouton" onClick={() => c.setModeEssai(true)}>
            Activer le mode d’essai
          </button>
        </div>
      )}

      {!saisi ? (
        <div className="etat-vide">
          <p>Saisir un âge ou ajouter une condition, un milieu ou une situation pour afficher les passages du PIQ à examiner.</p>
          <p>
            On peut aussi <Link to="/recherche">chercher directement dans le PIQ</Link> ou ouvrir une fiche sans saisir de profil.
          </p>
        </div>
      ) : (
        <>
          <Filtres resultat={resultat} />
          <p className="compte" aria-live="polite" aria-atomic="true">
            {visibles.length === total
              ? `${total} produit(s) : ${parNiveau('indication').length} avec indication correspondant aux critères, ${parNiveau('a_preciser').length} à préciser, ${parNiveau('piste').length} à consulter.`
              : `${visibles.length} produit(s) affiché(s) sur ${total} avec les filtres de lecture.`}
          </p>

          <VaccinationDeBase pistes={resultat.vaccinationDeBase} profil={profil} />

          {total === 0 && resultat.vaccinationDeBase.length === 0 && (
            <div className="etat-vide" role="status">
              <p>
                <strong>Aucun passage trouvé avec ces critères.</strong> Cela ne signifie pas qu’aucun vaccin n’est indiqué : les
                tableaux et règles importés ne couvrent pas toutes les situations.
              </p>
              <ul>
                <li>
                  <Link to="/recherche" onClick={() => c.setRecherche({ texte: Object.keys(profil.concepts).map((id) => voc.libelle(id)).join(' '), elargie: true })}>
                    Élargir : rechercher ces termes dans le texte du PIQ
                  </Link>
                </li>
                <li>
                  <LienOfficiel href="https://msss.gouv.qc.ca/professionnels/vaccination/piq-calendriers-de-vaccination/">Calendriers de vaccination</LienOfficiel>
                </li>
                <li>
                  <Link to="/couverture">Voir la couverture des données de cette édition</Link>
                </li>
              </ul>
            </div>
          )}
          {total > 0 && visibles.length === 0 && (
            <div className="etat-vide" role="status">
              <p>Aucun résultat avec ces filtres de lecture. Le profil est conservé.</p>
              <button type="button" className="bouton" onClick={() => c.setFiltres({ natures: [], niveaux: [], codes: [] })}>
                Effacer les filtres de lecture
              </button>
            </div>
          )}

          {(['indication', 'a_preciser', 'piste'] as const).map((n) => {
            const liste = parNiveau(n);
            if (!liste.length) return null;
            return (
              <section key={n} className={`groupe-niveau niveau-${n}`} aria-labelledby={`niveau-${n}`}>
                <h3 id={`niveau-${n}`}>
                  {LIBELLES_NIVEAU[n]} <span className="compte-groupe">({liste.length})</span>
                </h3>
                {n === 'piste' && (
                  <p className="aide">
                    Le calendrier ou un tableau transversal associe ces produits à l’âge ou à la condition sélectionnée. Lire les
                    lignes de la fiche pour l’indication et son code.
                  </p>
                )}
                {liste.map((p) => (
                  <CarteProduit key={p.fiche.id} resultat={p} voc={voc} />
                ))}
              </section>
            );
          })}
          <Legende edition={donnees.edition} />
          <p className="rappel">
            Outil de recherche documentaire. Une indication documentée ne suffit pas à déterminer qu’une dose est due aujourd’hui :
            vérifier l’historique vaccinal, les intervalles, les contre-indications et les précautions dans le PIQ. Le clinicien prend
            la décision.
          </p>
        </>
      )}
    </section>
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
  return (
    <details className="filtres" open={actifs > 0}>
      <summary>Filtres de lecture{actifs ? ` (${actifs} actif${actifs > 1 ? 's' : ''})` : ''} — modifient l’affichage seulement</summary>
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
          {(['indication', 'a_preciser', 'piste'] as const).map((n) => (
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
            </label>
          ))}
          <p className="aide">Un produit peut porter plusieurs codes; vérifier la ligne visée.</p>
        </fieldset>
      </div>
      {actifs > 0 && (
        <button type="button" className="bouton secondaire petit" onClick={() => c.setFiltres({ natures: [], niveaux: [], codes: [] })}>
          Effacer les filtres de lecture
        </button>
      )}
    </details>
  );
}

function VaccinationDeBase({ pistes, profil }: { pistes: Piste[]; profil: Profil }) {
  const calendriers = calendriersSelonAge(profil);
  if (!pistes.length && !calendriers.length) return null;
  const lignes = [...new Map(pistes.map((p) => [p.ligne_id, p])).values()];
  return (
    <section className="carte vaccination-base" aria-labelledby="titre-base">
      <h3 id="titre-base">Vaccination de base et calendriers</h3>
      {lignes.length > 0 && (
        <ul>
          {lignes.map((p) => (
            <li key={p.ligne_id}>
              <span className="badge niveau-piste">À consulter pour ce profil</span> {p.origine === 'calendrier' ? 'Calendrier régulier' : 'Tableau des populations'} —{' '}
              <strong>{p.libelle_ligne}</strong> : « Vaccination de base ». Motif : {p.motif}.
            </li>
          ))}
        </ul>
      )}
      <p>Le statut vaccinal s’évalue antigène par antigène. Selon l’âge saisi, consulter :</p>
      <ul>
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
          <LienOfficiel href="https://msss.gouv.qc.ca/professionnels/vaccination/piq-calendriers-de-vaccination/personnes-qui-ne-peuvent-pas-prouver-leur-statut-vaccinal/">
            Personnes qui ne peuvent pas prouver leur statut vaccinal
          </LienOfficiel>
        </li>
      </ul>
    </section>
  );
}

export function CarteProduit({ resultat, voc, detail = false }: { resultat: ResultatProduit; voc: Vocabulaire; detail?: boolean }) {
  const { fiche, pistes, evaluations } = resultat;
  const evaluees = new Set(evaluations.map((e) => e.indication.id));
  const pertinentes = evaluations.filter((e) => e.etat !== 'non_applicable');
  const nonApplicables = evaluations.filter((e) => e.etat === 'non_applicable');
  const autres = fiche.indications.filter((i) => !evaluees.has(i.id));
  return (
    <article className={`carte carte-produit niveau-${resultat.niveau}`} aria-labelledby={`produit-${fiche.id}`}>
      <header>
        <h4 id={`produit-${fiche.id}`}>
          <span className="sigle">{fiche.sigle}</span>
          <span className="titre-fiche"> — {fiche.titre.split(' : ').slice(1).join(' : ')}</span>
        </h4>
        <div className="meta">
          <BadgeNature nature={fiche.nature} />
          {(pistes.length > 0 || evaluations.length > 0) && (
            <span className={`badge niveau niveau-${resultat.niveau}`}>{LIBELLES_NIVEAU[resultat.niveau]}</span>
          )}
          <span className="date">Fiche mise à jour le {fiche.mise_a_jour_affichee}</span>
        </div>
      </header>

      {pistes.length > 0 && (
        <section className="pourquoi">
          <h5>Pourquoi ce produit ressort</h5>
          <ul>
            {pistes.map((p, i) => (
              <LignePiste key={i} piste={p} voc={voc} ficheId={fiche.id} />
            ))}
          </ul>
        </section>
      )}

      <section className="indications">
        <h5>Lignes d’indication de la fiche ({fiche.indications.length})</h5>
        {pertinentes.length > 0 && (
          <ul>
            {pertinentes.map((e) => (
              <LigneIndication key={e.regle.id} indication={e.indication} evaluation={e} voc={voc} />
            ))}
          </ul>
        )}
        {(nonApplicables.length > 0 || autres.length > 0) && (
          <details open={detail}>
            <summary>
              {pertinentes.length ? 'Autres lignes de la fiche' : 'Lignes de la fiche'} ({nonApplicables.length + autres.length})
              {nonApplicables.length > 0 && ` — dont ${nonApplicables.length} dont les critères ne sont pas remplis`}
            </summary>
            <ul>
              {nonApplicables.map((e) => (
                <LigneIndication key={e.regle.id} indication={e.indication} evaluation={e} voc={voc} />
              ))}
              {autres.map((i) => (
                <LigneIndication key={i.id} indication={i} voc={voc} />
              ))}
            </ul>
          </details>
        )}
      </section>

      <footer className="actions">
        <LienOfficiel href={fiche.url_indications}>Ouvrir la rubrique officielle « Indications »</LienOfficiel>
        {!detail && <Link to={`/fiches/${fiche.id}`}>Afficher le passage local (tableau, notes, paragraphes)</Link>}
      </footer>
    </article>
  );
}

function LignePiste({ piste, voc, ficheId }: { piste: Piste; voc: Vocabulaire; ficheId: string }) {
  const tableau =
    piste.origine === 'calendrier'
      ? 'Calendrier régulier'
      : piste.origine === 'conditions'
        ? 'Conditions médicales'
        : 'Milieux ou habitudes de vie';
  const q = piste.qualificatif;
  return (
    <li className="piste">
      <p>
        <span className="badge niveau-piste">À consulter pour ce profil</span> {tableau} › <strong>{piste.libelle_ligne}</strong> :
        « {piste.produit.texte_source} »
      </p>
      <p className="motif">Motif : {piste.motif}.</p>
      {q && piste.produit.precision && (
        <div className={`qualificatif qualif-${q.valeur}`}>
          {q.valeur === 'vrai' && <p>✓ Précision du tableau remplie selon les réponses : « {piste.produit.precision} ».</p>}
          {q.valeur === 'faux' && (
            <p>✗ Selon les réponses, la précision du tableau n’est pas remplie : « {piste.produit.precision} ». D’autres lignes peuvent viser ce produit.</p>
          )}
          {q.valeur === 'inconnu' && (
            <>
              <p>
                <strong>À préciser</strong> — le tableau précise : « {piste.produit.precision} ». Aucun statut n’est attribué à partir de la
                seule case cochée.
              </p>
              <Manquants criteres={q.manquants} voc={voc} contexte={`${ficheId}-${piste.ligne_id}`} />
            </>
          )}
        </div>
      )}
      {q && !piste.produit.precision && q.valeur === 'inconnu' && <Manquants criteres={q.manquants} voc={voc} contexte={`${ficheId}-${piste.ligne_id}`} />}
      <p className="source">
        Source : <LienOfficiel href={piste.source_url}>{tableau}</LienOfficiel> (mis à jour le {piste.mise_a_jour_affichee})
      </p>
    </li>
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

const MENTION_PROGRAMME = /programme|fédéral|temporaire|campagne|saison|employeur|jusqu’au|jusqu'au/i;

export function LigneIndication({ indication: i, evaluation: e, voc }: { indication: Fiche['indications'][number]; evaluation?: EvaluationRegle; voc: Vocabulaire }) {
  return (
    <li className={`ligne-indication ${e ? `etat-${e.etat}` : ''}`}>
      <div className="entete-ligne">
        <BadgeCode indication={i} />
        <span className="repere">Ligne {i.repere}</span>
        {i.sous_section && <span className="sous-section">{i.sous_section}</span>}
        {e && (
          <span className={`badge etat etat-${e.etat}`}>
            {LIBELLES_ETAT[e.etat]}
            {e.mode_essai && ' — règle candidate (mode d’essai)'}
          </span>
        )}
        {!e && <span className="badge etat etat-aucune">Aucune règle structurée : lire le texte</span>}
      </div>
      <TexteSource texte={i.texte} />
      {i.code_piq === 'À clarifier' && (
        <p className="avertissement">
          Le pictogramme et son libellé accessible divergent dans la source. Aucun code n’est attribué : vérifier sur la{' '}
          <LienOfficiel href={i.source_url}>page officielle</LienOfficiel>.
        </p>
      )}
      <p className="payeur">
        {i.code_piq === 'G' && 'Gratuité : indication soutenue financièrement par le MSSS (PQI) selon la légende. '}
        {(i.code_piq === 'R' || i.code_piq === 'A') &&
          'Gratuité : non soutenue financièrement par le MSSS pour cette indication; un autre payeur est possible (non documenté dans ce passage). '}
        {MENTION_PROGRAMME.test(i.texte) && 'Le texte mentionne un programme, une période ou une saison : lire le libellé exact. '}
      </p>
      {e && (e.satisfaits.length > 0 || e.manquants.length > 0 || e.contraires.length > 0) && (
        <div className="criteres">
          {e.satisfaits.length > 0 && (
            <div>
              <h6>Critères concordants</h6>
              <ul>
                {e.satisfaits.map((s, k) => (
                  <li key={k} className="crit-vrai">
                    <span aria-hidden="true">✓ </span>
                    {s.libelle}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {e.manquants.length > 0 && (
            <div>
              <h6>Données manquantes</h6>
              <Manquants criteres={e.manquants} voc={voc} contexte={e.regle.id} />
            </div>
          )}
          {e.contraires.length > 0 && (
            <div>
              <h6>Critères non remplis</h6>
              <ul>
                {e.contraires.map((s, k) => (
                  <li key={k} className="crit-faux">
                    <span aria-hidden="true">✗ </span>
                    Cette ligne exige : {s.libelle.replace(/^Exclusion : /, 'absence de ')}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {(e.regle.exceptions?.length ?? 0) > 0 && (
            <p className="exceptions">Exceptions encodées : {e.regle.exceptions!.map((x) => x.libelle).join(' · ')}</p>
          )}
        </div>
      )}
      {e && (
        <details className="regle-detail">
          <summary>Règle {e.regle.id} — état de validation : {e.regle.validation.etat === 'candidate' ? 'candidate à la révision clinique' : e.regle.validation.etat}</summary>
          <p>{e.regle.resume}</p>
          <p>
            Rédigée par {e.regle.validation.redige_par} le {e.regle.validation.redige_le}.{' '}
            {e.regle.validation.revise_par ? `Révisée par ${e.regle.validation.revise_par} le ${e.regle.validation.revise_le}.` : 'Aucune révision clinique.'}
          </p>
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
        </details>
      )}
      <p className="source">
        Source : <LienOfficiel href={i.source_url}>fiche officielle, rubrique Indications</LienOfficiel> — ligne {i.repere}, mise à jour
        affichée {i.mise_a_jour_affichee}
      </p>
    </li>
  );
}
