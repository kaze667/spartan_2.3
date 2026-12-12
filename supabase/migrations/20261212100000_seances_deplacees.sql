-- Séances ratées : décalées à un autre jour, ajoutées à une autre séance ou
-- laissées tomber. Une ligne par séance d'origine (date prévue).
create table if not exists public.session_moves (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  source_date date not null,
  week_number int not null,
  session_day text not null,
  mode text not null check (mode in ('decaler', 'fusionner', 'abandonner')),
  target_date date,
  created_at timestamptz not null default now(),
  unique (user_id, source_date)
);
alter table public.session_moves enable row level security;
create policy "session_moves lecture" on public.session_moves for select using (auth.uid() = user_id);
create policy "session_moves ajout" on public.session_moves for insert with check (auth.uid() = user_id);
create policy "session_moves modification" on public.session_moves for update using (auth.uid() = user_id);
create policy "session_moves suppression" on public.session_moves for delete using (auth.uid() = user_id);
