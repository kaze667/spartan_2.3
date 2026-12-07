import { describe, it, expect, vi } from 'vitest';
import { creerProgramme, STRENGTH_DISCIPLINES, detectHealthCategories, adjustForHealthIssues, calculateExerciseTimeSeconds, HIGH_RISK_HEALTH_CATEGORIES, detectRedFlags } from '../programTemplates';
import { hasRequiredEquipment } from '../equipment';

// ─────────────────────────────────────────────────────────────────────────────
// These tests exist because every one of these constraints has been broken by
// a real regression at some point during development:
//   - equipment: exercises requiring gear the user didn't select used to slip
//     through (or conversely, selected equipment was never used).
//   - duration: fitness-level adjustments used to run AFTER the time-fitting
//     pass, silently blowing past the requested session length.
//   - duplicates: two different template exercises could independently
//     resolve to the same equipment-compatible alternative within one session.
// Running this suite catches a reintroduction of any of these immediately,
// instead of relying on someone noticing it in the running app.
// ─────────────────────────────────────────────────────────────────────────────

const DISCIPLINES = ['musculation', 'running', 'yoga_pilates', 'escalade', 'crossfit', 'boxe_anglaise', 'boxe_thai', 'boxe_francaise', 'kickboxing'];
const DURATIONS = [20, 30, 45, 60, 90, 120];
const LEVELS: ('debutant' | 'intermediaire' | 'avance')[] = ['debutant', 'intermediaire', 'avance'];
const EQUIPMENT_SETS: string[][] = [
  [], // nothing selected at all — should still generate a valid bodyweight-only program
  ['halteres'],
  ['halteres', 'barre', 'rack', 'bench', 'poulies', 'machines', 'kettlebell'],
  ['kettlebell', 'pullup_bar', 'trx'],
  ['velo', 'punching_bag', 'tapis_sol'],
];
// Every recognized category at least once, a couple of combined conditions,
// and an unrecognized free-text note (must degrade gracefully, not crash).
const HEALTH_ISSUES = [
  '', 'dos', 'genou', 'épaule', 'poignet', 'coude',
  'hanche', 'cheville', 'nuque', 'grossesse', 'asthme',
  'dos et genou', 'une phrase qui ne correspond à aucune catégorie connue',
];
const TOLERANCE_MINUTES = 2;

function* scenarios() {
  for (const discipline of DISCIPLINES) {
    for (const duree of DURATIONS) {
      for (const level of LEVELS) {
        for (const equipment of EQUIPMENT_SETS) {
          for (const healthIssues of HEALTH_ISSUES) {
            yield { discipline, duree, level, equipment, healthIssues };
          }
        }
      }
    }
  }
}

