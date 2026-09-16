/*
  # Add recipe ratings (thumbs up / thumbs down feedback)

  1. New Table
    - `recipe_ratings`
      - `id` (uuid, primary key)
      - `user_id` (uuid, references auth.users)
      - `recipe_id` (text) - id from the static recipe database
      - `rating` (smallint) - 1 (thumbs up) or -1 (thumbs down)
      - `updated_at` (timestamptz)
      - unique (user_id, recipe_id) — rating a recipe again overwrites the previous one

  2. Security
    - Enable RLS, users can only access their own ratings
*/

CREATE TABLE IF NOT EXISTS recipe_ratings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  recipe_id text NOT NULL,
  rating smallint NOT NULL CHECK (rating IN (-1, 1)),
  updated_at timestamptz DEFAULT now(),
  UNIQUE (user_id, recipe_id)
);

ALTER TABLE recipe_ratings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read own recipe ratings"
  ON recipe_ratings FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own recipe ratings"
  ON recipe_ratings FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own recipe ratings"
  ON recipe_ratings FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_recipe_ratings_user_id ON recipe_ratings(user_id);