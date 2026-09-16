/*
  # Preferred training days

  Lets a user pick the specific weekdays they want to train on (e.g.
  Lundi, Mercredi, Vendredi) instead of always defaulting to a
  Monday-first rotation derived only from a session count. Read back by
  creerProgramme (programTemplates.ts) at generation time: when present,
  these exact days replace the default day rotation and their count
  overrides the numeric training_frequency for scheduling purposes.

  1. Changes to `profiles`
    - Add `training_days` (text[], nullable, default NULL) — day names in
      French ('Lundi'..'Dimanche'). NULL or empty means "no preference",
      falling back to the existing frequency-based rotation.
*/

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'profiles' AND column_name = 'training_days'
  ) THEN
    ALTER TABLE profiles ADD COLUMN training_days text[] DEFAULT NULL;
  END IF;
END $$;