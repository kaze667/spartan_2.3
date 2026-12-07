// Adresse d'un fichier du dossier public, valable à la racine d'un domaine
// comme dans un sous-dossier (GitHub Pages : pseudo.github.io/depot/).
// Absolue (avec le domaine) pour les usages qui n'acceptent pas les chemins
// relatifs : notifications, génération du PDF.
export function cheminPublic(fichier: string): string {
  const base = import.meta.env.BASE_URL || './';
  if (typeof document === 'undefined') return base + fichier;
  return new URL(base + fichier, document.baseURI).href;
}

export const LOGO = 'IMG_1246.png';
