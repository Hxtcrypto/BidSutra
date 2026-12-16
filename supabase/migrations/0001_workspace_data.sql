-- BidSutra hosted workspace storage
-- Run this migration in Supabase SQL Editor before enabling public sign-ups.

create table if not exists public.workspace_data (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  constraint workspace_data_object check (jsonb_typeof(data) = 'object'),
  constraint workspace_data_size check (pg_column_size(data) < 10485760)
);

alter table public.workspace_data enable row level security;
alter table public.workspace_data force row level security;
revoke all on table public.workspace_data from anon;
grant select, insert, update, delete on table public.workspace_data to authenticated;

drop policy if exists "Users can read their own workspace" on public.workspace_data;
create policy "Users can read their own workspace" on public.workspace_data for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Users can create their own workspace" on public.workspace_data;
create policy "Users can create their own workspace" on public.workspace_data for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "Users can update their own workspace" on public.workspace_data;
create policy "Users can update their own workspace" on public.workspace_data for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "Users can delete their own workspace" on public.workspace_data;
create policy "Users can delete their own workspace" on public.workspace_data for delete to authenticated using ((select auth.uid()) = user_id);

-- Do not create public/anon policies. Never expose service_role credentials in frontend code.
