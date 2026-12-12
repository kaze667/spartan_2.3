import { useEffect, useState, useCallback, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { Play, Flame, Waves, CircleCheck, ArrowRight } from 'lucide-react';
import type { Semaine, Seance } from '../lib/programTemplates';
import { getCurrentWeekNumber, getFrenchDayName } from '../lib/workoutIntegration';
import PremiersPas from '../components/PremiersPas';
import ProgresCarte from '../components/ProgresCarte';
import ObjectifsCarte from '../components/ObjectifsCarte';
import { meilleursProgres } from '../lib/progres';
import { seanceEffective, seanceManquee, choixRattrapage, type Deplacement, type ChoixRattrapage } from '../lib/seancesManquees';
import { getExerciseMeta, type VolumeMuscle } from '../lib/exerciseMeta';
import { titreRoutine, type RoutineMobilite } from '../lib/mobilityTemplates';
import { pickEncouragement, contextFromStreak } from '../lib/encouragement';
import { Meander } from '../components/Hud';
import RappelMensurations from '../components/RappelMensurations';
import BilanSemaineCarte from '../components/BilanSemaineCarte';
import SommeilCarte from '../components/SommeilCarte';
import SurveillanceCarte from '../components/SurveillanceCarte';
import { alerteForme, type NuitSommeil } from '../lib/sommeil';
import { chargerRecuperation, calculerRecuperation, type DonneesRecuperation } from '../lib/recuperationDonnees';
import { COULEUR_ZONE } from '../lib/recuperation';
type DonneesSante = DonneesRecuperation['sante'];
import type { PerfBilan } from '../lib/bilanSemaine';
import { dateLocale, ajouterJours } from '../lib/dates';
import { nomExercice } from '../lib/nomExercice';

// ─────────────────────────────────────────────────────────────────────────────
// TABLEAU DE BORD "COCKPIT" (maquette validée, décembre 2026)
// Toutes les valeurs affichées viennent des données réelles : programme
// actif, journal d'entraînement, plan et journal nutritionnels. Rien n'est
// inventé : un bloc sans données affiche un état vide qui dit quoi faire.
// ─────────────────────────────────────────────────────────────────────────────

interface Profile {
  full_name: string;
  physical_goal: string;
  weight_kg: number | null;
  target_weight_kg: number | null;
}

interface Programme {
  weeks: Semaine[];
  duration_weeks: number;
  created_at: string;
}

interface Plan {
  daily_calories: number;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
}

interface Totaux { calories: number; protein_g: number; carbs_g: number; fat_g: number }
interface Journal { exercise_name: string; training_date: string; weight_kg: number | null; sets_reps?: string | null; target_sets?: number | null; sets_data?: PerfBilan['sets_data'] }
interface Journal { exercise_name: string; training_date: string }

const JOURS_SEMAINE = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];

interface StreakRow { current_streak: number; longest_streak: number; last_workout_date: string }

const GOAL_LABELS: Record<string, string> = {
  perte_de_poids: 'Perte de poids',
  prise_de_masse: 'Prise de muscle',
  recomposition_corporelle: 'Recomposition',
  endurance: 'Endurance',
  force: 'Force',
  sante_generale: 'Santé générale',
};

const JOURS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];

// Muscles suivis dans le bloc volume, avec la zone cible hebdomadaire.
// 10 à 20 séries par muscle et par semaine : fourchette où l'hypertrophie
// est la plus nette dans les méta-analyses (Schoenfeld, Ogborn et Krieger
// 2017 ; Baz-Valle 2022). Les petits muscles déjà très sollicités par les
// mouvements composés ont une cible plus basse.
const MUSCLES_SUIVIS: { nom: string; muscles: VolumeMuscle[]; cible: [number, number] }[] = [
  { nom: 'Pectoraux', muscles: ['Pectoraux'], cible: [10, 20] },
  { nom: 'Dos', muscles: ['Dos'], cible: [10, 20] },
  { nom: 'Quadriceps', muscles: ['Quadriceps'], cible: [10, 20] },
  { nom: 'Ischios', muscles: ['Ischio-jambiers'], cible: [10, 20] },
  { nom: 'Fessiers', muscles: ['Fessiers'], cible: [8, 16] },
  { nom: 'Épaules', muscles: ['Épaules'], cible: [8, 16] },
  { nom: 'Bras', muscles: ['Biceps', 'Triceps'], cible: [6, 14] },
];
const ECHELLE_SERIES = 25;

function suggestedMealSlotLabel(): string {
  const hour = new Date().getHours();
  if (hour < 10) return 'petit-déjeuner';
  if (hour < 14) return 'déjeuner';
  if (hour < 18) return 'collation';
  return 'dîner';
}

function isoDate(d: Date): string {
  return dateLocale(d);
}

function debutSemaine(d: Date): Date {
  const x = new Date(d);
  const jour = (x.getDay() + 6) % 7; // lundi = 0
  x.setDate(x.getDate() - jour);
  x.setHours(0, 0, 0, 0);
  return x;
}

function formatReps(reps: string): string {
  return reps.replace(/(\d)\s*-\s*(\d)/, '$1 à $2');
}

function totalSeries(s: Seance): number {
  return s.exercises.reduce((n, e) => n + Math.max(1, e.sets), 0);
}

// « RIR 2 » dit en clair : combien de répétitions garder en réserve.
function effortEnClair(rir: string): string {
  const n = rir.match(/\d+(\s*[-à]\s*\d+)?/)?.[0].replace(/\s*-\s*/, ' à ') ?? '';
  if (n === '0' || n === '0 à 1') return "Effort : séries menées presque jusqu'à l'échec, technique propre.";
  return `Effort : garde ${n} répétition${n === '1' ? '' : 's'} en réserve à chaque série.`;
}

