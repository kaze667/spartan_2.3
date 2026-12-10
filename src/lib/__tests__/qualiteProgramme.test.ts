import { describe, it, expect } from 'vitest';
import { creerProgramme } from '../programTemplates';
import { computeWeeklyVolume } from '../programCoaching';
import { getExerciseMeta } from '../exerciseMeta';

// Défauts relevés en lisant des programmes générés comme le ferait un coach.
// Chaque bloc correspond à un défaut corrigé, pour qu'il ne revienne pas.

const salle = ['poids_corps', 'halteres', 'barre', 'barre_ez', 'disques', 'kettlebell', 'poulies', 'machines', 'leg_press', 'elastiques', 'bench', 'rack', 'dip_station', 'pullup_bar'];
const REPETITIONS = 4; // le générateur tire une part de hasard

type Contraintes = Parameters<typeof creerProgramme>[5];
const gen = (objectif: string, jours: number, c: Contraintes) =>
  creerProgramme('musculation', [objectif], jours, 8, undefined, c);

const role = (n: string) => getExerciseMeta(n).role;
const muscle0 = (n: string) => getExerciseMeta(n).primary[0];
// Volume musculaire total de la semaine (le retour au calme ne compte pas).
const volumeTotal = (sessions: Parameters<typeof computeWeeklyVolume>[0]) =>
  Object.values(computeWeeklyVolume(sessions)).reduce((a, b) => a + b, 0);

describe('1. sans matériel, le dos est travaillé', () => {
  it.each([2, 3])('%i séances au poids du corps : un tirage dans chaque séance, du dos chaque semaine', jours => {
    for (let r = 0; r < REPETITIONS; r++) {
      const p = gen('Prise de masse', jours, { sessionDurationMinutes: 30, equipment: [], healthIssues: '', fitnessLevel: 'debutant' } as Contraintes);
      for (const w of p.weeks) {
        const decharge = w === p.weeks[p.weeks.length - 1];
        for (const s of w.sessions) {
          expect(s.exercises.some(e => muscle0(e.name) === 'Dos'), `${s.session_type}: ${s.exercises.map(e => e.name).join(', ')}`).toBe(true);
          // Séance complète : jambes et poussée aussi.
          expect(s.exercises.some(e => ['Quadriceps', 'Fessiers', 'Ischio-jambiers'].includes(muscle0(e.name) ?? ''))).toBe(true);
          expect(s.exercises.some(e => ['Pectoraux', 'Épaules', 'Triceps'].includes(muscle0(e.name) ?? ''))).toBe(true);
        }
        if (!decharge) expect(computeWeeklyVolume(w.sessions).Dos).toBeGreaterThanOrEqual(4);
      }
    }
  });

  it('avec une barre de traction, on s\'en sert', () => {
    const p = gen('Prise de masse', 3, { sessionDurationMinutes: 45, equipment: ['pullup_bar'], healthIssues: '', fitnessLevel: 'intermediaire' } as Contraintes);
    const noms = p.weeks[0].sessions.flatMap(s => s.exercises.map(e => e.name));
    expect(noms.some(n => /Traction/.test(n))).toBe(true);
  });
});

describe('2. le mouvement principal garde ses séries', () => {
  it.each([
    ['Force maximale', 5, 90, 'avance'],
    ['Hypertrophie', 4, 60, 'intermediaire'],
    ['Hypertrophie', 6, 75, 'intermediaire'],
    ['Prise de masse', 3, 60, 'intermediaire'],
  ] as const)('%s, %i séances de %i min : jamais un accessoire au-dessus du principal, jamais moins de 3 séries hors décharge', (obj, jours, duree, niveau) => {
    for (let r = 0; r < REPETITIONS; r++) {
      const p = gen(obj, jours, { sessionDurationMinutes: duree, equipment: salle, healthIssues: '', fitnessLevel: niveau, weakPoints: obj === 'Force maximale' ? ['Pectoraux', 'Mollets'] : [] } as Contraintes);
      p.weeks.forEach((w, wi) => {
        const decharge = wi === p.weeks.length - 1;
        for (const s of w.sessions) {
          const principaux = s.exercises.filter(e => role(e.name) === 'principal');
          if (principaux.length === 0) continue;
          const minP = Math.min(...principaux.map(e => e.sets));
          const maxP = Math.max(...principaux.map(e => e.sets));
          const maxAcc = Math.max(0, ...s.exercises.filter(e => ['secondaire', 'isolation', 'prehension'].includes(role(e.name))).map(e => e.sets));
          expect(maxP, `S${w.week_number} ${s.session_type}`).toBeGreaterThanOrEqual(maxAcc);
          if (!decharge) expect(minP).toBeGreaterThanOrEqual(3);
        }
      });
    }
  });
});