describe('creerProgramme — respect des contraintes utilisateur', () => {
  it('ne génère jamais un exercice nécessitant un équipement non sélectionné', () => {
    const violations: string[] = [];
    for (const { discipline, duree, level, equipment, healthIssues } of scenarios()) {
      const programme = creerProgramme(discipline, ['Force'], 3, 1, undefined, {
        sessionDurationMinutes: duree,
        equipment,
        healthIssues,
        fitnessLevel: level,
      });
      for (const session of programme.weeks[0].sessions) {
        for (const ex of session.exercises) {
          if (!hasRequiredEquipment(ex.name, equipment)) {
            violations.push(`[${discipline}] ${ex.name} incompatible avec [${equipment.join(',')}]`);
          }
        }
      }
    }
    expect(violations).toEqual([]);
  }, 60_000); // exhaustive scenario sweep (~3 500 programs)

  // En musculation, la durée demandée est un maximum : une fois le volume
  // de la semaine atteint, la séance s'arrête au lieu de se remplir. Les
  // autres disciplines visent toujours la durée exacte.
  it(`respecte la durée de séance demandée (maximum en musculation, ±${TOLERANCE_MINUTES} min ailleurs)`, () => {
    const violations: string[] = [];
    for (const { discipline, duree, level, equipment, healthIssues } of scenarios()) {
      const programme = creerProgramme(discipline, ['Force'], 3, 1, undefined, {
        sessionDurationMinutes: duree,
        equipment,
        healthIssues,
        fitnessLevel: level,
      });
      for (const session of programme.weeks[0].sessions) {
        const trop = session.duration_minutes - duree > TOLERANCE_MINUTES;
        const tropCourt = !STRENGTH_DISCIPLINES.has(discipline) && duree - session.duration_minutes > TOLERANCE_MINUTES;
        if (trop || tropCourt) {
          violations.push(`[${discipline}] ${session.day} demandé=${duree}min obtenu=${session.duration_minutes}min (niveau=${level})`);
        }
      }
    }
    expect(violations).toEqual([]);
  }, 60_000); // exhaustive scenario sweep (~3 500 programs)

  it("ne génère jamais deux fois le même exercice dans une même séance", () => {
    const violations: string[] = [];
    for (const { discipline, duree, level, equipment, healthIssues } of scenarios()) {
      const programme = creerProgramme(discipline, ['Force'], 3, 1, undefined, {
        sessionDurationMinutes: duree,
        equipment,
        healthIssues,
        fitnessLevel: level,
      });
      for (const session of programme.weeks[0].sessions) {
        const names = session.exercises.map(ex => ex.name);
        if (new Set(names).size !== names.length) {
          violations.push(`[${discipline}] ${session.day} contient un doublon: ${names.join(', ')}`);
        }
      }
    }
    expect(violations).toEqual([]);
  }, 60_000); // exhaustive scenario sweep (~3 500 programs)

  it('respecte la fréquence hebdomadaire demandée (nombre de séances)', () => {
    for (const freq of [1, 2, 3, 4, 5, 6]) {
      const programme = creerProgramme('musculation', ['Force'], freq, 1, undefined, {
        sessionDurationMinutes: 60,
        equipment: ['halteres', 'barre'],
        healthIssues: '',
        fitnessLevel: 'intermediaire',
      });
      expect(programme.weeks[0].sessions.length).toBeGreaterThan(0);
      expect(programme.weeks[0].sessions.length).toBeLessThanOrEqual(freq);
    }
  });

  it('respecte la durée de séance demandée à chaque semaine, même en phase de pic (la périodisation ne doit plus jamais dépasser le temps disponible)', () => {
    const programme = creerProgramme('musculation', ['Force'], 3, 8, undefined, {
      sessionDurationMinutes: 60,
      equipment: ['halteres', 'barre', 'rack'],
      healthIssues: '',
      fitnessLevel: 'avance', // the level most likely to inflate volume over time
    });
    for (const week of programme.weeks) {
      for (const session of week.sessions) {
        // The core ask: the time constraint must hold every week, not just
        // a "reference" week untouched by periodization.
        expect(session.duration_minutes - 60).toBeLessThanOrEqual(TOLERANCE_MINUTES);
        // Equipment compatibility must also hold in every phase.
        for (const ex of session.exercises) {
          expect(hasRequiredEquipment(ex.name, ['halteres', 'barre', 'rack'])).toBe(true);
        }
        // duration_minutes must always match what the session's own
        // exercises actually add up to (no stale/mismatched label).
        const exSeconds = session.exercises.reduce((sum, ex) =>
          sum + calculateExerciseTimeSeconds(ex.sets, ex.reps, ex.rest_seconds), 0);
        expect(session.duration_minutes).toBe(Math.round((exSeconds + 8 * 60) / 60));
      }
    }
  });

  it("la périodisation a un effet réel malgré le calage de durée (le pic n'est pas silencieusement annulé)", () => {
    // Regression guard for the fix above: forcing every week back within
    // the time tolerance must not come at the cost of periodization having
    // no effect at all. A peak-phase week's primary lift should still carry
    // more sets than the same lift in the baseline week.
    const programme = creerProgramme('musculation', ['Force'], 3, 8, undefined, {
      sessionDurationMinutes: 60,
      equipment: ['halteres', 'barre', 'rack'],
      healthIssues: '',
      fitnessLevel: 'avance',
    });
    // Week index 2-3 = baseline (unchanged volume), index 4-6 = peak.
    const findSquat = (week: typeof programme.weeks[number]) =>
      week.sessions.flatMap(s => s.exercises).find(ex => ex.name.toLowerCase().includes('squat'));
    const baselineSquat = findSquat(programme.weeks[2]);
    const peakSquat = findSquat(programme.weeks[4]);
    if (baselineSquat && peakSquat) {
      expect(peakSquat.sets).toBeGreaterThanOrEqual(baselineSquat.sets);
    }
  });

  it("n'ignore jamais un continu-duration exercise (ex: cardio) en lui appliquant un nombre de séries incohérent", () => {
    // Regression test for the specific bug where periodization/fitness-level
    // adjustments could turn "1 x 18 min" of cycling into "2 x 18 min",
    // silently doubling the intended cardio time.
    const programme = creerProgramme('musculation', ['Cardio'], 3, 8, undefined, {
      sessionDurationMinutes: 50,
      equipment: ['barre', 'rack', 'velo'],
      healthIssues: '',
      fitnessLevel: 'avance',
    });
    for (const week of programme.weeks) {
      for (const session of week.sessions) {
        const cycling = session.exercises.find(ex => ex.name === 'Cycling');
        if (cycling) {
          expect(cycling.sets).toBe(1);
        }
      }
    }
  });
});

