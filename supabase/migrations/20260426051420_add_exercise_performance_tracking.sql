/*
  # Add Exercise Performance Tracking

  1. New Tables
    - `exercise_performances` - Track sets/reps/weight for each exercise session
    - `body_measurements` - Track additional measurements (chest, waist, arms, etc)

  2. Security
    - Enable RLS on both tables
    - Users can only view/edit their own data
*/

CREATE TABLE IF NOT EXISTS exercise_performances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  training_date date DEFAULT CURRENT_DATE,
  exercise_name text NOT NULL,
  sets_reps text NOT NULL,
  weight_kg numeric(6,1),
  notes text DEFAULT '',
  created_at timestamptz DEFAULT now()
);

ALTER TABLE exercise_performances ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own performances"
  ON exercise_performances FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own performances"
  ON exercise_performances FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own performances"
  ON exercise_performances FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own performances"
  ON exercise_performances FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- Body measurements table
CREATE TABLE IF NOT EXISTS body_measurements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  measured_at date DEFAULT CURRENT_DATE,
  chest_cm numeric(5,1),
  waist_cm numeric(5,1),
  hips_cm numeric(5,1),
  biceps_cm numeric(5,1),
  thighs_cm numeric(5,1),
  calves_cm numeric(5,1),
  notes text DEFAULT '',
  created_at timestamptz DEFAULT now()
);

ALTER TABLE body_measurements ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own measurements"
  ON body_measurements FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own measurements"
  ON body_measurements FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own measurements"
  ON body_measurements FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own measurements"
  ON body_measurements FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_exercise_perf_user_date ON exercise_performances(user_id, training_date DESC);
CREATE INDEX IF NOT EXISTS idx_exercise_perf_name ON exercise_performances(user_id, exercise_name);
CREATE INDEX IF NOT EXISTS idx_body_meas_user_date ON body_measurements(user_id, measured_at DESC);
