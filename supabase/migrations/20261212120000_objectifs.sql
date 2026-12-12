-- Objectifs personnels datés : une charge visée sur un exercice (comparée
-- au max estimé sur une répétition) et une date.
create table if not exists public.user_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  exercise_name text not null check (char_length(exercise_name) <= 100),
  target_kg numeric(6,2) not null check (target_kg > 0 and target_kg < 1000),
  target_date date not null,
  created_at timestamptz not null default now()
);
create index if not exists user_goals_user on public.user_goals (user_id);
alter table public.user_goals enable row level security;
create policy "user_goals lecture" on public.user_goals for select using (auth.uid() = user_id);
create policy "user_goals ajout" on public.user_goals for insert with check (auth.uid() = user_id);
create policy "user_goals modification" on public.user_goals for update using (auth.uid() = user_id);
create policy "user_goals suppression" on public.user_goals for delete using (auth.uid() = user_id);
