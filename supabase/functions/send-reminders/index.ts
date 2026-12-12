// Fonction Supabase "send-reminders" : envoie les rappels push du jour.
// Appelée toutes les 15 minutes par une tâche planifiée (voir la note de
// mise en place). Pour chaque personne abonnée :
//   - rappel de séance si aujourd'hui est un jour d'entraînement de son
//     programme actif, qu'aucune séance n'est encore enregistrée et que
//     l'heure choisie est passée (fenêtre de 3 heures) ;
//   - rappel de mobilité si la routine est activée, pas faite aujourd'hui
//     et que l'heure choisie est passée ;
//   - bilan de la semaine le dimanche à partir de 19 h (une fois par
//     semaine), si les rappels de séance sont activés ;
//   - rappel de retour après 3 jours sans séance (tous les 3 jours, pas
//     au-delà de 21 jours), à l'heure du rappel de séance, avec la séance
//     qui attend et la dernière charge (voir retour.ts). Il remplace le
//     rappel de séance du jour s'il tombe le même jour.
// Un seul envoi par type et par jour (dates mémorisées dans
// reminder_settings). Les abonnements expirés (410/404) sont supprimés.
//
// Secrets à définir dans Supabase : VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY,
// VAPID_SUBJECT (ex. mailto:toi@exemple.com). Optionnel : CRON_SECRET, que
// la tâche planifiée doit alors envoyer dans l'en-tête x-cron-secret.
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';
import { retourDu, messageRetour, type PerfRetour, type SeanceRetour } from './retour.ts';

const JOURS = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
const FENETRE_MIN = 180;

function heureLocale(tz: string): { date: string; minutes: number; jour: string } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false, weekday: 'short' })
      .formatToParts(new Date()).map(p => [p.type, p.value]),
  );
  const date = `${parts.year}-${parts.month}-${parts.day}`;
  const jour = JOURS[new Date(`${date}T12:00:00Z`).getUTCDay()];
  return { date, minutes: (Number(parts.hour) % 24) * 60 + Number(parts.minute), jour };
}

function minutesDe(t: string): number {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + (m || 0);
}

function dansFenetre(maintenant: number, cible: number): boolean {
  return maintenant >= cible && maintenant < cible + FENETRE_MIN;
}

