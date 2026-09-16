/*
  # Excluded exercises

  Lets a user permanently replace/avoid a specific exercise from their
  active session and future generated programs — distinct from
  exercise_feedback (a one-way report log with no effect on generation),
  this list is actively read back by creerProgramme (programTemplates.ts)
  at generation time to substitute or drop each listed exercise.

  1. New table: excluded_exercises
    - id (uuid, primary key)
    - user_id (uuid, references profiles)
    - exercise_name (text)
    - reason (text, optional)
    - created_at (timestamptz)
    - unique (user_id, exercise_name) — supports the upsert in
      addExcludedExercise(), so re-excluding the same exercise just
      refreshes the reason instead of creating a duplicate row.

  2. Security: RLS enabled — a user can only insert/select/update/delete
     their own excluded-exercise rows.
*/

CREATE TABLE IF NOT EXISTS excluded_exercises (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  exercise_name text NOT NULL,
  reason text,
  created_at timestamptz DEFAULT now(),
  UNIQUE (user_id, exercise_name)
);

ALTER TABLE excluded_exercises ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'excluded_exercises' AND policyname = 'Users can insert own excluded exercises'
  ) THEN
    CREATE POLICY "Users can insert own excluded exercises"
      ON excluded_exercises FOR INSERT
      TO authenticated
      WITH CHECK (auth.uid() = user_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'excluded_exercises' AND policyname = 'Users can view own excluded exercises'
  ) THEN
    CREATE POLICY "Users can view own excluded exercises"
      ON excluded_exercises FOR SELECT
      TO authenticated
      USING (auth.uid() = user_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'excluded_exercises' AND policyname = 'Users can update own excluded exercises'
  ) THEN
    CREATE POLICY "Users can update own excluded exercises"
      ON excluded_exercises FOR UPDATE
      TO authenticated
      USING (auth.uid() = user_id)
      WITH CHECK (auth.uid() = user_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'excluded_exercises' AND policyname = 'Users can delete own excluded exercises'
  ) THEN
    CREATE POLICY "Users can delete own excluded exercises"
      ON excluded_exercises FOR DELETE
      TO authenticated
      USING (auth.uid() = user_id);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_excluded_exercises_user ON excluded_exercises(user_id);