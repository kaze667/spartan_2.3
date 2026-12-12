// Taille du texte de l'appli, pour lire l'écran de loin pendant une série.
// Un zoom sur toute la page plutôt qu'une taille de police : beaucoup de
// chiffres de l'interface ont une taille fixe en pixels, le zoom agrandit
// tout et la mise en page se réorganise comme sur un écran plus petit.

export type TailleTexte = 'normale' | 'grande' | 'tres_grande';

export const TAILLES: { v: TailleTexte; label: string; zoom: number }[] = [
  { v: 'normale', label: 'Normale', zoom: 1 },
  { v: 'grande', label: 'Grande', zoom: 1.15 },
  { v: 'tres_grande', label: 'Très grande', zoom: 1.3 },
];

const CLE = 'spartan_taille_texte';

export function lireTailleTexte(): TailleTexte {
  try {
    const v = localStorage.getItem(CLE);
    return TAILLES.some(t => t.v === v) ? (v as TailleTexte) : 'normale';
  } catch { return 'normale'; }
}

export function appliquerTailleTexte(t: TailleTexte = lireTailleTexte()): void {
  const zoom = TAILLES.find(x => x.v === t)?.zoom ?? 1;
  if (zoom === 1) document.body.style.removeProperty('zoom');
  else document.body.style.setProperty('zoom', String(zoom));
}

export function changerTailleTexte(t: TailleTexte): void {
  try { localStorage.setItem(CLE, t); } catch { /* navigation privée */ }
  appliquerTailleTexte(t);
}