Deno.serve(async (req) => {
  const secret = Deno.env.get('CRON_SECRET');
  if (secret && req.headers.get('x-cron-secret') !== secret) {
    return new Response('forbidden', { status: 403 });
  }

  webpush.setVapidDetails(
    Deno.env.get('VAPID_SUBJECT') ?? 'mailto:contact@spartan.app',
    Deno.env.get('VAPID_PUBLIC_KEY')!,
    Deno.env.get('VAPID_PRIVATE_KEY')!,
  );
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

  const { data: subs } = await db.from('push_subscriptions').select('user_id, endpoint, p256dh, auth');
  const parUser = new Map<string, { endpoint: string; p256dh: string; auth: string }[]>();
  for (const s of subs ?? []) parUser.set(s.user_id, [...(parUser.get(s.user_id) ?? []), s]);

  // Ménage : les minuteurs de repos de la veille ne servent plus (fin-repos).
  await db.from('rest_timers').delete().lt('created_at', new Date(Date.now() - 86_400_000).toISOString());

  let envoyes = 0;
  for (const [userId, appareils] of parUser) {
    const { data: reglages } = await db.from('reminder_settings').select('*').eq('user_id', userId).maybeSingle();
    const r = reglages ?? { workout_enabled: true, workout_time: '18:00', mobility_enabled: true, timezone: 'Indian/Reunion', last_workout_notified: null, last_mobility_notified: null, last_weekly_notified: null, sleep_reminder_enabled: false, sleep_reminder_time: '08:30', last_sleep_notified: null, last_comeback_notified: null };
    const { date, minutes, jour } = heureLocale(r.timezone || 'Indian/Reunion');
    const messages: { title: string; body: string; tag: string; view: string; champ: string | string[] }[] = [];

    // Rappel de retour : prioritaire sur le rappel de séance du jour.
    // Seulement si la colonne last_comeback_notified existe (migration
    // 20261212110000 passée) : sans elle, la date d'envoi ne serait pas
    // gardée et le rappel repartirait toutes les 15 minutes.
    const colonneRetour = !!reglages && 'last_comeback_notified' in reglages;
    if (colonneRetour && r.workout_enabled && dansFenetre(minutes, minutesDe(r.workout_time))) {
      const { data: derniere } = await db.from('exercise_performances').select('training_date')
        .eq('user_id', userId).order('training_date', { ascending: false }).limit(1).maybeSingle();
      if (retourDu(derniere?.training_date ?? null, date, r.last_comeback_notified ?? null)) {
        const { data: prog } = await db.from('training_programs').select('program_data, duration_weeks, created_at')
          .eq('user_id', userId).eq('is_active', true).order('created_at', { ascending: false }).limit(1).maybeSingle();
        const semaines = prog?.program_data?.weeks ?? [];
        let seance: SeanceRetour | null = null;
        if (semaines.length) {
          // La séance du jour, sinon la prochaine de la semaine, sinon la première.
          const jours = Math.floor((new Date(`${date}T12:00:00Z`).getTime() - new Date(prog!.created_at).getTime()) / 86_400_000);
          const num = Math.min(prog!.duration_weeks || semaines.length, Math.max(1, Math.floor(jours / 7) + 1));
          const sessions = (semaines.find((w: { week_number: number }) => w.week_number === num)?.sessions ?? []) as (SeanceRetour & { day: string })[];
          const ordre = (d: string) => (JOURS.indexOf(d) - JOURS.indexOf(jour) + 7) % 7;
          seance = [...sessions].sort((a, b) => ordre(a.day) - ordre(b.day))[0] ?? null;
        }
        const { data: perfs } = await db.from('exercise_performances').select('exercise_name, training_date, weight_kg, sets_data')
          .eq('user_id', userId).order('training_date', { ascending: false }).limit(200);
        messages.push({
          title: 'Ta séance t\'attend',
          body: messageRetour(derniere!.training_date, date, seance, (perfs ?? []) as PerfRetour[]),
          tag: 'workout', view: 'guided', champ: ['last_comeback_notified', 'last_workout_notified'],
        });
      }
    }

    if (r.workout_enabled && r.last_workout_notified !== date && !messages.some(m => m.tag === 'workout') && dansFenetre(minutes, minutesDe(r.workout_time))) {
      const { data: prog } = await db.from('training_programs').select('program_data, duration_weeks, created_at')
        .eq('user_id', userId).eq('is_active', true).order('created_at', { ascending: false }).limit(1).maybeSingle();
      const semaines = prog?.program_data?.weeks ?? [];
      if (semaines.length) {
        const jours = Math.floor((new Date(`${date}T12:00:00Z`).getTime() - new Date(prog!.created_at).getTime()) / 86_400_000);
        const num = Math.min(prog!.duration_weeks || semaines.length, Math.max(1, Math.floor(jours / 7) + 1));
        const semaine = semaines.find((w: { week_number: number }) => w.week_number === num);
        const seance = semaine?.sessions?.find((s: { day: string }) => s.day === jour);
        if (seance) {
          const { count } = await db.from('exercise_performances').select('id', { count: 'exact', head: true })
            .eq('user_id', userId).eq('training_date', date);
          if (!count) {
            messages.push({ title: 'Séance du jour', body: `Aujourd'hui : ${seance.session_type}. Peu d'énergie ? Lance la version allégée.`, tag: 'workout', view: 'guided', champ: 'last_workout_notified' });
          }
        }
      }
    }

    if (r.workout_enabled && jour === 'Dimanche' && r.last_weekly_notified !== date && dansFenetre(minutes, 19 * 60)) {
      const debut = new Date(`${date}T12:00:00Z`);
      debut.setUTCDate(debut.getUTCDate() - 6);
      const { data: perfs } = await db.from('exercise_performances').select('training_date')
        .eq('user_id', userId).gte('training_date', debut.toISOString().slice(0, 10)).lte('training_date', date);
      const faites = new Set((perfs ?? []).map((p: { training_date: string }) => p.training_date)).size;
      const { data: prog } = await db.from('training_programs').select('program_data, duration_weeks, created_at')
        .eq('user_id', userId).eq('is_active', true).order('created_at', { ascending: false }).limit(1).maybeSingle();
      const semaines = prog?.program_data?.weeks ?? [];
      const prevues = semaines[0]?.sessions?.length ?? 0;
      // Sommeil de la semaine, si la table existe et qu'au moins 3 nuits
      // sont notées (une ou deux nuits ne disent rien d'une semaine).
      const { data: nuits } = await db.from('sleep_log').select('hours')
        .eq('user_id', userId).gte('log_date', debut.toISOString().slice(0, 10)).lte('log_date', date);
      const heures = (nuits ?? []).map((n: { hours: number }) => Number(n.hours)).filter((h: number) => h > 0);
      const sommeil = heures.length >= 3
        ? ` Sommeil : ${String(Math.round(heures.reduce((a: number, b: number) => a + b, 0) / heures.length * 10) / 10).replace('.', ',')} h par nuit en moyenne.`
        : '';
      if (faites > 0 || prevues > 0) {
        const seances = prevues > 0
          ? `${faites} séance${faites > 1 ? 's' : ''} sur ${prevues} cette semaine.`
          : `${faites} séance${faites > 1 ? 's' : ''} cette semaine.`;
        const corps = `${seances}${sommeil} Le détail est sur l'accueil.`;
        messages.push({ title: 'Bilan de la semaine', body: corps, tag: 'weekly', view: 'dashboard', champ: 'last_weekly_notified' });
      }
    }

    if (r.mobility_enabled && r.last_mobility_notified !== date) {
      const { data: mob } = await db.from('mobility_routines').select('enabled, reminder_time, last_completed_at, routine_data')
        .eq('user_id', userId).maybeSingle();
      if (mob?.enabled && mob.reminder_time && mob.last_completed_at !== date && dansFenetre(minutes, minutesDe(mob.reminder_time))) {
        messages.push({ title: 'Routine de mobilité', body: `Mobilité et étirements du jour, ${mob.routine_data?.duration_minutes ?? 10} minutes.`, tag: 'mobility', view: 'mobility', champ: 'last_mobility_notified' });
      }
    }

    // Rappel du matin : bilan de forme pas encore noté aujourd'hui.
    if (r.sleep_reminder_enabled && r.last_sleep_notified !== date && dansFenetre(minutes, minutesDe(r.sleep_reminder_time ?? '08:30'))) {
      const { data: nuit } = await db.from('sleep_log').select('log_date').eq('user_id', userId).eq('log_date', date).maybeSingle();
      if (!nuit) {
        messages.push({ title: 'Ta forme ce matin', body: 'Note ta nuit, ton énergie et tes courbatures : la séance du jour se règle dessus.', tag: 'sommeil', view: 'dashboard', champ: 'last_sleep_notified' });
      }
    }

    for (const m of messages) {
      let ok = false;
      for (const a of appareils) {
        try {
          await webpush.sendNotification({ endpoint: a.endpoint, keys: { p256dh: a.p256dh, auth: a.auth } },
            JSON.stringify({ title: m.title, body: m.body, tag: m.tag, view: m.view }));
          ok = true;
          envoyes++;
        } catch (e) {
          const code = (e as { statusCode?: number }).statusCode;
          if (code === 404 || code === 410) await db.from('push_subscriptions').delete().eq('endpoint', a.endpoint);
        }
      }
      if (ok) {
        const champs = Object.fromEntries((Array.isArray(m.champ) ? m.champ : [m.champ]).map(c => [c, date]));
        await db.from('reminder_settings').upsert({ user_id: userId, timezone: r.timezone, ...champs, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
      }
    }
  }

  return new Response(JSON.stringify({ envoyes }), { headers: { 'Content-Type': 'application/json' } });
});
