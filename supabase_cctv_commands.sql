-- Run in Supabase SQL Editor. Keep RLS enabled.
create table if not exists public.cctv_commands (
  id uuid primary key default gen_random_uuid(),
  command_type text not null check (command_type in ('DELETE_COMPLETED_MEDIA')),
  status text not null default 'PENDING' check (status in ('PENDING','PROCESSING','COMPLETED','FAILED')),
  created_at timestamptz not null default now(),
  started_at timestamptz,
  completed_at timestamptz,
  result jsonb,
  error text,
  requested_by uuid default auth.uid()
);
alter table public.cctv_commands enable row level security;
revoke all on public.cctv_commands from anon;
grant select, insert on public.cctv_commands to authenticated;
drop policy if exists cctv_commands_admin_insert on public.cctv_commands;
create policy cctv_commands_admin_insert on public.cctv_commands
  for insert to authenticated with check ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin' and status = 'PENDING' and command_type = 'DELETE_COMPLETED_MEDIA');
drop policy if exists cctv_commands_admin_select on public.cctv_commands;
create policy cctv_commands_admin_select on public.cctv_commands
  for select to authenticated using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');
-- Do not create anon policies. service_role/secret key used only by local Python backend bypasses RLS.
