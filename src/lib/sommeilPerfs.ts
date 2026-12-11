import { ajouterJours } from './dates';
import { maxEstime, type PerfBilan } from './bilanSemaine';
import type { NuitSommeil } from './sommeil';

// Lien entre la nuit d'avant et les charges du jour.
//
// Pour chaque exercice fait ce jour-là, on compare le max estimé de la
// séance au meilleur max estimé du même exercice sur les 60 jours d'avant :
// 100 % veut dire « à ton niveau », 95 % « 5 % en dessous ». Les séances
// allégées et les premières fois ne comptent pas. Puis on compare la
// moyenne après une nuit courte (moins que le besoin moins 1 h) à la
// moyenne après une nuit suffisante. Il faut au moins 4 séances de chaque
// côté pour afficher un résultat.

export interface LienSommeilPerfs {
  ecartPct: number;
  seancesCourtes: number;
  seancesBonnes: number;
}

function maxSeance(p: PerfBilan): number {
  const series = (p.sets_data?.series ?? []).filter(x => x.kg && typeof x.reps === 'number');
  if (series.length) return Math.max(...series.map(x => maxEstime(x.kg as number, x.reps)));
  return 0;
}

export function lienSommeilPerfs(nuits: NuitSommeil[], perfs: PerfBilan[], besoin: number): LienSommeilPerfs | null {
  const nuitDu = new Map(nuits.map(n => [n.log_date, n.hours]));
  const parExo = new Map<string, PerfBilan[]>();
  for (const p of perfs) {
    if (p.sets_data?.allegee) continue;
    parExo.set(p.exercise_name, [...(parExo.get(p.exercise_name) ?? []), p]);
  }
  // relatif[date] = liste des niveaux relatifs des exercices du jour
  const relatif = new Map<string, number[]>();
  for (const liste of parExo.values()) {
    const chrono = liste.map(p => ({ d: p.training_date, m: maxSeance(p) })).filter(x => x.m > 0).sort((a, b) => a.d.localeCompare(b.d));
    chrono.forEach((x, i) => {
      const avant = chrono.slice(0, i).filter(y => y.d >= ajouterJours(x.d, -60) && y.d < x.d);
      if (!avant.length) return;
      const ref = Math.max(...avant.map(y => y.m));
      relatif.set(x.d, [...(relatif.get(x.d) ?? []), x.m / ref]);
    });
  }
  const courtes: number[] = [], bonnes: number[] = [];
  for (const [d, vals] of relatif) {
    const h = nuitDu.get(d);
    if (h == null || h <= 0) continue;
    const moy = vals.reduce((a, b) => a + b, 0) / vals.length;
    if (h < besoin - 1) courtes.push(moy); else bonnes.push(moy);
  }
  if (courtes.length < 4 || bonnes.length < 4) return null;
  const m = (t: number[]) => t.reduce((a, b) => a + b, 0) / t.length;
  return { ecartPct: Math.round((m(courtes) / m(bonnes) - 1) * 1000) / 10, seancesCourtes: courtes.length, seancesBonnes: bonnes.length };
}
