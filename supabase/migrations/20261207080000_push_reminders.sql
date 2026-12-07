/*
  # Rappels push (séance et mobilité)

  1. Nouvelles tables
    - `push_subscriptions` : un abonnement push par appareil (endpoint et
      clés fournis par le navigateur).
    - `reminder_settings` : heure du rappel de séance, fuseau horaire de la
      personne, et dates du dernier envoi pour ne jamais notifier deux fois
      le même jour.
  2. Sécurité
    - RLS activée, chaque personne ne voit et ne modifie que ses lignes.
    - La fonction send-reminders lit ces tables avec la clé service_role,
      qui passe outre la RLS.
*/

CREATE TABLE IF NOT EXISTS push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  endpoint text NOT NULL UNIQUE,
  p256dh text NOT NULL,
  auth text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS push_subscriptions_user_idx ON push_subscriptions(user_id);

ALTER TABLE push_subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Own push subscriptions select" ON push_subscriptions;
CREATE POLICY "Own push subscriptions select" ON push_subscriptions
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Own push subscriptions insert" ON push_subscriptions;
CREATE POLICY "Own push subscriptions insert" ON push_subscriptions
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Own push subscriptions update" ON push_subscriptions;
CREATE POLICY "Own push subscriptions update" ON push_subscriptions
  FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Own push subscriptions delete" ON push_subscriptions;
CREATE POLICY "Own push subscriptions delete" ON push_subscriptions
  FOR DELETE TO authenticated USING (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS reminder_settings (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  workout_enabled boolean NOT NULL DEFAULT true,
  workout_time time NOT NULL DEFAULT '18:00',
  mobility_enabled boolean NOT NULL DEFAULT true,
  timezone text NOT NULL DEFAULT 'Indian/Reunion',
  last_workout_notified date,
  last_mobility_notified date,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE reminder_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Own reminder settings select" ON reminder_settings;
CREATE POLICY "Own reminder settings select" ON reminder_settings
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Own reminder settings insert" ON reminder_settings;
CREATE POLICY "Own reminder settings insert" ON reminder_settings
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Own reminder settings update" ON reminder_settings;
CREATE POLICY "Own reminder settings update" ON reminder_settings
  FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
