import { describe, it, expect } from 'vitest';
import { objectifDeCharge, palierDeCharge, seriesEchauffement, conseillerAllegee, proposerDecharge, type SeanceLog, type BilanForme } from '../progression';

const J = '2026-12-07';
const s = (date: string, weight: number, completed: boolean | null, extra: Partial<SeanceLog> = {}): SeanceLog => ({ date, weight, completed, ...extra });

describe('surcharge progressive', () => {
  it('paliers selon le mouvement', () => {
    expect(palierDeCharge('Squat Barre')).toBe(5);
    expect(palierDeCharge('Développé Couché')).toBe(2.5);
    expect(palierDeCharge('Développé Couché Haltères')).toBe(2);
  });

  it('première fois : pas de charge imposée', () => {
    expect(objectifDeCharge('Squat Barre', [], J)).toMatchObject({ type: 'premiere', kg: null });
  });

  it('monte après une séance réussie, garde après une série dure ou une séance incomplète', () => {
    expect(objectifDeCharge('Développé Couché', [s('2026-12-04', 60, true)], J)).toMatchObject({ type: 'hausse', kg: 62.5 });
    expect(objectifDeCharge('Squat Barre', [s('2026-12-04', 80, true)], J)).toMatchObject({ type: 'hausse', kg: 85 });
    expect(objectifDeCharge('Développé Couché', [s('2026-12-04', 60, true, { series: [{ kg: 60, ressenti: 'dur' }] })], J)).toMatchObject({ type: 'maintien', kg: 60 });
    expect(objectifDeCharge('Développé Couché', [s('2026-12-04', 60, false)], J)).toMatchObject({ type: 'maintien', kg: 60 });
  });

  it('ancienne saisie manuelle : se fie au ressenti RPE', () => {
    expect(objectifDeCharge('Développé Couché', [s('2026-12-04', 60, null, { rpe: 9 })], J).type).toBe('maintien');
    expect(objectifDeCharge('Développé Couché', [s('2026-12-04', 60, null, { rpe: 7 })], J).type).toBe('hausse');
  });

  it('décharge après 3 séances bloquées, reprise après 3 semaines', () => {
    const bloque = [s('2026-12-05', 70, false), s('2026-12-02', 70, false), s('2026-11-29', 70, false)];
    expect(objectifDeCharge('Développé Couché', bloque, J)).toMatchObject({ type: 'decharge', kg: 62.5 });
    expect(objectifDeCharge('Développé Couché', [s('2026-11-20', 70, true)], J)).toMatchObject({ type: 'reprise', kg: 62.5 });
    // Pause plus longue : on repart plus bas (80 % puis 70 %).
    expect(objectifDeCharge('Développé Couché', [s('2026-11-01', 70, true)], J)).toMatchObject({ type: 'reprise', kg: 55 });
    expect(objectifDeCharge('Développé Couché', [s('2026-09-01', 70, true)], J)).toMatchObject({ type: 'reprise', kg: 50 });
  });

  it('ignore les séances allégées', () => {
    const h = [s('2026-12-05', 50, true, { allegee: true }), s('2026-12-02', 60, true)];
    expect(objectifDeCharge('Développé Couché', h, J)).toMatchObject({ type: 'hausse', kg: 62.5 });
  });
});

describe('échauffement guidé', () => {
  it('montée en charge croissante, sous la charge de travail, jamais sous la barre', () => {
    const e = seriesEchauffement('Squat Barre', 100);
    expect(e.map(x => x.kg)).toEqual([50, 70, 85]);
    expect(seriesEchauffement('Développé Couché', 30).every(x => x.kg >= 20 && x.kg < 30)).toBe(true);
    expect(seriesEchauffement('Squat Barre', null)).toEqual([]);
  });
});

