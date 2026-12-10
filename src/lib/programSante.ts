// Détection des problèmes de santé et des signaux d'alerte dans le texte
// libre saisi par l'utilisateur. Données et fonctions pures, utilisées par
// le générateur (programTemplates.ts) pour adapter ou bloquer un programme.

const RED_FLAG_KEYWORDS = [
  'douleur thoracique', 'douleur a la poitrine', 'douleur dans la poitrine', 'douleur poitrine',
  'perte de conscience', 'evanouissement', 'malaise cardiaque',
  'urgence vitale', 'urgence medicale',
  'essoufflement au repos', 'difficulte a respirer au repos',
  'vertiges severes', 'vertiges intenses',
];

export function detectRedFlags(healthIssues: string): string[] {
  if (!healthIssues.trim()) return [];
  const normalized = normalizeHealthText(healthIssues);
  return RED_FLAG_KEYWORDS.filter(kw => keywordMatches(normalized, kw));
}

export type HealthCategory =
  | 'dos' | 'epaule' | 'clavicule' | 'genou' | 'poignet' | 'coude'
  | 'hanche' | 'cheville' | 'pied' | 'nuque' | 'ischio_jambiers' | 'mollet' | 'aine' | 'cotes'
  | 'grossesse' | 'cardio_respiratoire'
  | 'condition_grave' | 'mobilite_reduite';

export const HEALTH_CATEGORY_LABELS: Record<HealthCategory, string> = {
  dos: 'Dos / lombaires',
  epaule: 'Épaule',
  clavicule: 'Clavicule',
  genou: 'Genou',
  poignet: 'Poignet',
  coude: 'Coude',
  hanche: 'Hanche',
  cheville: 'Cheville',
  pied: 'Pied / voûte plantaire',
  nuque: 'Nuque / cervicales',
  ischio_jambiers: 'Ischio-jambiers',
  mollet: 'Mollet',
  aine: 'Aine / adducteurs',
  cotes: 'Côtes / thorax',
  grossesse: 'Grossesse',
  cardio_respiratoire: 'Cardio-respiratoire',
  condition_grave: 'Condition médicale sérieuse / post-opératoire',
  mobilite_reduite: 'Mobilité réduite / fauteuil roulant',
};

// Categories where automated, keyword-based exercise adaptation genuinely
// cannot substitute for individualized medical guidance. The generator
// still applies its most conservative general adjustments for these (see
// adjustForHealthIssues), but the UI requires an explicit confirmation of
// medical clearance before generating anything — a passive disclaimer isn't
// a strong enough safeguard for this level of risk.
//
// 'mobilite_reduite' is deliberately NOT in this list: a permanent mobility
// difference isn't itself a medical risk requiring clearance to exercise —
// treating it that way would be patronizing. It gets its own dedicated,
// respectful messaging instead (see HealthNotesFeedback).
export const HIGH_RISK_HEALTH_CATEGORIES: HealthCategory[] = ['grossesse', 'cardio_respiratoire', 'condition_grave'];