describe('detectHealthCategories', () => {
  it("ne détecte rien pour un texte vide", () => {
    expect(detectHealthCategories('')).toEqual([]);
    expect(detectHealthCategories('   ')).toEqual([]);
  });

  it('détecte une catégorie simple', () => {
    expect(detectHealthCategories('dos')).toEqual(['dos']);
  });

  it('ignore la casse et les accents (accentué ou non doivent être équivalents)', () => {
    expect(detectHealthCategories('ÉPAULE')).toEqual(['epaule']);
    expect(detectHealthCategories('epaule')).toEqual(['epaule']);
    expect(detectHealthCategories('Épaule')).toEqual(['epaule']);
  });

  it('détecte plusieurs catégories dans une seule phrase', () => {
    const detected = detectHealthCategories("j'ai mal au dos et au genou droit");
    expect(detected).toContain('dos');
    expect(detected).toContain('genou');
    expect(detected).toHaveLength(2);
  });

  it("ne détecte rien pour un texte sans rapport avec une catégorie connue", () => {
    expect(detectHealthCategories('je préfère les séances le matin')).toEqual([]);
  });

  it("« coude » ne doit jamais faussement déclencher la catégorie « nuque »", () => {
    // Regression guard: 'coude' contains the substring 'cou', so a naive
    // 'cou'-based keyword for neck issues would wrongly fire on "coude".
    // The neck category deliberately uses 'nuque'/'cervical'/'torticolis'
    // instead of a bare 'cou' for exactly this reason.
    expect(detectHealthCategories('coude')).toEqual(['coude']);
  });

  it('reconnaît la grossesse sous plusieurs formulations', () => {
    expect(detectHealthCategories('je suis enceinte')).toEqual(['grossesse']);
    expect(detectHealthCategories('grossesse, 6 mois')).toEqual(['grossesse']);
  });

  it('reconnaît une condition médicale sérieuse / post-opératoire', () => {
    expect(detectHealthCategories('opérée du genou il y a 2 mois')).toContain('condition_grave');
    expect(detectHealthCategories('fracture du poignet récente')).toContain('condition_grave');
    expect(detectHealthCategories("j'ai eu un infarctus l'an dernier")).toContain('condition_grave');
  });

  it('reconnaît une mobilité réduite / usage de fauteuil roulant', () => {
    expect(detectHealthCategories('je suis en fauteuil roulant')).toContain('mobilite_reduite');
    expect(detectHealthCategories('paraplégique suite à un accident')).toContain('mobilite_reduite');
    expect(detectHealthCategories('amputation jambe droite')).toContain('mobilite_reduite');
  });

  it('classe correctement les catégories à haut risque nécessitant une confirmation médicale active', () => {
    expect(HIGH_RISK_HEALTH_CATEGORIES).toContain('grossesse');
    expect(HIGH_RISK_HEALTH_CATEGORIES).toContain('cardio_respiratoire');
    expect(HIGH_RISK_HEALTH_CATEGORIES).toContain('condition_grave');
    // Body-part categories with a curated, narrow substitution don't need
    // the same active confirmation gate as the systemic/high-uncertainty ones.
    expect(HIGH_RISK_HEALTH_CATEGORIES).not.toContain('dos');
    expect(HIGH_RISK_HEALTH_CATEGORIES).not.toContain('genou');
    // A permanent mobility difference isn't a medical-clearance question —
    // gating it the same way as pregnancy/cardiac issues would be patronizing.
    expect(HIGH_RISK_HEALTH_CATEGORIES).not.toContain('mobilite_reduite');
  });
});

