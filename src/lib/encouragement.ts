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
    "Séance dans la boîte. Ce que tu viens de faire compte, peu importe à quoi ça ressemblait aujourd'hui.",
    'Bien joué. Chaque séance construit la suivante — tu avances, même quand ça ne se sent pas.',
    "C'est fait, et c'est ça qui compte. Prends soin de bien récupérer maintenant.",
    'Une de plus. Sois fier·e du temps que tu viens de te donner.',
    "Tu l'as fait. Pas besoin que ce soit parfait pour que ça compte vraiment.",
    'Séance terminée. Le simple fait de te présenter, encore une fois, en dit long.',
  ],
  apres_seance_mobilite: [
    'Ton corps te remercie pour ce moment. Prendre soin de sa mobilité, c\'est prendre soin de tout le reste.',
    'Petit rituel, grand effet sur le long terme. Bien joué.',
    'Ces quelques minutes comptent plus qu\'on ne le pense — continue comme ça.',
    'Bien joué pour ce moment pris pour toi. Ton corps en a besoin, même quand ça ne se voit pas tout de suite.',
  ],
  streak_actif: [
    "Cette régularité, c'est ce qui fait vraiment la différence sur la durée. Continue à ton rythme.",
    "Tu construis quelque chose de solide, jour après jour. C'est ça, le vrai progrès.",
    'Beau rythme. Rappelle-toi que tu peux ralentir sans tout perdre, si besoin.',
  ],
  record_personnel: [
    'Nouveau record personnel de régularité. Beau travail — prends un instant pour le reconnaître.',
  ],
  retour_apres_pause: [
    'Content de te revoir. Une pause ne casse rien — te revoilà, et ça suffit.',
    'Peu importe le temps passé, ce qui compte c\'est que tu sois là maintenant.',
    "Pas besoin de rattraper quoi que ce soit. On repart simplement, à ton rythme.",
    "La vie prend parfois le dessus, c'est normal. Bienvenue de retour.",
    'Chaque retour compte autant que chaque départ. Content·e que tu sois là.',
  ],
  general: [
    'Petit à petit, on va loin. Continue à te montrer présent·e pour toi-même.',
    "Le progrès n'est pas toujours visible au jour le jour — fais confiance au processus.",
    "Tu n'as pas besoin d'être parfait·e, juste régulier·e à ta façon.",
    'Un jour à la fois. C\'est largement suffisant.',
    'Ce que tu fais pour toi maintenant compte, même les jours discrets.',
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
  if (streak.current_streak > 0 && streak.current_streak === streak.longest_streak && streak.current_streak >= 3) return 'record_personnel';
  if (streak.current_streak >= 3) return 'streak_actif';
  return 'general';
}