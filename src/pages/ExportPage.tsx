import { useEffect, useState, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { Download, CircleAlert as AlertCircle, CircleCheck as CheckCircle } from 'lucide-react';
import { pdf } from '@react-pdf/renderer';
import ProgramPdfDocument from '../components/ProgramPdfDocument';

interface WeekSession {
  week_number: number;
  theme: string;
  sessions: SessionData[];
}

interface SessionData {
  day: string;
  session_type: string;
  duration_minutes: number;
  exercises: ExerciseData[];
}

interface ExerciseData {
  name: string;
  sets: number;
  reps: string;
  rest_seconds: number;
}

interface TrainingProgram {
  id: string;
  title: string;
  version: number;
  duration_weeks: number;
  program_data?: { weeks: WeekSession[] };
  ai_notes?: string;
}

interface UserProfile {
  full_name?: string;
  age?: number;
  weight_kg?: number;
  sport_discipline?: string;
  physical_goal?: string;
  training_frequency?: number;
}

interface CaloriePlan {
  daily_calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  notes?: string;
}

export default function ExportPage() {
  const { user } = useAuth();
  const [programme, setProgramme] = useState<TrainingProgram | null>(null);
  const [profil, setProfil] = useState<UserProfile | null>(null);
  const [planNutrition, setPlanNutrition] = useState<CaloriePlan | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [succes, setSucces] = useState(false);
  const [erreur, setErreur] = useState('');

  const charger = useCallback(async () => {
    if (!user) return;
    try {
      const [{ data: prog }, { data: prof }, { data: plan }] = await Promise.all([
        supabase.from('training_programs').select('*').eq('user_id', user.id).order('version', { ascending: false }).limit(1).maybeSingle(),
        supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
        supabase.from('calorie_plans').select('*').eq('user_id', user.id).order('created_at', { ascending: false }).limit(1).maybeSingle(),
      ]);
      setErreur('');
      setProgramme(prog);
      setProfil(prof);
      setPlanNutrition(plan);
    } catch {
      setErreur('Impossible de charger les données.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional fetch-on-mount; the lint rule flags this call site even when no setState happens synchronously before the first await
  useEffect(() => { charger(); }, [charger]);

  const exporterPdf = async () => {
    if (!programme) return;
    setExporting(true);
    setErreur('');
    try {
      const blob = await pdf(
        <ProgramPdfDocument
          programme={programme}
          profil={profil}
          planNutrition={planNutrition}
          generatedOn={new Date().toLocaleDateString('fr-FR')}
        />
      ).toBlob();

      const url = URL.createObjectURL(blob);
      const lien = document.createElement('a');
      lien.href = url;
      lien.download = `Spartan_Programme_${new Date().getTime()}.pdf`;
      document.body.appendChild(lien);
      lien.click();
      document.body.removeChild(lien);
      URL.revokeObjectURL(url);

      setSucces(true);
      setTimeout(() => setSucces(false), 3000);
    } catch {
      setErreur('Erreur lors de l\'export. Réessayez.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <h1 className="font-display m-0" style={{ fontSize: 32, fontWeight: 700, lineHeight: 1.1, color: '#f0f2fa' }}>Export des données</h1>

      {erreur && (
        <div role="alert" className="flex items-center gap-2 p-3 rounded-xl text-sm" style={{ background: 'rgba(200,100,0,0.10)', border: '1px solid rgba(200,100,0,0.25)', color: '#e0a060' }}>
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          {erreur}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-3 gap-4">
          {[1,2,3].map(k => <div key={k} className="card animate-pulse h-24" />)}
        </div>
      ) : (
        <>
          {/* Données disponibles */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              { label: 'Programme', data: programme, val: programme?.title },
              { label: 'Profil', data: profil, val: profil?.full_name },
              { label: 'Plan nutritionnel', data: planNutrition, val: planNutrition ? `${planNutrition.daily_calories} kcal` : null },
            ].map(item => (
              <div key={item.label} className={item.data ? 'card-steel' : 'card'}>
                <div className="flex items-center gap-2 mb-2">
                  {item.data
                    ? <CheckCircle className="w-4 h-4" style={{ color: '#c8a060' }} />
                    : <AlertCircle className="w-4 h-4" style={{ color: '#40425a' }} />}
                  <p className="stat-label">{item.label}</p>
                </div>
                <p className="text-sm font-semibold" style={{ color: item.data ? '#c0c2d8' : '#40425a' }}>
                  {item.val || 'Non disponible'}
                </p>
              </div>
            ))}
          </div>

          {/* Contenu exporté */}
          <div className="card">
            <h2 className="text-sm font-bold mb-3" style={{ color: '#d8daf0' }}>Contenu inclus dans l'export</h2>
            <ul className="space-y-1.5">
              {[
                'Profil utilisateur complet',
                'Programme d\'entraînement — ' + (programme?.duration_weeks ?? '—') + ' semaines détaillées',
                'Tous les exercices avec séries, reps et temps de repos',
                'Plan nutritionnel (si disponible)',
                'Conseils d\'entraînement personnalisés',
              ].map((item, i) => (
                <li key={i} className="flex items-center gap-2 text-sm" style={{ color: '#a0a2b8' }}>
                  <span className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: programme ? '#00c8ff' : '#40425a' }} />
                  {item}
                </li>
              ))}
            </ul>
          </div>

          {/* Bouton export */}
          <button
            onClick={exporterPdf}
            disabled={exporting || !programme}
            className="btn-primary w-full py-3 text-base justify-center"
            style={{ opacity: !programme ? 0.4 : 1 }}
          >
            {exporting ? (
              <><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />Export en cours...</>
            ) : (
              <><Download className="w-5 h-5" />Télécharger (format PDF)</>
            )}
          </button>
          {!programme && (
            <p className="text-xs text-center" style={{ color: '#8083a9' }}>
              Créez un programme d'entraînement pour activer l'export
            </p>
          )}

          <div className="card-steel text-sm">
            <p className="font-semibold mb-1" style={{ color: '#c8a060' }}>Astuce</p>
            <p style={{ color: '#a0a2b8' }}>Le fichier PDF est mis en page automatiquement (semaines, séances, tableaux d'exercices) et prêt à être imprimé ou partagé tel quel.</p>
          </div>
        </>
      )}

      {succes && (
        <div role="status" aria-live="polite" className="fixed bottom-6 right-6 flex items-center gap-3 px-5 py-3 rounded-xl shadow-lg animate-slide-up"
          style={{ background: 'rgba(0,144,192,0.90)', border: '1px solid rgba(0,200,255,0.50)', color: '#c8a060' }}>
          <CheckCircle className="w-5 h-5" style={{ color: '#c8a060' }} />
          Export téléchargé avec succès !
        </div>
      )}
    </div>
  );
}