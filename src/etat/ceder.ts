/**
 * Cède la main au navigateur entre deux tranches de travail (saisie, rendu et événements passent
 * avant). Utilise `scheduler.yield()` quand il existe, sinon un message (plus réactif que setTimeout,
 * qui est bridé à 4 ms après quelques imbrications).
 */
type AvecScheduler = { scheduler?: { yield?: () => Promise<void> } };

let canal: MessageChannel | null = null;
const enAttente: (() => void)[] = [];

export function ceder(): Promise<void> {
  const s = (globalThis as AvecScheduler).scheduler;
  if (typeof s?.yield === 'function') return s.yield();
  if (typeof MessageChannel === 'undefined') return new Promise((r) => setTimeout(r, 0));
  if (!canal) {
    canal = new MessageChannel();
    canal.port1.onmessage = () => enAttente.shift()?.();
  }
  return new Promise((r) => {
    enAttente.push(r);
    canal!.port2.postMessage(null);
  });
}
