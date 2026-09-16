/*
  # Add recipe favorites, suggestion history, meal journal, and meal-split preferences

  1. New Tables
    - `saved_recipes`
      - `id` (uuid, primary key)
      - `user_id` (uuid, references auth.users)
      - `recipe_id` (text) - id from the static recipe database
      - `created_at` (timestamptz)
      - unique (user_id, recipe_id)

    - `recipe_suggestion_history`
      - `id` (uuid, primary key)
      - `user_id` (uuid, references auth.users)
      - `recipe_id` (text)
      - `last_suggested_at` (timestamptz) - used to de-prioritize recently
        suggested recipes so the generator gives more variety over time
      - unique (user_id, recipe_id)

    - `meal_log_entries` (simple daily nutrition journal)
      - `id` (uuid, primary key)
      - `user_id` (uuid, references auth.users)
      - `log_date` (date)
      - `meal_slot` (text) - petit_dejeuner | dejeuner | diner | collation
      - `recipe_id` (text, nullable) - link back to the recipe database if applicable
      - `recipe_name` (text)
      - `calories` / `protein_g` / `carbs_g` / `fat_g` (numeric) - snapshot at
        the time of logging (per portion actually eaten)
      - `created_at` (timestamptz)

  2. Changes to `food_preferences`
    - `meals_per_day` (integer, default 3)
    - `meal_split` (jsonb) - percentage of daily calories per meal slot,
      e.g. {"petit_dejeuner":25,"dejeuner":35,"diner":30,"collation":10}

  3. Security
    - Enable RLS on all new tables, users can only access their own rows
*/

CREATE TABLE IF NOT EXISTS saved_recipes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  recipe_id text NOT NULL,
  created_at timestamptz DEFAULT now(),
  UNIQUE (user_id, recipe_id)
);

ALTER TABLE saved_recipes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read own saved recipes"
  ON saved_recipes FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own saved recipes"
  ON saved_recipes FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own saved recipes"
  ON saved_recipes FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_saved_recipes_user_id ON saved_recipes(user_id);


CREATE TABLE IF NOT EXISTS recipe_suggestion_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  recipe_id text NOT NULL,
  last_suggested_at timestamptz DEFAULT now(),
  UNIQUE (user_id, recipe_id)
);

ALTER TABLE recipe_suggestion_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read own suggestion history"
  ON recipe_suggestion_history FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own suggestion history"
  ON recipe_suggestion_history FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own suggestion history"
  ON recipe_suggestion_history FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_recipe_history_user_id ON recipe_suggestion_history(user_id);


CREATE TABLE IF NOT EXISTS meal_log_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  log_date date NOT NULL,
  meal_slot text NOT NULL,
  recipe_id text,
  recipe_name text NOT NULL,
  calories numeric NOT NULL DEFAULT 0,
  protein_g numeric NOT NULL DEFAULT 0,
  carbs_g numeric NOT NULL DEFAULT 0,
  fat_g numeric NOT NULL DEFAULT 0,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE meal_log_entries ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read own meal log entries"
  ON meal_log_entries FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own meal log entries"
  ON meal_log_entries FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own meal log entries"
  ON meal_log_entries FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_meal_log_user_date ON meal_log_entries(user_id, log_date DESC);


DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'food_preferences' AND column_name = 'meals_per_day'
  ) THEN
    ALTER TABLE food_preferences ADD COLUMN meals_per_day integer NOT NULL DEFAULT 3;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'food_preferences' AND column_name = 'meal_split'
  ) THEN
    ALTER TABLE food_preferences ADD COLUMN meal_split jsonb NOT NULL
      DEFAULT '{"petit_dejeuner":25,"dejeuner":35,"diner":30,"collation":10}'::jsonb;
  END IF;
END $$;