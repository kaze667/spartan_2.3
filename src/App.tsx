import { useState, useEffect, useCallback, lazy, Suspense } from 'react';
import { useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { supabase } from './lib/supabase';
import { AuthPage, OnboardingPage } from './pages';
import Sidebar, { type View } from './components/Sidebar';
import OfflineBanner from './components/OfflineBanner';
import ErrorBoundary from './components/ErrorBoundary';

const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const ChartsPage = lazy(() => import('./pages/ChartsPage'));
const ProgramPage = lazy(() => import('./pages/ProgramPage'));
const WorkoutPage = lazy(() => import('./pages/WorkoutPage'));
const GuidedWorkoutPage = lazy(() => import('./pages/GuidedWorkoutPage'));
const MobilityPage = lazy(() => import('./pages/MobilityPage'));
const NutritionPage = lazy(() => import('./pages/NutritionPage'));
const ProgressPage = lazy(() => import('./pages/ProgressPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const ProgramBuilderPage = lazy(() => import('./pages/ProgramBuilderPage'));
const ExportPage = lazy(() => import('./pages/ExportPage'));
const MeasurementsPage = lazy(() => import('./pages/MeasurementsPage'));
const AchievementsPage = lazy(() => import('./pages/AchievementsPage'));
const ProfileEditPage = lazy(() => import('./pages/ProfileEditPage'));

const VIEW_LABELS: Record<View, string> = {
  dashboard: 'le tableau de bord',
  program: 'le programme',
  workout: "l'entraînement",
  guided: 'la séance guidée',
  mobility: 'la mobilité',
  nutrition: 'la nutrition',
  progress: 'la progression',
  charts: 'les graphiques',
  measurements: 'les mesures',
  builder: 'le générateur',
  export: "l'export",
  achievements: 'les succès',
  profile: 'le profil',
  settings: 'les paramètres',
};

function PageLoader() {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-24">
      <div className="w-8 h-8 rounded-full animate-spin"
        style={{ border: '2px solid rgba(0,200,255,0.20)', borderTop: '2px solid #00c8ff' }} />
      <p className="text-xs font-semibold uppercase tracking-widest" style={{ color: '#8083a9' }}>Chargement</p>
    </div>
  );
}

function App() {
  const { user, loading } = useAuth();
  const [onboarded, setOnboarded] = useState(true);
  const [activeView, setActiveView] = useState<View>('dashboard');
  const [guidedLight, setGuidedLight] = useState(false);
  const changerVue = (v: View) => { setGuidedLight(false); setActiveView(v); };

  const checkOnboarding = useCallback(async () => {
    if (!user) return;
    const { data } = await supabase
      .from('profiles')
      .select('onboarding_completed')
      .eq('id', user.id)
      .maybeSingle();

    if (!data) {
      // No profile row exists yet — most commonly because the account went
      // through the email-confirmation signup path, where the profiles
      // insert had to be skipped at registration time (no session yet, see
      // AuthPage). Now that the user is genuinely logged in, auth.uid()
      // matches user.id and the RLS insert policy will pass, so create the
      // missing row here as a self-healing step rather than silently
      // treating "no profile" as "onboarding already done" and dropping
      // the user into a Dashboard built on data that doesn't exist.
      const metaName = user.user_metadata?.full_name;
      const fullName = typeof metaName === 'string' ? metaName : '';
      const { error: createError } = await supabase.from('profiles').insert({
        id: user.id,
        full_name: fullName.slice(0, 100),
        onboarding_completed: false,
      });
      // If this still fails, RLS itself is likely misconfigured rather than
      // this being a session-timing issue — leave onboarded as-is instead
      // of masking a different underlying problem.
      if (!createError) setOnboarded(false);
      return;
    }

    if (!data.onboarding_completed) {
      setOnboarded(false);
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional fetch-on-mount; the lint rule flags this call site even when no setState happens synchronously before the first await
      checkOnboarding();
    }
  }, [user, checkOnboarding]);

  // Best-effort local reminder for the daily mobility routine: fires a
  // browser Notification once the app is open past the person's chosen
  // reminder time, if today's routine isn't done yet and notification
  // permission was granted (see MobilityPage). This is NOT a background
  // push notification — nothing fires while the app/tab is closed. A true
  // push notification would need a service worker, a VAPID key pair, and a
  // server-side scheduler (e.g. a Supabase Edge Function on a cron
  // trigger) to wake the browser up independently of the app being open.
  useEffect(() => {
    if (!user) return;
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;

    (async () => {
      const { data } = await supabase
        .from('mobility_routines')
        .select('enabled, reminder_time, last_completed_at, routine_data')
        .eq('user_id', user.id)
        .maybeSingle();
      if (!data?.enabled || !data.reminder_time) return;

      const today = new Date().toISOString().slice(0, 10);
      if (data.last_completed_at === today) return;

      // Once per day per browser (sessionStorage survives refreshes within
      // the same tab session but not across a full browser restart) —
      // avoids re-notifying every time the app re-renders or regains focus.
      const dedupeKey = `mobility-reminder-notified-${today}`;
      if (sessionStorage.getItem(dedupeKey)) return;

      const [hours, minutes] = data.reminder_time.split(':').map(Number);
      if (Number.isNaN(hours) || Number.isNaN(minutes)) return;
      const reminderMoment = new Date();
      reminderMoment.setHours(hours, minutes, 0, 0);
      if (new Date() < reminderMoment) return;

      sessionStorage.setItem(dedupeKey, '1');
      const dureeText = data.routine_data?.duration_minutes ? ` (${data.routine_data.duration_minutes} min)` : '';
      new Notification('Routine de mobilité du jour', {
        body: `Ta routine de mobilité/étirements${dureeText} t'attend.`,
        icon: '/favicon.svg',
        tag: 'mobility-reminder',
      });
    })();
  }, [user]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: '#08080f' }}>
        <div className="flex flex-col items-center gap-4">
          <div className="w-10 h-10 rounded-full animate-spin"
            style={{ border: '2px solid rgba(0,200,255,0.20)', borderTop: '2px solid #00c8ff' }} />
          <p className="text-xs font-semibold uppercase tracking-widest" style={{ color: '#8083a9' }}>Chargement</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthPage />;
  }

  if (!onboarded) {
    return <OnboardingPage onComplete={() => setOnboarded(true)} />;
  }

  return (
    <div className="flex min-h-screen">
      <Sidebar activeView={activeView} onViewChange={changerVue} />
      <main className="flex-1 overflow-auto pt-14 md:pt-0">
        <OfflineBanner />
        <div className="p-4 sm:p-6 lg:px-9 lg:py-8 max-w-6xl mx-auto">
          <ErrorBoundary
            key={activeView}
            section={VIEW_LABELS[activeView]}
            onReset={() => setActiveView('dashboard')}
          >
            <Suspense fallback={<PageLoader />}>
              {activeView === 'dashboard'    && <DashboardPage onNavigateNutrition={() => setActiveView('nutrition')} onNavigateMobility={() => setActiveView('mobility')} onNavigateGuided={() => changerVue('guided')} onNavigateGuidedLight={() => { setActiveView('guided'); setGuidedLight(true); }} onNavigateProgram={() => setActiveView('program')} onNavigateBuilder={() => setActiveView('builder')} />}
              {activeView === 'program'      && <ProgramPage onNavigateGuided={() => setActiveView('guided')} onNavigateExport={() => setActiveView('export')} onNavigateBuilder={() => setActiveView('builder')} />}
              {activeView === 'workout'      && <WorkoutPage />}
              {activeView === 'guided'       && <GuidedWorkoutPage key={guidedLight ? 'light' : 'full'} initialLight={guidedLight} onNavigateBuilder={() => setActiveView('builder')} />}
              {activeView === 'mobility'     && <MobilityPage onNavigateGuided={() => setActiveView('guided')} />}
              {activeView === 'nutrition'    && <NutritionPage />}
              {activeView === 'progress'     && <ProgressPage />}
              {activeView === 'charts'       && <ChartsPage />}
              {activeView === 'measurements' && <MeasurementsPage />}
              {activeView === 'builder'      && <ProgramBuilderPage />}
              {activeView === 'profile'      && <ProfileEditPage />}
              {activeView === 'export'       && <ExportPage />}
              {activeView === 'achievements' && <AchievementsPage />}
              {activeView === 'settings'     && <SettingsPage />}
            </Suspense>
          </ErrorBoundary>
        </div>
      </main>
    </div>
  );
}

function AppWithProviders() {
  return (
    <ThemeProvider>
      <App />
    </ThemeProvider>
  );
}

export default AppWithProviders;