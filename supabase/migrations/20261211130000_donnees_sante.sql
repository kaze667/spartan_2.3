/*
  Données des montres et applis santé.

  health_daily  : une ligne par jour et par personne, remplie par la fonction
                  import-sante (raccourci iPhone qui lit Santé, ou tout autre
                  envoi). Écriture réservée au serveur.
  health_tokens : clé personnelle d'import. Seule son empreinte SHA-256 est
                  stockée ; la clé n'est montrée qu'une fois, à sa création.
*/

CREATE TABLE IF NOT EXISTS health_daily (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  day date NOT NULL,
  sleep_start timestamptz,
  sleep_end timestamptz,
  sleep_hours numeric(4,2),
  resting_hr numeric(5,1),
  hrv_ms numeric(6,1),
  steps integer,
  active_kcal integer,
  weight_kg numeric(5,2),
  source text,
  updated_at timestamptz DEFAULT now(),
  PRIMARY KEY (user_id, day)
);

ALTER TABLE health_daily ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can read own health data" ON health_daily FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own health data" ON health_daily FOR DELETE TO authenticated USING (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS health_tokens (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  created_at timestamptz DEFAULT now(),
  last_used_at timestamptz
);

ALTER TABLE health_tokens ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can read own health token" ON health_tokens FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own health token" ON health_tokens FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own health token" ON health_tokens FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can delete own health token" ON health_tokens FOR DELETE TO authenticated USING (auth.uid() = user_id);