function effortCible(s: Seance): string | null {
  for (const e of s.exercises) {
    const m = e.intensite?.match(/RIR\s*\d+(\s*[-à]\s*\d+)?/i);
    if (m) return m[0].replace(/\s+/g, ' ');
  }
  return null;
}

// Séries hebdomadaires par muscle : une série compte pleinement pour les
// muscles principaux de l'exercice et pour moitié pour les secondaires.
function volumeParMuscle(semaine: Semaine | undefined): Map<VolumeMuscle, number> {
  const v = new Map<VolumeMuscle, number>();
  if (!semaine) return v;
  for (const s of semaine.sessions) {
    for (const e of s.exercises) {
      const meta = getExerciseMeta(e.name);
      const n = Math.max(1, e.sets);
      for (const m of meta.primary) v.set(m, (v.get(m) ?? 0) + n);
      for (const m of meta.secondary) v.set(m, (v.get(m) ?? 0) + n * 0.5);
    }
  }
  return v;
}

function prochaineSeance(semaines: Semaine[], semaineCourante: number, today: Date): { jour: string; seance: Seance } | null {
  const idxAujourdhui = JOURS.indexOf(getFrenchDayName(today));
  const cette = semaines.find(w => w.week_number === semaineCourante);
  const suivante = semaines.find(w => w.week_number === semaineCourante + 1) ?? cette;
  const apres = (cette?.sessions ?? [])
    .filter(s => JOURS.indexOf(s.day) > idxAujourdhui)
    .sort((a, b) => JOURS.indexOf(a.day) - JOURS.indexOf(b.day))[0];
  if (apres) return { jour: apres.day, seance: apres };
  const premiere = [...(suivante?.sessions ?? [])].sort((a, b) => JOURS.indexOf(a.day) - JOURS.indexOf(b.day))[0];
  return premiere ? { jour: premiere.day, seance: premiere } : null;
}

function regrouperPhases(semaines: Semaine[]): { theme: string; debut: number; fin: number }[] {
  const phases: { theme: string; debut: number; fin: number }[] = [];
  for (const w of [...semaines].sort((a, b) => a.week_number - b.week_number)) {
    const derniere = phases[phases.length - 1];
    if (derniere && derniere.theme === w.theme) derniere.fin = w.week_number;
    else phases.push({ theme: w.theme, debut: w.week_number, fin: w.week_number });
  }
  return phases;
}

function semainesTexte(debut: number, fin: number): string {
  if (debut === fin) return `semaine ${debut}`;
  if (fin === debut + 1) return `semaines ${debut} et ${fin}`;
  return `semaines ${debut} à ${fin}`;
}

const NF = new Intl.NumberFormat('fr-FR');

function Skeleton({ h }: { h: number }) {
  return <div className="hud animate-pulse" style={{ height: h }} />;
}

interface DashboardProps {
  onNavigateNutrition?: () => void;
  onNavigateMobility?: () => void;
  onNavigateGuided?: () => void;
  onNavigateGuidedLight?: () => void;
  onNavigateProgram?: () => void;
  onNavigateBuilder?: () => void;
  onNavigateMeasurements?: () => void;
  onNavigateRecovery?: () => void;
  onNavigateGuidedHotel?: () => void;
  onNavigateProgress?: () => void;
  onNavigateSettings?: () => void;
  onNavigateCharts?: () => void;
}