const HEALTH_CATEGORY_KEYWORDS: Record<HealthCategory, string[]> = {
  dos: ['dos', 'back', 'colonne', 'lombalgie', 'lombaire', 'sciatique', 'hernie discale', 'hernie', 'sacro', 'vertebre', 'scoliose'],
  // Bare 'luxation' stays here (in addition to 'luxation epaule'): an
  // unqualified "je me suis fait une luxation" overwhelmingly means the
  // shoulder in everyday French, so this is a sane default rather than a
  // silent non-match — the aine/hanche categories still catch it too when
  // a hip/groin word is also present, since detection is additive.
  epaule: ['epaule', 'shoulder', 'coiffe', 'rotateurs', 'luxation', 'luxation epaule', 'impingement', 'bursite epaule', 'capsulite', 'tendinite epaule', 'labrum epaule'],
  clavicule: ['clavicule', 'collarbone', 'acromio-claviculaire', 'acromioclaviculaire'],
  genou: [
    'genou', 'genoux', 'knee', 'menisque', 'rotule', 'ligament', 'ligaments croises', 'lca', 'lcp',
    'tendinite rotulienne', 'tendinopathie rotulienne', "syndrome de l'essuie-glace", 'bandelette ilio-tibiale',
    "patte d'oie", 'chondromalacie', 'runner knee', "genou du coureur",
  ],
  poignet: ['poignet', 'wrist', 'canal carpien', 'tfcc'],
  coude: ['coude', 'elbow', 'epicondylite', 'tennis elbow', 'golfeur', 'epitrochleite'],
  hanche: ['hanche', 'hip', 'bassin', 'piriforme', 'labrum hanche', 'conflit femoro-acetabulaire', 'bursite hanche', 'trochanter'],
  // Bare 'entorse' stays here for the same reason as 'luxation' above: an
  // unqualified sprain overwhelmingly means the ankle colloquially.
  cheville: ['cheville', 'ankle', 'entorse', 'entorse cheville', 'entorse de cheville', 'foulure', "tendon d'achille", 'tendinite achille', 'rupture du tendon'],
  pied: [
    'pied', 'pieds', 'foot', 'fasciite plantaire', 'aponevrosite plantaire', 'voute plantaire',
    'metatarsalgie', 'nevrome de morton', 'epine calcaneenne', 'orteil', 'hallux valgus', "oignon",
  ],
  nuque: ['nuque', 'cervical', 'torticolis', 'cervicalgie'],
  ischio_jambiers: [
    'ischio', 'ischio-jambier', 'ischio jambier', 'ischios', 'hamstring', 'arriere de cuisse',
    'claquage ischio', 'dechirure ischio', 'elongation ischio',
  ],
  mollet: ['mollet', 'mollets', 'calf', 'claquage mollet', 'dechirure mollet', 'elongation mollet', 'crampe mollet'],
  aine: [
    'aine', 'groin', 'adducteur', 'adducteurs', 'pubalgie', 'pubalgie sportive',
    'claquage adducteur', 'dechirure adducteur', 'tendinite adducteur',
  ],
  cotes: ['cote', 'cotes', 'thorax', 'thoracique', 'sternum', 'intercostal', 'cage thoracique'],
  grossesse: ['grossesse', 'enceinte', 'pregnant', 'pregnancy'],
  cardio_respiratoire: ['cardiaque', 'coeur', 'hypertension', 'asthme', 'souffle court', 'essoufflement', 'tension arterielle', 'diabete'],
  condition_grave: [
    'operation', 'chirurgie', 'opere', 'operee', 'post-operatoire', 'postoperatoire',
    'fracture', 'fissure osseuse', 'avc', 'infarctus', 'cancer', 'osteoporose', 'osteopenie', 'fibromyalgie',
    'epilepsie', 'sclerose en plaques', 'prothese', 'implant', 'anevrisme', 'arthrose', 'arthrite', 'polyarthrite',
  ],
  mobilite_reduite: [
    'fauteuil roulant', 'fauteuil', 'paraplegie', 'paraplegique', 'tetraplegie', 'tetraplegique',
    'amputation', 'amputee', 'amputé', 'paralysie', 'hemiplegie', 'mobilite reduite', 'handicap moteur',
  ],
};

function normalizeHealthText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, ''); // strip accents (é→e, etc.)
}

// Word-boundary-safe substring check: keeps every keyword list free-form
// (multi-word phrases like "tennis elbow" still match fine, since \b only
// needs to align at the phrase's own start/end) while preventing short
// single-word keywords from firing inside an unrelated longer word — e.g.
// 'aine' (groin) matching inside "la sem-AINE dernière", or 'dos' (back)
// matching inside "mon dos-SIER médical". Plain .includes() can't tell the
// difference; this can. Regexes are precompiled once (not per call) since
// this runs across every keyword for every generated program.
const KEYWORD_REGEX_CACHE = new Map<string, RegExp>();
function keywordMatches(normalized: string, keyword: string): boolean {
  let re = KEYWORD_REGEX_CACHE.get(keyword);
  if (!re) {
    const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    re = new RegExp(`\\b${escaped}\\b`);
    KEYWORD_REGEX_CACHE.set(keyword, re);
  }
  return re.test(normalized);
}

