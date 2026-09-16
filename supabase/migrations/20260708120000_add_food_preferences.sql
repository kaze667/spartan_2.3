/*
  # Add Food Preferences table (for the recipe generator)

  1. New Table
    - `food_preferences`
      - `id` (uuid, primary key)
      - `user_id` (uuid, foreign key to auth.users, unique — one row per user)
      - `likes` (text[]) - foods/ingredients the user enjoys
      - `dislikes` (text[]) - foods/ingredients to avoid in suggestions
      - `allergies` (text[]) - allergens to strictly exclude
      - `diets` (text[]) - diets the user follows (vegetarien, vegan, sans_gluten, sans_lactose, halal)
      - `cooking_time_minutes` (integer) - max time the user wants to spend cooking
      - `updated_at` (timestamptz)

  2. Security
    - Enable RLS
    - Users can only read/insert/update their own row
*/

CREATE TABLE IF NOT EXISTS food_preferences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  likes text[] NOT NULL DEFAULT '{}',
  dislikes text[] NOT NULL DEFAULT '{}',
  allergies text[] NOT NULL DEFAULT '{}',
  diets text[] NOT NULL DEFAULT '{}',
  cooking_time_minutes integer NOT NULL DEFAULT 60,
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE food_preferences ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read own food preferences"
  ON food_preferences FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own food preferences"
  ON food_preferences FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own food preferences"
  ON food_preferences FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_food_preferences_user_id ON food_preferences(user_id);