describe('bilan de forme', () => {
  it('propose la séance allégée quand la forme est basse', () => {
    expect(conseillerAllegee({ sommeil: 0, courbatures: 0, energie: 0 })).toBe(false);
    expect(conseillerAllegee({ sommeil: 1, courbatures: 1, energie: 1 })).toBe(true);
    expect(conseillerAllegee({ sommeil: 0, courbatures: 0, energie: 2 })).toBe(true);
    expect(conseillerAllegee({ sommeil: 2, courbatures: 0, energie: 0 })).toBe(false);
  });
});

describe('tendance de forme', () => {
  const mauvais: BilanForme = { sommeil: 1, courbatures: 1, energie: 1 };
  const bon: BilanForme = { sommeil: 0, courbatures: 0, energie: 0 };

  it('propose une décharge après 3 mauvais bilans en 14 jours', () => {
    const r = proposerDecharge([
      { date: '2026-12-06', bilan: mauvais }, { date: '2026-12-04', bilan: mauvais }, { date: '2026-12-02', bilan: mauvais },
    ], '2026-12-07');
    expect(r.proposer).toBe(true);
  });

  it('ne propose rien si un des 3 derniers bilans est bon', () => {
    const r = proposerDecharge([
      { date: '2026-12-06', bilan: mauvais }, { date: '2026-12-04', bilan: bon }, { date: '2026-12-02', bilan: mauvais },
    ], '2026-12-07');
    expect(r.proposer).toBe(false);
  });

  it('ignore les bilans de plus de 14 jours et compte une fois par jour', () => {
    const r = proposerDecharge([
      { date: '2026-12-06', bilan: mauvais }, { date: '2026-12-06', bilan: mauvais }, { date: '2026-11-10', bilan: mauvais },
    ], '2026-12-07');
    expect(r).toEqual({ proposer: false, mauvais: 1, recents: 1 });
  });
});

describe('répétitions faites (séance guidée)', () => {
  it('pas de hausse si une série est passée sous le bas de la fourchette', () => {
    const base = { date: '2026-12-01', weight: 60, completed: true, repsObjectif: 8 } as const;
    const rate: SeanceLog = { ...base, series: [{ kg: 60, reps: 10 }, { kg: 60, reps: 9 }, { kg: 60, reps: 6 }] };
    const ok: SeanceLog = { ...base, series: [{ kg: 60, reps: 10 }, { kg: 60, reps: 9 }, { kg: 60, reps: 8 }] };
    expect(objectifDeCharge('Développé Couché', [rate], '2026-12-04').type).not.toBe('hausse');
    expect(objectifDeCharge('Développé Couché', [ok], '2026-12-04').type).toBe('hausse');
  });
});

describe('double progression', () => {
  const seance = (date: string, kg: number, reps: number[]): SeanceLog =>
    ({ date, weight: kg, completed: true, repsObjectif: 8, repsHaut: 10, series: reps.map(r => ({ kg, reps: r })) });

  it('garde la charge tant que toutes les séries n\'atteignent pas le haut de la fourchette', () => {
    expect(objectifDeCharge('Développé Couché', [seance('2026-12-01', 60, [10, 9, 8])], '2026-12-04')).toMatchObject({ type: 'maintien', kg: 60 });
  });
  it('monte quand chaque série atteint le haut', () => {
    expect(objectifDeCharge('Développé Couché', [seance('2026-12-01', 60, [10, 10, 10])], '2026-12-04')).toMatchObject({ type: 'hausse', kg: 62.5 });
  });
  it('baisse après deux séances sous le bas de la fourchette', () => {
    const h = [seance('2026-12-04', 60, [8, 7, 6]), seance('2026-12-01', 60, [8, 7, 7])];
    expect(objectifDeCharge('Développé Couché', h, '2026-12-07')).toMatchObject({ type: 'baisse', kg: 57.5 });
    // Une seule mauvaise séance : on garde.
    expect(objectifDeCharge('Développé Couché', [h[0]], '2026-12-07')).toMatchObject({ type: 'maintien', kg: 60 });
  });
});
