import { useEffect, useState, useCallback, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, AreaChart, Area, LineChart, Line, ReferenceLine } from 'recharts';
import { TrendingUp, CircleAlert as AlertCircle, Weight, Activity, Medal, Apple, Target, Flame, Moon } from 'lucide-react';
import DonneesGraphique from '../components/DonneesGraphique';
import { volumeParMuscle } from '../lib/analyseEntrainement';
import { classifyObjective } from '../lib/programTemplates';
import type { Archetype, Level } from '../lib/programCoaching';
import type { PerfBilan } from '../lib/bilanSemaine';
import { dateLocale } from '../lib/dates';
import { nomExercice } from '../lib/nomExercice';

type PlageTemps = 'semaine' | 'mois' | 'tout';

interface ProgressLogEntry {
  logged_at: string;
  weight_kg: number;
}

interface ExercisePerformanceEntry {
  exercise_name: string;
  weight_kg: number | null;
  training_date: string;
  sets_reps: string | null;
  sets_data?: { series?: { kg: number | null; reps?: number | null }[] } | null;
}

interface NutritionLogEntry {
  log_date: string;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
}

const PLAGES: { val: PlageTemps; label: string; jours: number | null }[] = [
  { val: 'semaine', label: '7 j', jours: 7 },
  { val: 'mois', label: '30 j', jours: 30 },
  { val: 'tout', label: 'Tout', jours: null },
];

const virgule = (n: number) => String(Math.round(n * 10) / 10).replace('.', ',');

function ChartSkeleton({ hauteur = 300 }: { hauteur?: number }) {
  return (
    <div className="animate-pulse rounded-xl" style={{ height: hauteur, background: 'rgba(255,255,255,0.03)' }} />
  );
}

