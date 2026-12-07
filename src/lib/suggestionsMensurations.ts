import type { VolumeMuscle } from './exerciseMeta';
import { MAX_POINTS_FAIBLES } from './programCoaching';

// ─────────────────────────────────────────────────────────────────────────────
// Points faibles suggérés à partir des mensurations.
//
// Principe : chaque tour (poitrine, bras, cuisse, mollet) est rapporté à la
// moyenne de la population de même sexe, puis comparé au « gabarit » de la
// personne, c'est-à-dire la médiane de ces rapports. Un tour nettement en
// dessous de son propre gabarit signale un groupe en retard. On compare la
// personne à elle-même : un grand gabarit n'est pas jugé en avance partout.
//
// Moyennes : ANSUR II, enquête anthropométrique de l'armée américaine
// (Gordon et al., 2014, NATICK/TR-15/007). Population de militaires
// adultes, donc plus sportive que la moyenne : c'est une référence de
// proportions, pas un objectif.
//
// Limites : un tour mesure muscle et gras ensemble. Le tour de taille sert
// seulement à prévenir quand le gras risque de fausser la lecture.
// ─────────────────────────────────────────────────────────────────────────────

export interface Mensurations {
  chest_cm?: number | null;
  biceps_cm?: number | null;
  thighs_cm?: number | null;
  calves_cm?: number | null;
  waist_cm?: number | null;
}

type Tour = 'chest_cm' | 'biceps_cm' | 'thighs_cm' | 'calves_cm';

const MOYENNES: Record<'homme' | 'femme', Record<Tour, number>> = {
  homme: { chest_cm: 105.87, biceps_cm: 35.81, thighs_cm: 62.51, calves_cm: 39.23 },
  femme: { chest_cm: 94.69, biceps_cm: 30.56, thighs_cm: 61.61, calves_cm: 37.33 },
};

const GROUPES: Record<Tour, VolumeMuscle[]> = {
  chest_cm: ['Pectoraux', 'Dos'], // le tour de poitrine prend aussi le dos
  biceps_cm: ['Biceps', 'Triceps'], // le triceps fait l'essentiel du tour de bras
  thighs_cm: ['Quadriceps', 'Ischio-jambiers'],
  calves_cm: ['Mollets'],
};

export const LIBELLES_TOURS: Record<Tour, string> = {
  chest_cm: 'poitrine',
  biceps_cm: 'bras',
  thighs_cm: 'cuisse',
  calves_cm: 'mollet',
};

/** En dessous de 95 % de son propre gabarit, un tour est jugé en retard. */
export const SEUIL_RETARD = 0.95;

export interface EcartTour {
  tour: Tour;
  /** 1 = dans le gabarit, 0,9 = 10 % en dessous. */
  relatif: number;
}

export type ResultatSuggestion =
  | { ok: false; raison: 'genre' | 'mesures' }
  | {
    ok: true;
    pointsFaibles: VolumeMuscle[];
    enRetard: EcartTour[];
    /** Tour de taille / taille ≥ 0,5 : le gras peut fausser la lecture. */
    prudenceGras: boolean;
  };

function valide(v: number | null | undefined): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0 && v < 300;
}

function mediane(xs: number[]): number {
  const t = [...xs].sort((a, b) => a - b);
  const m = Math.floor(t.length / 2);
  return t.length % 2 ? t[m] : (t[m - 1] + t[m]) / 2;
}

export function suggererPointsFaibles(
  m: Mensurations,
  genre: string | null | undefined,
  tailleCm?: number | null,
): ResultatSuggestion {
  if (genre !== 'homme' && genre !== 'femme') return { ok: false, raison: 'genre' };
  const ref = MOYENNES[genre];
  const tours = (Object.keys(ref) as Tour[]).filter(t => valide(m[t]));
  if (tours.length < 3) return { ok: false, raison: 'mesures' };

  const rapports = tours.map(t => ({ tour: t, r: (m[t] as number) / ref[t] }));
  const gabarit = mediane(rapports.map(x => x.r));
  const enRetard = rapports
    .map(x => ({ tour: x.tour, relatif: x.r / gabarit }))
    .filter(x => x.relatif < SEUIL_RETARD)
    .sort((a, b) => a.relatif - b.relatif);

  const pointsFaibles: VolumeMuscle[] = [];
  for (const e of enRetard) {
    for (const g of GROUPES[e.tour]) {
      if (pointsFaibles.length < MAX_POINTS_FAIBLES && !pointsFaibles.includes(g)) pointsFaibles.push(g);
    }
  }

  const prudenceGras = valide(m.waist_cm) && valide(tailleCm) && m.waist_cm / tailleCm >= 0.5;
  return { ok: true, pointsFaibles, enRetard, prudenceGras };
}
