/*
  # Add completion tracking and reminder time to mobility routines

  1. Changes to `mobility_routines`
    - `last_completed_at` (date, nullable) - the last date the person
      finished a guided run of their mobility routine; lets the dashboard
      and reminder know whether today's is already done, instead of
      nagging after it's been completed
    - `reminder_time` (text, nullable) - "HH:MM" local time the person
      wants to be nudged, e.g. "08:00"; null means no reminder time set
      (the routine can still be used without ever setting one)
*/

ALTER TABLE mobility_routines
  ADD COLUMN IF NOT EXISTS last_completed_at date,
  ADD COLUMN IF NOT EXISTS reminder_time text;