export default function ChartsPage() {
  const { user } = useAuth();
  const [donneesPoidsRaw, setDonneesPoidsRaw] = useState<{ date: string; weight: number }[]>([]);
  const [donneesExercices, setDonneesExercices] = useState<{ name: string; maxWeight: number; totalSets: number }[]>([]);
  const [perfsRaw, setPerfsRaw] = useState<ExercisePerformanceEntry[]>([]);
  const [exerciceChoisi, setExerciceChoisi] = useState<string>('');
  const [donneesNutrition, setDonneesNutrition] = useState<{ date: string; calories: number; protein: number; carbs: number; fat: number }[]>([]);
  const [calorieTarget, setCalorieTarget] = useState<number | null>(null);
  const [joursLogges, setJoursLogges] = useState(0);
  const [tauxAdherence, setTauxAdherence] = useState<number | null>(null);
  const [donneesSommeil, setDonneesSommeil] = useState<{ date: string; heures: number }[]>([]);
  const [loading, setLoading] = useState(true);
  const [erreur, setErreur] = useState('');
  const [plage, setPlage] = useState<PlageTemps>('mois');
  const [profilObjectif, setProfilObjectif] = useState<{ physicalGoal: string | null; targetWeight: number | null; poidsActuelProfil: number | null; niveau?: string | null }>({
    physicalGoal: null, targetWeight: null, poidsActuelProfil: null,
  });

  const chargerGraphiques = useCallback(async () => {
    if (!user) return;
    setErreur('');
    const plageActuelle = PLAGES.find(p => p.val === plage);
    const dateStr = plageActuelle && plageActuelle.jours !== null
      ? (() => { const d = new Date(); d.setDate(d.getDate() - plageActuelle.jours!); return dateLocale(d); })()
      : null;

    try {
      const poidsQuery = supabase.from('progress_logs').select('logged_at, weight_kg').eq('user_id', user.id).order('logged_at', { ascending: true });
      const perfsQuery = supabase.from('exercise_performances').select('exercise_name, weight_kg, training_date, sets_reps, sets_data').eq('user_id', user.id).order('training_date', { ascending: true });
      const nutritionQuery = supabase.from('meal_log_entries').select('log_date, calories, protein_g, carbs_g, fat_g').eq('user_id', user.id).order('log_date', { ascending: true });
      const planQuery = supabase.from('calorie_plans').select('daily_calories').eq('user_id', user.id).order('created_at', { ascending: false }).limit(1).maybeSingle();
      const sommeilQuery = supabase.from('sleep_log').select('log_date, hours').eq('user_id', user.id).order('log_date', { ascending: true });
      const profilQuery = supabase.from('profiles').select('physical_goal, target_weight_kg, weight_kg, sport_level').eq('id', user.id).maybeSingle();

      const [{ data: poids, error: e1 }, { data: perfs, error: e2 }, { data: nutritionLogs, error: e3 }, { data: plan }, { data: profil }, { data: sommeil }] = await Promise.all([
        dateStr ? poidsQuery.gte('logged_at', dateStr) : poidsQuery,
        dateStr ? perfsQuery.gte('training_date', dateStr) : perfsQuery,
        dateStr ? nutritionQuery.gte('log_date', dateStr) : nutritionQuery,
        planQuery,
        profilQuery,
        // Pas d'erreur bloquante si la table du sommeil n'existe pas encore.
        dateStr ? sommeilQuery.gte('log_date', dateStr) : sommeilQuery,
      ]);

      setProfilObjectif({
        physicalGoal: profil?.physical_goal ?? null,
        niveau: profil?.sport_level ?? null,
        targetWeight: profil?.target_weight_kg ?? null,
        poidsActuelProfil: profil?.weight_kg ?? null,
      });

      if (e1 || e2 || e3) throw new Error('Erreur de chargement des données');

      // Include the year in the label whenever the visible range could span
      // more than one calendar year ('tout' or a long custom range) — a
      // plain 'day month' label would otherwise make two entries from
      // different years collide under the exact same X-axis category.
      const inclureAnnee = plage === 'tout';
      setDonneesPoidsRaw(
        (poids ?? []).map((w: ProgressLogEntry) => ({
          date: new Date(w.logged_at).toLocaleDateString('fr-FR', inclureAnnee
            ? { month: 'short', day: 'numeric', year: '2-digit' }
            : { month: 'short', day: 'numeric' }),
          weight: w.weight_kg,
        }))
      );

      setDonneesSommeil((sommeil ?? []).map((n: { log_date: string; hours: number }) => ({
        date: new Date(n.log_date + 'T12:00:00').toLocaleDateString('fr-FR', inclureAnnee
          ? { month: 'short', day: 'numeric', year: '2-digit' }
          : { month: 'short', day: 'numeric' }),
        heures: Number(n.hours),
      })));

      setPerfsRaw(perfs ?? []);
      if (perfs) {
        const grouped: Record<string, { name: string; maxWeight: number; totalSets: number }> = {};
        perfs.forEach((p: ExercisePerformanceEntry) => {
          if (!grouped[p.exercise_name]) {
            grouped[p.exercise_name] = { name: p.exercise_name, maxWeight: p.weight_kg ?? 0, totalSets: 0 };
          }
          grouped[p.exercise_name].maxWeight = Math.max(grouped[p.exercise_name].maxWeight, p.weight_kg ?? 0);
          grouped[p.exercise_name].totalSets += 1;
        });
        const trie = Object.values(grouped).sort((a, b) => b.totalSets - a.totalSets);
        setDonneesExercices(trie);
        setExerciceChoisi(prev => (prev && trie.some(e => e.name === prev)) ? prev : (trie[0]?.name ?? ''));
      }

      const target = plan?.daily_calories ?? null;
      setCalorieTarget(target);

      if (nutritionLogs) {
        const byDay: Record<string, { calories: number; protein: number; carbs: number; fat: number }> = {};
        nutritionLogs.forEach((n: NutritionLogEntry) => {
          if (!byDay[n.log_date]) byDay[n.log_date] = { calories: 0, protein: 0, carbs: 0, fat: 0 };
          byDay[n.log_date].calories += Number(n.calories);
          byDay[n.log_date].protein += Number(n.protein_g);
          byDay[n.log_date].carbs += Number(n.carbs_g);
          byDay[n.log_date].fat += Number(n.fat_g);
        });
        const sortedDates = Object.keys(byDay).sort();
        setDonneesNutrition(sortedDates.map(d => ({
          date: new Date(d + 'T00:00:00').toLocaleDateString('fr-FR', inclureAnnee
            ? { month: 'short', day: 'numeric', year: '2-digit' }
            : { month: 'short', day: 'numeric' }),
          calories: Math.round(byDay[d].calories),
          protein: Math.round(byDay[d].protein),
          carbs: Math.round(byDay[d].carbs),
          fat: Math.round(byDay[d].fat),
        })));
        setJoursLogges(sortedDates.length);
        if (target && sortedDates.length > 0) {
          const adherentDays = sortedDates.filter(d => Math.abs(byDay[d].calories - target) / target <= 0.15).length;
          setTauxAdherence(Math.round((adherentDays / sortedDates.length) * 100));
        } else {
          setTauxAdherence(null);
        }
      }
    } catch {
      setErreur('Impossible de charger les graphiques. Réessaie.');
    } finally {
      setLoading(false);
    }
  }, [user, plage]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional fetch-on-mount/on-range-change; the lint rule flags this call site even when no setState happens synchronously before the first await
    chargerGraphiques();
  }, [chargerGraphiques]);

  // Best-effort rep extraction from the free-text `sets_reps` field (e.g.
  // "4×8", "3x10-12", "8"). Used only for the estimated-1RM figure, which is
  // inherently an approximation — when reps can't be parsed confidently,
  // callers fall back to just showing the raw weight instead of guessing.
  const extraireReps = (setsReps: string | null): number | null => {
    if (!setsReps) return null;
    const match = setsReps.match(/[×x]\s*(\d+)/i) ?? setsReps.match(/^(\d+)/);
    if (!match) return null;
    const reps = parseInt(match[1], 10);
    return Number.isFinite(reps) && reps > 0 && reps <= 50 ? reps : null;
  };

  // Epley formula — the most common estimated-1RM formula, reasonably
  // accurate in the 1-10 rep range typical of strength training logs.
  // Au-delà de 12 répétitions la formule surestime nettement : on plafonne.
  const estimer1RM = (weight: number, reps: number | null): number => {
    if (reps === null || reps <= 1) return weight;
    return Math.round(weight * (1 + Math.min(reps, 12) / 30) * 10) / 10;
  };

  const progressionExercice = useMemo(() => {
    if (!exerciceChoisi) return { serie: [], pr: 0, meilleur1RM: 0, nbRecords: 0 };
    let meilleurJusquIci = 0;
    let nbRecords = 0;
    const entries = perfsRaw
      .filter(p => p.exercise_name === exerciceChoisi && p.weight_kg !== null)
      .map((p, i) => {
        // Séances guidées : charge et répétitions réelles de chaque série,
        // on garde la meilleure estimation de la séance. Sinon, la charge
        // du jour avec les répétitions notées.
        const series = (p.sets_data?.series ?? []).filter(x => x.kg && typeof x.reps === 'number' && x.reps > 0);
        const estimation1RM = series.length
          ? Math.max(...series.map(x => estimer1RM(x.kg as number, x.reps as number)))
          : estimer1RM(p.weight_kg as number, extraireReps(p.sets_reps));
        // Un record = meilleure estimation jamais atteinte jusque-là (la
        // toute première séance ne compte pas : rien à battre).
        const record = i > 0 && estimation1RM > meilleurJusquIci;
        if (record) nbRecords++;
        meilleurJusquIci = Math.max(meilleurJusquIci, estimation1RM);
        return {
          date: new Date(p.training_date + 'T12:00:00').toLocaleDateString('fr-FR', { month: 'short', day: 'numeric' }),
          poids: p.weight_kg as number,
          estimation1RM,
          record,
        };
      });
    const pr = entries.reduce((max, e) => Math.max(max, e.poids), 0);
    const meilleur1RM = entries.reduce((max, e) => Math.max(max, e.estimation1RM), 0);
    return { serie: entries, pr, meilleur1RM, nbRecords };
  }, [exerciceChoisi, perfsRaw]);

  // Volume par muscle sur les 7 derniers jours, face à la fourchette du
  // niveau et de l'objectif.
  const volume = useMemo(() => {
    const niv = ({ debutant: 'debutant', intermediaire: 'intermediaire', avance: 'avance', expert: 'avance' } as Record<string, Level>)[profilObjectif.niveau ?? ''] ?? 'intermediaire';
    const arch = (profilObjectif.physicalGoal ? classifyObjective(profilObjectif.physicalGoal) : 'hypertrophie') as Archetype;
    return volumeParMuscle(perfsRaw as unknown as PerfBilan[], dateLocale(), niv, arch);
  }, [perfsRaw, profilObjectif.niveau, profilObjectif.physicalGoal]);

  // What direction of weight change actually serves this person's goal —
  // rather than assuming everyone is trying to lose weight. Prefers the
  // explicit target_weight_kg (same source of truth as the Dashboard's
  // "Progression poids" card) since it's a precise number; falls back to
  // the declared physical_goal category when no target weight is set.
  // Goals like 'recomposition_corporelle', 'force', or 'endurance'
  // deliberately don't imply any particular weight direction — body
  // recomposition especially can mean flat *or even rising* weight while
  // still being excellent progress (fat down, muscle up), so we never
  // color-code those as good/bad based on the scale alone.
  const directionSouhaitee = useMemo((): 'perte' | 'prise' | 'neutre' => {
    const { targetWeight, poidsActuelProfil, physicalGoal } = profilObjectif;
    if (targetWeight !== null && poidsActuelProfil !== null && targetWeight !== poidsActuelProfil) {
      return targetWeight < poidsActuelProfil ? 'perte' : 'prise';
    }
    if (physicalGoal === 'perte_de_poids') return 'perte';
    if (physicalGoal === 'prise_de_masse') return 'prise';
    return 'neutre';
  }, [profilObjectif]);

  const stats = useMemo(() => {
    if (donneesPoidsRaw.length === 0) return { moy: null, progression: null };
    const moy = donneesPoidsRaw.reduce((s, d) => s + d.weight, 0) / donneesPoidsRaw.length;
    const prog = donneesPoidsRaw.length >= 2
      ? donneesPoidsRaw[donneesPoidsRaw.length - 1].weight - donneesPoidsRaw[0].weight
      : null;
    return { moy: moy.toFixed(1).replace('.', ','), progression: prog !== null ? prog.toFixed(1) : null };
  }, [donneesPoidsRaw]);

  const tooltipStyle = {
    backgroundColor: '#0d0d1a',
    border: '1px solid rgba(255,255,255,0.10)',
    borderRadius: '10px',
    color: '#d8daf0',
    fontSize: '12px',
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h1 className="font-display m-0" style={{ fontSize: 32, fontWeight: 700, lineHeight: 1.1, color: '#f0f2fa' }}>
          Graphiques et analyses
        </h1>
        <div className="flex gap-1.5 p-1.5 rounded-xl" style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}>
          {PLAGES.map(p => (
            <button
              key={p.val}
              onClick={() => setPlage(p.val)}
              className="px-3 py-1.5 rounded-lg text-sm font-semibold transition-all"
              style={
                plage === p.val
                  ? { background: 'rgba(0,200,255,0.14)', border: '1px solid rgba(0,200,255,0.35)', color: '#4de8ff' }
                  : { background: 'transparent', border: '1px solid transparent', color: '#8083a9' }
              }
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {erreur && (
        <div role="alert" className="flex items-center gap-2 p-3 rounded-xl text-sm" style={{ background: 'rgba(200,100,0,0.10)', border: '1px solid rgba(200,100,0,0.25)', color: '#e0a060' }}>
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          {erreur}
          <button onClick={chargerGraphiques} className="ml-auto underline text-xs font-semibold">Réessayer</button>
        </div>
      )}

      {/* Stats résumé */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {loading ? (
          [1, 2, 3].map(k => (
            <div key={k} className="card animate-pulse">
              <div className="h-3 w-24 rounded mb-2" style={{ background: 'rgba(255,255,255,0.05)' }} />
              <div className="h-8 w-16 rounded" style={{ background: 'rgba(255,255,255,0.05)' }} />
            </div>
          ))
        ) : (
          <>
            <div className="card">
              <div className="flex items-center gap-2 mb-2">
                <Weight className="w-4 h-4" style={{ color: '#4de8ff' }} />
                <p className="stat-label">Poids moyen</p>
              </div>
              <p className="stat-value" style={{ color: '#f0f2fa' }}>{stats.moy ? `${stats.moy} kg` : '—'}</p>
            </div>
            <div className="card">
              {(() => {
                const val = stats.progression !== null ? parseFloat(stats.progression) : null;
                // "En bonne voie" only when the goal has a clear direction
                // AND the change actually goes that way — a loss when the
                // goal is to gain isn't a neutral non-event, it's off-track,
                // and vice versa. When the goal itself is direction-agnostic
                // (recomposition, force, endurance, santé générale), the
                // scale moving up or down is never labelled good or bad.
                const enBonneVoie = val !== null && directionSouhaitee !== 'neutre'
                  ? (directionSouhaitee === 'perte' ? val <= 0 : val >= 0)
                  : null;
                const couleur = enBonneVoie === null ? '#d8daf0' : enBonneVoie ? '#4de8ff' : '#c8a060';
                return (
                  <>
                    <div className="flex items-center gap-2 mb-2">
                      <TrendingUp className="w-4 h-4" style={{ color: couleur }} />
                      <p className="stat-label">Évolution</p>
                    </div>
                    <p className="stat-value" style={{ color: couleur }}>
                      {val !== null ? `${val > 0 ? '+' : ''}${(stats.progression ?? '').replace('.', ',')} kg` : '—'}
                    </p>
                    {enBonneVoie !== null && (
                      <p className="text-xs mt-1" style={{ color: '#8d90ad' }}>
                        {enBonneVoie ? 'En ligne avec ton objectif' : 'À l\'inverse de ton objectif'}
                      </p>
                    )}
                  </>
                );
              })()}
            </div>
            <div className="card">
              <div className="flex items-center gap-2 mb-2">
                <Activity className="w-4 h-4" style={{ color: '#c8a060' }} />
                <p className="stat-label">Exercices enregistrés</p>
              </div>
              <p className="stat-value" style={{ color: '#c8a060' }}>{donneesExercices.length}</p>
            </div>
          </>
        )}
      </div>

      {/* Graphique poids */}
      <div className="card">
        <div className="flex items-center gap-2 mb-4">
          <TrendingUp className="w-4 h-4" style={{ color: '#4de8ff' }} />
          <h2 className="text-base font-bold" style={{ color: '#d8daf0' }}>Évolution du poids</h2>
        </div>
        {loading ? <ChartSkeleton /> : donneesPoidsRaw.length > 0 ? (
          <>
          <div aria-hidden="true">
          <ResponsiveContainer width="100%" height={280}>
            <AreaChart data={donneesPoidsRaw}>
              <defs>
                <linearGradient id="gradPoids" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#00c8ff" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#00c8ff" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
              <XAxis dataKey="date" stroke="#8083a9" tick={{ fontSize: 12 }} />
              {/* Axe resserré autour des pesées : partir de 0 écrasait la
                  courbe en une ligne plate (72 kg sur une échelle de 0 à 80). */}
              <YAxis stroke="#8083a9" tick={{ fontSize: 12 }} width={36}
                domain={[(min: number) => Math.floor(min - 2), (max: number) => Math.ceil(max + 2)]} allowDecimals={false} />
              <Tooltip contentStyle={tooltipStyle} />
              <Area type="monotone" dataKey="weight" name="Poids (kg)" stroke="#00c8ff" fill="url(#gradPoids)" strokeWidth={2} dot={false} />
            </AreaChart>
          </ResponsiveContainer>
          </div>
          <DonneesGraphique
            resume={donneesPoidsRaw.length === 1
              ? `Une pesée : ${virgule(donneesPoidsRaw[0].weight)} kg le ${donneesPoidsRaw[0].date}.`
              : `De ${virgule(donneesPoidsRaw[0].weight)} kg le ${donneesPoidsRaw[0].date} à ${virgule(donneesPoidsRaw[donneesPoidsRaw.length - 1].weight)} kg le ${donneesPoidsRaw[donneesPoidsRaw.length - 1].date}, ${donneesPoidsRaw.length} pesées.`}
            colonnes={['Date', 'Poids (kg)']} lignes={donneesPoidsRaw.map(d => [d.date, d.weight])} />
          </>
        ) : (
          <div className="flex flex-col items-center justify-center py-12 gap-3" style={{ color: '#8d90ad' }}>
            <Weight className="w-8 h-8" />
            <p className="text-sm">Aucun journal de poids sur cette période</p>
            <p className="text-xs">Ajoute des pesées dans « Progression » pour voir le graphique</p>
          </div>
        )}
      </div>

      {/* Graphique progression par exercice */}
      <div className="card">
        <div className="flex items-center justify-between flex-wrap gap-3 mb-4">
          <div className="flex items-center gap-2">
            <Medal className="w-4 h-4" style={{ color: '#c8a060' }} />
            <h2 className="text-base font-bold" style={{ color: '#d8daf0' }}>Progression par exercice</h2>
          </div>
          {donneesExercices.length > 0 && (
            <select
              value={exerciceChoisi}
              onChange={e => setExerciceChoisi(e.target.value)}
              className="select text-sm"
              aria-label="Choisir un exercice"
            >
              {donneesExercices.map(ex => (
                <option key={ex.name} value={ex.name}>{nomExercice(ex.name)}</option>
              ))}
            </select>
          )}
        </div>
        {loading ? <ChartSkeleton /> : progressionExercice.serie.length > 0 ? (
          <>
            <div className="flex flex-wrap gap-3 mb-4">
              <div className="px-3 py-2 rounded-lg" style={{ background: 'rgba(160,120,64,0.08)', border: '1px solid rgba(160,120,64,0.22)' }}>
                <p className="text-xs" style={{ color: '#8d90ad' }}>Record personnel</p>
                <p className="text-sm font-black" style={{ color: '#c8a060' }}>{String(progressionExercice.pr).replace('.', ',')} kg</p>
              </div>
              <div className="px-3 py-2 rounded-lg" style={{ background: 'rgba(0,200,255,0.06)', border: '1px solid rgba(0,200,255,0.14)' }}>
                <p className="text-xs" style={{ color: '#8d90ad' }}>Max estimé sur 1 répétition</p>
                <p className="text-sm font-black" style={{ color: '#4de8ff' }}>{String(progressionExercice.meilleur1RM).replace('.', ',')} kg</p>
              </div>
              <div className="px-3 py-2 rounded-lg" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid #1f2535' }}>
                <p className="text-xs" style={{ color: '#8d90ad' }}>Records battus</p>
                <p className="text-sm font-black" style={{ color: '#d8daf0' }}>{progressionExercice.nbRecords}</p>
              </div>
            </div>
            <div aria-hidden="true">
            <ResponsiveContainer width="100%" height={260}>
              <LineChart data={progressionExercice.serie}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                <XAxis dataKey="date" stroke="#8083a9" tick={{ fontSize: 12 }} />
                <YAxis stroke="#8083a9" tick={{ fontSize: 12 }} domain={['dataMin - 5', 'dataMax + 5']} />
                <Tooltip contentStyle={tooltipStyle} />
                <ReferenceLine y={progressionExercice.pr} stroke="#c8a060" strokeDasharray="4 4" label={{ value: 'PR', fill: '#c8a060', fontSize: 12, position: 'insideTopRight' }} />
                <Line type="monotone" dataKey="poids" name="Charge (kg)" stroke="#8083a9" strokeWidth={1.5} dot={{ r: 2, fill: '#8083a9' }} />
                <Line type="monotone" dataKey="estimation1RM" name="Max estimé (kg)" stroke="#00c8ff" strokeWidth={2}
                  dot={(props: { cx?: number; cy?: number; index?: number; payload?: { record?: boolean } }) => {
                    const { cx = 0, cy = 0, index = 0, payload } = props;
                    return payload?.record
                      ? <circle key={index} cx={cx} cy={cy} r={5.5} fill="#c8a060" stroke="#08090e" strokeWidth={1.5} />
                      : <circle key={index} cx={cx} cy={cy} r={3} fill="#00c8ff" />;
                  }} />
              </LineChart>
            </ResponsiveContainer>
            </div>
            <DonneesGraphique
              resume={`${nomExercice(exerciceChoisi)} : max estimé de ${virgule(progressionExercice.serie[0].estimation1RM)} kg à la première séance, ${virgule(progressionExercice.serie[progressionExercice.serie.length - 1].estimation1RM)} kg à la dernière, ${progressionExercice.nbRecords} record${progressionExercice.nbRecords > 1 ? 's' : ''} sur la période.`}
              colonnes={['Date', 'Charge (kg)', 'Max estimé (kg)', 'Record']}
              lignes={progressionExercice.serie.map(e => [e.date, e.poids, e.estimation1RM, e.record ? 'oui' : ''])} />
            <p className="text-xs mt-2" style={{ color: '#8d90ad' }}>
              Le max estimé est la charge que tu pourrais soulever une seule fois, calculée à partir de tes séries (formule d'Epley). C'est une estimation : elle sert à comparer tes séances entre elles. Les points dorés marquent un nouveau record.
            </p>
          </>
        ) : (
          <div className="flex flex-col items-center justify-center py-12 gap-3" style={{ color: '#8d90ad' }}>
            <Medal className="w-8 h-8" />
            <p className="text-sm">Aucune donnée pour cet exercice sur cette période</p>
          </div>
        )}
      </div>

      {/* Graphique exercices */}
      <div className="card">
        <div className="flex items-center gap-2 mb-4">
          <Activity className="w-4 h-4" style={{ color: '#c8a060' }} />
          <h2 className="text-base font-bold" style={{ color: '#d8daf0' }}>Charge maximale par exercice</h2>
        </div>
        {loading ? <ChartSkeleton /> : donneesExercices.length > 0 ? (
          // Barres horizontales : sur téléphone, les noms d'exercices sous des
          // barres verticales se chevauchaient et seuls deux restaient lisibles.
          <>
          <div aria-hidden="true">
          <ResponsiveContainer width="100%" height={Math.max(160, Math.min(8, donneesExercices.length) * 40)}>
            <BarChart data={donneesExercices.slice(0, 8)} layout="vertical" margin={{ left: 0, right: 12 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" horizontal={false} />
              <XAxis type="number" stroke="#8083a9" tick={{ fontSize: 12 }} />
              <YAxis type="category" dataKey="name" stroke="#8083a9" tick={{ fontSize: 12 }} width={130} tickFormatter={nomExercice} />
              <Tooltip contentStyle={tooltipStyle} />
              <Bar dataKey="maxWeight" name="Charge max (kg)" fill="#00c8ff" radius={[0, 4, 4, 0]} barSize={18} />
            </BarChart>
          </ResponsiveContainer>
          </div>
          <DonneesGraphique
            resume={`Les ${Math.min(8, donneesExercices.length)} exercices les plus pratiqués, avec la charge la plus lourde de la période.`}
            colonnes={['Exercice', 'Charge max (kg)', 'Séances']}
            lignes={donneesExercices.map(e => [nomExercice(e.name), e.maxWeight, e.totalSets])} />
          </>
        ) : (
          <div className="flex flex-col items-center justify-center py-12 gap-3" style={{ color: '#8d90ad' }}>
            <Activity className="w-8 h-8" />
            <p className="text-sm">Aucun entraînement sur cette période</p>
          </div>
        )}
      </div>

      {/* Stats résumé nutrition */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {loading ? (
          [1, 2, 3].map(k => <div key={`nut-${k}`} className="card animate-pulse h-24" />)
        ) : (
          <>
            <div className="card">
              <div className="flex items-center gap-2 mb-2">
                <Apple className="w-4 h-4" style={{ color: '#4de8ff' }} />
                <p className="stat-label">Jours de journal remplis</p>
              </div>
              <p className="stat-value" style={{ color: '#f0f2fa' }}>{joursLogges}</p>
            </div>
            <div className="card">
              <div className="flex items-center gap-2 mb-2">
                <Target className="w-4 h-4" style={{ color: '#c8a060' }} />
                <p className="stat-label">Respect de l'objectif calorique</p>
              </div>
              <p className="stat-value" style={{ color: '#c8a060' }}>{tauxAdherence !== null ? `${tauxAdherence}%` : '—'}</p>
              <p className="text-xs mt-1" style={{ color: '#8d90ad' }}>Jours à ±15 % de l'objectif</p>
            </div>
            <div className="card">
              <div className="flex items-center gap-2 mb-2">
                <Flame className="w-4 h-4" style={{ color: '#4de8ff' }} />
                <p className="stat-label">Objectif calorique</p>
              </div>
              <p className="stat-value" style={{ color: '#f0f2fa' }}>{calorieTarget ? `${calorieTarget} kcal` : '—'}</p>
            </div>
          </>
        )}
      </div>

      {/* Graphique nutrition */}
      <div className="card">
        <div className="flex items-center gap-2 mb-4">
          <Apple className="w-4 h-4" style={{ color: '#4de8ff' }} />
          <h2 className="text-base font-bold" style={{ color: '#d8daf0' }}>Calories par jour</h2>
        </div>
        {loading ? <ChartSkeleton /> : donneesNutrition.length > 0 ? (
          <>
          <div aria-hidden="true">
          <ResponsiveContainer width="100%" height={280}>
            <AreaChart data={donneesNutrition}>
              <defs>
                <linearGradient id="gradNutrition" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#4de8ff" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#4de8ff" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
              <XAxis dataKey="date" stroke="#8083a9" tick={{ fontSize: 12 }} />
              <YAxis stroke="#8083a9" tick={{ fontSize: 12 }} />
              <Tooltip contentStyle={tooltipStyle} />
              {calorieTarget && (
                <ReferenceLine y={calorieTarget} stroke="#c8a060" strokeDasharray="4 4" label={{ value: 'Objectif', position: 'insideTopRight', fill: '#c8a060', fontSize: 12 }} />
              )}
              <Area type="monotone" dataKey="calories" name="Calories (kcal)" stroke="#4de8ff" fill="url(#gradNutrition)" strokeWidth={2} dot={false} />
            </AreaChart>
          </ResponsiveContainer>
          </div>
          <DonneesGraphique
            resume={`${Math.round(donneesNutrition.reduce((t, d) => t + d.calories, 0) / donneesNutrition.length)} kcal par jour en moyenne sur ${donneesNutrition.length} jour${donneesNutrition.length > 1 ? 's' : ''} notés${calorieTarget ? `, pour un objectif de ${calorieTarget} kcal` : ''}.`}
            colonnes={['Date', 'Calories', 'Protéines (g)', 'Glucides (g)', 'Lipides (g)']}
            lignes={donneesNutrition.map(d => [d.date, d.calories, d.protein, d.carbs, d.fat])} />
          </>
        ) : (
          <div className="flex flex-col items-center justify-center py-12 gap-3" style={{ color: '#8d90ad' }}>
            <Apple className="w-8 h-8" />
            <p className="text-sm">Aucun repas enregistré sur cette période</p>
            <p className="text-xs">Note tes repas dans « Nutrition » pour voir tes tendances</p>
          </div>
        )}
      </div>

      {/* Volume par muscle */}
      {!loading && volume.some(v => v.fait > 0) && (
        <div className="card">
          <div className="flex items-center gap-2 mb-1">
            <Activity className="w-4 h-4" style={{ color: '#00c8ff' }} />
            <h2 className="text-base font-bold" style={{ color: '#d8daf0' }}>Séries par muscle sur 7 jours</h2>
          </div>
          <p className="m-0 mb-4 text-xs" style={{ color: '#8d90ad' }}>La zone claire est la fourchette conseillée pour ton niveau et ton objectif. Un muscle secondaire compte pour une demi-série.</p>
          <div aria-hidden="true" className="flex flex-col gap-2">
            {(() => {
              const max = Math.max(24, ...volume.map(v => Math.max(v.fait, v.haut)));
              return volume.map(v => (
                <div key={v.muscle} className="flex items-center gap-3">
                  <span className="text-xs flex-shrink-0" style={{ width: 104, color: '#c0c2d8' }}>{v.muscle}</span>
                  <div className="relative flex-1" style={{ height: 14, background: '#0c0e15', borderRadius: 2 }}>
                    <div className="absolute" style={{ left: `${v.bas / max * 100}%`, width: `${(v.haut - v.bas) / max * 100}%`, top: 0, bottom: 0, background: '#1a2a36' }} />
                    <div className="absolute" style={{ left: 0, width: `${Math.min(v.fait, max) / max * 100}%`, top: 3, bottom: 3, borderRadius: 2, background: v.etat === 'sous' ? '#e0a060' : v.etat === 'au-dessus' ? '#e0c080' : '#00c8ff' }} />
                  </div>
                  <span className="text-xs flex-shrink-0 text-right" style={{ width: 28, color: '#a4a7c2' }}>{virgule(v.fait)}</span>
                </div>
              ));
            })()}
          </div>
          <DonneesGraphique
            resume={`${volume.filter(v => v.etat === 'dans').length} muscles dans leur fourchette, ${volume.filter(v => v.etat === 'sous').length} en dessous, ${volume.filter(v => v.etat === 'au-dessus').length} au-dessus.`}
            colonnes={['Muscle', 'Séries', 'Fourchette']}
            lignes={volume.map(v => [v.muscle, v.fait, `${v.bas} à ${v.haut}`])} />
        </div>
      )}

      {/* Graphique sommeil */}
      {(loading || donneesSommeil.length > 0) && (
        <div className="card">
          <div className="flex items-center gap-2 mb-4">
            <Moon className="w-4 h-4" style={{ color: '#8da2ff' }} />
            <h2 className="text-base font-bold" style={{ color: '#d8daf0' }}>Sommeil</h2>
          </div>
          {loading ? <ChartSkeleton hauteur={220} /> : (
            <>
              <div aria-hidden="true">
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={donneesSommeil}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                    <XAxis dataKey="date" stroke="#8083a9" tick={{ fontSize: 12 }} />
                    <YAxis stroke="#8083a9" tick={{ fontSize: 12 }} width={28} domain={[0, (max: number) => Math.max(10, Math.ceil(max))]} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <ReferenceLine y={7} stroke="#c8a060" strokeDasharray="4 4" label={{ value: '7 h', position: 'insideTopRight', fill: '#c8a060', fontSize: 12 }} />
                    <Bar dataKey="heures" name="Sommeil (h)" fill="#8da2ff" radius={[3, 3, 0, 0]} maxBarSize={28} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <DonneesGraphique
                resume={`${virgule(donneesSommeil.reduce((t, d) => t + d.heures, 0) / donneesSommeil.length)} h par nuit en moyenne sur ${donneesSommeil.length} nuit${donneesSommeil.length > 1 ? 's' : ''} notée${donneesSommeil.length > 1 ? 's' : ''}, dont ${donneesSommeil.filter(d => d.heures < 7).length} sous les 7 h.`}
                colonnes={['Nuit', 'Heures']} lignes={donneesSommeil.map(d => [d.date, d.heures])} />
            </>
          )}
        </div>
      )}

      {!loading && donneesPoidsRaw.length === 0 && donneesExercices.length === 0 && donneesNutrition.length === 0 && !erreur && (
        <div className="flex items-center gap-3 p-4 rounded-xl text-sm" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', color: '#8083a9' }}>
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          Note tes séances, ton poids et tes repas pour voir tes graphiques
        </div>
      )}
    </div>
  );
}