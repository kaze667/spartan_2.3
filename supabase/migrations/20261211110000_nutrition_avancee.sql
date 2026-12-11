/*
  Nutrition : glucides selon le jour.
  carb_cycling : plus de glucides les jours de séance, moins les jours de
  repos, même total sur la semaine (lib/nutritionAvancee.ts).
*/

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS carb_cycling boolean DEFAULT false;
