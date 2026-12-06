/*
  # Recipe ratings: allow removing one's own rating

  Clicking the same thumb (👍/👎) a second time removes the rating in the
  app, but the table had no DELETE policy, so the row stayed in the database
  and the rating came back at the next load.

  1. Security
    - DELETE policy on `recipe_ratings`, restricted to the owner's rows.
*/

DROP POLICY IF EXISTS "Users can delete own recipe ratings" ON recipe_ratings;

CREATE POLICY "Users can delete own recipe ratings"
  ON recipe_ratings FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);
