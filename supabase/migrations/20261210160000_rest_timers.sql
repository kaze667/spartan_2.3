/*
  # Fins de repos programmées côté serveur

  Pendant une séance guidée, le téléphone verrouillé met l'appli en pause :
  la notification « repos terminé » préparée par la page ne part pas. La
  page enregistre ici la fin prévue du repos et la fonction fin-repos
  envoie la notification à l'heure, sauf si le repos a été annulé entre-temps
  (série enchaînée, appli revenue au premier plan).

  1. Table `rest_timers` : une ligne par repos (fin prévue, annulé ou non).
  2. Sécurité : chacun ne voit et ne modifie que ses lignes.
  3. Ménage : les lignes de plus d'un jour sont supprimées par la tâche
     planifiée existante (voir send-reminders) ; elles ne servent à rien
     ensuite.
*/
CREATE TABLE IF NOT EXISTS rest_timers (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  fin_prevue timestamptz NOT NULL,
  suite text,
  annule boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE rest_timers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "rest_timers_select_own" ON rest_timers FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "rest_timers_insert_own" ON rest_timers FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "rest_timers_update_own" ON rest_timers FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_rest_timers_created ON rest_timers(created_at);
