/*
  # Prevent duplicate achievement badges

  1. Changes
    - Add a unique constraint on `achievements (user_id, badge_type)` so the
      same badge can never be awarded twice to the same user, even under a
      race condition (e.g. two workout saves firing achievement checks at
      nearly the same time). The application already checks for existing
      badges before inserting; this is a defense-in-depth safeguard at the
      database level.

  2. Notes
    - Uses a guarded DO block so it's safe to re-run and won't error if the
      constraint already exists.
    - If any duplicate rows already exist (shouldn't, since nothing awarded
      badges before this feature was added), the oldest one per (user_id,
      badge_type) is kept and the rest are removed before the constraint is
      applied, so the migration never fails on existing data.
*/

DELETE FROM achievements a
USING achievements b
WHERE a.user_id = b.user_id
  AND a.badge_type = b.badge_type
  AND a.earned_at > b.earned_at;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'achievements_user_badge_unique'
  ) THEN
    ALTER TABLE achievements
      ADD CONSTRAINT achievements_user_badge_unique UNIQUE (user_id, badge_type);
  END IF;
END $$;