import { useEffect, useState } from 'react';
import { BellRing, BellOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { supabase } from '../lib/supabase';
import { activerPush, desactiverPush, etatPush, notifReposActive, reglerNotifRepos, demanderPermissionNotifications, type EtatPush } from '../lib/push';

// Réglages des rappels push : activation sur cet appareil, heure du rappel
// de séance, rappel de mobilité (son heure se règle sur la page Mobilité).

const MESSAGES: Record<EtatPush, string> = {
  indisponible: 'Les rappels fonctionnent sur la version publiée de l\'appli, dans un navigateur qui gère les notifications (sur iPhone : appli ajoutée à l\'écran d\'accueil).',
  'non-configure': 'Les rappels ne sont pas encore configurés côté serveur (clé VAPID manquante).',
  refuse: 'Notifications bloquées pour ce site. Réautorise-les dans les réglages du navigateur.',
  inactif: 'Rappels désactivés sur cet appareil.',
  actif: 'Rappels activés sur cet appareil.',
};

export default function ReminderSettings() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [etat, setEtat] = useState<EtatPush>('inactif');
  const [heure, setHeure] = useState('18:00');
  const [seance, setSeance] = useState(true);
  const [mobilite, setMobilite] = useState(true);
  const [sommeil, setSommeil] = useState(false);
  const [heureSommeil, setHeureSommeil] = useState('08:30');
  const [occupe, setOccupe] = useState(false);
  const [notifRepos, setNotifRepos] = useState(() => notifReposActive() && typeof Notification !== 'undefined' && Notification.permission === 'granted');

  useEffect(() => {
    if (!user) return;
    let annule = false;
    etatPush().then(e => { if (!annule) setEtat(e); });
    supabase.from('reminder_settings').select('workout_enabled, workout_time, mobility_enabled').eq('user_id', user.id).maybeSingle()
      .then(({ data }) => {
        if (annule || !data) return;
        setSeance(data.workout_enabled);
        setHeure(String(data.workout_time).slice(0, 5));
        setMobilite(data.mobility_enabled);
      });
    // Colonnes du rappel du matin, lues à part : avant leur migration, la
    // requête échoue sans gêner les autres réglages.
    supabase.from('reminder_settings').select('sleep_reminder_enabled, sleep_reminder_time').eq('user_id', user.id).maybeSingle()
      .then(({ data }) => {
        if (annule || !data) return;
        setSommeil(!!data.sleep_reminder_enabled);
        if (data.sleep_reminder_time) setHeureSommeil(String(data.sleep_reminder_time).slice(0, 5));
      });
    return () => { annule = true; };
  }, [user]);

  const enregistrer = async (patch: Partial<{ workout_enabled: boolean; workout_time: string; mobility_enabled: boolean }>) => {
    if (!user) return;
    const { error } = await supabase.from('reminder_settings').upsert({
      user_id: user.id,
      workout_enabled: patch.workout_enabled ?? seance,
      workout_time: patch.workout_time ?? heure,
      mobility_enabled: patch.mobility_enabled ?? mobilite,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Indian/Reunion',
      updated_at: new Date().toISOString(),
    }, { onConflict: 'user_id' });
    if (error) showToast('Réglage non enregistré. Réessaie dans un instant.', 'error');
  };

  const enregistrerSommeil = async (patch: { sleep_reminder_enabled?: boolean; sleep_reminder_time?: string }) => {
    if (!user) return;
    const { error } = await supabase.from('reminder_settings').upsert({
      user_id: user.id,
      workout_enabled: seance,
      workout_time: heure,
      mobility_enabled: mobilite,
      sleep_reminder_enabled: patch.sleep_reminder_enabled ?? sommeil,
      sleep_reminder_time: patch.sleep_reminder_time ?? heureSommeil,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Indian/Reunion',
      updated_at: new Date().toISOString(),
    }, { onConflict: 'user_id' });
    if (error) showToast("Rappel du matin non enregistré. La base doit d'abord être mise à jour (migration du suivi du sommeil).", 'error');
  };

  const basculer = async () => {
    if (!user) return;
    setOccupe(true);
    try {
      const nouvel = etat === 'actif' ? await desactiverPush() : await activerPush(user.id);
      setEtat(nouvel);
      if (nouvel === 'actif') {
        await enregistrer({});
        showToast('Rappels activés. Tu les recevras même appli fermée.', 'success');
      }
    } catch {
      showToast('Impossible d\'activer les rappels sur cet appareil.', 'error');
    } finally {
      setOccupe(false);
    }
  };

  const peutBasculer = etat === 'actif' || etat === 'inactif' || etat === 'refuse';

  return (
    <div className="card space-y-4">
      <div className="flex items-center gap-3">
        <BellRing style={{ color: '#e0c080' }} size={22} />
        <div>
          <p className="font-semibold m-0" style={{ color: '#f0f2fa' }}>Rappels</p>
          <p className="text-sm m-0" style={{ color: '#8d90ad' }}>{MESSAGES[etat]}</p>
        </div>
      </div>

      {peutBasculer && (
        <button onClick={basculer} disabled={occupe} className={etat === 'actif' ? 'hud-btn-ghost' : 'hud-btn-bronze'}>
          {etat === 'actif' ? <BellOff className="w-4 h-4" /> : <BellRing className="w-4 h-4" />}
          {occupe ? '…' : etat === 'actif' ? 'Désactiver sur cet appareil' : 'Activer les rappels'}
        </button>
      )}

      <div className="flex flex-col gap-3 pt-1">
        <label className="flex items-center justify-between gap-3">
          <span className="text-sm" style={{ color: '#c0c2d8' }}>Rappel de séance les jours d'entraînement</span>
          <input type="checkbox" checked={seance} onChange={e => { setSeance(e.target.checked); enregistrer({ workout_enabled: e.target.checked }); }} className="w-4 h-4" />
        </label>
        {seance && (
          <label className="flex items-center justify-between gap-3">
            <span className="text-sm" style={{ color: '#c0c2d8' }}>Heure du rappel de séance</span>
            <input type="time" value={heure} onChange={e => setHeure(e.target.value)} onBlur={() => enregistrer({ workout_time: heure })} className="input" style={{ width: 140 }} />
          </label>
        )}
        <label className="flex items-center justify-between gap-3">
          <span className="text-sm" style={{ color: '#c0c2d8' }}>Rappel de mobilité (heure réglée sur la page Mobilité)</span>
          <input type="checkbox" checked={mobilite} onChange={e => { setMobilite(e.target.checked); enregistrer({ mobility_enabled: e.target.checked }); }} className="w-4 h-4" />
        </label>
        <label className="flex items-center justify-between gap-3">
          <span className="text-sm" style={{ color: '#c0c2d8' }}>Rappel du matin pour le bilan de forme</span>
          <input type="checkbox" checked={sommeil} onChange={e => { setSommeil(e.target.checked); enregistrerSommeil({ sleep_reminder_enabled: e.target.checked }); }} className="w-4 h-4" />
        </label>
        {sommeil && (
          <label className="flex items-center justify-between gap-3">
            <span className="text-sm" style={{ color: '#c0c2d8' }}>Heure du rappel du matin</span>
            <input type="time" value={heureSommeil} onChange={e => setHeureSommeil(e.target.value)} onBlur={() => enregistrerSommeil({ sleep_reminder_time: heureSommeil })} className="input" style={{ width: 140 }} />
          </label>
        )}
        <p className="text-xs m-0" style={{ color: '#8d90ad' }}>Pas de rappel de séance si elle est déjà enregistrée, ni les jours de repos. Pas de rappel du matin si ton bilan est déjà noté.</p>
        <label className="flex items-center justify-between gap-3 pt-2" style={{ borderTop: '1px solid #1f2535' }}>
          <span className="text-sm" style={{ color: '#c0c2d8' }}>Notification à la fin du repos quand l'appli est en arrière-plan</span>
          <input type="checkbox" checked={notifRepos} className="w-4 h-4" onChange={async e => {
            const voulu = e.target.checked;
            if (voulu) {
              const p = await demanderPermissionNotifications();
              if (p !== 'granted') {
                showToast(p === 'denied' ? 'Notifications bloquées pour ce site : réautorise-les dans les réglages du navigateur.' : 'Ce navigateur ne gère pas les notifications.', 'error');
                return;
              }
            }
            reglerNotifRepos(voulu);
            setNotifRepos(voulu);
          }} />
        </label>
        <p className="text-xs m-0" style={{ color: '#8d90ad' }}>Marche sur Android et sur ordinateur. Sur iPhone, Safari met l'appli en pause en arrière-plan : la notification peut arriver en retard.</p>
      </div>
    </div>
  );
}
