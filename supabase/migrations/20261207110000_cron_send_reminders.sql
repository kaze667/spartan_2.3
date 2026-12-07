/*
  # Appel automatique de la fonction send-reminders toutes les 15 minutes

  Avant de lancer ce fichier, enregistre une seule fois le secret du cron
  dans le coffre de Supabase (SQL Editor), en remplaçant la valeur par ton
  CRON_SECRET (la même que dans les secrets de la fonction) :

    select vault.create_secret('TA_VALEUR_CRON_SECRET', 'spartan_cron_secret');

  L'adresse du projet et la clé anon ci-dessous sont publiques (elles sont
  déjà dans le code de l'appli) : elles servent juste à joindre la fonction.
  Relancer ce fichier remplace la tâche existante, sans doublon.
*/

CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname = 'spartan-send-reminders';

SELECT cron.schedule(
  'spartan-send-reminders',
  '*/15 * * * *',
  $job$
  SELECT net.http_post(
    url := 'https://bhhdzoiszbnutyqrrkcx.supabase.co/functions/v1/send-reminders',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJoaGR6b2lzemJudXR5cXJya2N4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODUzODA4ODMsImV4cCI6MjEwMDk1Njg4M30.qywp_UTJGxUBUKIZv-Q702wrSC6pXkmOk1j_psEEDQU',
      'x-cron-secret', coalesce((SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'spartan_cron_secret'), '')
    ),
    body := '{}'::jsonb
  );
  $job$
);
