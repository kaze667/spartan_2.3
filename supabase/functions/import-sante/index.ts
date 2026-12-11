// Fonction Supabase "import-sante" : reçoit les données d'une montre ou
// d'une appli santé (raccourci iPhone qui lit Santé, ou tout autre envoi)
// et les range dans Spartan.
//
// Appel : POST, avec les en-têtes
//   Authorization: Bearer <clé anon du projet>   (comme toute fonction)
//   x-spartan-cle: <clé personnelle créée dans Paramètres>
// Corps JSON : un jour, ou { "jours": [ ... ] } pour plusieurs jours.
//   {
//     "date": "2026-12-11",                       facultatif (sinon jour du lever)
//     "coucher": "2026-12-10T23:41:00+04:00",     ISO 8601
//     "lever": "2026-12-11T07:12:00+04:00",
//     "heures_sommeil": 7.2,                      facultatif (sinon lever - coucher)
//     "fc_repos": 54, "vfc": 68,                  bpm, ms
//     "pas": 9450, "kcal_actives": 620,           de la veille
//     "poids": 72.4                               kg
//   }
// Les nombres peuvent arriver en texte avec une virgule ou une unité
// (« 62,5 bpm ») : les raccourcis iPhone en français envoient souvent ça.
//
// Effets : une ligne health_daily par jour ; la nuit va aussi dans le bilan
// du matin (sleep_log) sans écraser une saisie à la main ; le poids va dans
// les pesées (progress_logs) s'il n'y en a pas déjà une ce jour-là.

export interface JourSante {
  day: string;
  sleep_start: string | null;
  sleep_end: string | null;
  sleep_hours: number | null;
  resting_hr: number | null;
  hrv_ms: number | null;
  steps: number | null;
  active_kcal: number | null;
  weight_kg: number | null;
}

export function nombre(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v !== 'string') return null;
  const m = v.replace(/\s/g, '').replace(',', '.').match(/-?\d+(\.\d+)?/);
  return m ? Number(m[0]) : null;
}

const dansBornes = (v: number | null, min: number, max: number) => (v !== null && v >= min && v <= max ? v : null);

function dateIso(v: unknown): string | null {
  if (typeof v !== 'string' || !v.trim()) return null;
  const s = v.trim().replace(' ', 'T');
  return Number.isNaN(Date.parse(s)) ? null : s;
}

/** Heure locale « HH:MM » telle qu'écrite dans une date ISO avec décalage. */
export const heureLocale = (iso: string | null) => (iso && /T\d{2}:\d{2}/.test(iso) ? iso.slice(11, 16) : null);

export function analyserJour(o: Record<string, unknown>, aujourdhui: string): JourSante | null {
  const coucher = dateIso(o.coucher ?? o.sleep_start);
  const lever = dateIso(o.lever ?? o.sleep_end);
  let heures = dansBornes(nombre(o.heures_sommeil ?? o.sleep_hours), 0, 16);
  if (heures === null && coucher && lever) {
    const h = (Date.parse(lever) - Date.parse(coucher)) / 3_600_000;
    heures = h > 0 && h <= 16 ? Math.round(h * 4) / 4 : null;
  }
  const dateDonnee = typeof (o.date ?? o.jour) === 'string' ? String(o.date ?? o.jour).slice(0, 10) : null;
  const day = dateDonnee && /^\d{4}-\d{2}-\d{2}$/.test(dateDonnee) ? dateDonnee : lever ? lever.slice(0, 10) : aujourdhui;
  const j: JourSante = {
    day,
    sleep_start: coucher,
    sleep_end: lever,
    sleep_hours: heures,
    resting_hr: dansBornes(nombre(o.fc_repos ?? o.resting_hr), 25, 150),
    hrv_ms: dansBornes(nombre(o.vfc ?? o.hrv ?? o.hrv_ms), 5, 300),
    steps: (() => { const v = dansBornes(nombre(o.pas ?? o.steps), 0, 100_000); return v === null ? null : Math.round(v); })(),
    active_kcal: (() => { const v = dansBornes(nombre(o.kcal_actives ?? o.active_kcal), 0, 10_000); return v === null ? null : Math.round(v); })(),
    weight_kg: dansBornes(nombre(o.poids ?? o.weight ?? o.weight_kg), 25, 300),
  };
  const vide = Object.entries(j).every(([k, v]) => k === 'day' || v === null);
  return vide ? null : j;
}

