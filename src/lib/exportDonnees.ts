// Export des données en fichiers CSV lisibles par Excel, LibreOffice ou
// Google Sheets : point-virgule comme séparateur et virgule décimale (réglages
// français), marque UTF-8 au début pour que les accents s'affichent.

type Valeur = string | number | boolean | null | undefined;

function cellule(v: Valeur): string {
  if (v === null || v === undefined) return '';
  const texte = typeof v === 'number' ? String(v).replace('.', ',') : String(v);
  return /[;"\n\r]/.test(texte) ? `"${texte.replace(/"/g, '""')}"` : texte;
}

export function versCsv(entetes: string[], lignes: Valeur[][]): string {
  return '﻿' + [entetes, ...lignes].map(l => l.map(cellule).join(';')).join('\r\n');
}

export function telecharger(nomFichier: string, contenu: string): void {
  const url = URL.createObjectURL(new Blob([contenu], { type: 'text/csv;charset=utf-8' }));
  const lien = document.createElement('a');
  lien.href = url;
  lien.download = nomFichier;
  document.body.appendChild(lien);
  lien.click();
  lien.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

interface Perf {
  training_date: string; exercise_name: string; weight_kg: number | null; sets_reps: string | null;
  notes?: string | null; sets_data?: { series?: { kg: number | null; reps?: number | null; ressenti?: string }[]; allegee?: boolean } | null;
}

/** Une ligne par série quand le détail existe (séance guidée), sinon une
 * ligne par exercice. */
export function csvSeances(perfs: Perf[]): string {
  const lignes: Valeur[][] = [];
  for (const p of perfs) {
    const series = p.sets_data?.series ?? [];
    if (series.length) {
      series.forEach((x, i) => lignes.push([p.training_date, p.exercise_name, i + 1, x.kg, x.reps, x.ressenti, p.sets_data?.allegee ? 'oui' : '', p.notes]));
    } else {
      lignes.push([p.training_date, p.exercise_name, '', p.weight_kg, p.sets_reps, '', '', p.notes]);
    }
  }
  return versCsv(['Date', 'Exercice', 'Série', 'Charge (kg)', 'Répétitions', 'Ressenti', 'Allégée', 'Notes'], lignes);
}

/** Toutes les colonnes d'une table, sauf les identifiants techniques. */
export function csvTable(rows: Record<string, Valeur>[]): string {
  const colonnes = [...new Set(rows.flatMap(r => Object.keys(r)))].filter(c => c !== 'id' && c !== 'user_id');
  return versCsv(colonnes, rows.map(r => colonnes.map(c => r[c])));
}
