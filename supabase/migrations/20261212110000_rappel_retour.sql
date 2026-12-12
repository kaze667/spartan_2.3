-- Rappel de retour après quelques jours sans séance : date du dernier envoi.
alter table public.reminder_settings add column if not exists last_comeback_notified date;
