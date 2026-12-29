-- Mailing list untuk halaman /bio.
-- Jalankan sekali: Supabase → SQL Editor → paste → Run.
create table if not exists public.subscribers (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  lang text default 'en',
  created_at timestamptz not null default now(),
  constraint subscribers_email_format check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$' and length(email) <= 254)
);
create unique index if not exists subscribers_email_key on public.subscribers (lower(email));

alter table public.subscribers enable row level security;

-- Pengunjung (anon) hanya boleh MENAMBAH email, tidak bisa membaca atau menghapus.
drop policy if exists "subscribers_insert_public" on public.subscribers;
create policy "subscribers_insert_public" on public.subscribers
  for insert to anon, authenticated with check (true);

-- Hanya admin yang boleh melihat dan menghapus.
drop policy if exists "subscribers_admin_select" on public.subscribers;
create policy "subscribers_admin_select" on public.subscribers
  for select to authenticated using (public.is_cms_admin());
drop policy if exists "subscribers_admin_delete" on public.subscribers;
create policy "subscribers_admin_delete" on public.subscribers
  for delete to authenticated using (public.is_cms_admin());
