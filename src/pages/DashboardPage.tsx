import { useEffect, useState, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { TrendingUp, Zap, Clock, Flame, Target, Activity, Apple, ArrowRight, Waves, CircleCheck, PlayCircle } from 'lucide-react';
import { DISCIPLINES_SPORT } from '../lib/programTemplates';
import type { RoutineMobilite } from '../lib/mobilityTemplates';
import { pickEncouragement, contextFromStreak } from '../lib/encouragement';

interface Stats {
  totalSeances: number;
  exercicesDistincts: number;
  cetteSeamaine: number;
}

interface Profile {
  full_name: string;
  physical_goal: string;
  sport_discipline: string;
  sport_objectives: string[];
  weight_kg: number | null;
  target_weight_kg: number | null;
}

interface ExercisePerformance {
  exercise_name: string;
}

interface NutritionToday {
  targetCalories: number | null;
  consumedCalories: number;
}

interface MobiliteAujourdhui {
  enabled: boolean;
  faitAujourdhui: boolean;
  routine: RoutineMobilite | null;
}

function suggestedMealSlotLabel(): string {
  const hour = new Date().getHours();
  if (hour < 10) return 'Petit-déjeuner';
  if (hour < 14) return 'Déjeuner';
  if (hour < 18) return 'Collation';
  return 'Dîner';
}

function StatSkeleton() {
  return (
    <div className="card animate-pulse">
      <div className="w-8 h-8 rounded-lg mb-3" style={{ background: 'rgba(255,255,255,0.04)' }} />
      <div className="h-3 w-24 rounded mb-2" style={{ background: 'rgba(255,255,255,0.04)' }} />
      <div className="h-8 w-16 rounded" style={{ background: 'rgba(255,255,255,0.04)' }} />
    </div>
  );
}

const CONSEILS_PAR_DISCIPLINE: Record<string, string[]> = {
  musculation: [
    'Enregistrez vos charges après chaque séance pour tracker la progression',
    'La surcharge progressive est la clé : augmentez de 2,5 kg dès que vous atteignez la fourchette haute',
    'Dormez 7-9 h : 80 % de la croissance musculaire se fait la nuit',
  ],
  football: [
    'Travaillez l\'explosivité en début de séance, quand le système nerveux est frais',
    'La prévention des ischio-jambiers est prioritaire — intégrez les Nordic Hamstrings',
    'Hydratez-vous avant, pendant et après — même un déficit de 2 % impacte la performance',
  ],
  running: [
    'Respectez la règle 80/20 : 80 % de vos courses en zone 2 (facile), 20 % en intensité',
    'Le renforcement musculaire 2×/sem réduit les blessures de 30 % chez les coureurs',
    'Progressez graduellement : +10 % de volume max par semaine',
  ],
  arts_martiaux: [
    'La force fonctionnelle prime sur la masse — choisissez les exercices polyarticulaires',
    'Priorisez la récupération : votre pratique technique doit rester au top',
    'Travaillez la mobilité des hanches pour améliorer vos techniques de jambe',
  ],
  default: [
    'Maintenez la régularité dans vos entraînements',
    'Enregistrez vos performances après chaque séance',
    'Progressez graduellement, semaine après semaine',
  ],
};

export default function DashboardPage({ onNavigateNutrition, onNavigateMobility, onNavigateGuided }: { onNavigateNutrition?: () => void; onNavigateMobility?: () => void; onNavigateGuided?: () => void }) {
  const { user } = useAuth();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [poidsDepart, setPoidsDepart] = useState<number | null>(null);
  const [stats, setStats] = useState<Stats>({ totalSeances: 0, exercicesDistincts: 0, cetteSeamaine: 0 });
  const [nutritionToday, setNutritionToday] = useState<NutritionToday>({ targetCalories: null, consumedCalories: 0 });
  const [mobilite, setMobilite] = useState<MobiliteAujourdhui | null>(null);
  const [encouragement, setEncouragement] = useState('');
  const [loading, setLoading] = useState(true);
  const [erreur, setErreur] = useState('');

  const chargerDonnees = useCallback(async () => {
    if (!user) return;
    setErreur('');
    try {
      const today = new Date().toISOString().slice(0, 10);
      const [{ data: prof }, { data: toutes }, semaineRes, { data: premierLog }, { data: plan }, { data: repasJour }, { data: routineMobilite }, { data: streak }] = await Promise.all([
        supabase.from('profiles').select('full_name, physical_goal, sport_discipline, sport_objectives, weight_kg, target_weight_kg').eq('id', user.id).maybeSingle(),
        supabase.from('exercise_performances').select('exercise_name', { count: 'exact' }).eq('user_id', user.id),
        supabase.from('exercise_performances').select('id', { count: 'exact', head: true }).eq('user_id', user.id).gte('training_date', (() => { const d = new Date(); d.setDate(d.getDate() - 7); return d.toISOString().split('T')[0]; })()),
        supabase.from('progress_logs').select('weight_kg').eq('user_id', user.id).not('weight_kg', 'is', null).order('logged_at', { ascending: true }).limit(1).maybeSingle(),
        supabase.from('calorie_plans').select('daily_calories').eq('user_id', user.id).order('created_at', { ascending: false }).limit(1).maybeSingle(),
        supabase.from('meal_log_entries').select('calories').eq('user_id', user.id).eq('log_date', today),
        supabase.from('mobility_routines').select('enabled, routine_data, last_completed_at').eq('user_id', user.id).maybeSingle(),
        supabase.from('workout_streaks').select('current_streak, longest_streak, last_workout_date').eq('user_id', user.id).maybeSingle(),
      ]);

      setProfile(prof);
      setPoidsDepart(premierLog?.weight_kg ?? prof?.weight_kg ?? null);
      const nomDistincts = new Set((toutes ?? []).map((p: ExercisePerformance) => p.exercise_name)).size;
      setStats({
        totalSeances: toutes?.length ?? 0,
        exercicesDistincts: nomDistincts,
        cetteSeamaine: semaineRes.count ?? 0,
      });
      setNutritionToday({
        targetCalories: plan?.daily_calories ?? null,
        consumedCalories: (repasJour ?? []).reduce((sum: number, r: { calories: number }) => sum + Number(r.calories), 0),
      });
      setMobilite(routineMobilite?.enabled ? {
        enabled: true,
        faitAujourdhui: routineMobilite.last_completed_at === today,
        routine: routineMobilite.routine_data,
      } : null);
      setEncouragement(pickEncouragement(contextFromStreak(streak, today), user.id));
    } catch {
      setErreur('Impossible de charger les données. Vérifiez votre connexion.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional fetch-on-mount; the lint rule flags this call site even when no setState happens synchronously before the first await
  useEffect(() => { chargerDonnees(); }, [chargerDonnees]);

  const disciplineLabel = DISCIPLINES_SPORT.find(d => d.value === profile?.sport_discipline)?.label;
  const conseils = CONSEILS_PAR_DISCIPLINE[profile?.sport_discipline ?? ''] ?? CONSEILS_PAR_DISCIPLINE.default;

  const STATS = [
    { icone: <TrendingUp className="w-5 h-5" />, label: 'Total séances', valeur: stats.totalSeances, couleur: '#4de8ff', bg: 'rgba(0,200,255,0.10)' },
    { icone: <Zap className="w-5 h-5" />, label: 'Cette semaine', valeur: stats.cetteSeamaine, couleur: '#c8a060', bg: 'rgba(160,120,64,0.12)' },
    { icone: <Clock className="w-5 h-5" />, label: 'Exercices pratiqués', valeur: stats.exercicesDistincts, couleur: '#4de8ff', bg: 'rgba(0,200,255,0.08)' },
  ];

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="text-3xl font-black" style={{ color: '#f0f2fa', letterSpacing: '-0.02em' }}>
          Bienvenue, {profile?.full_name || 'Guerrier'}
        </h1>
        {encouragement && (
          <p className="text-sm mt-1.5" style={{ color: '#8083a9' }}>{encouragement}</p>
        )}
        <div className="flex flex-wrap items-center gap-3 mt-2">
          {disciplineLabel && (
            <span className="badge">
              <Activity className="w-3 h-3" />
              {disciplineLabel}
            </span>
          )}
          {profile?.physical_goal && (
            <span className="badge-steel">
              <Target className="w-3 h-3" />
              {profile.physical_goal.replace(/_/g, ' ')}
            </span>
          )}
        </div>
      </div>

      {erreur && (
        <div role="alert" className="p-4 rounded-xl text-sm font-medium" style={{ background: 'rgba(200,100,0,0.10)', border: '1px solid rgba(200,100,0,0.25)', color: '#e0a060' }}>
          {erreur}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {loading
          ? [1, 2, 3].map(k => <StatSkeleton key={k} />)
          : STATS.map(s => (
              <div key={s.label} className="card">
                <div className="flex items-center gap-3 mb-3">
                  <div className="p-2 rounded-lg" style={{ background: s.bg, color: s.couleur }}>
                    {s.icone}
                  </div>
                </div>
                <p className="stat-label">{s.label}</p>
                <p className="stat-value mt-1" style={{ color: s.couleur }}>{s.valeur}</p>
              </div>
            ))}
      </div>

      <button onClick={onNavigateGuided} className="card w-full text-left transition-all hover:opacity-90" style={{ cursor: onNavigateGuided ? 'pointer' : 'default', borderColor: 'rgba(0,200,255,0.25)' }}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg" style={{ background: 'rgba(0,200,255,0.10)', color: '#4de8ff' }}>
              <PlayCircle className="w-5 h-5" />
            </div>
            <div>
              <p className="font-bold" style={{ color: '#f0f2fa' }}>Démarrer une séance guidée</p>
              <p className="text-xs mt-0.5" style={{ color: '#8083a9' }}>Exercice par exercice, avec minuteur de repos</p>
            </div>
          </div>
          {onNavigateGuided && <ArrowRight className="w-4 h-4 flex-shrink-0" style={{ color: '#8083a9' }} />}
        </div>
      </button>

      {!loading && nutritionToday.targetCalories !== null && (() => {
        const restantes = Math.round(nutritionToday.targetCalories - nutritionToday.consumedCalories);
        const pct = Math.min(100, Math.max(0, (nutritionToday.consumedCalories / nutritionToday.targetCalories) * 100));
        return (
          <button onClick={onNavigateNutrition} className="card w-full text-left transition-all hover:opacity-90" style={{ cursor: onNavigateNutrition ? 'pointer' : 'default' }}>
            <div className="flex items-center justify-between mb-3">
              <p className="stat-label">
                <Apple className="w-3.5 h-3.5 inline mr-1.5" style={{ color: '#4de8ff' }} />
                Aujourd'hui — Nutrition
              </p>
              {onNavigateNutrition && <ArrowRight className="w-4 h-4" style={{ color: '#8083a9' }} />}
            </div>
            <div className="flex items-center gap-4 mb-3">
              <div>
                <p className="stat-label">Consomme</p>
                <p className="text-lg font-bold" style={{ color: '#f0f2fa' }}>{Math.round(nutritionToday.consumedCalories)} kcal</p>
              </div>
              <div className="flex-1 h-2 rounded-full" style={{ background: 'rgba(255,255,255,0.05)' }}>
                <div className="h-full rounded-full" style={{ background: 'linear-gradient(90deg, #00c8ff, #c8a060)', width: `${pct}%` }} />
              </div>
              <div className="text-right">
                <p className="stat-label">{restantes >= 0 ? 'Restant' : 'Depasse'}</p>
                <p className="text-lg font-bold" style={{ color: restantes >= 0 ? '#4de8ff' : '#e0a060' }}>{Math.abs(restantes)} kcal</p>
              </div>
            </div>
            <p className="text-xs" style={{ color: '#8083a9' }}>
              Prochain repas suggere : <span style={{ color: '#a0a2b8', fontWeight: 600 }}>{suggestedMealSlotLabel()}</span> — retrouvez des idees dans le generateur de recettes.
            </p>
          </button>
        );
      })()}

      {!loading && nutritionToday.targetCalories !== null && (() => {
        const restantes = Math.max(0, nutritionToday.targetCalories - nutritionToday.consumedCalories);
        const pct = Math.min(100, Math.round((nutritionToday.consumedCalories / nutritionToday.targetCalories) * 100));
        return (
          <div className="card-volt">
            <div className="flex items-center justify-between mb-3">
              <p className="stat-label">
                <Apple className="w-3.5 h-3.5 inline mr-1.5" style={{ color: '#4de8ff' }} />
                Aujourd'hui
              </p>
              {onNavigateNutrition && (
                <button onClick={onNavigateNutrition} className="text-xs font-semibold flex items-center gap-1" style={{ color: '#4de8ff' }}>
                  Journal <ArrowRight className="w-3 h-3" />
                </button>
              )}
            </div>
            <div className="flex items-center gap-4">
              <div>
                <p className="stat-label">Consommees</p>
                <p className="text-lg font-bold" style={{ color: '#f0f2fa' }}>{Math.round(nutritionToday.consumedCalories)} kcal</p>
              </div>
              <div className="flex-1 h-2 rounded-full" style={{ background: 'rgba(255,255,255,0.05)' }}>
                <div className="h-full rounded-full" style={{ background: 'linear-gradient(90deg, #00c8ff, #c8a060)', width: `${pct}%` }} />
              </div>
              <div className="text-right">
                <p className="stat-label">Restantes</p>
                <p className="text-lg font-bold" style={{ color: '#4de8ff' }}>{restantes} kcal</p>
              </div>
            </div>
            <p className="text-xs mt-3" style={{ color: '#8083a9' }}>
              Prochain repas suggere : <span className="font-semibold" style={{ color: '#a0a2b8' }}>{suggestedMealSlotLabel()}</span>
            </p>
          </div>
        );
      })()}

      {profile?.sport_objectives && profile.sport_objectives.length > 0 && (
        <div className="card-steel">
          <p className="stat-label mb-3">
            <Target className="w-3.5 h-3.5 inline mr-1.5" style={{ color: '#c8a060' }} />
            Objectifs {disciplineLabel}
          </p>
          <div className="flex flex-wrap gap-2">
            {profile.sport_objectives.map(obj => (
              <span key={obj} className="badge-steel text-xs">{obj}</span>
            ))}
          </div>
        </div>
      )}

      {profile?.weight_kg && profile?.target_weight_kg && profile.weight_kg !== profile.target_weight_kg && (() => {
        const depart = poidsDepart ?? profile.weight_kg;
        const totalAFaire = depart - profile.target_weight_kg;
        const dejaFait = depart - profile.weight_kg;
        const pctProgres = totalAFaire !== 0
          ? Math.min(100, Math.max(0, (dejaFait / totalAFaire) * 100))
          : 100;
        return (
          <div className="card">
            <p className="stat-label mb-3">
              <Flame className="w-3.5 h-3.5 inline mr-1.5" style={{ color: '#4de8ff' }} />
              Progression poids
            </p>
            <div className="flex items-center gap-4">
              <div>
                <p className="stat-label">Actuel</p>
                <p className="text-lg font-bold" style={{ color: '#f0f2fa' }}>{profile.weight_kg} kg</p>
              </div>
              <div className="flex-1 h-2 rounded-full" style={{ background: 'rgba(255,255,255,0.05)' }}>
                <div className="h-full rounded-full"
                  style={{
                    background: 'linear-gradient(90deg, #00c8ff, #c8a060)',
                    width: `${pctProgres}%`,
                  }}
                />
              </div>
              <div className="text-right">
                <p className="stat-label">Objectif</p>
                <p className="text-lg font-bold" style={{ color: '#c8a060' }}>{profile.target_weight_kg} kg</p>
              </div>
            </div>
          </div>
        );
      })()}

      {!loading && mobilite && (
        <button onClick={onNavigateMobility} className="card w-full text-left transition-all hover:opacity-90" style={{ cursor: onNavigateMobility ? 'pointer' : 'default', borderColor: mobilite.faitAujourdhui ? 'rgba(0,200,255,0.25)' : 'rgba(200,160,96,0.25)' }}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl flex-shrink-0" style={{ background: mobilite.faitAujourdhui ? 'rgba(0,200,255,0.10)' : 'rgba(200,160,96,0.10)' }}>
                <Waves className="w-5 h-5" style={{ color: mobilite.faitAujourdhui ? '#4de8ff' : '#c8a060' }} />
              </div>
              <div>
                <p className="text-sm font-bold" style={{ color: '#f0f2fa' }}>
                  {mobilite.routine?.title ?? 'Routine de mobilité'}
                </p>
                <p className="text-xs flex items-center gap-1.5" style={{ color: '#8083a9' }}>
                  {mobilite.faitAujourdhui
                    ? <><CircleCheck className="w-3 h-3" style={{ color: '#4de8ff' }} /> Faite aujourd'hui</>
                    : `${mobilite.routine?.duration_minutes ?? ''} min — pas encore faite aujourd'hui`}
                </p>
              </div>
            </div>
            {onNavigateMobility && <ArrowRight className="w-4 h-4 flex-shrink-0" style={{ color: '#8083a9' }} />}
          </div>
        </button>
      )}

      <div className="card-volt">
        <p className="stat-label mb-3">
          <Zap className="w-3.5 h-3.5 inline mr-1.5" style={{ color: '#4de8ff' }} />
          Conseils du jour
        </p>
        <ul className="space-y-2">
          {conseils.map((c, i) => (
            <li key={i} className="flex items-start gap-2 text-sm" style={{ color: '#a0a2b8' }}>
              <span className="flex-shrink-0 w-1.5 h-1.5 rounded-full" style={{ background: '#00c8ff', marginTop: '7px' }} />
              {c}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}