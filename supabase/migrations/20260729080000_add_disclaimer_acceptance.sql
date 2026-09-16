/*
  # Track disclaimer/consent acceptance

  1. Changes
    - Add `disclaimer_accepted_at` (timestamptz, nullable) to `profiles`.
      Records when a user confirmed the safety/liability disclaimer shown
      at signup and again before completing onboarding. Nullable because
      existing rows created before this migration won't have a value —
      the app treats a null as "not yet accepted" and shows the warning
      screen again for that account.

  2. Notes
    - No RLS changes needed: this column is covered by the existing
      row-level security policies already in place on `profiles` (users
      can only read/write their own row).
*/

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS disclaimer_accepted_at timestamptz;