describe('3. la décharge allège vraiment', () => {
  it.each([
    ['Hypertrophie', 4, 60, 'intermediaire'],
    ['Force maximale', 5, 90, 'avance'],
    ['Prise de masse', 3, 60, 'intermediaire'],
  ] as const)('%s : au moins 35 %% de séries en moins que le pic', (obj, jours, duree, niveau) => {
    const p = gen(obj, jours, { sessionDurationMinutes: duree, equipment: salle, healthIssues: '', fitnessLevel: niveau } as Contraintes);
    const derniere = p.weeks[p.weeks.length - 1];
    expect(derniere.theme).toMatch(/charge/i);
    const pic = Math.max(...p.weeks.slice(0, -1).map(w => volumeTotal(w.sessions)));
    expect(volumeTotal(derniere.sessions)).toBeLessThanOrEqual(pic * 0.65);
  });
});

describe('4. mal de dos : les ischios restent travaillés', () => {
  it('pas de soulevé de terre, des ischios à 8 séries ou plus, hip thrust pas à chaque séance', () => {
    for (let r = 0; r < REPETITIONS; r++) {
      const p = gen('Prise de masse', 3, { sessionDurationMinutes: 60, equipment: salle, healthIssues: 'mal de dos', fitnessLevel: 'intermediaire' } as Contraintes);
      for (const w of p.weeks.slice(0, -1)) {
        const noms = w.sessions.flatMap(s => s.exercises.map(e => e.name));
        expect(noms.some(n => /Soulevé de Terre/.test(n))).toBe(false);
        expect(computeWeeklyVolume(w.sessions)['Ischio-jambiers']).toBeGreaterThanOrEqual(8);
        expect(noms.filter(n => n === 'Hip Thrust').length).toBeLessThanOrEqual(2);
      }
    }
  });
});

describe('5. repos cohérents avec l\'objectif', () => {
  it('sèche, débutante, haltères : aucun repos au-delà de 2 min 45', () => {
    for (let r = 0; r < REPETITIONS; r++) {
      const p = gen('Sèche / Définition', 3, { sessionDurationMinutes: 45, equipment: ['halteres'], healthIssues: '', fitnessLevel: 'debutant', sexe: 'femme' } as Contraintes);
      for (const w of p.weeks) for (const s of w.sessions) for (const e of s.exercises) {
        expect(e.rest_seconds, `${e.name} S${w.week_number}`).toBeLessThanOrEqual(165);
      }
    }
  });
});

describe('6. ordre des exercices', () => {
  it('rien de lourd après le gainage, retour au calme en dernier', () => {
    for (const [obj, jours] of [['Hypertrophie', 4], ['Prise de masse', 3], ['Hypertrophie', 6]] as const) {
      const p = gen(obj, jours, { sessionDurationMinutes: 60, equipment: salle, healthIssues: '', fitnessLevel: 'intermediaire', weakPoints: ['Mollets'] } as Contraintes);
      for (const w of p.weeks) for (const s of w.sessions) {
        const roles = s.exercises.map(e => role(e.name));
        const premierCore = roles.indexOf('core');
        if (premierCore >= 0) {
          expect(roles.slice(premierCore).some(r => r === 'principal' || r === 'secondaire'), s.exercises.map(e => e.name).join(', ')).toBe(false);
        }
        const premierMob = roles.indexOf('mobilite');
        if (premierMob >= 0) expect(roles.slice(premierMob).every(r => r === 'mobilite')).toBe(true);
        const iP = roles.lastIndexOf('principal');
        const iS = roles.indexOf('secondaire');
        if (iP >= 0 && iS >= 0) expect(iP).toBeLessThan(iS);
      }
    }
  });
});

describe('7. durées des séances', () => {
  // Tolérance de 12 minutes : en semaine d'intensification, le plafond de
  // volume des jambes peut laisser une séance bas du corps un peu plus courte
  // (49 contre 61 minutes) ; ça arrive environ une fois sur 350 semaines.
  it('haut / bas sur 4 jours : au plus 12 minutes d\'écart entre les séances', () => {
    for (let r = 0; r < REPETITIONS; r++) {
      const p = gen('Hypertrophie', 4, { sessionDurationMinutes: 60, equipment: salle, healthIssues: '', fitnessLevel: 'intermediaire' } as Contraintes);
      for (const w of p.weeks.slice(0, -1)) {
        const d = w.sessions.map(s => s.duration_minutes);
        expect(Math.max(...d) - Math.min(...d), d.join(' / ')).toBeLessThanOrEqual(12);
      }
    }
  });
});

