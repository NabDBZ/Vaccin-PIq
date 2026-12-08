import { Link } from 'react-router-dom';
import { useDonnees } from '../etat/donnees';
import { Legende, LienOfficiel, Reglette, Surtitre } from '../composants/communs';
import { Icone } from '../composants/icones/Icone';
import { libelleBornes } from '../moteur/age';
import type { Expr } from '../contrat/types';

function decrire(e: Expr, libelle: (id: string) => string): string {
  if ('tous' in e) return e.tous.map((x) => decrire(x, libelle)).join(' ET ');
  if ('un_parmi' in e) return `(${e.un_parmi.map((x) => decrire(x, libelle)).join(' OU ')})`;
  if ('non' in e) return `NON ${decrire(e.non, libelle)}`;
  if ('age' in e) return libelleBornes(e.age.min, e.age.max);
  return libelle(e.concept);
}

export function PageCouverture() {
  const { donnees, corpus } = useDonnees();
  if (!donnees) return null;
  const { edition, regles } = donnees;
  const t = edition.totaux;
  const lib = (id: string) => regles.concepts.find((c) => c.id === id)?.libelle ?? id;
  const chapitres = corpus
    ? [...corpus.pages.reduce((m, p) => m.set(p.chapitre_libelle, [...(m.get(p.chapitre_libelle) ?? []), p]), new Map<string, typeof corpus.pages>())]
    : [];
  const fichesAvecRegles = new Set(regles.regles.map((r) => r.indication.split('#')[0]));
  const validees = regles.regles.filter((r) => r.validation.etat === 'validee').length;
  const nf = (n: number) => n.toLocaleString('fr-CA');
  const tuiles: { valeur: number; libelle: string; detail: string }[] = [
    { valeur: t.lignes_indication, libelle: 'lignes d’indication', detail: `sur ${t.fiches_indications} fiches` },
    { valeur: t.fiches_indications, libelle: 'fiches', detail: 'avec section «\u00a0Indications\u00a0»' },
    { valeur: t.regles, libelle: 'règles structurées', detail: validees ? `${validees} validée(s)` : 'toutes candidates' },
    { valeur: t.passages, libelle: 'passages indexés', detail: `${nf(t.pages)} adresses du portail` },
    { valeur: t.feuillets, libelle: 'feuillets', detail: 'pour la personne à vacciner' },
    { valeur: t.calendrier_regulier + t.conditions_medicales + t.milieux_habitudes, libelle: 'lignes de tableaux', detail: 'calendrier, conditions, milieux' },
  ];
  const codes: [string, string][] = [
    ['G', 'Gratuite'],
    ['R', 'Recommandée'],
    ['A', 'Autorisée'],
    ['À clarifier', 'Code à clarifier'],
  ];
  return (
    <div className="page-couverture">
      <header className="entete-section">
        <Surtitre>Données de l’outil</Surtitre>
        <h1>Couverture et versions des données</h1>
        <p className="chapeau">
          Édition locale <strong>{edition.id}</strong>, corpus collecté le {edition.date_collecte}. Ce que l’outil contient, ce qu’il ne
          couvre pas et l’état de validation des règles.
        </p>
      </header>
      <ul className="tuiles-chiffres" aria-label="Chiffres clés de l’édition">
        {tuiles.map((x, k) => (
          <li key={x.libelle} className="tuile-chiffre">
            <span className="tuile-numero" aria-hidden="true">
              {String(k + 1).padStart(2, '0')}
            </span>
            <span className="chiffre">{nf(x.valeur)}</span>
            <span className="chiffre-libelle">{x.libelle}</span>
            <span className="chiffre-detail">{x.detail}</span>
          </li>
        ))}
      </ul>
      <Reglette />
      <div className="repartition-codes">
        <span className="repartition-titre">Lignes par code :</span>
        <ul>
          {codes.map(([c, l]) =>
            t.codes[c] ? (
              <li key={c}>
                {c === 'À clarifier' ? (
                  <span className="badge code code-clarifier">{l}</span>
                ) : (
                  <span className={`badge code code-${c}`}>
                    <span className="lettre" aria-hidden="true">
                      {c}
                    </span>
                    {l}
                  </span>
                )}{' '}
                <strong className="nb-code">{t.codes[c]}</strong>
              </li>
            ) : null,
          )}
        </ul>
      </div>
      <section>
        <Surtitre numero="01">Édition</Surtitre>
        <h2>Édition locale</h2>
        <dl className="grille-dl">
          <dt>Identifiant de l’édition</dt>
          <dd>{edition.id}</dd>
          <dt>Date de collecte du corpus</dt>
          <dd>{edition.date_collecte}</dd>
          <dt>Copie officielle hors ligne utilisée en contrôle</dt>
          <dd>{edition.date_miroir_officiel}</dd>
          <dt>Import exécuté le</dt>
          <dd>{edition.genere_le.slice(0, 19).replace('T', ' ')} (UTC)</dd>
        </dl>
        <p className="aide">
          La date de collecte identifie l’instantané. Chaque fiche affiche aussi sa propre date de mise à jour publiée par le PIQ : ce
          sont deux informations distinctes.
        </p>
      </section>
      <section>
        <Surtitre numero="02">Import</Surtitre>
        <h2>Ce qui est importé</h2>
        <div className="zone-tableau">
        <table className="table-couverture">
          <thead>
            <tr>
              <th scope="col">Unité</th>
              <th scope="col">Nombre</th>
              <th scope="col">Usage dans l’outil</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Lignes d’indication (sections « Indications »)</td>
              <td>
                {t.lignes_indication} sur {t.fiches_indications} fiches — {Object.entries(t.codes).map(([k, v]) => `${v} ${k}`).join(', ')}
              </td>
              <td>Affichées par produit avec leur code tel qu’il figure dans la source.</td>
            </tr>
            <tr>
              <td>Calendrier régulier</td>
              <td>{t.calendrier_regulier} entrées</td>
              <td>Niveau « À consulter pour ce profil » (fenêtres d’âge candidates).</td>
            </tr>
            <tr>
              <td>Conditions médicales</td>
              <td>{t.conditions_medicales} lignes</td>
              <td>Niveau « À consulter pour ce profil ».</td>
            </tr>
            <tr>
              <td>Milieux ou habitudes de vie</td>
              <td>{t.milieux_habitudes} lignes</td>
              <td>Niveau « À consulter pour ce profil ».</td>
            </tr>
            <tr>
              <td>Pages du portail inventoriées</td>
              <td>
                {t.pages} adresses, {t.passages} passages indexés
              </td>
              <td>Recherche documentaire (fiches courantes, bulletins historiques, bibliographie).</td>
            </tr>
            <tr>
              <td>Publications associées (feuillets)</td>
              <td>{t.feuillets}</td>
              <td>Recherche documentaire, lien vers le PDF officiel.</td>
            </tr>
            <tr>
              <td>Règles d’indication structurées</td>
              <td>
                {t.regles} règles sur {fichesAvecRegles.size} fiches — {regles.regles.filter((r) => r.validation.etat === 'validee').length} validée(s)
              </td>
              <td>Niveau « Indication correspondant aux critères », exercé en mode d’essai tant qu’aucune règle n’est validée.</td>
            </tr>
          </tbody>
        </table>
        </div>
        <p className="avis avis-info">
          <Icone nom="info" taille={20} className="avis-icone" />
          <span>
          Non couverts par les règles : algorithmes de postexposition (images et outils interactifs), historique des doses et
          intervalles, contre-indications et précautions, exigences des pays pour les voyageurs, campagnes saisonnières en dehors du
          texte des fiches. Ces passages restent accessibles par la recherche documentaire et les liens officiels.
          </span>
        </p>
      </section>

      <section>
        <Surtitre numero="03">Validation</Surtitre>
        <h2>Règles et pistes : état de validation</h2>
        <p>
          Toutes les règles et pistes ont été rédigées pendant le développement de cette première version : elles sont{' '}
          <strong>candidates à la révision clinique</strong>. Une règle dont le texte source change à une nouvelle édition est suspendue
          automatiquement.
        </p>
        <details className="depliant">
          <summary>Règles d’indication ({regles.regles.length})</summary>
          <div className="zone-tableau">
          <table className="table-regles">
            <thead>
              <tr>
                <th scope="col">Règle</th>
                <th scope="col">Ligne visée</th>
                <th scope="col">Critères encodés</th>
                <th scope="col">État</th>
              </tr>
            </thead>
            <tbody>
              {regles.regles.map((r) => (
                <tr key={r.id}>
                  <td>
                    <code>{r.id}</code>
                  </td>
                  <td>
                    <Link to={`/fiches/${r.indication.split('#')[0]}`}>{r.indication}</Link>
                  </td>
                  <td>
                    {decrire(r.applicabilite, lib)}
                    {r.exceptions?.length ? ` — sauf : ${r.exceptions.map((x) => x.libelle).join(' ; ')}` : ''}
                  </td>
                  <td>
                    <span className={`badge etat-validation ${r.source_modifiee ? 'suspendue' : r.validation.etat}`}>
                      {r.validation.etat}
                      {r.source_modifiee ? ' — suspendue (source modifiée)' : ''}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </details>
        <details className="depliant">
          <summary>Fenêtres du calendrier régulier ({regles.fenetres_calendrier.length}) et qualificatifs des tableaux ({regles.qualificatifs.length})</summary>
          <ul>
            {regles.fenetres_calendrier.map((f) => (
              <li key={f.ligne}>
                {f.ligne} — {f.libelle} — {f.validation.etat}
              </li>
            ))}
            {regles.qualificatifs.map((q) => (
              <li key={q.ligne + q.sigle}>
                {q.ligne} / {q.sigle} — {decrire(q.condition, lib)} — {q.validation.etat}
              </li>
            ))}
          </ul>
        </details>
      </section>

      {chapitres.length > 0 && (
        <section>
          <Surtitre numero="04">Corpus</Surtitre>
          <h2>Corpus documentaire par chapitre</h2>
          <div className="zone-tableau">
          <table>
            <thead>
              <tr>
                <th scope="col">Chapitre</th>
                <th scope="col">Adresses</th>
                <th scope="col">Lien officiel</th>
              </tr>
            </thead>
            <tbody>
              {chapitres.map(([c, ps]) => (
                <tr key={c}>
                  <td>{c}</td>
                  <td className="nombre">{ps.length}</td>
                  <td>
                    {ps[0].categorie !== 'feuillet' ? (
                      <LienOfficiel href={`https://msss.gouv.qc.ca/professionnels/vaccination/${ps[0].chapitre}/`}>chapitre</LienOfficiel>
                    ) : (
                      <LienOfficiel href="https://publications.msss.gouv.qc.ca/msss/document-002057/">catalogue</LienOfficiel>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </section>
      )}

      <section>
        <Surtitre numero="05">Empreintes</Surtitre>
        <h2>Empreintes des fichiers d’entrée</h2>
        <details className="depliant">
          <summary>SHA-256 ({Object.keys(edition.empreintes_entrees).length} fichiers)</summary>
          <ul className="empreintes">
            {Object.entries(edition.empreintes_entrees).map(([k, v]) => (
              <li key={k}>
                <code>{k}</code> — <code>{v.slice(0, 16)}…</code>
              </li>
            ))}
          </ul>
        </details>
      </section>
      <Legende edition={edition} ouverte />
      <section>
        <Surtitre numero="06">Provenance</Surtitre>
        <h2>Provenance et reproduction</h2>
        <p>
          Source : Gouvernement du Québec, <cite>Protocole d’immunisation du Québec</cite> (PIQ), adresses et dates de mise à jour indiquées
          pour chaque passage. Avant toute diffusion sur une plateforme partagée, vérifier les{' '}
          <LienOfficiel href="https://msss.gouv.qc.ca/professionnels/vaccination/piq-informations-generales/mentions-legales-et-credits/">
            mentions légales et conditions de reproduction
          </LienOfficiel>
          . Cet outil n’est pas un produit du Ministère.
        </p>
      </section>
    </div>
  );
}