export default function DashboardPage({ onNavigateNutrition, onNavigateMobility, onNavigateGuided, onNavigateGuidedLight, onNavigateProgram, onNavigateBuilder, onNavigateMeasurements, onNavigateRecovery, onNavigateGuidedHotel, onNavigateProgress, onNavigateSettings, onNavigateCharts }: DashboardProps) {
  const { user } = useAuth();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [programme, setProgramme] = useState<Programme | null>(null);
  const [journal, setJournal] = useState<Journal[]>([]);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [mange, setMange] = useState<Totaux>({ calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0 });
  const [mobilite, setMobilite] = useState<{ faitAujourdhui: boolean; routine: RoutineMobilite | null } | null>(null);
  const [streak, setStreak] = useState<StreakRow | null>(null);
  const [nuits, setNuits] = useState<NuitSommeil[]>([]);
  const [perfsCharge, setPerfsCharge] = useState<PerfBilan[]>([]);
  const [besoin, setBesoin] = useState(8);
  const [sante, setSante] = useState<DonneesSante>([]);
  const [joursRepas, setJoursRepas] = useState<string[]>([]);
  const [deplacements, setDeplacements] = useState<Deplacement[]>([]);
  const [aPese, setAPese] = useState(true);
  const [rappelsActifs, setRappelsActifs] = useState(true);
  const [encouragement, setEncouragement] = useState('');
  const [loading, setLoading] = useState(true);
  const [erreur, setErreur] = useState('');

  const chargerDonnees = useCallback(async () => {
    if (!user) return;
    setErreur('');
    try {
      const today = isoDate(new Date());
      const [{ data: prof }, { data: perfs }, { data: prog }, { data: planRow }, { data: repas }, { data: routine }, { data: streakRow }, { data: repasSemaine }, recup] = await Promise.all([
        supabase.from('profiles').select('full_name, physical_goal, weight_kg, target_weight_kg').eq('id', user.id).maybeSingle(),
        supabase.from('exercise_performances').select('exercise_name, training_date, weight_kg, sets_reps, target_sets, sets_data').eq('user_id', user.id),
        supabase.from('training_programs').select('program_data, duration_weeks, created_at').eq('user_id', user.id).eq('is_active', true).order('created_at', { ascending: false }).limit(1).maybeSingle(),
        supabase.from('calorie_plans').select('daily_calories, protein_g, carbs_g, fat_g').eq('user_id', user.id).order('created_at', { ascending: false }).limit(1).maybeSingle(),
        supabase.from('meal_log_entries').select('calories, protein_g, carbs_g, fat_g').eq('user_id', user.id).eq('log_date', today),
        supabase.from('mobility_routines').select('enabled, routine_data, last_completed_at').eq('user_id', user.id).maybeSingle(),
        supabase.from('workout_streaks').select('current_streak, longest_streak, last_workout_date').eq('user_id', user.id).maybeSingle(),
        // Le suivi du sommeil peut ne pas exister encore (migration pas
        // lancée) : une erreur ici donne juste une liste vide.
        supabase.from('meal_log_entries').select('log_date').eq('user_id', user.id).gte('log_date', ajouterJours(today, -6)),
        chargerRecuperation(user.id, today).catch(() => null),
      ]);
      // Table des séances déplacées absente (migration à passer) : liste vide.
      const { data: moves } = await supabase.from('session_moves').select('source_date, week_number, session_day, mode, target_date').eq('user_id', user.id).gte('source_date', ajouterJours(today, -14));
      setDeplacements((moves ?? []) as Deplacement[]);
      // Premiers pas : une pesée notée, un rappel de séance actif.
      const [{ count: pesees }, { data: rappels }] = await Promise.all([
        supabase.from('progress_logs').select('id', { count: 'exact', head: true }).eq('user_id', user.id).not('weight_kg', 'is', null),
        supabase.from('reminder_settings').select('workout_enabled').eq('user_id', user.id).maybeSingle(),
      ]);
      setAPese((pesees ?? 0) > 0);
      setRappelsActifs(!!rappels?.workout_enabled);

      setProfile(prof);
      setJournal(perfs ?? []);
      setProgramme(prog?.program_data?.weeks?.length
        ? { weeks: prog.program_data.weeks, duration_weeks: prog.duration_weeks, created_at: prog.created_at }
        : null);
      setPlan(planRow ?? null);
      setMange((repas ?? []).reduce((acc: Totaux, r: Partial<Totaux>) => ({
        calories: acc.calories + Number(r.calories ?? 0),
        protein_g: acc.protein_g + Number(r.protein_g ?? 0),
        carbs_g: acc.carbs_g + Number(r.carbs_g ?? 0),
        fat_g: acc.fat_g + Number(r.fat_g ?? 0),
      }), { calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0 }));
      setMobilite(routine?.enabled ? { faitAujourdhui: routine.last_completed_at === today, routine: routine.routine_data } : null);
      setStreak(streakRow ?? null);
      if (recup) { setNuits(recup.nuits); setPerfsCharge(recup.perfs); setBesoin(recup.besoin); setSante(recup.sante); }
      setJoursRepas([...new Set((repasSemaine ?? []).map((r: { log_date: string }) => r.log_date))]);
      setEncouragement(pickEncouragement(contextFromStreak(streakRow, today), user.id));
    } catch {
      setErreur('Impossible de charger les données. Vérifie ta connexion.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional fetch-on-mount; the lint rule flags this call site even when no setState happens synchronously before the first await
  useEffect(() => { chargerDonnees(); }, [chargerDonnees]);

  const now = useMemo(() => new Date(), []);

  // Une "séance" = un jour d'entraînement enregistré, pas une ligne
  // d'exercice (l'ancien compteur additionnait chaque exercice).
  const stats = useMemo(() => {
    const jours = new Set(journal.map(j => j.training_date));
    const lundi = isoDate(debutSemaine(now));
    const ilYa30 = isoDate(new Date(now.getTime() - 30 * 86_400_000));
    const premiereFois = new Map<string, string>();
    for (const j of journal) {
      const d = premiereFois.get(j.exercise_name);
      if (!d || j.training_date < d) premiereFois.set(j.exercise_name, j.training_date);
    }
    const dates = [...jours].sort();
    return {
      totalSeances: jours.size,
      depuis: dates[0] ?? null,
      cetteSemaine: [...jours].filter(d => d >= lundi).length,
      exercices: premiereFois.size,
      nouveaux: [...premiereFois.values()].filter(d => d >= ilYa30).length,
    };
  }, [journal, now]);

  const semaineCourante = programme ? getCurrentWeekNumber(programme.created_at, programme.duration_weeks, now) : null;
  const semaine = programme?.weeks.find(w => w.week_number === semaineCourante);
  const duJour = programme ? seanceEffective(programme, now, deplacements) : null;
  const manquee = useMemo(() => programme ? seanceManquee(programme, isoDate(now), new Set(journal.map(j => j.training_date)), deplacements) : null, [programme, now, journal, deplacements]);
  const choixManquee = programme && manquee ? choixRattrapage(programme, isoDate(now), deplacements) : [];
  const [rattrapageEnCours, setRattrapageEnCours] = useState(false);
  // Progrès depuis le début du programme (ou les 3 derniers mois sans programme).
  const debutProgres = programme ? isoDate(new Date(programme.created_at)) : ajouterJours(isoDate(now), -90);
  const progres = useMemo(() => meilleursProgres(journal, debutProgres), [journal, debutProgres]);
  const rattraper = async (c: ChoixRattrapage) => {
    if (!user || !manquee) return;
    const ligne: Deplacement = { source_date: manquee.date, week_number: manquee.weekNumber, session_day: manquee.session.day, mode: c.mode, target_date: c.target_date };
    setRattrapageEnCours(true);
    const { error } = await supabase.from('session_moves').upsert({ user_id: user.id, ...ligne }, { onConflict: 'user_id,source_date' });
    setRattrapageEnCours(false);
    if (error) { setErreur('Le choix n\'a pas pu être enregistré. Réessaie.'); return; }
    setDeplacements(d => [...d.filter(m => m.source_date !== ligne.source_date), ligne]);
  };
  const prochaine = programme && semaineCourante ? prochaineSeance(programme.weeks, semaineCourante, now) : null;
  const seancesParSemaine = semaine?.sessions.length ?? 0;
  // Séances prévues de lundi à aujourd'hui : en milieu de semaine, celles de
  // samedi ne sont pas encore « manquées ».
  const seancesPrevuesJusquIci = useMemo(() => {
    const rang = (now.getDay() + 6) % 7;
    return (semaine?.sessions ?? []).filter(se => JOURS_SEMAINE.indexOf(se.day) !== -1 && JOURS_SEMAINE.indexOf(se.day) <= rang).length;
  }, [semaine, now]);
  const jourProgramme = programme ? Math.max(1, Math.floor((now.getTime() - new Date(programme.created_at).getTime()) / 86_400_000) + 1) : null;
  const phases = programme ? regrouperPhases(programme.weeks) : [];
  const volume = useMemo(() => volumeParMuscle(semaine), [semaine]);

  const hier = isoDate(new Date(now.getTime() - 86_400_000));
  const serieJours = streak && (streak.last_workout_date === isoDate(now) || streak.last_workout_date === hier) ? streak.current_streak : 0;

  const seanceAffichee = duJour?.session ?? prochaine?.seance ?? null;
  const recuperation = calculerRecuperation(nuits, perfsCharge, besoin, isoDate(now), sante);
  const score = recuperation.score;
  const alerte = score?.zone === 'bas' && duJour
    ? { type: 'sommeil' as const, allegee: true, message: `Récupération ${score.score}/100${score.freins.length ? ` (${score.freins.join(', ')})` : ''}. La version allégée est conseillée aujourd'hui, et c'est elle qui sera choisie par défaut.` }
    // Le score couvre déjà le sommeil : seule l'alerte repas reste utile.
    : alerteForme({ aujourdhui: isoDate(now), heure: now.getHours(), nuits: score ? [] : nuits, seanceAujourdhui: !!duJour, joursAvecRepas: joursRepas });
  const effort = seanceAffichee ? effortCible(seanceAffichee) : null;

  const volumeLignes = MUSCLES_SUIVIS.map(m => ({
    ...m,
    series: Math.round(m.muscles.reduce((n, mu) => n + (volume.get(mu) ?? 0), 0)),
  })).filter(m => m.series > 0);
  const enRetrait = volumeLignes.filter(m => m.series < m.cible[0]);

  const finCycle = programme ? new Date(new Date(programme.created_at).getTime() + programme.duration_weeks * 7 * 86_400_000) : null;

  return (
    <div className="flex flex-col gap-5 animate-fade-in">
      <header className="flex flex-wrap justify-between items-end gap-4">
        <div>
          <p className="hud-lbl" style={{ color: '#a07840' }}>
            {jourProgramme && semaineCourante && programme
              ? `Programme en cours, jour ${jourProgramme}, semaine ${semaineCourante} sur ${programme.duration_weeks}`
              : now.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}
          </p>
          <h1 className="font-display mt-2 mb-1.5" style={{ fontSize: 34, fontWeight: 700, lineHeight: 1.1, color: '#f0f2fa' }}>
            Bienvenue, {profile?.full_name || 'Spartiate'}
          </h1>
          {encouragement && <p className="text-sm m-0" style={{ color: '#a4a7c2' }}>{encouragement}</p>}
        </div>
        <div className="flex gap-2.5 flex-wrap">
          {/* « Série 0 jour » en gros démotive : la série n'apparaît que
              lorsqu'elle est en cours, sinon on montre la semaine. */}
          {serieJours > 0 ? (
            <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded" style={{ border: '1px solid #6a4c20', background: '#0c0e15' }}>
              <Flame className="w-[18px] h-[18px]" style={{ color: '#e0c080' }} aria-hidden="true" />
              <div>
                <p className="hud-lbl">Série</p>
                <p className="hud-num m-0 mt-1" style={{ fontSize: 22, color: '#e0c080' }}>{serieJours} jour{serieJours > 1 ? 's' : ''}</p>
              </div>
            </div>
          ) : seancesParSemaine > 0 && (
            <div className="px-3.5 py-2.5 rounded" style={{ border: '1px solid #1f2535', background: '#0c0e15' }}>
              <p className="hud-lbl">Cette semaine</p>
              <p className="hud-num m-0 mt-1" style={{ fontSize: 22, color: '#4de8ff' }}>{stats.cetteSemaine}<span style={{ fontSize: 15, color: '#8d90ad' }}> / {seancesParSemaine}</span></p>
            </div>
          )}
          {profile?.physical_goal && (
            <div className="px-3.5 py-2.5 rounded" style={{ border: '1px solid #1f2535', background: '#0c0e15' }}>
              <p className="hud-lbl">Objectif</p>
              <p className="m-0 mt-1.5 text-sm font-semibold" style={{ color: '#f0f2fa' }}>{GOAL_LABELS[profile.physical_goal] ?? profile.physical_goal.replace(/_/g, ' ')}</p>
            </div>
          )}
        </div>
      </header>

      {erreur && (
        <div role="alert" className="p-4 rounded text-sm font-medium flex items-center justify-between gap-3" style={{ background: 'rgba(200,100,0,0.10)', border: '1px solid rgba(200,100,0,0.25)', color: '#e0a060' }}>
          {erreur}
          <button onClick={chargerDonnees} className="underline text-xs font-semibold">Réessayer</button>
        </div>
      )}

      <Meander />

      {!loading && alerte && (
        <div role="status" className="hud flex items-center justify-between gap-3 flex-wrap" style={{ borderColor: '#6a4c20' }}>
          <p className="m-0 text-sm" style={{ color: '#e0c080' }}>{alerte.message}</p>
          {alerte.allegee && onNavigateGuidedLight && (
            <button onClick={onNavigateGuidedLight} className="hud-btn-ghost" style={{ padding: '10px 14px', fontSize: 13 }}>Version allégée</button>
          )}
          {alerte.type === 'repas' && onNavigateNutrition && (
            <button onClick={onNavigateNutrition} className="hud-btn-ghost" style={{ padding: '10px 14px', fontSize: 13 }}>Noter un repas</button>
          )}
        </div>
      )}

      {!loading && user && stats.totalSeances < 6 && (
        <PremiersPas userId={user.id} etapes={[
          { id: 'bilan', titre: 'Fais ton bilan du matin', detail: 'Sommeil, énergie, courbatures : la séance du jour s\'adapte.', fait: nuits.length > 0,
            action: { libelle: 'Le faire', onClick: () => document.querySelector('section[aria-label="Bilan du matin"]')?.scrollIntoView({ behavior: 'smooth', block: 'start' }) } },
          { id: 'seance', titre: 'Termine ta première séance', detail: 'La séance guidée te donne chaque série et chaque charge.', fait: stats.totalSeances > 0,
            action: onNavigateGuided ? { libelle: 'Commencer', onClick: onNavigateGuided } : undefined },
          { id: 'pesee', titre: 'Note ton poids', detail: 'Pour suivre ta tendance et ajuster tes calories.', fait: aPese,
            action: onNavigateProgress ? { libelle: 'Noter', onClick: onNavigateProgress } : undefined },
          { id: 'rappel', titre: 'Active un rappel de séance', detail: 'Une notification à l\'heure de ton choix, les jours de séance.', fait: rappelsActifs,
            action: onNavigateSettings ? { libelle: 'Activer', onClick: onNavigateSettings } : undefined },
        ]} />
      )}

      {!loading && user && (
        <SommeilCarte userId={user.id} nuits={nuits} aujourdhui={isoDate(now)} besoin={besoin} score={score} onDetails={onNavigateRecovery}
          onEnregistre={n => setNuits(prev => [...prev.filter(x => x.log_date !== n.log_date), n].sort((a, b) => a.log_date.localeCompare(b.log_date)))} />
      )}

      {/* Séance ratée : la rattraper plutôt que la laisser en retard. */}
      {!loading && manquee && choixManquee.length > 0 && (
        <section className="hud flex flex-col gap-3" aria-labelledby="t-manquee" style={{ borderColor: '#6a4c20' }}>
          <h2 id="t-manquee" className="font-display m-0" style={{ fontSize: 20, color: '#f0f2fa' }}>
            Ta séance de {manquee.session.day.toLowerCase()} n'a pas été faite
          </h2>
          <p className="m-0 text-sm" style={{ color: '#a4a7c2' }}>
            {manquee.session.session_type}, {manquee.session.exercises.length} exercices. Rattrape-la sans casser ta semaine, ou laisse-la de côté.
          </p>
          <div className="flex flex-wrap gap-2">
            {choixManquee.map((c, i) => (
              <button key={c.mode + (c.target_date ?? '')} onClick={() => rattraper(c)} disabled={rattrapageEnCours}
                className={i === 0 ? 'hud-btn-bronze' : 'hud-btn-ghost'} style={{ padding: '10px 16px', fontSize: 14 }}>
                {c.libelle}
              </button>
            ))}
          </div>
          {choixManquee.some(c => c.mode === 'fusionner') && (
            <p className="m-0 text-xs" style={{ color: '#8d90ad' }}>Ajouter à la séance du jour reprend jusqu'à 3 exercices de la séance ratée, en 2 séries, sur les muscles que la séance du jour ne travaille pas.</p>
          )}
        </section>
      )}

      {/* Séance du jour */}
      {loading ? <Skeleton h={300} /> : !programme ? (
        <section className="hud flex flex-col gap-4" aria-label="Séance du jour">
          <p className="hud-lbl" style={{ color: '#4de8ff' }}>Séance du jour</p>
          <h2 className="font-display m-0" style={{ fontSize: 26, color: '#f0f2fa' }}>Aucun programme actif</h2>
          <p className="text-sm m-0" style={{ color: '#a4a7c2' }}>Génère un programme adapté à tes jours, ton niveau et ton objectif : la séance du jour apparaîtra ici.</p>
          {onNavigateBuilder && <div><button onClick={onNavigateBuilder} className="hud-btn-bronze">Créer mon programme</button></div>}
        </section>
      ) : (
        <section className="hud grid overflow-hidden" style={{ padding: 0, gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))' }} aria-label="Séance du jour">
          <div className="flex flex-col gap-4" style={{ padding: '26px 28px', borderRight: '1px solid #1a1f2d' }}>
            <div className="flex justify-between items-center gap-3 flex-wrap">
              <p className="hud-lbl" style={{ color: '#4de8ff' }}>{duJour ? 'Séance du jour' : 'Repos aujourd\'hui'}</p>
              {duJour && score ? (
                <p className="m-0 text-xs font-semibold px-2.5 py-1 rounded" style={{ color: COULEUR_ZONE[score.zone], border: `1px solid ${COULEUR_ZONE[score.zone]}55` }}>
                  Forme {score.score}/100, {score.zone === 'pret' ? 'séance normale' : score.zone === 'moyen' ? 'charges gardées' : 'version allégée'}
                </p>
              ) : semaine && <p className="m-0 text-xs font-semibold" style={{ color: '#a4a7c2' }}>Semaine {semaineCourante} sur {programme.duration_weeks}, phase {semaine.theme}</p>}
            </div>
            {seanceAffichee ? (
              <>
                <div>
                  {!duJour && prochaine && <p className="m-0 mb-1 text-sm" style={{ color: '#8d90ad' }}>Prochaine séance : {prochaine.jour.toLowerCase()}</p>}
                  {duJour?.rattrapage && (
                    <p className="m-0 mb-1 text-sm" style={{ color: '#e0c080' }}>
                      {duJour.rattrapage.mode === 'decaler' ? `Séance de ${duJour.rattrapage.jour.toLowerCase()}, décalée à aujourd'hui` : `Avec le rattrapage de ${duJour.rattrapage.jour.toLowerCase()}`}
                    </p>
                  )}
                  <h2 className="font-display m-0" style={{ fontSize: 28, fontWeight: 700, lineHeight: 1.15, color: '#f0f2fa' }}>{seanceAffichee.session_type}</h2>
                </div>
                <div className="flex gap-7 flex-wrap">
                  <div><p className="hud-lbl">Exercices</p><p className="hud-num m-0 mt-1.5" style={{ fontSize: 30, color: '#f0f2fa' }}>{seanceAffichee.exercises.length}</p></div>
                  <div><p className="hud-lbl">Durée</p><p className="hud-num m-0 mt-1.5" style={{ fontSize: 30, color: '#f0f2fa' }}>{seanceAffichee.duration_minutes} min</p></div>
                  <div><p className="hud-lbl">Séries</p><p className="hud-num m-0 mt-1.5" style={{ fontSize: 30, color: '#f0f2fa' }}>{totalSeries(seanceAffichee)}</p></div>
                </div>
                {effort && <p className="m-0 text-sm" style={{ color: '#4de8ff' }} title={effort}>{effortEnClair(effort)}</p>}
                <div className="flex gap-2.5 flex-wrap mt-1">
                  {duJour && onNavigateGuided && (
                    <button onClick={onNavigateGuided} className="hud-btn-bronze" aria-describedby="arene-aide" data-tuto="arene">
                      <Play className="w-4 h-4" fill="#140e04" aria-hidden="true" />
                      Entrer dans l'arène
                    </button>
                  )}
                  {onNavigateProgram && <button onClick={onNavigateProgram} className="hud-btn-ghost" style={{ padding: '14px 18px', fontSize: 14 }}>Voir le programme</button>}
                </div>
                {duJour && onNavigateGuided && (
                  <p id="arene-aide" className="m-0 text-xs" style={{ color: '#8d90ad' }}>
                    Lance la séance guidée : chaque série avec sa charge, puis le minuteur de repos jusqu'à la suivante.
                  </p>
                )}
                {!duJour && onNavigateGuided && !mobilite?.faitAujourdhui && (
                  <button onClick={onNavigateGuided} className="self-start text-[13px]" style={{ color: '#e0c080' }}>
                    Jour de repos : {mobilite?.routine ? `ta routine de mobilité (${mobilite.routine.duration_minutes} min)` : 'environ 10 minutes de mobilité pour récupérer'}
                  </button>
                )}
                {duJour && onNavigateGuidedLight && (
                  <button onClick={onNavigateGuidedLight} className="self-start text-[13px]" style={{ color: '#e0c080' }} data-tuto="allegee">
                    Peu d'énergie aujourd'hui ? Lancer la version allégée
                  </button>
                )}
                {duJour && onNavigateGuidedHotel && (
                  <button onClick={onNavigateGuidedHotel} className="self-start text-[13px]" style={{ color: '#e0c080' }} data-tuto="hotel">
                    Pas de salle aujourd'hui ? Version sans matériel
                  </button>
                )}
              </>
            ) : (
              <p className="text-sm m-0" style={{ color: '#a4a7c2' }}>Pas de séance prévue cette semaine dans le programme.</p>
            )}
          </div>
          {seanceAffichee && (
            <ol className="list-none m-0 flex flex-col" style={{ padding: '18px 26px', background: '#0c0e15' }}>
              {seanceAffichee.exercises.map((ex, i) => (
                <li key={i} className="flex justify-between gap-3 py-2.5" style={{ borderBottom: i < seanceAffichee.exercises.length - 1 ? '1px solid #161b27' : 'none' }}>
                  <span className="text-sm font-medium" style={{ color: '#f0f2fa' }}>
                    <span className="hud-num mr-3" style={{ color: '#a07840' }}>{String(i + 1).padStart(2, '0')}</span>
                    {nomExercice(ex.name)}
                  </span>
                  <span className="hud-num flex-shrink-0" style={{ fontSize: 16, color: '#a4a7c2' }}>{Math.max(1, ex.sets)} × {formatReps(ex.reps)}</span>
                </li>
              ))}
            </ol>
          )}
        </section>
      )}

      {/* Fin de cycle : préparer le suivant avant la dernière séance, pour
          enchaîner sans semaine creuse. */}
      {!loading && programme && finCycle && (() => {
        const restants = Math.ceil((finCycle.getTime() - now.getTime()) / 86_400_000);
        if (restants > 7) return null;
        const prevues = programme.weeks.filter(w => w.week_number <= Math.min(programme.duration_weeks, semaineCourante ?? programme.duration_weeks)).reduce((n, w) => n + w.sessions.length, 0);
        const faites = new Set(journal.filter(j => j.training_date >= isoDate(new Date(programme.created_at))).map(j => j.training_date)).size;
        const quand = finCycle.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
        return (
          <section className="hud flex flex-col gap-3" aria-labelledby="t-fin-cycle" style={{ borderColor: '#6a4c20' }}>
            <h2 id="t-fin-cycle" className="font-display m-0" style={{ fontSize: 22, color: '#f0f2fa' }}>
              {restants > 0 ? `Ton cycle se termine le ${quand}` : 'Ton cycle est terminé'}
            </h2>
            <p className="m-0 text-sm" style={{ color: '#a4a7c2' }}>
              {faites} séance{faites > 1 ? 's' : ''} faite{faites > 1 ? 's' : ''} sur {prevues} prévues{progres[0] ? `, et ${nomExercice(progres[0].exercice).toLowerCase()} a pris ${String(progres[0].gain).replace('.', ',')} %` : ''}.
              {' '}Prépare le cycle suivant maintenant : tes réglages (matériel, durée, niveau) sont repris, et tu enchaînes sans semaine creuse.
            </p>
            {onNavigateBuilder && <div><button onClick={onNavigateBuilder} className="hud-btn-bronze">Préparer le cycle suivant</button></div>}
          </section>
        );
      })()}

      {!loading && user && <SurveillanceCarte userId={user.id} aujourdhui={isoDate(now)} />}

      {!loading && (
        <BilanSemaineCarte perfs={journal} aujourdhui={isoDate(now)} lundi={isoDate(debutSemaine(now))}
          seancesPrevues={seancesPrevuesJusquIci}
          compteurs={{ cetteSemaine: stats.cetteSemaine, prevues: seancesParSemaine, serieJours, totalSeances: stats.totalSeances, exercices: stats.exercices }}
          prevuParMuscle={volumeLignes.length > 0 ? (
            <>
              <p className="m-0 mb-3 text-xs" style={{ color: '#8d90ad' }}>Zone cible en bronze.</p>
            <div className="flex flex-col gap-3">
              {volumeLignes.map(m => {
                const bas = m.series < m.cible[0];
                return (
                  <div key={m.nom} className="grid items-center gap-3" style={{ gridTemplateColumns: '84px 1fr 32px' }}>
                    <span className="text-[13px]" style={{ color: '#c0c2d8' }}>{m.nom}</span>
                    <div className="relative rounded-sm" style={{ height: 10, background: '#161b27' }}
                      role="img" aria-label={`${m.nom} : ${m.series} séries, cible ${m.cible[0]} à ${m.cible[1]}`}>
                      <div className="absolute rounded-sm" style={{ left: `${(m.cible[0] / ECHELLE_SERIES) * 100}%`, width: `${((m.cible[1] - m.cible[0]) / ECHELLE_SERIES) * 100}%`, top: -3, bottom: -3, border: '1px solid #a07840' }} />
                      <div className="h-full rounded-sm" style={{ width: `${Math.min(100, (m.series / ECHELLE_SERIES) * 100)}%`, background: bas ? '#e0a060' : '#00c8ff' }} />
                    </div>
                    <span className="hud-num text-right" style={{ fontSize: 16, color: bas ? '#e0a060' : '#f0f2fa' }}>{m.series}</span>
                  </div>
                );
              })}
            </div>
            {enRetrait.length > 0 && (
              <p className="m-0 mt-4 text-xs" style={{ color: '#e0a060' }}>
                {enRetrait.map(m => m.nom).join(', ')} sous la zone cible cette semaine.
              </p>
            )}
            </>
          ) : undefined} />
      )}

      {!loading && (
        <ProgresCarte progres={progres} seances={stats.totalSeances} depuis={debutProgres} onVoirGraphiques={onNavigateCharts} />
      )}

      {!loading && user && <ObjectifsCarte userId={user.id} perfs={journal} aujourdhui={isoDate(now)} />}

      {/* Volume et nutrition */}
      <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))' }}>
        {!loading && (
          <section className="hud flex flex-col gap-4" aria-label="Nutrition du jour">
            <div className="flex justify-between items-baseline gap-3">
              <p className="hud-lbl" style={{ color: '#e0c080' }}>Nutrition du jour</p>
              {onNavigateNutrition && <button onClick={onNavigateNutrition} className="text-xs font-semibold" style={{ color: '#4de8ff' }}>Journal</button>}
            </div>
            {plan ? (
              <>
                <div className="flex items-end gap-2.5 flex-wrap">
                  <p className="hud-num m-0" style={{ fontSize: 44, color: '#f0f2fa' }}>{NF.format(Math.round(mange.calories))}</p>
                  <p className="hud-num m-0 mb-1" style={{ fontSize: 20, color: '#8d90ad' }}>/ {NF.format(plan.daily_calories)} kcal</p>
                </div>
                <div className="rounded-sm" style={{ height: 10, background: '#161b27' }}>
                  <div className="h-full rounded-sm" style={{ width: `${Math.min(100, (mange.calories / plan.daily_calories) * 100)}%`, background: mange.calories > plan.daily_calories * 1.05 ? '#e0a060' : '#00c8ff' }} />
                </div>
                <div className="grid grid-cols-3 gap-3">
                  {([['Protéines', mange.protein_g, plan.protein_g], ['Glucides', mange.carbs_g, plan.carbs_g], ['Lipides', mange.fat_g, plan.fat_g]] as const).map(([lbl, val, cible]) => (
                    <div key={lbl}>
                      <p className="hud-lbl">{lbl}</p>
                      <p className="hud-num m-0 mt-1.5" style={{ fontSize: 22, color: '#f0f2fa' }}>
                        {Math.round(val)}
                        {cible ? <span style={{ fontSize: 14, color: '#8d90ad' }}> / {cible} g</span> : <span style={{ fontSize: 14, color: '#8d90ad' }}> g</span>}
                      </p>
                    </div>
                  ))}
                </div>
                <p className="m-0 text-[13px] pt-3.5" style={{ color: '#a4a7c2', borderTop: '1px solid #1a1f2d' }}>
                  Prochain repas : {suggestedMealSlotLabel()}.{' '}
                  {onNavigateNutrition && <button onClick={onNavigateNutrition} style={{ color: '#4de8ff' }}>Des idées dans le générateur de recettes</button>}
                </p>
              </>
            ) : (
              <>
                <p className="text-sm m-0" style={{ color: '#a4a7c2' }}>Pas encore de plan nutritionnel. Calcule tes besoins pour suivre tes calories et tes macros ici.</p>
                {onNavigateNutrition && <div><button onClick={onNavigateNutrition} className="hud-btn-ghost">Calculer mes besoins</button></div>}
              </>
            )}
          </section>
        )}
      </div>

      {/* Mobilité et poids, seulement s'ils sont suivis */}
      {!loading && (mobilite || (profile?.weight_kg && profile?.target_weight_kg && profile.weight_kg !== profile.target_weight_kg)) && (
        <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))' }}>
          {mobilite && (
            <button onClick={onNavigateMobility} className="hud flex items-center justify-between gap-3 text-left" style={{ cursor: onNavigateMobility ? 'pointer' : 'default' }}>
              <div className="flex items-center gap-3">
                <Waves className="w-5 h-5 flex-shrink-0" style={{ color: mobilite.faitAujourdhui ? '#4de8ff' : '#c8a060' }} aria-hidden="true" />
                <div>
                  <p className="hud-lbl" style={{ color: '#e0c080' }}>Mobilité</p>
                  <p className="m-0 mt-1.5 text-sm font-semibold" style={{ color: '#f0f2fa' }}>{titreRoutine(mobilite.routine?.title)}</p>
                  <p className="m-0 mt-1 text-xs flex items-center gap-1.5" style={{ color: '#8d90ad' }}>
                    {mobilite.faitAujourdhui
                      ? <><CircleCheck className="w-3 h-3" style={{ color: '#4de8ff' }} /> faite aujourd'hui</>
                      : `${mobilite.routine?.duration_minutes ?? ''} min, pas encore faite aujourd'hui`}
                  </p>
                </div>
              </div>
              {onNavigateMobility && <ArrowRight className="w-4 h-4 flex-shrink-0" style={{ color: '#8d90ad' }} />}
            </button>
          )}
          {profile?.weight_kg && profile?.target_weight_kg && profile.weight_kg !== profile.target_weight_kg && (
            <div className="hud">
              <p className="hud-lbl" style={{ color: '#e0c080' }}>Poids</p>
              <div className="flex items-end gap-2.5 mt-3">
                <p className="hud-num m-0" style={{ fontSize: 36, color: '#f0f2fa' }}>{profile.weight_kg} kg</p>
                <p className="hud-num m-0 mb-1" style={{ fontSize: 18, color: '#8d90ad' }}>objectif {profile.target_weight_kg} kg</p>
              </div>
              <p className="m-0 mt-2 text-xs" style={{ color: '#8d90ad' }}>
                encore {Math.abs(Math.round((profile.target_weight_kg - profile.weight_kg) * 10) / 10)} kg à {profile.target_weight_kg > profile.weight_kg ? 'prendre' : 'perdre'}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Cycle */}
      {!loading && programme && phases.length > 0 && semaineCourante && (
        <section className="hud" aria-label="Cycle en cours">
          <div className="flex justify-between items-baseline gap-3 flex-wrap mb-4">
            <p className="hud-lbl" style={{ color: '#e0c080' }}>Le cycle de {programme.duration_weeks} semaines</p>
            {finCycle && <p className="m-0 text-xs" style={{ color: '#8d90ad' }}>fin prévue le {finCycle.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}</p>}
          </div>
          {/* Barre proportionnelle à la durée de chaque phase, puis la liste
              des phases en dessous : des libellés sous chaque morceau de barre
              seraient coupés sur téléphone. */}
          <div className="grid gap-1.5" aria-hidden="true" style={{ gridTemplateColumns: phases.map(p => `${p.fin - p.debut + 1}fr`).join(' ') }}>
            {phases.map(p => {
              const fini = semaineCourante > p.fin;
              const enCours = semaineCourante >= p.debut && semaineCourante <= p.fin;
              const pct = enCours ? ((semaineCourante - p.debut + 1) / (p.fin - p.debut + 1)) * 100 : 0;
              return <div key={`${p.theme}-${p.debut}`} style={{ height: 8, background: fini ? '#6a4c20' : enCours ? `linear-gradient(90deg, #00c8ff ${pct}%, #1c2233 ${pct}%)` : '#1c2233' }} />;
            })}
          </div>
          <ol className="list-none m-0 mt-3 p-0 flex flex-col gap-1.5">
            {phases.map(p => {
              const fini = semaineCourante > p.fin;
              const enCours = semaineCourante >= p.debut && semaineCourante <= p.fin;
              return (
                <li key={`${p.theme}-${p.debut}-l`} className="flex items-baseline justify-between gap-3 text-[13px]">
                  <span style={{ fontWeight: enCours ? 700 : 500, color: enCours ? '#f0f2fa' : fini ? '#8d90ad' : '#a4a7c2' }}>{p.theme}</span>
                  <span className="text-xs text-right" style={{ color: enCours ? '#4de8ff' : '#8d90ad' }}>
                    {enCours ? `semaine ${semaineCourante}, en cours` : `${semainesTexte(p.debut, p.fin)}${fini ? ', faite' : ''}`}
                  </span>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      {user && onNavigateMeasurements && !loading && <RappelMensurations userId={user.id} onOuvrir={onNavigateMeasurements} />}

      <Meander />
    </div>
  );
}