describe('8. retour au calme', () => {
  it('adapté à la séance, sans repos inutile', () => {
    const p = gen('Hypertrophie', 4, { sessionDurationMinutes: 60, equipment: salle, healthIssues: '', fitnessLevel: 'intermediaire' } as Contraintes);
    const s1 = p.weeks[0].sessions;
    const mob = (s: typeof s1[number]) => s.exercises.filter(e => role(e.name) === 'mobilite');
    const bas = s1.find(s => /Bas/.test(s.session_type))!;
    const haut = s1.find(s => /Haut/.test(s.session_type))!;
    expect(mob(bas).some(e => /Psoas|Ischio/.test(e.name))).toBe(true);
    expect(mob(haut).some(e => /Poitrine|Cat-Cow|Thoracique/.test(e.name))).toBe(true);
    expect(mob(haut).some(e => /Psoas/.test(e.name))).toBe(false);
    for (const s of s1) for (const e of mob(s)) expect(e.rest_seconds).toBeLessThanOrEqual(15);
  });
});

// Deuxième passe : défauts trouvés en générant plus de 3 000 programmes
// (toutes disciplines, 2 à 5 séances, 30 et 60 minutes, trois niveaux de
// matériel, avec et sans gêne au dos ou au genou).

describe('9. genou douloureux', () => {
  it.each([['rien', [] as string[]], ['haltères', ['poids_corps', 'halteres', 'bench']], ['salle', salle]] as const)('%s : pas de sauts, quadriceps toujours travaillés', (_n, eq) => {
    for (let r = 0; r < REPETITIONS; r++) {
      const p = gen('Prise de masse', 3, { sessionDurationMinutes: 45, equipment: [...eq], healthIssues: 'genou douloureux', fitnessLevel: 'debutant' } as Contraintes);
      for (const w of p.weeks.slice(0, -1)) {
        const noms = w.sessions.flatMap(s => s.exercises.map(e => e.name));
        expect(noms.some(n => /Burpee|Jump|Sauté/i.test(n)), noms.join(', ')).toBe(false);
        expect(computeWeeklyVolume(w.sessions).Quadriceps, noms.join(', ')).toBeGreaterThan(0);
      }
    }
  });
});

describe('10. mal de dos sans matériel', () => {
  it('le rowing sous table reste, pas de good morning', () => {
    for (const eq of [[], salle]) {
      const p = gen('Prise de masse', 2, { sessionDurationMinutes: 60, equipment: eq, healthIssues: 'mal de dos', fitnessLevel: 'debutant' } as Contraintes);
      for (const w of p.weeks.slice(0, -1)) {
        expect(computeWeeklyVolume(w.sessions).Dos).toBeGreaterThanOrEqual(4);
        expect(w.sessions.flatMap(s => s.exercises).some(e => /Good Morning/.test(e.name))).toBe(false);
      }
    }
  });
});

describe('11. séance courte : on garde un exercice par grand groupe', () => {
  it('2 séances de 30 min aux haltères : quadriceps jamais à zéro, même en intensification', () => {
    for (let r = 0; r < REPETITIONS; r++) {
      const p = gen('Prise de masse', 2, { sessionDurationMinutes: 30, equipment: ['poids_corps', 'halteres', 'bench'], healthIssues: '', fitnessLevel: 'debutant' } as Contraintes);
      for (const w of p.weeks) {
        const v = computeWeeklyVolume(w.sessions);
        for (const m of ['Pectoraux', 'Dos', 'Quadriceps', 'Ischio-jambiers'] as const) expect(v[m], `S${w.week_number} ${m}`).toBeGreaterThan(0);
      }
    }
  });
});

describe('12. pas de sauts pour remplir une séance', () => {
  it('prise de masse au poids du corps, débutant, 5 séances de 60 min', () => {
    const p = gen('Prise de masse', 5, { sessionDurationMinutes: 60, equipment: [], healthIssues: '', fitnessLevel: 'debutant' } as Contraintes);
    const noms = p.weeks.flatMap(w => w.sessions.flatMap(s => s.exercises.map(e => e.name)));
    expect(noms.filter(n => role(n) === 'plio')).toEqual([]);
  });
});
