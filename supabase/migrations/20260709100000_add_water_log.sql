/*
  # Add water intake tracking

  1. New Table
    - `water_log`
      - `id` (uuid, primary key)
      - `user_id` (uuid, references auth.users)
      - `log_date` (date)
      - `glasses` (integer) - number of glasses of water logged for that day
      - `updated_at` (timestamptz)
      - unique (user_id, log_date)

  2. Security
    - Enable RLS, users can only access their own rows
*/

CREATE TABLE IF NOT EXISTS water_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  log_date date NOT NULL,
  glasses integer NOT NULL DEFAULT 0,
  updated_at timestamptz DEFAULT now(),
  UNIQUE (user_id, log_date)
);

ALTER TABLE water_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read own water log"
  ON water_log FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own water log"
  ON water_log FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own water log"
  ON water_log FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_water_log_user_date ON water_log(user_id, log_date DESC);