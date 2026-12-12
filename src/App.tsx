import { useState, useEffect, useCallback, lazy, Suspense } from 'react';
import { useAuth } from './context/AuthContext';
import { supabase } from './lib/supabase';
import { AuthPage, OnboardingPage } from './pages';
import VisiteGuidee from './tuto/VisiteGuidee';
import PanneauAide from './tuto/PanneauAide';
import { etapesDe, etapesVisite, type EtapeVisite } from './tuto/tutos';
import Sidebar, { type View } from './components/Sidebar';
import OfflineBanner from './components/OfflineBanner';
import ErrorBoundary from './components/ErrorBoundary';
import { useToast } from './context/ToastContext';
import { enregistrerServiceWorker } from './lib/push';
import { viderFile } from './lib/offlineQueue';
import { cheminPublic } from './lib/chemins';
import { dateLocale } from './lib/dates';

const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const ChartsPage = lazy(() => import('./pages/ChartsPage'));
const ProgramPage = lazy(() => import('./pages/ProgramPage'));
const WorkoutPage = lazy(() => import('./pages/WorkoutPage'));
const GuidedWorkoutPage = lazy(() => import('./pages/GuidedWorkoutPage'));
const MobilityPage = lazy(() => import('./pages/MobilityPage'));
const RecuperationPage = lazy(() => import('./pages/RecuperationPage'));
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
  recovery: 'la récupération',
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
      <p className="text-xs font-semibold" style={{ color: '#8083a9' }}>Chargement</p>
    </div>
  );
}

