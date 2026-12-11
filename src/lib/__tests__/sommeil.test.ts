import { describe, it, expect } from 'vitest';
import { moyenneSommeil, derniersJours, alerteForme, type NuitSommeil } from '../sommeil';

const n = (log_date: string, hours: number): NuitSommeil => ({ log_date, hours, quality: 2 });

describe('sommeil', () => {
  it('moyenne sur les 7 derniers jours seulement', () => {
    const nuits = [n('2026-12-01', 4), n('2026-12-09', 7), n('2026-12-10', 8)];
    expect(moyenneSommeil(nuits, '2026-12-10')).toBe(7.5);
    expect(moyenneSommeil([], '2026-12-10')).toBeNull();
  });

  it("7 jours dans l'ordre, nuits manquantes à null", () => {
    const j = derniersJours([n('2026-12-10', 7)], '2026-12-10');
    expect(j).toHaveLength(7);
    expect(j[0].date).toBe('2026-12-04');
    expect(j[6].nuit?.hours).toBe(7);
    expect(j[5].nuit).toBeNull();
  });

  const base = { aujourdhui: '2026-12-10', heure: 9, nuits: [] as NuitSommeil[], seanceAujourdhui: true, joursAvecRepas: [] as string[] };

  it('nuit courte un jour de séance : version allégée proposée', () => {
    const a = alerteForme({ ...base, nuits: [n('2026-12-10', 5.5)] });
    expect(a?.type).toBe('sommeil');
    expect(a?.allegee).toBe(true);
    expect(a?.message).toContain('5,5 h');
  });

  it("nuit courte un jour de repos : pas d'alerte pour une seule nuit", () => {
    expect(alerteForme({ ...base, seanceAujourdhui: false, nuits: [n('2026-12-10', 5)] })).toBeNull();
  });

  it('dette de sommeil sur la semaine, à partir de 3 nuits notées', () => {
    const nuits = [n('2026-12-08', 6), n('2026-12-09', 6), n('2026-12-10', 6.5)];
    expect(alerteForme({ ...base, seanceAujourdhui: false, nuits })?.allegee).toBe(false);
    expect(alerteForme({ ...base, seanceAujourdhui: false, nuits: nuits.slice(1) })).toBeNull();
  });

  it('repas : seulement pour qui les note, un jour de séance, après 13 h', () => {
    const joursAvecRepas = ['2026-12-07', '2026-12-08', '2026-12-09'];
    expect(alerteForme({ ...base, heure: 14, joursAvecRepas })?.type).toBe('repas');
    expect(alerteForme({ ...base, heure: 10, joursAvecRepas })).toBeNull();
    expect(alerteForme({ ...base, heure: 14, joursAvecRepas: joursAvecRepas.slice(1) })).toBeNull();
    expect(alerteForme({ ...base, heure: 14, joursAvecRepas: [...joursAvecRepas, '2026-12-10'] })).toBeNull();
    expect(alerteForme({ ...base, heure: 14, joursAvecRepas, seanceAujourdhui: false })).toBeNull();
  });
});

import { dureeNuit, detteSommeil, regulariteCoucher, decalageWeekend } from '../sommeil';

describe('sommeil détaillé', () => {
  it('durée entre coucher et lever, minuit passé', () => {
    expect(dureeNuit('23:30', '07:00')).toBe(7.5);
    expect(dureeNuit('01:10', '08:00')).toBe(6.75);
    expect(dureeNuit('22:00', '22:00')).toBe(0);
  });

  it('dette : ce qui manque face au besoin, rattrapage compris, jamais négative', () => {
    const nuits = [n('2026-12-09', 6), n('2026-12-10', 7), n('2026-12-11', 9)];
    expect(detteSommeil(nuits, 8, '2026-12-11')).toEqual({ heures: 2, nuits: 3 });
    expect(detteSommeil([n('2026-12-11', 10)], 8, '2026-12-11').heures).toBe(0);
  });

  it('régularité des couchers autour de minuit', () => {
    const c = (d: string, bedtime: string): NuitSommeil => ({ ...n(d, 7), bedtime });
    const r = regulariteCoucher([c('2026-12-08', '23:30'), c('2026-12-09', '00:30'), c('2026-12-10', '23:00'), c('2026-12-11', '01:00')], '2026-12-11');
    expect(r?.moyenne).toBe('00:00');
    expect(r?.ecartMinutes).toBe(45);
    expect(regulariteCoucher([c('2026-12-11', '23:00')], '2026-12-11')).toBeNull();
  });

  it('décalage du week-end', () => {
    const c = (d: string, bedtime: string): NuitSommeil => ({ ...n(d, 8), bedtime });
    // vendredi 11/12/2026 ; samedi 12 et dimanche 13 = nuits du week-end
    const nuits = [c('2026-12-08', '23:00'), c('2026-12-09', '23:00'), c('2026-12-10', '23:00'), c('2026-12-12', '01:00'), c('2026-12-13', '01:00')];
    expect(decalageWeekend(nuits, '2026-12-13')).toBe(120);
  });
});
