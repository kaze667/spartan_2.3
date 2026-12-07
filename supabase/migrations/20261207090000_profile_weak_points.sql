/*
  # Points faibles du profil

  Ajoute `weak_points` à `profiles` : les groupes musculaires que la
  personne veut rattraper (3 au plus), lus par le générateur de programme.
  La RLS existante de `profiles` s'applique, rien à ajouter.
*/

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS weak_points text[] DEFAULT NULL;

ALTER TABLE profiles DROP CONSTRAINT IF EXISTS profiles_weak_points_max3;
ALTER TABLE profiles ADD CONSTRAINT profiles_weak_points_max3
  CHECK (weak_points IS NULL OR cardinality(weak_points) <= 3);
