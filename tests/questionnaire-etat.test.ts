// @vitest-environment jsdom
/**
 * État de la consultation (plan v5) : réponses groupées, réponses déduites, étapes, vaccins reçus.
 * Tout reste en mémoire : rien dans l’URL, le stockage du navigateur ou la console.
 */
import { createElement, type ReactNode } from 'react';
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FournisseurConsultation, useConsultation } from '../src/etat/consultation';

const wrapper = ({ children }: { children: ReactNode }) => createElement(FournisseurConsultation, null, children);

function monter() {
  let rendus = 0;
  const h = renderHook(
    () => {
      rendus++;
      return useConsultation();
    },
    { wrapper },
  );
  return { ...h, rendus: () => rendus };
}

afterEach(() => vi.restoreAllMocks());

describe('État de la consultation : questionnaire et vaccins reçus', () => {
  it('appliquerReponses : plusieurs réponses en un seul rendu, sans toucher aux autres', () => {
    const { result, rendus } = monter();
    act(() => result.current.setConcept('grossesse', 'present'));
    const avant = rendus();
    act(() => result.current.appliquerReponses({ immunodepression: 'absent', maladie_chronique: 'absent', voyage_prevu: 'absent' }));
    expect(rendus() - avant).toBe(1);
    expect(result.current.profil.concepts).toEqual({ grossesse: 'present', immunodepression: 'absent', maladie_chronique: 'absent', voyage_prevu: 'absent' });
    // null retire une réponse.
    act(() => result.current.appliquerReponses({ voyage_prevu: null }));
    expect(result.current.profil.concepts.voyage_prevu).toBeUndefined();
  });

  it('équivaut à setConcept appelé une réponse à la fois', () => {
    const a = monter();
    const b = monter();
    const reponses = { grossesse: 'present', travailleur_sante: 'present', immunodepression: 'absent', diabete: 'inconnu' } as const;
    act(() => a.result.current.appliquerReponses(reponses));
    for (const [k, v] of Object.entries(reponses)) act(() => b.result.current.setConcept(k, v));
    expect(a.result.current.profil).toEqual(b.result.current.profil);
  });

  it('réponses déduites : retirées quand l’âge change, remplacées par une réponse donnée', () => {
    const { result } = monter();
    act(() => result.current.setAge({ valeur: 30, unite: 'ans' }));
    act(() => result.current.appliquerReponses({ eleve_4e_primaire: 'absent', mere_hepatite_b: 'absent' }, { deduites: true }));
    act(() => result.current.setConcept('grossesse', 'present'));
    expect(result.current.deduites).toEqual({ eleve_4e_primaire: 'absent', mere_hepatite_b: 'absent' });
    // Une réponse donnée à la main l’emporte sur la déduction.
    act(() => result.current.setConcept('mere_hepatite_b', 'absent'));
    expect(result.current.deduites).toEqual({ eleve_4e_primaire: 'absent' });
    act(() => result.current.setAge({ valeur: 9 }));
    expect(result.current.profil.concepts).toEqual({ grossesse: 'present', mere_hepatite_b: 'absent' });
    expect(result.current.deduites).toEqual({});
  });

  it('étape, vaccins reçus et historique : en mémoire, remis à zéro par « Nouveau profil »', () => {
    const { result } = monter();
    expect(result.current.etape).toBe('profil');
    expect(result.current.recus).toEqual({});
    expect(result.current.historiqueInconnu).toBe(false);
    act(() => {
      result.current.setEtape('questions');
      result.current.setRecu('dcat-dt', { doses: 1, derniere: '2026-10-01' });
      result.current.setRecu('inf-injectable', { doses: null, derniere: null, complet: true });
      result.current.setHistoriqueInconnu(true);
      result.current.setConcept('grossesse', 'present');
    });
    expect(result.current.etape).toBe('questions');
    expect(result.current.recus).toEqual({
      'dcat-dt': { doses: 1, derniere: '2026-10-01' },
      'inf-injectable': { doses: null, derniere: null, complet: true },
    });
    act(() => result.current.setRecu('inf-injectable', null));
    expect(Object.keys(result.current.recus)).toEqual(['dcat-dt']);
    act(() => result.current.nouveauProfil());
    expect(result.current.etape).toBe('profil');
    expect(result.current.recus).toEqual({});
    expect(result.current.historiqueInconnu).toBe(false);
    expect(result.current.profil.concepts).toEqual({});
    expect(result.current.deduites).toEqual({});
  });

  it('profil fictif : nouvelle personne, vaccins reçus effacés', () => {
    const { result } = monter();
    act(() => result.current.setRecu('hb', { doses: 2, derniere: null }));
    act(() => result.current.chargerDemo('Démo', { age: { mode: 'age', valeur: 67, unite: 'ans', date_naissance: null }, concepts: {} }));
    expect(result.current.recus).toEqual({});
    expect(result.current.profil.age.valeur).toBe(67);
  });

  it('confidentialité : rien dans l’URL, le stockage du navigateur ou la console', () => {
    const journaux = [vi.spyOn(console, 'log'), vi.spyOn(console, 'info'), vi.spyOn(console, 'warn'), vi.spyOn(console, 'debug')];
    const url = window.location.href;
    const { result } = monter();
    act(() => {
      result.current.setAge({ valeur: 30, unite: 'ans' });
      result.current.appliquerReponses({ grossesse: 'present', vih: 'present' });
      result.current.setRecu('dcat-dt', { doses: 1, derniere: '2026-10-01' });
      result.current.setHistoriqueInconnu(true);
      result.current.setEtape('resultat');
    });
    expect(window.location.href).toBe(url);
    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);
    expect(document.cookie).toBe('');
    for (const j of journaux) expect(j).not.toHaveBeenCalled();
  });
});
