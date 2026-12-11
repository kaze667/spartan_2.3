/*
  Sommeil et récupération, suivi détaillé.

  sleep_log devient le bilan du matin :
    bedtime / wake_time : heures de coucher et de lever (hours reste la durée, calculée)
    energy, soreness    : énergie et courbatures du matin, 0 bien, 1 moyen, 2 mauvais
  profiles.sleep_target_hours : besoin de sommeil de la personne (8 h par défaut)
  reminder_settings : rappel du matin pour noter sa nuit
*/

ALTER TABLE sleep_log ADD COLUMN IF NOT EXISTS bedtime time;
ALTER TABLE sleep_log ADD COLUMN IF NOT EXISTS wake_time time;
ALTER TABLE sleep_log ADD COLUMN IF NOT EXISTS energy smallint CHECK (energy BETWEEN 0 AND 2);
ALTER TABLE sleep_log ADD COLUMN IF NOT EXISTS soreness smallint CHECK (soreness BETWEEN 0 AND 2);

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS sleep_target_hours numeric(3,1) DEFAULT 8 CHECK (sleep_target_hours BETWEEN 5 AND 11);

ALTER TABLE reminder_settings ADD COLUMN IF NOT EXISTS sleep_reminder_enabled boolean DEFAULT false;
ALTER TABLE reminder_settings ADD COLUMN IF NOT EXISTS sleep_reminder_time time DEFAULT '08:30';
ALTER TABLE reminder_settings ADD COLUMN IF NOT EXISTS last_sleep_notified date;