function App() {
  const { showToast } = useToast();
  const { user, loading } = useAuth();
  const [onboarded, setOnboarded] = useState(true);
  // Une séance guidée en cours aujourd'hui (page rechargée, appli fermée
  // par erreur) : on rouvre directement la séance guidée, qui propose de
  // reprendre.
  const [activeView, setActiveView] = useState<View>(() => {
    try {
      const r = JSON.parse(localStorage.getItem('spartan_guided_session_v1') ?? 'null');
      return r?.date === dateLocale() ? 'guided' : 'dashboard';
    } catch {
      return 'dashboard';
    }
  });
  const [guidedLight, setGuidedLight] = useState(false);
  const [guidedHotel, setGuidedHotel] = useState(false);
  const changerVue = (v: View) => { setGuidedLight(false); setGuidedHotel(false); setActiveView(v); };
  const allerVers = useCallback((v: View) => { setGuidedLight(false); setGuidedHotel(false); setActiveView(v); }, []);

  // Tutoriels : la visite complète se lance seule à la première connexion
  // (profil sans tutorial_done_at) ; le bouton « ? » ouvre le panneau.
  const [visite, setVisite] = useState<{ etapes: EtapeVisite[]; premiere: boolean } | null>(null);
  const [aideOuverte, setAideOuverte] = useState(false);
  useEffect(() => {
    if (!user || !onboarded) return;
    if (localStorage.getItem(`spartan_visite_${user.id}`)) return;
    let annule = false;
    supabase.from('profiles').select('tutorial_done_at').eq('id', user.id).maybeSingle()
      .then(({ data, error }) => {
        // Colonne absente (migration pas encore passée) : pas de visite.
        if (annule || error || !data || data.tutorial_done_at) return;
        setActiveView('dashboard');
        setVisite({ etapes: etapesVisite(), premiere: true });
      });
    return () => { annule = true; };
  }, [user, onboarded]);
  const finVisite = useCallback(() => {
    setVisite(v => {
      if (v?.premiere && user) {
        localStorage.setItem(`spartan_visite_${user.id}`, '1');
        void supabase.from('profiles').update({ tutorial_done_at: new Date().toISOString() }).eq('id', user.id);
      }
      return null;
    });
  }, [user]);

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

  // Local fallback for the mobility reminder, used when push reminders are
  // not active on this device: fires once the app is open past the chosen
  // time. The real background reminders (app closed) go through the service
  // worker + the send-reminders Supabase function (see lib/push.ts).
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

      const today = dateLocale();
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
        icon: cheminPublic('favicon.svg'),
        tag: 'mobility-reminder',
      });
    })();
  }, [user]);

  // Fuseau horaire : les dates de l'appli suivent déjà l'heure du téléphone
  // (donc l'endroit où l'on se trouve). Les rappels, eux, sont calculés sur
  // le serveur avec le fuseau enregistré dans les réglages : on le met à
  // jour à chaque ouverture s'il a changé (voyage, déménagement), sinon le
  // rappel de 18 h arriverait à l'heure de La Réunion.
  useEffect(() => {
    if (!user) return;
    const fuseau = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (!fuseau) return;
    void supabase.from('reminder_settings').update({ timezone: fuseau, updated_at: new Date().toISOString() })
      .eq('user_id', user.id).neq('timezone', fuseau);
  }, [user]);

  // Service worker (hors ligne + rappels push), version publiée seulement.
  useEffect(() => { enregistrerServiceWorker(); }, []);

  // Séances gardées sur l'appareil pendant une coupure : renvoyées au
  // lancement et dès que le réseau revient.
  useEffect(() => {
    if (!user) return;
    const envoyer = () => {
      viderFile().then(n => {
        if (n > 0) showToast(`${n} exercice${n > 1 ? 's' : ''} enregistré${n > 1 ? 's' : ''} hors ligne ${n > 1 ? 'ont' : 'a'} été envoyé${n > 1 ? 's' : ''}.`, 'success');
      });
    };
    envoyer();
    window.addEventListener('online', envoyer);
    return () => window.removeEventListener('online', envoyer);
  }, [user, showToast]);

  // Ouverture depuis une notification : ?view=guided au lancement, ou
  // message du service worker si l'appli était déjà ouverte.
  useEffect(() => {
    const vues: View[] = ['dashboard', 'program', 'workout', 'guided', 'mobility', 'recovery', 'nutrition', 'progress', 'charts', 'measurements', 'builder', 'export', 'achievements', 'profile', 'settings'];
    const ouvrir = (v: string | null) => {
      if (v && (vues as string[]).includes(v)) setActiveView(v as View);
    };
    const params = new URLSearchParams(window.location.search);
    if (params.get('view')) {
      ouvrir(params.get('view'));
      window.history.replaceState(null, '', window.location.pathname);
    }
    const onMessage = (e: MessageEvent) => {
      if (e.data?.type === 'spartan-open-view') ouvrir(e.data.view);
    };
    navigator.serviceWorker?.addEventListener('message', onMessage);
    return () => navigator.serviceWorker?.removeEventListener('message', onMessage);
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: '#08080f' }}>
        <div className="flex flex-col items-center gap-4">
          <div className="w-10 h-10 rounded-full animate-spin"
            style={{ border: '2px solid rgba(0,200,255,0.20)', borderTop: '2px solid #00c8ff' }} />
          <p className="text-xs font-semibold" style={{ color: '#8083a9' }}>Chargement</p>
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
      <Sidebar activeView={activeView} onViewChange={changerVue} onAide={() => setAideOuverte(true)} />
      <main className="flex-1 overflow-auto pt-header md:pt-0 pb-nav md:pb-0">
        <OfflineBanner />
        <div className="p-4 sm:p-6 lg:px-9 lg:py-8 max-w-6xl mx-auto">
          <ErrorBoundary
            key={activeView}
            section={VIEW_LABELS[activeView]}
            onReset={() => setActiveView('dashboard')}
          >
            <Suspense fallback={<PageLoader />}>
              {activeView === 'dashboard'    && <DashboardPage onNavigateNutrition={() => setActiveView('nutrition')} onNavigateMobility={() => setActiveView('mobility')} onNavigateGuided={() => changerVue('guided')} onNavigateGuidedLight={() => { setActiveView('guided'); setGuidedLight(true); setGuidedHotel(false); }} onNavigateGuidedHotel={() => { setActiveView('guided'); setGuidedHotel(true); setGuidedLight(false); }} onNavigateProgram={() => setActiveView('program')} onNavigateBuilder={() => setActiveView('builder')} onNavigateMeasurements={() => setActiveView('measurements')} onNavigateRecovery={() => setActiveView('recovery')} onNavigateProgress={() => setActiveView('progress')} onNavigateSettings={() => setActiveView('settings')} onNavigateCharts={() => setActiveView('charts')} />}
              {activeView === 'program'      && <ProgramPage onNavigateGuided={() => setActiveView('guided')} onNavigateExport={() => setActiveView('export')} onNavigateBuilder={() => setActiveView('builder')} />}
              {activeView === 'workout'      && <WorkoutPage />}
              {activeView === 'guided'       && <GuidedWorkoutPage key={guidedLight ? 'light' : guidedHotel ? 'hotel' : 'full'} initialLight={guidedLight} initialSansMateriel={guidedHotel} onNavigateBuilder={() => setActiveView('builder')} />}
              {activeView === 'mobility'     && <MobilityPage onNavigateGuided={() => setActiveView('guided')} />}
              {activeView === 'recovery'     && <RecuperationPage />}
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
      {aideOuverte && (
        <PanneauAide vue={activeView} onFermer={() => setAideOuverte(false)}
          onTuto={t => { setAideOuverte(false); setVisite({ etapes: etapesDe(t), premiere: false }); }}
          onVisite={() => { setAideOuverte(false); setVisite({ etapes: etapesVisite(), premiere: false }); }} />
      )}
      {visite && <VisiteGuidee etapes={visite.etapes} vue={activeView} allerVers={allerVers} onFin={finVisite} />}
    </div>
  );
}

export default App;