import { useEffect, useState, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { supabase } from '../lib/supabase';
import { Waves, Clock, Loader as Loader2, Play, RefreshCw, Bell, BellRing, CircleCheck } from 'lucide-react';
import { genererRoutineMobilite, titreRoutine, type RoutineMobilite } from '../lib/mobilityTemplates';
import HealthNotesFeedback from '../components/HealthNotesFeedback';
import { dateLocale } from '../lib/dates';
import { nomExercice } from '../lib/nomExercice';

interface MobilityRow {
  id: string;
  enabled: boolean;
  duration_minutes: number;
  equipment: string[];
  health_issues: string;
  routine_data: RoutineMobilite;
  last_completed_at: string | null;
  reminder_time: string | null;
}

const EQUIPEMENT_MOBILITE = [
  { value: 'sangle_etirement', label: "Sangle d'étirement" },
  { value: 'bloc_yoga', label: 'Bloc de yoga' },
  { value: 'balle_massage', label: 'Balle de massage' },
];

function notificationsSupportees(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

interface MobilityPageProps {
  onNavigateGuided?: () => void;
}

export default function MobilityPage({ onNavigateGuided }: MobilityPageProps) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [row, setRow] = useState<MobilityRow | null>(null);
  const [duree, setDuree] = useState('15');
  const [equipement, setEquipement] = useState<string[]>([]);
  const [healthIssues, setHealthIssues] = useState('');
  const [clearanceConfirmee, setClearanceConfirmee] = useState(false);
  const [saving, setSaving] = useState(false);
  const [reminderTime, setReminderTime] = useState('');
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | 'unsupported'>(
    notificationsSupportees() ? Notification.permission : 'unsupported'
  );

  const charger = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const { data } = await supabase.from('mobility_routines').select('*').eq('user_id', user.id).maybeSingle();
    if (data) {
      setRow(data);
      setDuree(String(data.duration_minutes));
      setEquipement(data.equipment ?? []);
      setHealthIssues(data.health_issues ?? '');
      setReminderTime(data.reminder_time ?? '');
    }
    setLoading(false);
  }, [user]);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional fetch-on-mount
  useEffect(() => { charger(); }, [charger]);

  const toggleEquipement = (value: string) => setEquipement(prev => prev.includes(value) ? prev.filter(v => v !== value) : [...prev, value]);

  const sauvegarder = async (enabled: boolean) => {
    if (!user) return;
    setSaving(true);
    try {
      const dureeMinutes = parseInt(duree) || 15;
      const routine = genererRoutineMobilite({
        dureeMinutes,
        equipment: equipement,
        healthIssues,
      });
      const payload = {
        user_id: user.id,
        enabled,
        duration_minutes: dureeMinutes,
        equipment: equipement,
        health_issues: healthIssues.slice(0, 500),
        routine_data: routine,
        reminder_time: reminderTime || null,
        updated_at: new Date().toISOString(),
      };
      const result = row
        ? await supabase.from('mobility_routines').update(payload).eq('user_id', user.id)
        : await supabase.from('mobility_routines').insert(payload);
      if (result.error) throw result.error;
      showToast(enabled ? 'Routine de mobilité enregistrée.' : 'Routine désactivée.', 'success');
    } catch (err) {
      console.error('Mobility save error:', err);
      showToast("Erreur lors de l'enregistrement. Réessaie dans un instant.", 'error');
    } finally {
      setSaving(false);
    }
    await charger();
  };

  const demanderPermissionNotifications = async () => {
    if (!notificationsSupportees()) return;
    try {
      const permission = await Notification.requestPermission();
      setNotifPermission(permission);
      if (permission === 'granted') {
        showToast('Notifications activées pour le rappel de mobilité.', 'success');
      } else if (permission === 'denied') {
        showToast('Notifications refusées. Tu peux les réactiver dans les réglages de ton navigateur.', 'error');
      }
    } catch {
      // Notification API can throw in some restricted contexts (e.g. iframe
      // without permission delegation) — fail silently, the reminder just
      // falls back to the in-app banner.
    }
  };

  if (loading) {
    return <div className="space-y-4"><div className="card animate-pulse h-40" /></div>;
  }

  const estActive = row?.enabled ?? false;

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <h1 className="font-display m-0" style={{ fontSize: 32, fontWeight: 700, lineHeight: 1.1, color: '#f0f2fa' }}>Mobilité quotidienne</h1>
        <div className="flex items-center gap-2">
          {estActive && row?.last_completed_at === dateLocale() && (
            <span className="badge" style={{ color: '#4de8ff' }}>
              <CircleCheck className="w-3 h-3" /> Fait aujourd'hui
            </span>
          )}
          {estActive && onNavigateGuided && (
            <button onClick={onNavigateGuided} className="btn-primary">
              <Play className="w-4 h-4" />
              Lancer la routine
            </button>
          )}
        </div>
      </div>

      <div className="card space-y-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl" style={{ background: 'rgba(0,200,255,0.10)' }}>
            <Waves className="w-5 h-5" style={{ color: '#4de8ff' }} />
          </div>
          <div className="flex-1">
            <p className="text-sm font-bold" style={{ color: '#c0c2d8' }}>Routine quotidienne de mobilité / étirements</p>
            <p className="text-xs" style={{ color: '#8083a9' }}>
              Une routine fixe à faire chaque jour, entraînement ou non. Tu peux la régénérer quand tu veux.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <button onClick={() => sauvegarder(true)} disabled={saving} className="p-4 rounded-xl text-left transition-all"
            style={{ background: estActive ? 'rgba(0,200,255,0.12)' : 'rgba(255,255,255,0.03)', border: estActive ? '1px solid rgba(0,200,255,0.4)' : '1px solid rgba(255,255,255,0.08)' }}>
            <p className="text-sm font-semibold" style={{ color: estActive ? '#4de8ff' : '#c0c2d8' }}>Activée</p>
          </button>
          <button onClick={() => sauvegarder(false)} disabled={saving} className="p-4 rounded-xl text-left transition-all"
            style={{ background: !estActive ? 'rgba(0,200,255,0.12)' : 'rgba(255,255,255,0.03)', border: !estActive ? '1px solid rgba(0,200,255,0.4)' : '1px solid rgba(255,255,255,0.08)' }}>
            <p className="text-sm font-semibold" style={{ color: !estActive ? '#4de8ff' : '#c0c2d8' }}>Désactivée</p>
          </button>
        </div>

        <div>
          <label className="stat-label mb-1 block">Durée de la routine</label>
          <select value={duree} onChange={e => setDuree(e.target.value)} className="select">
            <option value="10">10 minutes</option>
            <option value="15">15 minutes</option>
            <option value="20">20 minutes</option>
          </select>
        </div>

        <div>
          <label className="stat-label mb-1 block">Matériel disponible</label>
          <div className="space-y-2">
            {EQUIPEMENT_MOBILITE.map(eq => (
              <button key={eq.value} onClick={() => toggleEquipement(eq.value)} className="w-full p-3 rounded-xl text-left transition-all"
                style={{
                  background: equipement.includes(eq.value) ? 'rgba(0,200,255,0.12)' : 'rgba(255,255,255,0.03)',
                  border: equipement.includes(eq.value) ? '1px solid rgba(0,200,255,0.4)' : '1px solid rgba(255,255,255,0.08)',
                }}>
                <p className="text-sm font-semibold" style={{ color: equipement.includes(eq.value) ? '#4de8ff' : '#c0c2d8' }}>{eq.label}</p>
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="stat-label mb-1 block">Rappel quotidien (optionnel)</label>
          <div className="flex items-center gap-2">
            <input
              type="time"
              value={reminderTime}
              onChange={e => setReminderTime(e.target.value)}
              className="input"
              style={{ maxWidth: '140px' }}
            />
            {reminderTime && (
              <button onClick={() => setReminderTime('')} className="text-xs" style={{ color: '#8083a9' }}>Retirer</button>
            )}
          </div>
          {notifPermission === 'unsupported' ? (
            <p className="text-xs mt-2" style={{ color: '#8083a9' }}>
              Ce navigateur ne gère pas les notifications. Le rappel reste visible sur l'accueil.
            </p>
          ) : notifPermission === 'granted' ? (
            <p className="text-xs mt-2 flex items-center gap-1.5" style={{ color: '#4de8ff' }}>
              <BellRing className="w-3.5 h-3.5" /> Notifications activées
            </p>
          ) : (
            <button onClick={demanderPermissionNotifications} className="text-xs mt-2 flex items-center gap-1.5 font-semibold" style={{ color: '#c8a060' }}>
              <Bell className="w-3.5 h-3.5" /> Activer les notifications de rappel
            </button>
          )}
          <p className="text-xs mt-2" style={{ color: '#8d90ad' }}>
            Ce rappel s'affiche quand tu ouvres l'appli après l'heure choisie et que la routine du jour n'est pas faite. Pour un rappel appli fermée, active les notifications dans Réglages.
          </p>
        </div>

        <div>
          <label htmlFor="mobility_health_notes" className="stat-label mb-1 block">Douleurs ou limitations physiques (optionnel)</label>
          <textarea
            id="mobility_health_notes"
            value={healthIssues}
            onChange={e => { setHealthIssues(e.target.value); setClearanceConfirmee(false); }}
            placeholder="Ex: douleur au genou, mobilité réduite..."
            rows={2}
            maxLength={500}
            className="input resize-none"
          />
          <div className="mt-2">
            <HealthNotesFeedback
              healthIssues={healthIssues}
              medicalClearanceConfirmed={clearanceConfirmee}
              onMedicalClearanceChange={setClearanceConfirmee}
            />
          </div>
        </div>

        <button onClick={() => sauvegarder(true)} disabled={saving} className="btn-primary w-full justify-center py-3">
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
          {row ? 'Régénérer la routine' : 'Créer ma routine'}
        </button>
      </div>

      {row?.routine_data && estActive && (
        <div className="card space-y-3">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4" style={{ color: '#c8a060' }} />
            <p className="text-sm font-bold" style={{ color: '#c0c2d8' }}>
              {titreRoutine(row.routine_data.title)}, {row.routine_data.duration_minutes} min
            </p>
          </div>
          <div className="space-y-2">
            {row.routine_data.exercises.map((ex, i) => (
              <div key={i} className="flex items-center justify-between text-xs py-2 px-3 rounded-lg" style={{ background: 'rgba(255,255,255,0.03)' }}>
                <span style={{ color: '#c0c2d8' }}>{nomExercice(ex.name)}</span>
                <span style={{ color: '#8083a9' }}>{ex.sets}×{ex.reps}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}