/*
  Plafonds de charge : la personne ne peut pas (ou ne veut pas) monter plus
  lourd sur un exercice, ou sur tout un matériel (« mes haltères vont
  jusqu'à 20 kg »). L'appli arrête alors de proposer des hausses de charge et
  fait progresser autrement (répétitions, tempo).

  scope  : 'exercice' (key = nom de l'exercice) ou 'materiel' (key = id du matériel, ex. 'halteres')
  reason : 'materiel', 'douleur' ou 'autre'
*/

CREATE TABLE IF NOT EXISTS load_caps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  scope text NOT NULL CHECK (scope IN ('exercice', 'materiel')),
  key text NOT NULL,
  max_kg numeric(5,2) NOT NULL CHECK (max_kg >= 0 AND max_kg <= 500),
  reason text NOT NULL DEFAULT 'materiel' CHECK (reason IN ('materiel', 'douleur', 'autre')),
  created_at timestamptz DEFAULT now(),
  UNIQUE (user_id, scope, key)
);

ALTER TABLE load_caps ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read own load caps" ON load_caps FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own load caps" ON load_caps FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own load caps" ON load_caps FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can delete own load caps" ON load_caps FOR DELETE TO authenticated USING (auth.uid() = user_id);
