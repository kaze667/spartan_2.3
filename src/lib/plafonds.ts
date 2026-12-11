import { getEquipmentForExercise } from './equipment';
import type { Objectif, SeanceLog } from './progression';

// Plafonds de charge. Quand une personne ne peut pas monter plus lourd sur
// un exercice (matériel limité, gêne, autre raison), l'appli arrête de lui
// proposer des hausses de charge et la fait progresser autrement :
//   1. des répétitions en plus, jusqu'à 4 au-dessus du haut de la fourchette
//   2. puis un tempo lent (3 secondes à la descente, 1 seconde de pause)
// Un plafond posé pour une gêne ne pousse jamais : on garde la charge.

export type RaisonPlafond = 'materiel' | 'douleur' | 'autre';

export interface Plafond {
  scope: 'exercice' | 'materiel';
  key: string;
  max_kg: number;
  reason: RaisonPlafond;
}

/** Matériel plafonnable à l'échelle de tous les exercices qui l'utilisent. */
export const MATERIEL_PLAFONNABLE: Record<string, string> = {
  halteres: 'haltères',
  kettlebell: 'kettlebell',
  barre: 'barre',
  barre_ez: 'barre EZ',
  disques: 'disques',
  machines: 'machines guidées',
  poulies: 'poulies',
};

/** Matériel principal d'un exercice, s'il est plafonnable. */
export function materielDe(exercice: string): string | null {
  const premiere = getEquipmentForExercise(exercice)[0] ?? [];
  return premiere.find(m => m in MATERIEL_PLAFONNABLE) ?? null;
}

/** Le plafond qui s'applique : celui de l'exercice, sinon celui de son matériel. */
export function plafondPour(exercice: string, plafonds: Plafond[]): Plafond | null {
  const propre = plafonds.find(p => p.scope === 'exercice' && p.key === exercice);
  if (propre) return propre;
  const m = materielDe(exercice);
  return m ? plafonds.find(p => p.scope === 'materiel' && p.key === m) ?? null : null;
}

const fmt = (kg: number) => String(Math.round(kg * 100) / 100).replace('.', ',');

/** Objectif du jour une fois le plafond appliqué. Sans effet si l'objectif
 * reste sous le plafond. */
export function appliquerPlafond(o: Objectif, plafond: Plafond | null, historique: SeanceLog[], repsHaut: number | null): Objectif {
  if (!plafond || o.kg == null || o.kg < plafond.max_kg) return o;
  const max = plafond.max_kg;
  const quoi = plafond.scope === 'materiel' ? `ton matériel (${fmt(max)} kg)` : `${fmt(max)} kg`;
  if (plafond.reason === 'douleur') {
    return { ...o, type: 'plafond', kg: max, raison: `Charge plafonnée à ${fmt(max)} kg à cause d'une gêne : garde cette charge et soigne la technique. Si la gêne dure, va voir un médecin ou un kiné.` };
  }
  const derniere = historique.find(h => h.weight != null && h.weight >= max && !h.allegee);
  const repsMin = derniere?.series?.length ? Math.min(...derniere.series.map(s => s.reps ?? 0)) : null;
  const plafondReps = (repsHaut ?? 12) + 4;
  if (repsMin === null || repsMin < plafondReps) {
    const vise = repsMin === null ? (repsHaut ?? 12) : Math.min(plafondReps, repsMin + 1);
    return { ...o, type: 'plafond', kg: max, raison: `Charge au maximum de ${quoi} : vise ${vise} répétitions sur chaque série, jusqu'à ${plafondReps}.` };
  }
  return { ...o, type: 'plafond', kg: max, raison: `${plafondReps} répétitions atteintes à ${fmt(max)} kg : passe au tempo lent, 3 secondes à la descente et 1 seconde de pause en bas, ou à une variante sur une jambe ou un bras.` };
}