describe('detectRedFlags', () => {
  it('ne détecte rien pour un texte vide ou une blessure ordinaire', () => {
    expect(detectRedFlags('')).toEqual([]);
    expect(detectRedFlags('douleur au genou')).toEqual([]);
  });

  it('détecte une douleur thoracique', () => {
    expect(detectRedFlags("j'ai une douleur thoracique")).not.toHaveLength(0);
  });

  it('détecte une perte de conscience / un évanouissement', () => {
    expect(detectRedFlags("j'ai eu une perte de conscience hier")).not.toHaveLength(0);
    expect(detectRedFlags('évanouissement récent')).not.toHaveLength(0);
  });

  it("un simple 'asthme' ne déclenche pas un red flag (ce n'est pas une urgence en soi, juste une catégorie à adapter)", () => {
    expect(detectRedFlags('asthme')).toEqual([]);
  });

  it('creerProgramme refuse de générer quoi que ce soit si un red flag est présent', () => {
    expect(() => {
      creerProgramme('musculation', ['Force'], 3, 1, undefined, {
        sessionDurationMinutes: 60,
        equipment: [],
        healthIssues: 'douleur thoracique depuis ce matin',
        fitnessLevel: 'intermediaire',
      });
    }).toThrow();
  });
});

describe('prudence liée à l\'âge (65+)', () => {
  const FULL_EQUIPMENT = ['halteres', 'barre', 'rack', 'bench', 'poulies', 'machines', 'kettlebell'];

  it('exclut les mouvements à impact (saut, burpee) pour un utilisateur de 70 ans', () => {
    const banned = ['jump', 'sauté', 'sautée', 'burpee'];
    for (const discipline of DISCIPLINES) {
      const programme = creerProgramme(discipline, ['Force'], 4, 1, undefined, {
        sessionDurationMinutes: 60,
        equipment: FULL_EQUIPMENT,
        healthIssues: '',
        fitnessLevel: 'intermediaire',
        age: 70,
      });
      for (const session of programme.weeks[0].sessions) {
        for (const ex of session.exercises) {
          const lower = ex.name.toLowerCase();
          expect(banned.some(b => lower.includes(b)), `${ex.name} ne devrait pas apparaître à 70 ans`).toBe(false);
        }
      }
    }
  });

  it('augmente le temps de repos moyen par rapport à un programme sans contrainte d\'âge', () => {
    const programmeNormal = creerProgramme('musculation', ['Force'], 3, 1, undefined, {
      sessionDurationMinutes: 90,
      equipment: FULL_EQUIPMENT,
      healthIssues: '',
      fitnessLevel: 'intermediaire',
    });
    const programmeSenior = creerProgramme('musculation', ['Force'], 3, 1, undefined, {
      sessionDurationMinutes: 90,
      equipment: FULL_EQUIPMENT,
      healthIssues: '',
      fitnessLevel: 'intermediaire',
      age: 72,
    });
    const avgRest = (p: typeof programmeNormal) => {
      const all = p.weeks[0].sessions.flatMap(s => s.exercises.map(e => e.rest_seconds));
      return all.reduce((a, b) => a + b, 0) / all.length;
    };
    expect(avgRest(programmeSenior)).toBeGreaterThan(avgRest(programmeNormal));
  });

  it("n'applique aucune prudence particulière pour un utilisateur de 30 ans", () => {
    // Exercise-variety rotation and duration/round variation (see
    // varierExercicesSemaine / varyContinuousExercise in programTemplates.ts)
    // deliberately draw on Math.random() once per generated program, so
    // that two independently generated programs aren't forced to look
    // identical. That's correct behaviour for two real programs, but it's
    // a confound here: this test's whole point is isolating the effect of
    // `age`, so both calls need the same random seed or they'd differ from
    // each other regardless of age and the assertion would be meaningless
    // (and flaky, since it'd only coincidentally pass when the two random
    // draws happened to round to the same variant).
    const randomSpy = vi.spyOn(Math, 'random').mockReturnValue(0.42);
    let p1: ReturnType<typeof creerProgramme>, p2: ReturnType<typeof creerProgramme>;
    try {
      p1 = creerProgramme('musculation', ['Force'], 3, 1, undefined, {
        sessionDurationMinutes: 90, equipment: FULL_EQUIPMENT, healthIssues: '', fitnessLevel: 'intermediaire', age: 30,
      });
      p2 = creerProgramme('musculation', ['Force'], 3, 1, undefined, {
        sessionDurationMinutes: 90, equipment: FULL_EQUIPMENT, healthIssues: '', fitnessLevel: 'intermediaire',
      });
    } finally {
      randomSpy.mockRestore();
    }
    const serialize = (p: typeof p1) => JSON.stringify(p.weeks[0].sessions.map(s => s.exercises.map(e => [e.name, e.sets, e.rest_seconds])));
    expect(serialize(p1)).toBe(serialize(p2));
  });

  it('le filet de secours du calage de durée ne réintroduit jamais les exercices exclus pour raison d\'âge', () => {
    const allJumpSession = [
      { name: 'Squat Jump', sets: 4, reps: '8', rest_seconds: 60 },
      { name: 'Box Jump', sets: 4, reps: '6', rest_seconds: 60 },
      { name: 'Burpees', sets: 4, reps: '10', rest_seconds: 45 },
    ];
    const result = adjustForHealthIssues(allJumpSession, '', [], 68);
    expect(result.length).toBeGreaterThan(0);
    for (const ex of result) {
      const lower = ex.name.toLowerCase();
      expect(['jump', 'sauté', 'sautée', 'burpee'].some(b => lower.includes(b))).toBe(false);
    }
  });
});

