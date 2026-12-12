import { describe, it, expect } from 'vitest';
import { retourDu, messageRetour } from '../../../supabase/functions/send-reminders/retour';

describe('rappel de retour', () => {
  it('à partir de 3 jours sans séance, tous les 3 jours, jusqu\'à 21 jours', () => {
    expect(retourDu('2026-12-10', '2026-12-12', null)).toBe(false);
    expect(retourDu('2026-12-09', '2026-12-12', null)).toBe(true);
    expect(retourDu('2026-12-01', '2026-12-12', '2026-12-10')).toBe(false);
    expect(retourDu('2026-12-01', '2026-12-12', '2026-12-09')).toBe(true);
    expect(retourDu('2026-11-01', '2026-12-12', null)).toBe(false);
    expect(retourDu(null, '2026-12-12', null)).toBe(false);
  });
  it('cite la séance qui attend et la dernière charge du premier exercice chargé', () => {
    const m = messageRetour('2026-12-08', '2026-12-12', { session_type: 'Bas du corps A', exercises: [{ name: 'Gainage Planche' }, { name: 'Squat Barre' }] }, [
      { exercise_name: 'Squat Barre', training_date: '2026-12-01', weight_kg: 85, sets_data: { series: [{ kg: 85, reps: 8 }] } },
      { exercise_name: 'Squat Barre', training_date: '2026-12-08', weight_kg: 90, sets_data: { series: [{ kg: 90, reps: 6 }, { kg: 87.5, reps: 8 }] } },
    ]);
    expect(m).toBe("4 jours sans séance. Bas du corps A t'attend : la dernière fois, squat barre à 90 kg × 6. La version allégée suffit pour reprendre.");
  });
});
