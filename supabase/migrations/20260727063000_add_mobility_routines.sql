/*
  # Add daily mobility/stretching routine

  1. New Table
    - `mobility_routines`
      - `id` (uuid, primary key)
      - `user_id` (uuid, references auth.users) - one row per user (unique)
      - `enabled` (boolean) - whether the daily routine is turned on; the
        person can opt in/out at any time from the dedicated settings tab,
        independent of whether they have an active training program
      - `duration_minutes` (integer) - requested session length, used to
        regenerate the routine
      - `equipment` (text[]) - subset of equipment ids relevant to
        stretching/mobility props (strap, yoga block, massage ball...)
      - `health_issues` (text) - free text, reuses the same detection system
        as the training program generator
      - `routine_data` (jsonb) - the generated { title, duration_minutes,
        exercises } payload, see RoutineMobilite in mobilityTemplates.ts
      - `created_at`, `updated_at` (timestamptz)
      - unique (user_id) - a single evolving routine per user, not a
        versioned history like training_programs; "regenerate" overwrites
        it in place

  2. Security
    - Enable RLS, users can only access their own row
*/

CREATE TABLE IF NOT EXISTS mobility_routines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT true,
  duration_minutes integer NOT NULL DEFAULT 15,
  equipment text[] NOT NULL DEFAULT '{}',
  health_issues text NOT NULL DEFAULT '',
  routine_data jsonb NOT NULL,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  UNIQUE (user_id)
);

ALTER TABLE mobility_routines ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read own mobility routine"
  ON mobility_routines FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own mobility routine"
  ON mobility_routines FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own mobility routine"
  ON mobility_routines FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own mobility routine"
  ON mobility_routines FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_mobility_routines_user ON mobility_routines(user_id);