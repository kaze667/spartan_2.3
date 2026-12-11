import { csvSeances, csvTable, telecharger } from '../lib/exportDonnees';
import { dateLocale } from '../lib/dates';
import { useEffect, useState, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { Download, CircleAlert as AlertCircle, CircleCheck as CheckCircle } from 'lucide-react';
import { pdf } from '@react-pdf/renderer';
import ProgramPdfDocument from '../components/ProgramPdfDocument';
import RapportCoachPdf from '../components/RapportCoachPdf';
import { construireRapport } from '../lib/rapportCoach';
import { ajouterJours } from '../lib/dates';
import { classifyObjective } from '../lib/programTemplates';
import { normaliserPointsFaibles, type Archetype, type Level } from '../lib/programCoaching';
import type { Plafond } from '../lib/plafonds';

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

const EXPORTS_CSV = [
  { table: 'exercise_performances', fichier: 'seances', label: 'Séances', tri: 'training_date' },
  { table: 'body_measurements', fichier: 'mesures', label: 'Mesures', tri: 'measured_at' },
  { table: 'progress_logs', fichier: 'pesees', label: 'Pesées', tri: 'logged_at' },
  { table: 'meal_log_entries', fichier: 'repas', label: 'Repas', tri: 'log_date' },
  { table: 'sleep_log', fichier: 'sommeil', label: 'Sommeil', tri: 'log_date' },
];

export default function ExportPage() {
  const { user } = useAuth();
  const [programme, setProgramme] = useState<TrainingProgram | null>(null);
  const [profil, setProfil] = useState<UserProfile | null>(null);
  const [planNutrition, setPlanNutrition] = useState<CaloriePlan | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [succes, setSucces] = useState(false);
  const [erreur, setErreur] = useState('');
  const [exportCsv, setExportCsv] = useState<string | null>(null);

  const exporterCsv = async (table: string, fichier: string, tri: string) => {
    if (!user) return;
    setExportCsv(table);
    setErreur('');
    try {
      const { data, error } = await supabase.from(table).select('*').eq('user_id', user.id).order(tri, { ascending: true });
      if (error) throw error;
      const lignes = data ?? [];
      if (lignes.length === 0) { setErreur('Rien à exporter pour l\'instant dans cette catégorie.'); return; }
      telecharger(`spartan-${fichier}-${dateLocale()}.csv`, table === 'exercise_performances' ? csvSeances(lignes) : csvTable(lignes));
    } catch {
      setErreur('Export impossible. Vérifie ta connexion et réessaie.');
    } finally {
      setExportCsv(null);
    }
  };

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

  // Bilan pour un coach ou un kiné : les 4 dernières semaines. Une table
  // absente (migration pas encore passée) compte comme vide.
  const [bilanEnCours, setBilanEnCours] = useState(false);
  const exporterBilan = async () => {
    if (!user) return;
    setBilanEnCours(true);
    setErreur('');
    try {
      const auj = dateLocale();
      const depuis = ajouterJours(auj, -27);
      const lignes = async <T,>(q: PromiseLike<{ data: T[] | null; error: unknown }>) => { const { data, error } = await q; return error ? [] : (data ?? []); };
      const [perfs, nuits, sante, plafonds, exclus, pesees, prof] = await Promise.all([
        lignes(supabase.from('exercise_performances').select('exercise_name, training_date, weight_kg, sets_reps, target_sets, sets_data').eq('user_id', user.id).gte('training_date', depuis)),
        lignes(supabase.from('sleep_log').select('log_date, hours, quality, bedtime, wake_time, energy, soreness').eq('user_id', user.id).gte('log_date', depuis)),
        lignes(supabase.from('health_daily').select('day, resting_hr, hrv_ms, steps').eq('user_id', user.id).gte('day', depuis)),
        lignes(supabase.from('load_caps').select('scope, key, max_kg, reason').eq('user_id', user.id)),
        lignes(supabase.from('excluded_exercises').select('exercise_name, reason').eq('user_id', user.id)),
        lignes(supabase.from('progress_logs').select('logged_at, weight_kg').eq('user_id', user.id).gte('logged_at', depuis)),
        supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
      ]);
      const p = (prof.data ?? {}) as { full_name?: string; physical_goal?: string; sport_level?: string; weak_points?: string[] | null; health_notes?: string | null; sleep_target_hours?: number | null };
      const NIV: Record<string, Level> = { debutant: 'debutant', intermediaire: 'intermediaire', avance: 'avance', expert: 'avance' };
      const rapport = construireRapport({
        aujourdhui: auj,
        perfs: perfs as never, nuits: nuits as never, sante: sante as never,
        plafonds: (plafonds as Plafond[]).map(x => ({ ...x, max_kg: Number(x.max_kg) })),
        exclus: exclus as never,
        notesSante: p.health_notes ?? null,
        besoinSommeil: p.sleep_target_hours ?? 8,
        niveau: NIV[p.sport_level ?? ''] ?? 'intermediaire',
        archetype: (p.physical_goal ? classifyObjective(p.physical_goal) : 'hypertrophie') as Archetype,
        pointsFaibles: normaliserPointsFaibles(p.weak_points),
        pesees: (pesees as { logged_at: string; weight_kg: number }[]).map(x => ({ ...x, weight_kg: Number(x.weight_kg) })),
      });
      const blob = await pdf(
        <RapportCoachPdf r={rapport} nom={p.full_name || 'Spartiate'} objectif={p.physical_goal ?? null} generePar={new Date().toLocaleDateString('fr-FR')} />
      ).toBlob();
      const url = URL.createObjectURL(blob);
      const lien = document.createElement('a');
      lien.href = url;
      lien.download = `Spartan_Bilan_4_semaines_${auj}.pdf`;
      document.body.appendChild(lien);
      lien.click();
      lien.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setSucces(true);
      setTimeout(() => setSucces(false), 3000);
    } catch {
      setErreur('Le bilan n\'a pas pu être créé. Réessaie.');
    } finally {
      setBilanEnCours(false);
    }
  };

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
      setErreur('L\'export a échoué. Réessaie.');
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
                    : <AlertCircle className="w-4 h-4" style={{ color: '#8d90ad' }} />}
                  <p className="stat-label">{item.label}</p>
                </div>
                <p className="text-sm font-semibold" style={{ color: item.data ? '#c0c2d8' : '#6e7196' }}>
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
                'Programme d\'entraînement sur ' + (programme?.duration_weeks ?? '?') + ' semaines, séance par séance',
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
              Crée un programme pour pouvoir l'exporter
            </p>
          )}

          {/* Bilan pour un coach ou un kiné */}
          <div className="card">
            <h2 className="text-sm font-bold mb-1" style={{ color: '#d8daf0' }}>Bilan pour ton coach ou ton kiné</h2>
            <p className="text-sm mb-3" style={{ color: '#a0a2b8' }}>
              Un PDF de deux pages sur tes 4 dernières semaines : séances et charges, sommeil et récupération, charges plafonnées et gênes, volume par muscle. Il contient tes notes de santé : ne l'envoie qu'à quelqu'un de confiance.
            </p>
            <button onClick={exporterBilan} disabled={bilanEnCours} className="btn-secondary w-full justify-center text-sm" style={{ minHeight: 44 }}>
              {bilanEnCours ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <Download className="w-4 h-4" />}
              Télécharger le bilan (PDF)
            </button>
          </div>

          {/* Données brutes en tableur */}
          <div className="card">
            <h2 className="text-sm font-bold mb-1" style={{ color: '#d8daf0' }}>Mes données en tableur</h2>
            <p className="text-sm mb-3" style={{ color: '#a0a2b8' }}>
              Fichiers CSV à ouvrir dans Excel, LibreOffice ou Google Sheets, pour garder une copie ou faire tes propres calculs.
            </p>
            <div className="grid grid-cols-2 gap-2">
              {EXPORTS_CSV.map(e => (
                <button key={e.table} onClick={() => exporterCsv(e.table, e.fichier, e.tri)} disabled={exportCsv !== null}
                  className="btn-secondary justify-center text-sm" style={{ minHeight: 44 }}>
                  {exportCsv === e.table
                    ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    : <Download className="w-4 h-4" />}
                  {e.label}
                </button>
              ))}
            </div>
          </div>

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
          Export téléchargé.
        </div>
      )}
    </div>
  );
}