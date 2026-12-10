import { useEffect } from 'react';

// Garde l'écran allumé tant que `actif` est vrai (séance guidée en cours).
// Sans ça, le téléphone se met en veille pendant un repos de deux minutes
// et il faut le déverrouiller entre chaque série.
//
// Le navigateur relâche le verrou dès que la page passe en arrière-plan :
// on le redemande quand elle redevient visible. Les navigateurs qui ne
// connaissent pas l'API (anciens Safari) ignorent simplement l'appel.

type Verrou = { release: () => Promise<void>; released?: boolean };
type NavigateurAvecVerrou = Navigator & { wakeLock?: { request: (type: 'screen') => Promise<Verrou> } };

export function useEcranAllume(actif: boolean): void {
  useEffect(() => {
    if (!actif || typeof navigator === 'undefined') return;
    const nav = navigator as NavigateurAvecVerrou;
    if (!nav.wakeLock) return;

    let verrou: Verrou | null = null;
    let fini = false;

    const demander = async () => {
      if (fini || document.visibilityState !== 'visible') return;
      try {
        verrou = await nav.wakeLock!.request('screen');
        if (fini) await verrou.release().catch(() => {});
      } catch {
        // Refusé (économie d'énergie, onglet caché...) : rien à faire.
      }
    };
    const auRetour = () => {
      if (document.visibilityState === 'visible' && (!verrou || verrou.released)) void demander();
    };

    void demander();
    document.addEventListener('visibilitychange', auRetour);
    return () => {
      fini = true;
      document.removeEventListener('visibilitychange', auRetour);
      if (verrou && !verrou.released) void verrou.release().catch(() => {});
    };
  }, [actif]);
}