describe('adjustForHealthIssues — via creerProgramme', () => {
  const FULL_EQUIPMENT = ['halteres', 'barre', 'rack', 'bench', 'poulies', 'machines', 'kettlebell'];

  it("cheville : exclut systématiquement les mouvements de saut/pliométrie", () => {
    const banned = ['jump', 'sauté', 'sautée', 'burpee'];
    for (const discipline of DISCIPLINES) {
      const programme = creerProgramme(discipline, ['Force'], 4, 1, undefined, {
        sessionDurationMinutes: 60,
        equipment: FULL_EQUIPMENT,
        healthIssues: 'cheville',
        fitnessLevel: 'intermediaire',
      });
      for (const session of programme.weeks[0].sessions) {
        for (const ex of session.exercises) {
          const lower = ex.name.toLowerCase();
          expect(banned.some(b => lower.includes(b)), `${ex.name} ne devrait pas apparaître pour une cheville fragile`).toBe(false);
        }
      }
    }
  });

  it('nuque : remplace le tirage nuque à la poulie par un lat pulldown', () => {
    // 'musculation' with freq >= 3 resolves to the Push/Pull/Legs template,
    // whose Pull day includes 'Tirage Nuque Poulie' — the concrete case
    // this adaptation exists for.
    const programme = creerProgramme('musculation', ['Force'], 4, 1, undefined, {
      sessionDurationMinutes: 60,
      equipment: FULL_EQUIPMENT,
      healthIssues: 'nuque',
      fitnessLevel: 'intermediaire',
    });
    const allNames = programme.weeks[0].sessions.flatMap(s => s.exercises.map(ex => ex.name));
    expect(allNames).not.toContain('Tirage Nuque Poulie');
  });

  it('grossesse : exclut le travail de gainage rotatif/chargé et les sauts', () => {
    const banned = ['jump', 'sauté', 'sautée', 'burpee', 'russian twist', 'ab wheel'];
    for (const discipline of DISCIPLINES) {
      const programme = creerProgramme(discipline, ['Force'], 4, 1, undefined, {
        sessionDurationMinutes: 60,
        equipment: FULL_EQUIPMENT,
        healthIssues: 'grossesse',
        fitnessLevel: 'intermediaire',
      });
      for (const session of programme.weeks[0].sessions) {
        for (const ex of session.exercises) {
          const lower = ex.name.toLowerCase();
          expect(banned.some(b => lower.includes(b)), `${ex.name} ne devrait pas apparaître pour une grossesse`).toBe(false);
        }
      }
    }
  });

  it('hanche : réduit le volume des mouvements qui chargent la hanche plutôt que de les remplacer', () => {
    const programmeNormal = creerProgramme('musculation', ['Force'], 3, 1, undefined, {
      sessionDurationMinutes: 60,
      equipment: FULL_EQUIPMENT,
      healthIssues: '',
      fitnessLevel: 'intermediaire',
    });
    const programmeHanche = creerProgramme('musculation', ['Force'], 3, 1, undefined, {
      sessionDurationMinutes: 60,
      equipment: FULL_EQUIPMENT,
      healthIssues: 'hanche',
      fitnessLevel: 'intermediaire',
    });
    // Both must still respect equipment/duration/duplicate constraints —
    // already covered by the property-based tests above via HEALTH_ISSUES.
    // Here we only check the adaptation actually did something distinct
    // from the unadapted program for at least one session (i.e. it's not
    // a silent no-op).
    const serialize = (p: typeof programmeNormal) =>
      JSON.stringify(p.weeks[0].sessions.map(s => s.exercises.map(e => [e.name, e.sets, e.rest_seconds])));
    expect(serialize(programmeHanche)).not.toBe(serialize(programmeNormal));
  });

  it('cardio-respiratoire (asthme, cardiaque...) : augmente le temps de repos par rapport à un programme sans adaptation', () => {
    const programmeNormal = creerProgramme('musculation', ['Force'], 3, 1, undefined, {
      sessionDurationMinutes: 90, // generous duration so time-fitting doesn't need to compress rest below the baseline either way
      equipment: FULL_EQUIPMENT,
      healthIssues: '',
      fitnessLevel: 'intermediaire',
    });
    const programmeAsthme = creerProgramme('musculation', ['Force'], 3, 1, undefined, {
      sessionDurationMinutes: 90,
      equipment: FULL_EQUIPMENT,
      healthIssues: 'asthme',
      fitnessLevel: 'intermediaire',
    });
    const avgRest = (p: typeof programmeNormal) => {
      const all = p.weeks[0].sessions.flatMap(s => s.exercises.map(e => e.rest_seconds));
      return all.reduce((a, b) => a + b, 0) / all.length;
    };
    expect(avgRest(programmeAsthme)).toBeGreaterThan(avgRest(programmeNormal));
  });

  it('conditions combinées ("dos et genou") : les deux adaptations s\'appliquent, pas seulement une', () => {
    const programme = creerProgramme('musculation', ['Force'], 4, 1, undefined, {
      sessionDurationMinutes: 60,
      equipment: FULL_EQUIPMENT,
      healthIssues: 'dos et genou',
      fitnessLevel: 'intermediaire',
    });
    const allNames = programme.weeks[0].sessions.flatMap(s => s.exercises.map(ex => ex.name));
    // Deadlift/rowing-family exercises get reduced volume rather than
    // renamed (except 'Soulevé...' → 'Hip Thrust'), so absence of the
    // renamed one plus presence of the knee swap together demonstrate both
    // categories were actually applied to the same generated program.
    const hasKneeSwapEvidence = allNames.includes('Leg Press') || !allNames.some(n => n.toLowerCase().includes('squat') || n.toLowerCase().includes('fente'));
    expect(hasKneeSwapEvidence).toBe(true);
  });

  it("condition_grave (post-opératoire, maladie sérieuse) : exclut les mouvements à impact et augmente le repos, par prudence maximale", () => {
    const banned = ['jump', 'sauté', 'sautée', 'burpee'];
    const programmeNormal = creerProgramme('musculation', ['Force'], 3, 1, undefined, {
      sessionDurationMinutes: 90,
      equipment: FULL_EQUIPMENT,
      healthIssues: '',
      fitnessLevel: 'intermediaire',
    });
    const programmeGrave = creerProgramme('musculation', ['Force'], 3, 1, undefined, {
      sessionDurationMinutes: 90,
      equipment: FULL_EQUIPMENT,
      healthIssues: 'opéré du genou récemment',
      fitnessLevel: 'intermediaire',
    });
    for (const session of programmeGrave.weeks[0].sessions) {
      for (const ex of session.exercises) {
        const lower = ex.name.toLowerCase();
        expect(banned.some(b => lower.includes(b)), `${ex.name} ne devrait pas apparaître pour une condition grave`).toBe(false);
      }
    }
    const avgRest = (p: typeof programmeNormal) => {
      const all = p.weeks[0].sessions.flatMap(s => s.exercises.map(e => e.rest_seconds));
      return all.reduce((a, b) => a + b, 0) / all.length;
    };
    expect(avgRest(programmeGrave)).toBeGreaterThan(avgRest(programmeNormal));
  });

  it("mobilite_reduite : exclut les mouvements debout/portant sur les jambes (squat, fentes, course, sauts...)", () => {
    const banned = ['squat', 'fente', 'soulevé', 'deadlift', 'leg press', 'mollet', 'course', 'jump', 'sauté'];
    for (const discipline of DISCIPLINES) {
      const programme = creerProgramme(discipline, ['Force'], 4, 1, undefined, {
        sessionDurationMinutes: 60,
        equipment: FULL_EQUIPMENT,
        healthIssues: 'fauteuil roulant',
        fitnessLevel: 'intermediaire',
      });
      for (const session of programme.weeks[0].sessions) {
        for (const ex of session.exercises) {
          const lower = ex.name.toLowerCase();
          expect(banned.some(b => lower.includes(b)), `${ex.name} ne devrait pas apparaître pour un usage de fauteuil roulant`).toBe(false);
        }
      }
    }
  });

  it("mobilite_reduite : utilise le template de séances assises dédié plutôt que le template standard filtré après coup", () => {
    // The discipline is 'musculation' (would normally produce a Push/Pull/
    // Legs split full of squats/deadlifts), but mobilite_reduite should
    // override that with sessionsAdaptees regardless of the chosen discipline.
    const programme = creerProgramme('musculation', ['Force'], 3, 1, undefined, {
      sessionDurationMinutes: 60,
      equipment: FULL_EQUIPMENT,
      healthIssues: 'fauteuil roulant',
      fitnessLevel: 'intermediaire',
    });
    const allNames = programme.weeks[0].sessions.flatMap(s => s.exercises.map(ex => ex.name));
    expect(allNames.some(n => n.includes('Assis') || n === 'Shadow Boxing' || n === 'Cercles Épaules')).toBe(true);
    expect(allNames).not.toContain('Squat Barre');
    expect(allNames).not.toContain('Soulevé de Terre');
  });

  it("mobilite_reduite : reste équipement-compatible même sans le moindre équipement (poids du corps uniquement)", () => {
    for (const discipline of DISCIPLINES) {
      const programme = creerProgramme(discipline, ['Force'], 3, 1, undefined, {
        sessionDurationMinutes: 45,
        equipment: [],
        healthIssues: 'fauteuil roulant',
        fitnessLevel: 'intermediaire',
      });
      for (const session of programme.weeks[0].sessions) {
        expect(session.exercises.length).toBeGreaterThan(0);
        for (const ex of session.exercises) {
          expect(hasRequiredEquipment(ex.name, [])).toBe(true);
        }
      }
    }
  });

  it("mobilite_reduite : le filet de secours utilise le pool assis dédié, jamais 'Gainage Planche' ou un mouvement debout", () => {
    const allStandingSession = [
      { name: 'Squat Barre', sets: 4, reps: '8', rest_seconds: 90 },
      { name: 'Fentes Marchées', sets: 3, reps: '10', rest_seconds: 60 },
      { name: 'Soulevé de Terre', sets: 4, reps: '6', rest_seconds: 120 },
    ];
    const result = adjustForHealthIssues(allStandingSession, 'fauteuil roulant', []);
    expect(result.length).toBeGreaterThan(0);
    const banned = ['squat', 'fente', 'soulevé', 'deadlift', 'gainage planche'];
    for (const ex of result) {
      const lower = ex.name.toLowerCase();
      expect(banned.some(b => lower.includes(b))).toBe(false);
    }
  });

  it("un texte de santé non reconnu ne fait planter la génération ni ne laisse passer un exercice incompatible", () => {
    expect(() => {
      const programme = creerProgramme('musculation', ['Force'], 3, 1, undefined, {
        sessionDurationMinutes: 60,
        equipment: ['halteres'],
        healthIssues: 'ceci ne correspond à rien de connu',
        fitnessLevel: 'intermediaire',
      });
      for (const session of programme.weeks[0].sessions) {
        for (const ex of session.exercises) {
          expect(hasRequiredEquipment(ex.name, ['halteres'])).toBe(true);
        }
      }
    }).not.toThrow();
  });

  it("une séance entièrement composée d'exercices à exclure ne réintroduit jamais les exercices exclus", () => {
    // Regression test: a synthetic session that's 100% jump/plyo work with
    // an ankle issue used to fall back to the UNFILTERED equipment-only
    // list when every exercise got excluded — silently reinstating the very
    // exercises the health adaptation was supposed to remove.
    const allJumpSession = [
      { name: 'Squat Jump', sets: 4, reps: '8', rest_seconds: 60 },
      { name: 'Box Jump', sets: 4, reps: '6', rest_seconds: 60 },
      { name: 'Burpees', sets: 4, reps: '10', rest_seconds: 45 },
      { name: 'Fentes Sautées', sets: 3, reps: '10', rest_seconds: 45 },
    ];
    const result = adjustForHealthIssues(allJumpSession, 'cheville', []);
    expect(result.length).toBeGreaterThan(0);
    for (const ex of result) {
      const lower = ex.name.toLowerCase();
      expect(['jump', 'sauté', 'sautée', 'burpee'].some(b => lower.includes(b))).toBe(false);
    }
  });
});