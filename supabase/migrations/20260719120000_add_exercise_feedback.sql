/*
  # Exercise feedback

  Lets a user flag a specific exercise as unsuitable for them (e.g. it
  aggravates a condition the automated health-adaptation system didn't
  catch, or simply doesn't work for their situation), with an optional
  reason. This is a lightweight, honest safety valve: automated keyword-
  based adaptation cannot catch every real-world case, so users need a way
  to say "this one doesn't work for me" that isn't just silently ignoring
  the exercise in the app.

  1. New table: exercise_feedback
    - id (uuid, primary key)
    - user_id (uuid, references profiles)
    - exercise_name (text)
    - reason (text, optional)
    - created_at (timestamptz)

  2. Security: RLS enabled — a user can only insert/select/delete their own
     feedback rows.
*/

CREATE TABLE IF NOT EXISTS exercise_feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  exercise_name text NOT NULL,
  reason text DEFAULT '',
  created_at timestamptz DEFAULT now()
);

ALTER TABLE exercise_feedback ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'exercise_feedback' AND policyname = 'Users can insert own exercise feedback'
  ) THEN
    CREATE POLICY "Users can insert own exercise feedback"
      ON exercise_feedback FOR INSERT
      TO authenticated
      WITH CHECK (auth.uid() = user_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'exercise_feedback' AND policyname = 'Users can view own exercise feedback'
  ) THEN
    CREATE POLICY "Users can view own exercise feedback"
      ON exercise_feedback FOR SELECT
      TO authenticated
      USING (auth.uid() = user_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'exercise_feedback' AND policyname = 'Users can delete own exercise feedback'
  ) THEN
    CREATE POLICY "Users can delete own exercise feedback"
      ON exercise_feedback FOR DELETE
      TO authenticated
      USING (auth.uid() = user_id);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_exercise_feedback_user ON exercise_feedback(user_id);
