-- ShubhList approval queue. Run once in Supabase → SQL Editor.
-- 1) Replace OWNER_EMAIL below with the email you will log into admin.html with.

create table if not exists public.items (
  id           uuid primary key default gen_random_uuid(),
  kind         text not null check (kind in ('movies','series','songs','reads')),
  category     text not null check (char_length(category) between 1 and 60),
  emoji        text default '✨' check (char_length(emoji) <= 8),
  title        text not null check (char_length(title) between 1 and 120),
  sub          text check (char_length(sub) <= 120),      -- artist / author
  note         text check (char_length(note) <= 300),
  submitted_by text check (char_length(submitted_by) <= 60),
  status       text not null default 'pending' check (status in ('pending','approved','rejected')),
  meta         jsonb not null default '{}'::jsonb,         -- poster, links… written only by the owner
  created_at   timestamptz not null default now()
);

alter table public.items enable row level security;

-- Anyone (your friends) may SUBMIT, but only as 'pending' and without trusted metadata.
create policy "anyone can submit" on public.items
  for insert to anon
  with check (status = 'pending' and meta = '{}'::jsonb);

-- Anyone may READ approved items only (pending/rejected stay private).
create policy "anyone can read approved" on public.items
  for select to anon
  using (status = 'approved');

-- Only YOU (logged in with OWNER_EMAIL) can see everything, approve, edit, reject, delete.
create policy "owner full access" on public.items
  for all to authenticated
  using      ((auth.jwt() ->> 'email') = 'OWNER_EMAIL')
  with check ((auth.jwt() ->> 'email') = 'OWNER_EMAIL');
