// Fonction Supabase "fin-repos" : envoie la notification « repos terminé »
// à l'heure prévue, même téléphone verrouillé (la page, elle, est mise en
// pause par le téléphone et ne peut plus rien envoyer).
//
// Appel depuis l'appli : POST { id } avec le jeton de la personne connectée.
// La ligne rest_timers `id` donne la fin prévue. La fonction répond tout de
// suite, attend en tâche de fond, puis envoie la notification si le repos
// n'a pas été annulé. Une fonction ne pouvant pas tourner plus de quelques
// minutes, une attente longue est découpée : la fonction se rappelle
// elle-même pour la suite (avec le secret CRON_SECRET).
//
// Secrets utilisés (déjà définis pour send-reminders) : VAPID_PUBLIC_KEY,
// VAPID_PRIVATE_KEY, VAPID_SUBJECT, CRON_SECRET.
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const ATTENTE_MAX_MS = 100_000;
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-secret',
};

declare const EdgeRuntime: { waitUntil: (p: Promise<unknown>) => void };

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

  const url = Deno.env.get('SUPABASE_URL')!;
  const db = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const secret = Deno.env.get('CRON_SECRET') ?? '';
  const { id, userId: userIdRelais } = await req.json().catch(() => ({}));
  if (typeof id !== 'string') return new Response('id manquant', { status: 400, headers: cors });

  // Premier appel : on vérifie la personne avec son jeton. Relais : secret.
  let userId: string | null = null;
  if (secret && req.headers.get('x-cron-secret') === secret && typeof userIdRelais === 'string') {
    userId = userIdRelais;
  } else {
    const jeton = (req.headers.get('Authorization') ?? '').replace('Bearer ', '');
    const { data } = await db.auth.getUser(jeton);
    userId = data.user?.id ?? null;
  }
  if (!userId) return new Response('non autorisé', { status: 401, headers: cors });

  const { data: minuteur } = await db.from('rest_timers').select('fin_prevue, annule, suite').eq('id', id).eq('user_id', userId).maybeSingle();
  if (!minuteur || minuteur.annule) return new Response('rien à faire', { status: 200, headers: cors });

  const tache = async () => {
    const reste = new Date(minuteur.fin_prevue).getTime() - Date.now();
    if (reste > ATTENTE_MAX_MS) {
      await new Promise(r => setTimeout(r, ATTENTE_MAX_MS));
      await fetch(`${url}/functions/v1/fin-repos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-cron-secret': secret, Authorization: `Bearer ${Deno.env.get('SUPABASE_ANON_KEY')}` },
        body: JSON.stringify({ id, userId }),
      });
      return;
    }
    if (reste > 0) await new Promise(r => setTimeout(r, reste));
    const { data: encore } = await db.from('rest_timers').select('annule').eq('id', id).maybeSingle();
    if (!encore || encore.annule) return;

    webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT') ?? 'mailto:contact@spartan.app', Deno.env.get('VAPID_PUBLIC_KEY')!, Deno.env.get('VAPID_PRIVATE_KEY')!);
    const { data: subs } = await db.from('push_subscriptions').select('endpoint, p256dh, auth').eq('user_id', userId);
    for (const a of subs ?? []) {
      try {
        await webpush.sendNotification({ endpoint: a.endpoint, keys: { p256dh: a.p256dh, auth: a.auth } },
          JSON.stringify({ title: 'Repos terminé', body: minuteur.suite ? `À toi : ${minuteur.suite}` : 'Série suivante.', tag: 'spartan-repos', view: 'guided' }), { TTL: 60, urgency: 'high' });
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) await db.from('push_subscriptions').delete().eq('endpoint', a.endpoint);
      }
    }
  };

  EdgeRuntime.waitUntil(tache());
  return new Response(JSON.stringify({ programme: true }), { status: 202, headers: { ...cors, 'Content-Type': 'application/json' } });
});
