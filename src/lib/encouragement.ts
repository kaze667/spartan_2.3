// ─────────────────────────────────────────────────────────────────────────────
// ENCOURAGEMENT MESSAGES
//
// A small, reusable pool of supportive messages, picked contextually rather
// than fully at random, so they actually match what's happening (finishing
// a session, an active streak, coming back after a break...) instead of
// feeling generic or, worse, tone-deaf (e.g. celebrating a "streak" right
// after someone returns from a gap).
//
// Tone rules, deliberately followed throughout:
//   - Never guilt-trip a gap/break. A pause is normal, not a failure to
//     make up for.
//   - Celebrate showing up, not just performance — consistency over
//     intensity.
//   - Never imply the person is behind, weak, or should feel bad. No
//     "finally", no "at least", no comparison to what they "should" do.
//   - Effort and self-care framing over outcome framing.
// ─────────────────────────────────────────────────────────────────────────────

export type EncouragementContext =
  | 'apres_seance_entrainement'
  | 'apres_seance_mobilite'
  | 'streak_actif'
  | 'record_personnel'
  | 'retour_apres_pause'
  | 'general';

const MESSAGES: Record<EncouragementContext, string[]> = {
  apres_seance_entrainement: [
    "Séance enregistrée. Mange et dors bien ce soir, c'est là que tu récupères.",
    'C\'est fait. La prochaine séance partira des charges que tu viens de noter.',
    "Séance terminée. Bois un grand verre d'eau et regarde demain comment tes muscles réagissent.",
    'Une séance de plus dans ton historique. Les progrès se voient sur plusieurs semaines, pas sur une seule.',
    "Séance faite, même si tout n'était pas parfait. Elle compte quand même dans ta progression.",
  ],
  apres_seance_mobilite: [
    'Mobilité faite. Quelques minutes par jour suffisent pour garder tes amplitudes.',
    "Routine terminée. Des étirements réguliers apportent plus qu'une longue séance de temps en temps.",
    'Bien joué. Refais-la demain à la même heure pour en faire une habitude.',
  ],
  streak_actif: [
    "Tu t'entraînes régulièrement en ce moment. C'est la régularité qui fait monter les charges.",
    'Beau rythme. Un jour de repos fait partie du programme, il ne casse pas ta progression.',
    'Plusieurs jours de suite. Garde une séance plus légère si tu sens la fatigue monter.',
  ],
  record_personnel: [
    "Nouveau record de régularité. Va voir dans Graphiques le chemin parcouru depuis ton début.",
  ],
  retour_apres_pause: [
    'Content de te revoir. Les premières séances après une pause sont allégées pour reprendre sans te blesser.',
    'Pas besoin de rattraper les séances manquées. Reprends simplement avec celle du jour.',
    'Une pause arrive à tout le monde. Les charges reviennent vite quand on reprend.',
  ],
  general: [
    'Ta prochaine séance est prête dans le programme. Lance-la quand tu veux.',
    'Va voir dans Graphiques ce qui a déjà bougé depuis ton début.',
    'Note aussi tes séances courtes. Elles comptent dans ton suivi.',
  ],
};

function storageKey(context: EncouragementContext, userId: string): string {
  return `encouragement-last-${context}-${userId}`;
}

// Picks a message for the given context, avoiding an immediate repeat of
// the last one shown for that same context (so it doesn't feel stale on
// back-to-back visits) — remembered per user via localStorage, not
// critical enough to warrant a database round-trip.
export function pickEncouragement(context: EncouragementContext, userId: string): string {
  const pool = MESSAGES[context];
  if (pool.length === 0) return '';
  if (pool.length === 1) return pool[0];

  let lastIndex = -1;
  try {
    const raw = localStorage.getItem(storageKey(context, userId));
    if (raw !== null) lastIndex = parseInt(raw, 10);
  } catch {
    // localStorage unavailable (private browsing, etc.) — just pick freely.
  }

  let index = Math.floor(Math.random() * pool.length);
  if (index === lastIndex) index = (index + 1) % pool.length;

  try {
    localStorage.setItem(storageKey(context, userId), String(index));
  } catch {
    // non-critical
  }

  return pool[index];
}

export interface StreakInfo {
  current_streak: number;
  longest_streak: number;
  last_workout_date: string;
}

// Derives the most fitting context from the person's actual streak data —
// see the module-level tone rules above for why this matters (e.g. never
// showing a "streak" message right after a gap).
export function contextFromStreak(streak: StreakInfo | null, today: string): EncouragementContext {
  if (!streak) return 'general';
  const gapDays = Math.round((new Date(today).getTime() - new Date(streak.last_workout_date).getTime()) / 86_400_000);
  if (gapDays >= 4) return 'retour_apres_pause';
  // Même règle que la carte « Série » de l'accueil : sans séance hier ni
  // aujourd'hui, la série est cassée, même si la base garde l'ancien compte.
  if (gapDays >= 2) return 'general';
  if (streak.current_streak > 0 && streak.current_streak === streak.longest_streak && streak.current_streak >= 3) return 'record_personnel';
  if (streak.current_streak >= 3) return 'streak_actif';
  return 'general';
}