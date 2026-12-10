/*
  # Bilan de la semaine en notification

  Date du dernier bilan envoyé, pour n'en envoyer qu'un par semaine (le
  dimanche soir, voir la fonction send-reminders).
*/
ALTER TABLE reminder_settings ADD COLUMN IF NOT EXISTS last_weekly_notified date;
