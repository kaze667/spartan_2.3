import { CircleAlert as AlertCircle, ShieldAlert, TriangleAlert as SirenIcon, Info } from 'lucide-react';
import { detectHealthCategories, detectRedFlags, HEALTH_CATEGORY_LABELS, HIGH_RISK_HEALTH_CATEGORIES } from '../lib/programTemplates';

interface HealthNotesFeedbackProps {
  healthIssues: string;
  /** Current value of the "I have medical clearance" checkbox. Ignored (and hidden) when no high-risk category is detected. */
  medicalClearanceConfirmed?: boolean;
  onMedicalClearanceChange?: (confirmed: boolean) => void;
}

// Shown under every "blessures / limitations physiques" textarea that feeds
// into program generation (onboarding + le générateur de programme), so the
// adaptation the generator applies is never a silent black box: the user
// sees exactly what was understood from their text, and is warned instead
// of reassured when nothing was recognized.
export default function HealthNotesFeedback({ healthIssues, medicalClearanceConfirmed, onMedicalClearanceChange }: HealthNotesFeedbackProps) {
  if (!healthIssues.trim()) return null;

  const redFlags = detectRedFlags(healthIssues);

  // Red flags override everything else: no chips, no confirmation checkbox
  // to tick past — this is a hard stop, not a "proceed with caution".
  if (redFlags.length > 0) {
    return (
      <div role="alert" className="flex items-start gap-2.5 text-sm p-3 rounded-lg" style={{ background: 'rgba(255,60,60,0.12)', border: '1px solid rgba(255,60,60,0.4)', color: '#ff8080' }}>
        <SirenIcon className="w-5 h-5 flex-shrink-0 mt-0.5" />
        <div>
          <p className="font-semibold">Ceci nécessite une attention médicale, pas un programme de sport.</p>
          <p className="mt-1 text-xs" style={{ color: '#ffb0b0' }}>
            Ce que tu as décrit ressemble à un symptôme qui doit être évalué par un médecin ou les urgences avant toute activité physique.
            La génération reste désactivée tant que ce texte est présent. Retire-le une fois que tu as vu un médecin.
          </p>
        </div>
      </div>
    );
  }

  const detected = detectHealthCategories(healthIssues);
  const highRisk = detected.filter(c => HIGH_RISK_HEALTH_CATEGORIES.includes(c));
  const mobiliteReduite = detected.includes('mobilite_reduite');

  return (
    <div className="space-y-2">
      {detected.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs" style={{ color: '#8083a9' }}>Adaptations reconnues :</span>
          {detected.map(cat => (
            <span key={cat} className="text-xs px-2 py-0.5 rounded-full font-medium" style={{ background: 'rgba(0,200,255,0.10)', color: '#4de8ff' }}>
              ✓ {HEALTH_CATEGORY_LABELS[cat]}
            </span>
          ))}
        </div>
      ) : (
        <div role="status" className="flex items-start gap-2 text-xs p-2 rounded-lg" style={{ background: 'rgba(255,160,60,0.08)', color: '#ffa03c' }}>
          <AlertCircle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
          <span>Aucune adaptation reconnue dans ce texte, les exercices ne seront donc pas modifiés pour cette limitation. Vérifie le programme généré, ou reformule avec un mot comme genou, dos ou grossesse.</span>
        </div>
      )}

      {mobiliteReduite && (
        <div className="flex items-start gap-2 text-xs p-2.5 rounded-lg" style={{ background: 'rgba(0,200,255,0.06)', border: '1px solid rgba(0,200,255,0.20)', color: '#9dd8ff' }}>
          <Info className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
          <span>
            Le programme utilisera une base de séances assises (haut du corps, mobilité) construite spécifiquement pour cette situation,
            pas les séances standards filtrées après coup. Ça reste une base générale et prudente, pas un suivi individuel.
            Pour un programme vraiment personnalisé, un professionnel en activité physique adaptée ou un club de sport adapté ira bien plus loin.
          </span>
        </div>
      )}

      {highRisk.length > 0 ? (
        <label
          className="flex items-start gap-2 text-xs p-2.5 rounded-lg cursor-pointer"
          style={{ background: 'rgba(255,90,90,0.08)', border: '1px solid rgba(255,90,90,0.25)', color: '#ff9a9a' }}
        >
          <input
            type="checkbox"
            checked={!!medicalClearanceConfirmed}
            onChange={e => onMedicalClearanceChange?.(e.target.checked)}
            className="mt-0.5 flex-shrink-0"
          />
          <span>
            <strong>Ce que tu as indiqué ({highRisk.map(c => HEALTH_CATEGORY_LABELS[c]).join(', ')}) demande l'avis d'un médecin.</strong> L'appli ne peut pas l'évaluer de façon sûre. Les adaptations ci-dessus sont générales et prudentes, pas une garantie de sécurité.
            <br /><br />
            Pendant tes séances, arrête une série dès qu'une douleur apparaît, et baisse la charge ou le nombre de séries si l'effort te paraît trop dur.
            <br /><br />
            Je confirme avoir l'accord de mon médecin (ou d'un professionnel de santé) pour pratiquer une activité physique dans ces conditions. Ces adaptations ne remplacent pas le suivi d'un médecin, d'un kinésithérapeute ou d'un coach.
          </span>
        </label>
      ) : (
        <div className="flex items-start gap-2 text-xs" style={{ color: '#8083a9' }}>
          <ShieldAlert className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
          <span>Ces adaptations sont automatiques et générales, pas un avis médical. Baisse la charge ou le nombre de séries si une séance te paraît trop dure. Pour une maladie sérieuse ou chronique, vois un médecin avant de suivre ce programme.</span>
        </div>
      )}
    </div>
  );
}