export function detectHealthCategories(healthIssues: string): HealthCategory[] {
  if (!healthIssues.trim()) return [];
  const normalized = normalizeHealthText(healthIssues);
  return (Object.keys(HEALTH_CATEGORY_KEYWORDS) as HealthCategory[])
    .filter(category => HEALTH_CATEGORY_KEYWORDS[category].some(kw => keywordMatches(normalized, kw)));
}

// ── Règles d'exclusion et de remplacement par catégorie de santé ─────────
// Sorties du générateur (programTemplates.ts) : de simples tests sur le nom
// de l'exercice, sans dépendance au reste du générateur.

const STANDING_DEPENDENT_KEYWORDS = [
  'squat', 'fente', 'soulevé', 'deadlift', 'leg press', 'leg curl', 'leg extension',
  'mollet', 'calf', 'step up', 'step-up', 'course', 'running', 'sprint', 'marche',
  'saut', 'jump', 'box jump', 'fentes', 'fartlek', 'tapis roulant',
  'cycling', 'vélo', 'velo', 'rameur', 'rowing machine', 'elliptique', 'stepper',
  // Floor/all-fours/standing-dependent stretches — same reasoning, different
  // vocabulary (these are named in stretch/mobility terms, not exercise
  // terms, so none of the keywords above would have caught them).
  'cat-cow', 'quatre pattes', 'toucher orteils', 'hip flexor',
];

export function isExcludedForHealth(exerciseName: string, categories: HealthCategory[], ageCaution = false): boolean {
  if (categories.length === 0 && !ageCaution) return false;
  const nameLower = exerciseName.toLowerCase();
  if (categories.includes('coude') && (nameLower.includes('curl') || nameLower.includes('traction'))) return true;
  // Dips load the shoulder girdle/collarbone directly through a compressed
  // range with no easy way to reduce that load (unlike a bench/overhead
  // press, which has a dumbbell regression) — excluded outright rather than
  // guessed at, same reasoning as coude's curl/traction exclusion above.
  if (categories.includes('clavicule') && nameLower.includes('dips')) return true;
  const isJumpBased = nameLower.includes('jump') || nameLower.includes('sauté') || nameLower.includes('sautée') || nameLower.includes('burpee');
  // Genou douloureux : pas de sauts ni de burpees (réception = gros choc
  // sur le genou), comme pour la cheville.
  if ((categories.includes('cheville') || categories.includes('genou') || categories.includes('condition_grave') || categories.includes('mollet') || categories.includes('pied') || ageCaution) && isJumpBased) return true;
  // Running/sprinting is excluded outright (rather than reduced) for these
  // four categories: there's no lighter "regression" version of a sprint
  // the way there is for, say, a squat, so the safest default is to drop
  // it and let the session's other cardio/strength work carry the load.
  const isRunBased = nameLower.includes('course') || nameLower.includes('running') || nameLower.includes('sprint') || nameLower.includes('fartlek') || nameLower.includes('tapis roulant');
  if ((categories.includes('ischio_jambiers') || categories.includes('mollet') || categories.includes('pied') || categories.includes('aine')) && isRunBased) return true;
  if (
    categories.includes('grossesse') &&
    (isJumpBased || nameLower.includes('russian twist') || nameLower.includes('ab wheel'))
  ) return true;
  if (categories.includes('mobilite_reduite') && STANDING_DEPENDENT_KEYWORDS.some(kw => nameLower.includes(kw))) return true;
  return false;
}

/**
 * Rowings où le buste penché en avant tient la charge avec les lombaires.
 * Les autres (un bras appuyé sur un banc, assis à la poulie, sous une table,
 * à la machine) ne chargent pas le bas du dos et restent permis avec un mal
 * de dos. Avant, tout ce qui contenait « rowing » était écarté, et sans
 * matériel la séance n'avait plus aucun tirage.
 */