export function analyserEnvoi(corps: unknown, aujourdhui: string): JourSante[] {
  if (!corps || typeof corps !== 'object') return [];
  const c = corps as Record<string, unknown>;
  const liste = Array.isArray(c.jours) ? c.jours : [c];
  return liste
    .filter((x): x is Record<string, unknown> => !!x && typeof x === 'object')
    .slice(0, 62)
    .map(x => analyserJour(x, aujourdhui))
    .filter((x): x is JourSante => x !== null);
}

async function empreinte(cle: string): Promise<string> {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(cle));
  return Array.from(new Uint8Array(h)).map(b => b.toString(16).padStart(2, '0')).join('');
}

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-spartan-cle',
};

// Deno n'existe qu'à l'exécution sur Supabase : les tests importent ce
// fichier sans lancer le serveur.
const D = (globalThis as unknown as { Deno?: { serve: (h: (r: Request) => Promise<Response>) => void; env: { get: (k: string) => string | undefined } } }).Deno;

if (D) {
  D.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
    if (req.method !== 'POST') return new Response('POST attendu', { status: 405, headers: cors });
    const cle = req.headers.get('x-spartan-cle') ?? '';
    if (cle.length < 20) return new Response('Clé manquante', { status: 401, headers: cors });

    const paquet = 'npm:@supabase/supabase-js@2';
    const { createClient } = await import(/* @vite-ignore */ paquet);
    const db = createClient(D.env.get('SUPABASE_URL')!, D.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

    const { data: tok } = await db.from('health_tokens').select('user_id').eq('token_hash', await empreinte(cle)).maybeSingle();
    if (!tok) return new Response('Clé inconnue ou révoquée', { status: 401, headers: cors });
    const userId = tok.user_id as string;

    const corps = await req.json().catch(() => null);
    const jours = analyserEnvoi(corps, new Date().toISOString().slice(0, 10));
    if (!jours.length) return new Response('Aucune donnée lisible', { status: 400, headers: cors });

    for (const j of jours) {
      await db.from('health_daily').upsert({ user_id: userId, ...j, source: 'import', updated_at: new Date().toISOString() }, { onConflict: 'user_id,day' });

      // Nuit : dans le bilan du matin, sans écraser ce qui a été noté à la main.
      if (j.sleep_hours !== null) {
        const { data: nuit } = await db.from('sleep_log').select('bedtime, quality, energy, soreness').eq('user_id', userId).eq('log_date', j.day).maybeSingle();
        if (!nuit) {
          await db.from('sleep_log').insert({ user_id: userId, log_date: j.day, hours: j.sleep_hours, bedtime: heureLocale(j.sleep_start), wake_time: heureLocale(j.sleep_end) });
        } else if (!nuit.bedtime) {
          await db.from('sleep_log').update({ hours: j.sleep_hours, bedtime: heureLocale(j.sleep_start), wake_time: heureLocale(j.sleep_end), updated_at: new Date().toISOString() }).eq('user_id', userId).eq('log_date', j.day);
        }
      }

      // Poids : une pesée par jour au plus.
      if (j.weight_kg !== null) {
        const { data: deja } = await db.from('progress_logs').select('id').eq('user_id', userId)
          .gte('logged_at', `${j.day}T00:00:00`).lte('logged_at', `${j.day}T23:59:59`).limit(1);
        if (!deja?.length) await db.from('progress_logs').insert({ user_id: userId, weight_kg: j.weight_kg, logged_at: `${j.day}T08:00:00`, notes: 'Import santé' });
      }
    }
    await db.from('health_tokens').update({ last_used_at: new Date().toISOString() }).eq('user_id', userId);
    return new Response(JSON.stringify({ ok: true, jours: jours.map(j => j.day) }), { headers: { ...cors, 'Content-Type': 'application/json' } });
  });
}
