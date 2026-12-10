/*
  Suivi du sommeil : une ligne par nuit, datée du matin du réveil.
  hours : durée en heures (au demi-heure près), quality : 1 mauvaise, 2 correcte, 3 bonne.
*/

CREATE TABLE IF NOT EXISTS sleep_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  log_date date NOT NULL,
  hours numeric(3,1) NOT NULL CHECK (hours >= 0 AND hours <= 16),
  quality smallint CHECK (quality BETWEEN 1 AND 3),
  updated_at timestamptz DEFAULT now(),
  UNIQUE (user_id, log_date)
);

ALTER TABLE sleep_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read own sleep log"
  ON sleep_log FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own sleep log"
  ON sleep_log FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own sleep log"
  ON sleep_log FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own sleep log"
  ON sleep_log FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_sleep_log_user_date ON sleep_log(user_id, log_date DESC);
