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