export function estRowingPenche(nomMinuscule: string): boolean {
  return /buste penché|pendlay|landmine|t-bar|tirage horizontal barre|rowing barre|rowing kettlebell|renegade/.test(nomMinuscule);
}

// Remplaçants sûrs quand un exercice est écarté pour raison de santé et que
// rien de compatible n'existe dans son propre schéma de mouvement : avant,
// l'exercice disparaissait, et une séance pouvait perdre tout son travail
// de jambes (genou) ou de dos (lombaires).
export const SUBSTITUTS_SANTE: { si: (n: string) => boolean; noms: string[] }[] = [
  { si: n => /squat|fente|step up|box jump|pistol/.test(n), noms: ['Leg Press', 'Leg Extension', 'Chaise (Wall Sit)', 'Pont Fessier (Glute Bridge)', 'Pont Fessier Unilatéral'] },
  { si: n => /soulevé|deadlift|good morning/.test(n), noms: ['Leg Curl Assis', 'Leg Curl', 'Leg Curl Glissé', 'Hip Thrust', 'Pont Fessier (Glute Bridge)', 'Pont Fessier Unilatéral'] },
  { si: n => /rowing|tirage horizontal/.test(n), noms: ['Rowing Haltère Un Bras', 'Tirage Horizontal', 'Rowing sous Table', 'Lat Pulldown', 'Tirage Élastique Horizontal'] },
];

// Read-only mirror of every category-specific condition in
// adjustForHealthIssues (rename, de-load, or outright exclude), used to
// keep exercise rotation limited to candidates that function would have
// left untouched. Rotation can't just call adjustForHealthIssues itself a
// second time on an already-adjusted session — several of its branches
// (e.g. 'dos', 'hanche', age/cardio caution) reduce sets/increase rest
// every time they run, so a second pass would double-apply that reduction.
export function isHealthSensitive(exerciseName: string, categories: HealthCategory[], ageCaution: boolean): boolean {
  if (categories.length === 0 && !ageCaution) return false;
  const n = exerciseName.toLowerCase();
  if (categories.includes('dos') && (n.includes('soulevé') || n.includes('deadlift') || estRowingPenche(n) || n.includes('good morning'))) return true;
  if (categories.includes('genou') && (n.includes('jump') || n.includes('sauté') || n.includes('burpee'))) return true;
  if ((categories.includes('epaule') || categories.includes('clavicule')) && (n.includes('développé') || n.includes('bench') || n.includes('dips'))) return true;
  if (categories.includes('genou') && (n.includes('squat') || n.includes('fente') || n.includes('step up') || n.includes('box jump'))) return true;
  if (categories.includes('poignet') && (n.includes('pompes') || n.includes('push'))) return true;
  if (categories.includes('hanche') && (n.includes('fente') || n.includes('squat') || n.includes('hip thrust') || n.includes('step up'))) return true;
  if (categories.includes('nuque') && (n.includes('tirage nuque') || n.includes('shrugs'))) return true;
  if (categories.includes('ischio_jambiers') && (n.includes('soulevé') || n.includes('deadlift') || n.includes('leg curl') || n.includes('good morning') || n.includes('nordic'))) return true;
  if (categories.includes('mollet') && (n.includes('mollet') || n.includes('calf'))) return true;
  if (categories.includes('aine') && (n.includes('sumo') || n.includes('fente latérale') || n.includes('adduct') || n.includes('abduct'))) return true;
  if (categories.includes('cotes') && (n.includes('développé') || n.includes('bench') || n.includes('russian twist') || n.includes('wood chop') || n.includes('rotation'))) return true;
  if (
    (categories.includes('cardio_respiratoire') || categories.includes('condition_grave') || categories.includes('mollet') || categories.includes('pied') || categories.includes('cotes') || ageCaution) &&
    (n.includes('jump') || n.includes('sprint') || n.includes('burpee') || n.includes('sauté') || n.includes('sautée'))
  ) return true;
  return isExcludedForHealth(exerciseName, categories, ageCaution);
}

