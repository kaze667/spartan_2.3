-- Visite guidée de première connexion : date à laquelle l'utilisateur l'a
-- terminée ou passée. Vide = jamais vue, elle se lance à l'ouverture.
alter table public.profiles add column if not exists tutorial_done_at timestamptz;

-- Les comptes existants connaissent déjà l'appli : on ne leur impose pas la
-- visite (elle reste disponible depuis le bouton « ? »).
update public.profiles set tutorial_done_at = now()
  where tutorial_done_at is null and onboarding_completed = true;
